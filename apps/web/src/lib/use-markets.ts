"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createReadOnlyPmAmmClient } from "@prediction-perps/pm-amm-sdk";
import { PM_AMM_PROGRAM_ID, COLLATERAL_MINT, RPC_URL } from "./config";
import { decodeMarketName, type MarketMeta } from "./market-utils";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";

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

let metadataCache: Record<string, MarketMeta> | null = null;
async function loadMetadata(): Promise<Record<string, MarketMeta>> {
  if (metadataCache) return metadataCache;
  try {
    const res = await fetch("/market-metadata.json", { cache: "force-cache" });
    if (res.ok) { metadataCache = await res.json(); return metadataCache!; }
  } catch {}
  metadataCache = {};
  return metadataCache;
}
export function useMarkets(limit = 100) {
  const [markets, setMarkets] = useState<MarketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const running = useRef(false);
  const mounted = useRef(false);
  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    if (mounted.current) {
      setLoading(true);
      setError(null);
    }
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      let rows: MarketRow[] = [];
      let apiError: string | null = null;
      // Try indexed API first; fall through to on-chain only when API is unavailable.
      try {
        const res = await fetch(`${API_URL}/markets?limit=${limit}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const json = await res.json();
          rows = (json.markets || []).map((m: any) => {
            const pk = m.market_pda;
            return {
              publicKey: pk,
              marketId: String(m.market_id),
              name: decodeMarketName(m.market_name),
              endTs: String(Math.floor(new Date(m.end_ts).getTime() / 1000)),
              resolved: !!m.resolved,
              winningSide: Number(m.winning_side || 0),
              initialPriceBps: Number(m.initial_price_bps ?? 5000),
              source: "api" as const,
            };
          });
          if (mounted.current) {
            setMarkets(rows.filter((m) => m.publicKey));
            setUpdatedAt(new Date());
            setLoading(false);
            // Load optional metadata in background; do not block first render.
            void loadMetadata().then((metaMap) => {
              if (!mounted.current || !Object.keys(metaMap).length) return;
              setMarkets((prev) => prev.map((r) => {
                const meta = metaMap[r.publicKey];
                return meta ? { ...r, meta, name: r.name || meta.question || meta.name } : r;
              }));
            });
          }
        } else {
          apiError = `Market API unavailable (${res.status})`;
        }
      } catch (e) {
        apiError = e instanceof Error ? e.message : "Market API unavailable";
      }

      if (rows.length === 0) {
        const metaMap = await loadMetadata().catch(() => ({} as Record<string, MarketMeta>));
        try {
          const client = createReadOnlyPmAmmClient({
            rpcUrl: RPC_URL,
            programId: PM_AMM_PROGRAM_ID,
            collateralMint: COLLATERAL_MINT,
          });
          const all = await Promise.race([
            client.fetchAllMarkets(443),
            new Promise<never>((_, reject) => {
              timeout = setTimeout(() => reject(new Error("RPC request timed out")), 25000);
            }),
          ]);
          rows = all
            .filter((m: any) => m.account.collateralMint.toBase58() === COLLATERAL_MINT)
            .slice(0, limit)
            .map((m: any) => {
              const pk = m.publicKey.toBase58();
              const meta = metaMap[pk];
              return {
                publicKey: pk,
                marketId: m.account.marketId.toString(),
                name: decodeMarketName(m.account.name) || meta?.question || meta?.name,
                endTs: m.account.endTs.toString(),
                resolved: m.account.resolved,
                winningSide: m.account.winningSide,
                initialPriceBps: m.account.initialPriceBps,
                source: "onchain" as const,
                meta,
              };
            });
          if (apiError && mounted.current) setError(`Indexed API unavailable; showing on-chain markets. (${apiError})`);
        } catch (chainErr) {
          if (apiError) throw new Error(apiError);
          throw chainErr;
        }
      }
      if (mounted.current) {
        setMarkets(rows.filter((m) => m.publicKey));
        setUpdatedAt(new Date());
      }
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof Error && e.message
            ? `Market data unavailable: ${e.message}`
            : "We couldn’t reach the market network. Check your connection and try again. Existing results may be out of date.",
        );
    } finally {
      clearTimeout(timeout);
      running.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [limit]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [refresh]);
  return { markets, loading, error, refresh, updatedAt };
}
