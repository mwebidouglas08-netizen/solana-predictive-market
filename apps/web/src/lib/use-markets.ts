"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createReadOnlyPmAmmClient } from "@prediction-perps/pm-amm-sdk";
import { PM_AMM_PROGRAM_ID, COLLATERAL_MINT, RPC_URL } from "./config";
import { API_URL } from "./api";
import { decodeMarketName, type MarketMeta } from "./market-utils";

export interface MarketRow {
  publicKey: string;
  marketId: string;
  name?: string;
  endTs: string;
  resolved: boolean;
  winningSide: number;
  initialPriceBps: number;
  source: "api" | "onchain";
  meta?: MarketMeta;
}

const MARKET_PAGE_SIZE = 200;
const MARKET_PAGE_CONCURRENCY = 4;
const MARKET_CACHE_TTL = 30_000;
const MARKET_CACHE_KEY = 0;

const marketCache = new Map<
  number,
  { markets: MarketRow[]; timestamp: number }
>();

let metadataCache: Record<string, MarketMeta> | null = null;

async function loadMetadata(): Promise<Record<string, MarketMeta>> {
  if (metadataCache) return metadataCache;

  try {
    const res = await fetch("/market-metadata.json", {
      cache: "force-cache",
    });

    if (res.ok) {
      metadataCache = await res.json();
      return metadataCache!;
    }
  } catch {}

  metadataCache = {};
  return metadataCache;
}

async function fetchAllIndexedMarkets(): Promise<any[]> {
  const collected: any[] = [];
  let offset = 0;

  while (true) {
    const offsets = Array.from(
      { length: MARKET_PAGE_CONCURRENCY },
      (_, index) => offset + index * MARKET_PAGE_SIZE,
    );

    const pages = await Promise.all(
      offsets.map(async (pageOffset) => {
        const res = await fetch(
          `${API_URL}/markets?limit=${MARKET_PAGE_SIZE}&offset=${pageOffset}`,
          {
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
          },
        );

        if (!res.ok) {
          throw new Error(`Market API unavailable (${res.status})`);
        }

        const json = await res.json();

        if (!Array.isArray(json.markets)) {
          throw new Error("Invalid market API response");
        }

        return json.markets;
      }),
    );

    for (const page of pages) {
      collected.push(...page);
    }

    if (pages.some((page) => page.length < MARKET_PAGE_SIZE)) {
      break;
    }

    offset += MARKET_PAGE_SIZE * MARKET_PAGE_CONCURRENCY;
  }

  return collected;
}

export function useMarkets() {
  const initialCache = marketCache.get(MARKET_CACHE_KEY);

  const [markets, setMarkets] = useState<MarketRow[]>(
    initialCache?.markets ?? [],
  );
  const [loading, setLoading] = useState(!initialCache);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(
    initialCache ? new Date(initialCache.timestamp) : null,
  );

  const running = useRef(false);
  const mounted = useRef(false);
  const hasData = useRef(Boolean(initialCache));

  const refresh = useCallback(async (force = true) => {
    if (running.current) return;

    const cached = marketCache.get(MARKET_CACHE_KEY);

    if (
      !force &&
      cached &&
      Date.now() - cached.timestamp < MARKET_CACHE_TTL
    ) {
      if (mounted.current && !hasData.current) {
        hasData.current = true;
        setMarkets(cached.markets);
        setUpdatedAt(new Date(cached.timestamp));
        setLoading(false);
      }
      return;
    }

    running.current = true;

    if (mounted.current) {
      if (!hasData.current) setLoading(true);
      setError(null);
    }

    let timeout: ReturnType<typeof setTimeout> | undefined;

    try {
      let rows: MarketRow[] = [];
      let apiSucceeded = false;
      let apiError: string | null = null;

      try {
        const indexedRows = await fetchAllIndexedMarkets();

        apiSucceeded = true;

        rows = indexedRows
          .filter((m) => typeof m.market_pda === "string" && m.market_pda.length > 0)
          .map((m) => ({
            publicKey: m.market_pda,
            marketId: String(m.market_id),
            name: decodeMarketName(m.market_name),
            endTs: String(
              Math.floor(new Date(m.end_ts).getTime() / 1000),
            ),
            resolved: m.resolved === true,
            winningSide: Number(m.winning_side ?? 0),
            initialPriceBps: Number(m.initial_price_bps),
            source: "api" as const,
          }));
      } catch (e) {
        apiError =
          e instanceof Error ? e.message : "Market API unavailable";
      }

      // RPC is a recovery path only. Never replace a successful indexed
      // response, including a legitimate empty response.
      if (!apiSucceeded) {
        const metaMap = await loadMetadata().catch(
          () => ({} as Record<string, MarketMeta>),
        );

        try {
          const client = createReadOnlyPmAmmClient({
            rpcUrl: RPC_URL,
            programId: PM_AMM_PROGRAM_ID,
            collateralMint: COLLATERAL_MINT,
          });

          const all = await Promise.race([
            client.fetchAllMarkets(443),
            new Promise<never>((_, reject) => {
              timeout = setTimeout(
                () => reject(new Error("RPC request timed out")),
                25000,
              );
            }),
          ]);

          rows = all
            .filter(
              (m: any) =>
                m.account.collateralMint.toBase58() === COLLATERAL_MINT,
            )
            .map((m: any) => {
              const pk = m.publicKey.toBase58();
              const meta = metaMap[pk];

              return {
                publicKey: pk,
                marketId: m.account.marketId.toString(),
                name:
                  decodeMarketName(m.account.name) ||
                  meta?.question ||
                  meta?.name,
                endTs: m.account.endTs.toString(),
                resolved: m.account.resolved,
                winningSide: m.account.winningSide,
                initialPriceBps: m.account.initialPriceBps,
                source: "onchain" as const,
                meta,
              };
            });

          if (apiError && mounted.current) {
            setError(
              `Indexed API unavailable; showing on-chain markets. (${apiError})`,
            );
          }
        } catch (chainErr) {
          throw new Error(
            apiError ||
              (chainErr instanceof Error
                ? chainErr.message
                : "Market data unavailable"),
          );
        }
      }

      marketCache.set(MARKET_CACHE_KEY, {
        markets: rows,
        timestamp: Date.now(),
      });

      hasData.current = true;

      if (mounted.current) {
        setMarkets(rows);
        setUpdatedAt(new Date());

        void loadMetadata().then((metaMap) => {
          if (!mounted.current || !Object.keys(metaMap).length) return;

          setMarkets((prev) =>
            prev.map((row) => {
              const meta = metaMap[row.publicKey];

              return meta
                ? {
                    ...row,
                    meta,
                    name: row.name || meta.question || meta.name,
                  }
                : row;
            }),
          );
        });
      }
    } catch (e) {
      if (mounted.current) {
        setError(
          e instanceof Error && e.message
            ? `Market data unavailable: ${e.message}`
            : "We couldn’t reach the market network. Existing results may be out of date.",
        );
      }
    } finally {
      clearTimeout(timeout);
      running.current = false;

      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void refresh(false);

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh(false);
      }
    }, 60000);

    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [refresh]);

  return { markets, loading, error, refresh, updatedAt };
}
