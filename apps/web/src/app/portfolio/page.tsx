"use client";
import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { readClient } from "@/lib/pmamm";
import { TxHistoryPanel } from "@/components/tx-history-panel";

export default function PortfolioPage() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function scan() {
    if (!wallet.publicKey) { setRows([]); return; }
    setLoading(true); setError("");
    try {
      const rc = readClient(connection);
      const markets = await rc.fetchAllMarkets(443);
      const owner = wallet.publicKey!;
      const out: any[] = [];
      for (const m of markets.slice(0, 60)) {
        const acct = m.account as any;
        const yesAta = getAssociatedTokenAddressSync(new PublicKey(acct.yesMint.toBase58()), owner);
        const noAta = getAssociatedTokenAddressSync(new PublicKey(acct.noMint.toBase58()), owner);
        const read = async (ata: PublicKey) => { try { return Number((await connection.getTokenAccountBalance(ata)).value.uiAmount || 0); } catch { return 0; } };
        const yes = await read(yesAta); const no = await read(noAta);
        let lp = "0";
        try { const pos = await rc.fetchLpPosition(m.publicKey, owner); lp = pos?.shares?.toString?.() ?? "0"; } catch {}
        if (yes > 0 || no > 0 || (lp !== "0")) out.push({ market: m.publicKey.toBase58(), marketId: acct.marketId.toString(), yes, no, lp, resolved: acct.resolved, winningSide: acct.winningSide });
      }
      setRows(out);
    } catch (e: any) { setError(e?.message || String(e)); }
    finally { setLoading(false); }
  }

  useEffect(() => { scan(); }, [wallet.publicKey?.toBase58(), connection]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div><h1 className="text-2xl font-semibold">Portfolio</h1><p className="text-slate-400 text-sm">On-chain YES/NO/LP positions from scanned pm-AMM markets.</p></div>
        <div className="flex items-center gap-3"><button onClick={scan} className="rounded border border-slate-700 px-3 py-2 text-sm hover:border-accent">Rescan</button><WalletMultiButton /></div>
      </div>
      <Link href="/" className="text-sm text-slate-400 hover:text-accent">← Markets</Link>
      {!wallet.connected && <div className="mt-6 rounded border border-slate-800 bg-panel p-6">Connect wallet to view on-chain positions.</div>}
      {loading && <div className="mt-6 rounded border border-slate-800 bg-panel p-6">Scanning on-chain positions...</div>}
      {error && <div className="mt-6 rounded border border-red-800 bg-red-950/40 p-6 text-red-200">{error}</div>}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <div className="grid gap-3">
          {rows.map((r) => (
            <Link key={r.market} href={`/market/${r.market}`} className="rounded border border-slate-800 bg-panel p-4 hover:border-accent/50">
              <div className="text-xs text-slate-400">Market {r.marketId} {r.resolved ? `(resolved, winner ${r.winningSide})` : ""}</div>
              <div className="font-mono text-xs break-all text-slate-500">{r.market}</div>
              <div className="mt-2 text-sm">YES: {r.yes} | NO: {r.no} | LP shares: {r.lp}</div>
            </Link>
          ))}
          {wallet.connected && !loading && rows.length === 0 && <div className="rounded border border-slate-800 bg-panel p-6 text-slate-400">No YES/NO/LP positions found in scanned markets.</div>}
        </div>
        <TxHistoryPanel />
      </div>
    </main>
  );
}
