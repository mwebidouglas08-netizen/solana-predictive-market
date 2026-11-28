"use client";
import { useEffect, useState } from "react";
import { explorerTx } from "@/lib/config";
import { loadTxHistory, type TxRecord } from "@/lib/tx-history";
import { fetchApiMarketTx } from "@/lib/api";

export function TxHistoryPanel({ market }: { market?: string }) {
  const [rows, setRows] = useState<TxRecord[]>([]);
  const [source, setSource] = useState<"local" | "api">("local");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (market) {
        try {
          const api = await fetchApiMarketTx(market, 30);
          if (active && api?.tx?.length) {
            setSource("api");
            setRows(api.tx.map((t: any) => ({
              signature: t.signature,
              action: t.action || "pmamm_tx",
              market: t.market_pda,
              status: t.action === "unknown_error" || t.raw?.err ? "failed" : "confirmed",
              timestamp: t.block_time ? new Date(t.block_time).getTime() : Date.now(),
            })));
            return;
          }
        } catch {}
      }
      const all = loadTxHistory();
      if (active) {
        setSource("local");
        setRows(market ? all.filter((r) => r.market === market) : all);
      }
    };
    load();
    const id = setInterval(load, 4000);
    return () => { active = false; clearInterval(id); };
  }, [market]);

  return (
    <div className="rounded-xl border border-slate-800 bg-panel p-5">
      <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Recent Transactions</h2><span className="text-xs text-slate-500">source: {source}</span></div>
      {rows.length === 0 ? <div className="text-sm text-slate-400">No transaction history yet.</div> : (
        <div className="space-y-2">
          {rows.slice(0, 20).map((r) => (
            <div key={`${r.signature}-${r.timestamp}`} className="rounded border border-slate-800 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">{r.action}{r.side ? ` (${r.side})` : ""} <span className={r.status === "confirmed" ? "text-emerald-300" : r.status === "failed" ? "text-red-300" : "text-amber-300"}>{r.status}</span></div>
                <div className="text-xs text-slate-400">{new Date(r.timestamp).toLocaleString()}</div>
              </div>
              {r.amount && <div className="text-xs text-slate-400">Amount: {r.amount}</div>}
              {r.market && <div className="font-mono text-xs break-all text-slate-500">{r.market}</div>}
              <a href={explorerTx(r.signature)} target="_blank" rel="noreferrer" className="text-xs underline break-all">{r.signature}</a>
              {r.error && <div className="text-xs text-red-300 break-all">{r.error}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
