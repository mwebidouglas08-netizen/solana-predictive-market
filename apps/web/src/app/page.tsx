"use client";
import Link from "next/link";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useMarkets } from "@/lib/use-markets";
import { CreateMarketPanel } from "@/components/create-market-panel";
import { TxHistoryPanel } from "@/components/tx-history-panel";

export default function Home() {
  const { markets, loading, error, refresh } = useMarkets(24);
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-accent">Prediction Perps / Devnet</p>
          <h1 className="text-3xl font-semibold">On-chain Prediction Markets</h1>
          <p className="text-slate-400">Core execution powered by the real $PREDICT pm-AMM on Solana devnet.</p>
        </div>
        <div className="flex items-center gap-3"><Link href="/portfolio" className="text-sm text-slate-300 hover:text-accent">Portfolio</Link><WalletMultiButton /></div>
      </header>

      <div className="mb-8 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <CreateMarketPanel onCreated={() => refresh()} />
        <TxHistoryPanel />
      </div>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">Markets</h2>
        <button onClick={() => refresh()} className="rounded border border-slate-700 px-3 py-1.5 text-sm hover:border-accent">Refresh</button>
      </div>
      {loading && <div className="rounded-lg border border-slate-800 bg-panel p-6">Loading on-chain markets...</div>}
      {error && <div className="rounded-lg border border-red-800 bg-red-950/40 p-6 text-red-200">Error: {error}</div>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {markets.map((m) => (
          <Link key={m.publicKey} href={`/market/${m.publicKey}`} className="rounded-xl border border-slate-800 bg-panel p-5 hover:border-accent/60">
            <div className="mb-2 text-xs text-slate-400">Market ID {m.marketId}</div>
            <div className="font-mono text-sm break-all text-slate-200">{m.publicKey}</div>
            <div className="mt-4 flex items-center justify-between text-sm">
              <span className={m.resolved ? "text-amber-300" : "text-emerald-300"}>{m.resolved ? "Resolved" : "Active"}</span>
              <span className="text-slate-400">Seed {m.initialPriceBps / 100}% YES</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
