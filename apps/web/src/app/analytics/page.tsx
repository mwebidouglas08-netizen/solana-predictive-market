"use client";
import { useEffect, useState } from "react";
import { fetchAnalytics, type AnalyticsSummary } from "@/lib/analytics";

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="surface" style={{ padding: 20 }}>
      <div className="eyebrow">{label}</div>
      <div style={{ fontSize: 32, fontWeight: 700, marginTop: 8 }}>{value}</div>
      {note && <p style={{ opacity: 0.75, marginTop: 8 }}>{note}</p>}
    </div>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    (async () => {
      try { const d = await fetchAnalytics(); if (active) setData(d); }
      catch (e) { if (active) setError(e instanceof Error ? e.message : "Failed to load analytics"); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);
  return (
    <main className="page-container">
      <div className="eyebrow">VERIFIED TRACTION</div>
      <h1 style={{ fontSize: 40, margin: "8px 0 12px" }}>Analytics</h1>
      <p style={{ opacity: 0.8, maxWidth: 760 }}>Metrics are computed from indexed on-chain transaction records and market rows. Failed transactions are excluded from confirmed volume/fee totals. Values reflect indexed data available to the API, not fabricated numbers.</p>
      {loading && <p className="notice">Loading analytics…</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      {data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16, marginTop: 24 }}>
          <Stat label="Markets" value={String(data.totalMarkets)} note={`${data.activeMarkets} active · ${data.resolvedMarkets} resolved`} />
          <Stat label="Confirmed tx" value={String(data.confirmedTx)} note={`${data.failedTx} failed · ${data.totalTx} indexed`} />
          <Stat label="Unique signers" value={String(data.uniqueSigners)} note="From indexed confirmed tx" />
          <Stat label="Swaps" value={String(data.swaps)} note="Confirmed swap instructions" />
          <Stat label="USDC volume" value={data.usdcVolume.toLocaleString(undefined,{maximumFractionDigits:2})} note="From collateral token deltas" />
          <Stat label="Total fees" value={data.totalFees.toLocaleString(undefined,{maximumFractionDigits:6})} note={`DAO ${data.daoFees.toFixed(6)} · Creator ${data.creatorFees.toFixed(6)}`} />
          <Stat label="Liquidity" value={`${data.liquidityDeposits}/${data.liquidityWithdrawals}`} note="Deposits / withdrawals" />
          <Stat label="Claims/Redeems" value={`${data.claims}/${data.redeems}`} note="Winnings+residuals / redeem pair" />
          <Stat label="Markets created" value={String(data.creates)} note="Indexed createMarket tx" />
        </div>
      )}
    </main>
  );
}
