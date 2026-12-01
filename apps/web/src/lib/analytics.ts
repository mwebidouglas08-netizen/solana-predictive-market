import { API_URL } from "./api";

export type AnalyticsSummary = {
  totalMarkets: number; activeMarkets: number; resolvedMarkets: number;
  totalTx: number; confirmedTx: number; failedTx: number;
  uniqueSigners: number; swaps: number; usdcVolume: number;
  daoFees: number; creatorFees: number; totalFees: number;
  liquidityDeposits: number; liquidityWithdrawals: number;
  claims: number; redeems: number; creates: number;
};

export async function fetchAnalytics(): Promise<AnalyticsSummary | null> {
  const [marketsRes, txRes] = await Promise.all([
    fetch(`${API_URL}/markets?limit=200`, { cache: "no-store", signal: AbortSignal.timeout(12000) }),
    fetch(`${API_URL}/analytics`, { cache: "no-store", signal: AbortSignal.timeout(12000) }).catch(() => null),
  ]);
  if (!marketsRes.ok) throw new Error(`Analytics markets failed: ${marketsRes.status}`);
  const marketsJson = await marketsRes.json();
  const markets = marketsJson.markets || [];
  let tx: any[] = [];
  if (txRes?.ok) { const j = await txRes.json(); tx = j.tx || j.events || []; }
  const now = Date.now();
  const totalMarkets = markets.length;
  const resolvedMarkets = markets.filter((m: any) => m.resolved).length;
  const activeMarkets = markets.filter((m: any) => !m.resolved && new Date(m.end_ts).getTime() > now).length;
  const confirmed = tx.filter((t) => t.status !== "failed" && t.action !== "unknown_error");
  const failedTx = tx.filter((t) => t.status === "failed").length;
  const signers = new Set(confirmed.map((t) => t.signer).filter(Boolean));
  const swaps = confirmed.filter((t) => t.action === "swap");
  const num = (v: any) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
  const usdcVolume = swaps.reduce((a, t) => a + num(t.metadata?.collateral_volume_raw) / 1_000_000, 0);
  const daoFees = swaps.reduce((a, t) => a + num(t.metadata?.dao_fee_raw) / 1_000_000, 0);
  const creatorFees = swaps.reduce((a, t) => a + num(t.metadata?.creator_fee_raw) / 1_000_000, 0);
  return {
    totalMarkets, activeMarkets, resolvedMarkets,
    totalTx: tx.length, confirmedTx: confirmed.length, failedTx,
    uniqueSigners: signers.size, swaps: swaps.length, usdcVolume,
    daoFees, creatorFees, totalFees: daoFees + creatorFees,
    liquidityDeposits: confirmed.filter((t) => t.action === "deposit").length,
    liquidityWithdrawals: confirmed.filter((t) => t.action === "withdraw").length,
    claims: confirmed.filter((t) => t.action === "claimWinnings" || t.action === "claimResiduals").length,
    redeems: confirmed.filter((t) => t.action === "redeem").length,
    creates: confirmed.filter((t) => t.action === "createMarket").length,
  };
}
