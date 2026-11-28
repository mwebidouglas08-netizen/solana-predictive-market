"use client";
import { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { signerClient, toRawUsdc } from "@/lib/pmamm";
import { COLLATERAL_MINT, explorerTx } from "@/lib/config";
import { upsertTx } from "@/lib/tx-history";

export function CreateMarketPanel({ onCreated }: { onCreated?: (marketPda: string) => void }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [name, setName] = useState("");
  const [durationHours, setDurationHours] = useState("24");
  const [initialYesPct, setInitialYesPct] = useState("50");
  const [depositUsdc, setDepositUsdc] = useState("1");
  const [status, setStatus] = useState("");
  const [tx, setTx] = useState("");
  const [marketPda, setMarketPda] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    try {
      if (!wallet.publicKey || !wallet.signTransaction) throw new Error("Connect wallet to create market");
      const trimmed = name.trim();
      if (trimmed.length < 1 || new TextEncoder().encode(trimmed).length > 64) throw new Error("Market name must be 1-64 UTF-8 bytes");
      const hours = Number(durationHours);
      if (!Number.isFinite(hours) || hours < 1) throw new Error("Duration must be >= 1 hour");
      const pct = Number(initialYesPct);
      if (!Number.isFinite(pct) || pct < 1 || pct > 99) throw new Error("Initial YES % must be 1-99");
      const dep = Number(depositUsdc);
      if (!Number.isFinite(dep) || dep < 0) throw new Error("Deposit must be >= 0");

      if (dep > 0) toRawUsdc(dep);
      if (!Number.isSafeInteger(Math.floor(hours * 3600))) throw new Error("Duration is too large");

      setBusy(true);
      setStatus("Submitting createMarket transaction...");
      setTx(""); setMarketPda("");
      const sc = signerClient(connection, wallet as any);
      const result = await sc.send.createMarket({
        name: trimmed,
        durationSecs: Math.floor(hours * 3600),
        initialPriceBps: Math.round(pct * 100),
        depositUsdc: dep > 0 ? dep : undefined,
        collateralMint: new PublicKey(COLLATERAL_MINT),
      });
      setTx(result.signature);
      setMarketPda(result.marketPda);
      setStatus("Market created on-chain");
      upsertTx({ signature: result.signature, action: "createMarket", market: result.marketPda, amount: dep > 0 ? String(dep) : undefined, status: "confirmed", timestamp: Date.now() });
      onCreated?.(result.marketPda);
    } catch (e: any) {
      setStatus(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-panel p-5">
      <h2 className="mb-3 text-lg font-semibold">Create pm-AMM Market</h2>
      <p className="mb-4 text-sm text-slate-400">Creates a real $PREDICT market on devnet with wallet signature. Uses official SDK createMarket flow.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">Market name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} className="rounded bg-slate-900 p-2" placeholder="Will BTC be above $100k?" />
        </label>
        <label className="grid gap-1 text-sm">Duration (hours)
          <input value={durationHours} onChange={(e) => setDurationHours(e.target.value)} className="rounded bg-slate-900 p-2" inputMode="decimal" />
        </label>
        <label className="grid gap-1 text-sm">Initial YES %
          <input value={initialYesPct} onChange={(e) => setInitialYesPct(e.target.value)} className="rounded bg-slate-900 p-2" inputMode="decimal" />
        </label>
        <label className="grid gap-1 text-sm">Initial liquidity (USDC, optional)
          <input value={depositUsdc} onChange={(e) => setDepositUsdc(e.target.value)} className="rounded bg-slate-900 p-2" inputMode="decimal" />
        </label>
      </div>
      <button onClick={run} disabled={!wallet.connected || busy} className="mt-4 rounded bg-accent px-4 py-2 font-medium text-slate-950 disabled:opacity-50">{busy ? "Creating..." : "Create market on-chain"}</button>
      {status && <div className="mt-3 text-sm text-slate-300 break-all">{status}</div>}
      {marketPda && <div className="mt-2 text-sm text-slate-300 break-all">Market PDA: <a className="underline" href={`/market/${marketPda}`}>{marketPda}</a></div>}
      {tx && <a className="mt-2 inline-block text-sm underline" href={explorerTx(tx)} target="_blank" rel="noreferrer">View tx on Explorer</a>}
    </div>
  );
}
