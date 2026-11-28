"use client";
import { useEffect, useMemo, useState } from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { BN } from "@anchor-lang/core";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { computeMarketState, fetchWalletBalances, parseAmount, quoteBuy, readClient, signerClient, toRawUsdc } from "@/lib/pmamm";
import { explorerTx } from "@/lib/config";
import { upsertTx, type TxAction } from "@/lib/tx-history";

type Action = "buyYes" | "buyNo" | "deposit" | "withdraw" | "redeem" | "claimWinnings" | "claimResiduals";

function actionLabel(a: Action) {
  return {
    buyYes: "Buy YES (USDC)",
    buyNo: "Buy NO (USDC)",
    deposit: "Deposit Liquidity (USDC)",
    withdraw: "Withdraw Liquidity (LP shares, raw)",
    redeem: "Redeem Pair (YES+NO -> USDC)",
    claimWinnings: "Claim Winnings",
    claimResiduals: "Claim LP Residuals",
  }[a];
}

export function TradePanel({ marketPda }: { marketPda: string }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [market, setMarket] = useState<any>(null);
  const [action, setAction] = useState<Action>("buyYes");
  const [amount, setAmount] = useState("1");
  const [status, setStatus] = useState("");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [balances, setBalances] = useState<{ usdc?: string; yes?: string; no?: string; lp?: string }>({});

  const rc = useMemo(() => readClient(connection), [connection]);

  async function refresh() {
    const pk = new PublicKey(marketPda);
    const m = await rc.fetchMarket(pk);
    setMarket(m);
    setBalances({});
    if (wallet.publicKey && m) {
      const b = await fetchWalletBalances(connection, wallet.publicKey, m);
      let lp = "0";
      try {
        const lpPos = await rc.fetchLpPosition(pk, wallet.publicKey);
        lp = lpPos?.shares?.toString?.() ?? "0";
      } catch {}
      setBalances({ ...b, lp });
    }
  }

  useEffect(() => { refresh().catch((e) => setStatus(e?.message || String(e))); }, [marketPda, wallet.publicKey?.toBase58()]);

  const q = useMemo(() => {
    if (!market) return null;
    const s = computeMarketState(market);
    if (action === "buyYes" || action === "buyNo") return { ...s, ...quoteBuy(market, action === "buyYes" ? "yes" : "no", Number(amount || 0)) };
    return { ...s, amountIn: 0, output: 0, minOutput: 0 };
  }, [market, action, amount]);

  async function run() {
    let submitted = "";
    try {
      if (!wallet.publicKey || !wallet.signTransaction) throw new Error("Connect wallet");
      if (!market) throw new Error("Market not loaded");
      setBusy(true); setStatus("Submitting on-chain transaction..."); setTx("");
      const sc = signerClient(connection, wallet as any);
      const pk = new PublicKey(marketPda);
      let sig = "";
      let txAction: TxAction = action as TxAction;
      const amt = ["claimWinnings", "claimResiduals"].includes(action) ? 0 : parseAmount(amount);

      if (action === "buyYes") sig = await sc.send.swap(pk, "usdcToYes", toRawUsdc(amt), Math.max(0, q?.minOutput || 0));
      else if (action === "buyNo") sig = await sc.send.swap(pk, "usdcToNo", toRawUsdc(amt), Math.max(0, q?.minOutput || 0));
      else if (action === "deposit") { toRawUsdc(amt); sig = await sc.send.depositLiquidity(pk, amt); }
      else if (action === "withdraw") {
        const shares = amount.trim();
        if (!/^\d+$/.test(shares)) throw new Error("Withdraw amount must be raw integer LP shares");
        sig = await sc.send.withdrawLiquidity(pk, new BN(shares));
      }
      else if (action === "redeem") sig = await sc.send.redeemPair(pk, toRawUsdc(amt));
      else if (action === "claimWinnings") sig = await sc.send.claimWinnings(pk);
      else if (action === "claimResiduals") sig = await sc.send.claimLpResiduals(pk);

      submitted = sig;
      setTx(sig);
      setStatus("Confirmed on-chain");
      upsertTx({ signature: sig, action: txAction, market: marketPda, amount: amt ? String(amt) : undefined, side: action.includes("Yes") ? "YES" : action.includes("No") ? "NO" : undefined, status: "confirmed", timestamp: Date.now() });
      await refresh().catch(() => setStatus("Confirmed on-chain; balance refresh failed. Refresh to retry."));
    } catch (e: any) {
      const msg = e?.message || String(e);
      setStatus(msg);
      if (submitted) upsertTx({ signature: submitted, action: action as TxAction, market: marketPda, amount, status: "failed", timestamp: Date.now(), error: msg });
    } finally { setBusy(false); }
  }

  const needsAmount = !["claimWinnings", "claimResiduals"].includes(action);

  return (
    <div className="rounded-xl border border-slate-800 bg-panel p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Trade / Liquidity / Redeem</h2><WalletMultiButton /></div>
      <div className="mb-4 grid gap-2 text-sm text-slate-300 md:grid-cols-4">
        <div>YES: {q ? `${(q.yesPrice * 100).toFixed(2)}%` : "..."}</div>
        <div>NO: {q ? `${(q.noPrice * 100).toFixed(2)}%` : "..."}</div>
        <div>Resolved: {market?.resolved ? `Yes (${market.winningSide})` : "No"}</div>
        <div className="text-slate-400">LP shares: {balances.lp ?? "-"}</div>
      </div>
      <div className="mb-4 grid gap-2 text-xs text-slate-400 md:grid-cols-3">
        <div>USDC: {balances.usdc ?? "-"}</div><div>YES: {balances.yes ?? "-"}</div><div>NO: {balances.no ?? "-"}</div>
      </div>
      <div className="grid gap-3">
        <select value={action} onChange={(e) => setAction(e.target.value as Action)} className="rounded bg-slate-900 p-2">
          {(Object.keys({ buyYes: 1, buyNo: 1, deposit: 1, withdraw: 1, redeem: 1, claimWinnings: 1, claimResiduals: 1 }) as Action[]).map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
        </select>
        {needsAmount && <input value={amount} onChange={(e) => setAmount(e.target.value)} className="rounded bg-slate-900 p-2" placeholder={action === "withdraw" ? "LP shares (raw integer)" : "Amount"} inputMode="decimal" />}
        {(action === "buyYes" || action === "buyNo") && <div className="text-sm text-slate-400">Est. output: {q ? (q.output / 1_000_000).toFixed(6) : "-"} (min {q ? (q.minOutput / 1_000_000).toFixed(6) : "-"}) • 2% fee on USDC leg</div>}
        {action === "withdraw" && <div className="text-xs text-slate-500">Withdraw expects raw LP share units (BN). Use LP shares shown above.</div>}
        <button onClick={run} disabled={!wallet.connected || busy} className="rounded bg-accent px-4 py-2 font-medium text-slate-950 disabled:opacity-50">{busy ? "Executing..." : "Execute on-chain"}</button>
        {status && <div className={`text-sm break-all ${status.toLowerCase().includes("error") || status.toLowerCase().includes("fail") ? "text-red-300" : "text-slate-300"}`}>{status}</div>}
        {tx && <a className="text-sm underline" href={explorerTx(tx)} target="_blank" rel="noreferrer">View tx on Explorer</a>}
      </div>
      <p className="mt-4 text-xs text-slate-500">Real $PREDICT pm-AMM devnet transactions. Wallet signature required. No simulated fills.</p>
    </div>
  );
}
