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

const MARKET_CACHE_TTL = 30_000;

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

export function useMarkets(limit = 100) {
  const initialCache = marketCache.get(limit);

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

  const refresh = useCallback(
    async (force = true) => {
      if (running.current) return;

      const cached = marketCache.get(limit);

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
        let apiError: string | null = null;
        let apiSucceeded = false;

        // Use the indexed API first.
        try {
          const res = await fetch(`${API_URL}/markets?limit=${limit}`, {
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          });

          if (!res.ok) {
            apiError = `Market API unavailable (${res.status})`;
          } else {
            const json = await res.json();

            if (!Array.isArray(json.markets)) {
              throw new Error("Invalid market API response");
            }

            apiSucceeded = true;

            rows = json.markets.map((m: any) => ({
              publicKey: m.market_pda,
              marketId: String(m.market_id),
              name: decodeMarketName(m.market_name),
              endTs: String(
                Math.floor(new Date(m.end_ts).getTime() / 1000),
              ),
              resolved: !!m.resolved,
              winningSide: Number(m.winning_side || 0),
              initialPriceBps: Number(m.initial_price_bps ?? 5000),
              source: "api" as const,
            }));

            rows = rows.filter((m) => m.publicKey);
          }
        } catch (e) {
          apiError =
            e instanceof Error ? e.message : "Market API unavailable";
        }

        // A successful empty API response is valid.
        // Only use RPC fallback when the API itself fails.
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
              .slice(0, limit)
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
            if (apiError) throw new Error(apiError);
            throw chainErr;
          }
        }

        // Cache both API and RPC results, including valid empty results.
        marketCache.set(limit, {
          markets: rows,
          timestamp: Date.now(),
        });

        hasData.current = true;

        if (mounted.current) {
          setMarkets(rows);
          setUpdatedAt(new Date());

          // Optional metadata must never delay market rendering.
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
              : "We couldn’t reach the market network. Check your connection and try again. Existing results may be out of date.",
          );
        }
      } finally {
        clearTimeout(timeout);
        running.current = false;

        if (mounted.current) setLoading(false);
      }
    },
    [limit],
  );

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
