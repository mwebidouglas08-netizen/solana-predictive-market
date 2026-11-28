"use client";
import { useCallback, useEffect, useState } from "react";
import { createReadOnlyPmAmmClient } from "@prediction-perps/pm-amm-sdk";
import { COLLATERAL_MINT, PM_AMM_PROGRAM_ID, RPC_URL } from "@/lib/config";
import { API_URL } from "@/lib/api";

export interface MarketRow {
  publicKey: string;
  marketId: string;
  endTs: string;
  resolved: boolean;
  winningSide: number;
  initialPriceBps: number;
  source?: "api" | "onchain";
}

export function useMarkets(limit = 30) {
  const [markets, setMarkets] = useState<MarketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      if (API_URL) {
        try {
          const res = await fetch(`${API_URL}/markets?limit=${limit}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
          if (res.ok) {
            const json = await res.json();
            const rows = (json.markets || []).map((m: any) => ({
              publicKey: m.market_pda,
              marketId: String(m.market_id),
              endTs: String(Math.floor(new Date(m.end_ts).getTime() / 1000)),
              resolved: !!m.resolved,
              winningSide: Number(m.winning_side || 0),
              initialPriceBps: Number(m.initial_price_bps || 5000),
              source: "api" as const,
            }));
            // An empty read model may mean the indexer has not caught up yet.
            if (rows.length > 0) { setMarkets(rows); return; }
          }
        } catch {}
      }
      const client = createReadOnlyPmAmmClient({ rpcUrl: RPC_URL, programId: PM_AMM_PROGRAM_ID, collateralMint: COLLATERAL_MINT });
      const all = await client.fetchAllMarkets(443);
      const rows = all.slice(0, limit).map((m: any) => ({
        publicKey: m.publicKey.toBase58(),
        marketId: m.account.marketId.toString(),
        endTs: m.account.endTs.toString(),
        resolved: m.account.resolved,
        winningSide: m.account.winningSide,
        initialPriceBps: m.account.initialPriceBps,
        source: "onchain" as const,
      }));
      setMarkets(rows);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => { refresh(); }, [refresh]);

  return { markets, loading, error, refresh };
}
