import { TradePanel } from "@/components/trade-panel";
import { TxHistoryPanel } from "@/components/tx-history-panel";
import Link from "next/link";

export default async function MarketPage({ params }: { params: Promise<{ market: string }> }) {
  const { market } = await params;
  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="text-sm text-slate-400 hover:text-accent">← Back to markets</Link>
        <Link href="/portfolio" className="text-sm text-slate-400 hover:text-accent">Portfolio</Link>
      </div>
      <h1 className="mt-3 mb-2 text-2xl font-semibold">Market</h1>
      <div className="mb-6 font-mono text-sm break-all text-slate-400">{market}</div>
      <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
        <TradePanel marketPda={market} />
        <TxHistoryPanel market={market} />
      </div>
      <div className="mt-6 rounded-xl border border-slate-800 bg-panel p-5 text-sm text-slate-300">
        <p>Trades execute against the real $PREDICT pm-AMM program on Solana devnet. Wallet signature and on-chain confirmation are required. Withdraw uses raw LP share units; claims require resolved/winning or residual conditions on-chain.</p>
      </div>
    </main>
  );
}
