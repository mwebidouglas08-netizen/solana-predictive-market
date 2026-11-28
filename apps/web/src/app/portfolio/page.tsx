"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import {
  AccountLayout,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { COLLATERAL_MINT } from "@/lib/config";
import { readClient } from "@/lib/pmamm";
import { TxHistoryPanel } from "@/components/tx-history-panel";
import { Icon } from "@/components/icon";
import { decodeMarketName, shortAddress } from "@/lib/market-utils";

type Position = {
  market: string;
  name?: string;
  marketId: string;
  yes: string;
  no: string;
  lp: string;
  resolved: boolean;
};
function tokenUnits(raw: bigint) {
  const value = raw.toString().padStart(7, "0");
  return (
    `${value.slice(0, -6)}.${value.slice(-6)}`.replace(/\.?0+$/, "") || "0"
  );
}
export default function PortfolioPage() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [rows, setRows] = useState<Position[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const version = useRef(0);
  const running = useRef<number | null>(null);
  const owner = wallet.publicKey?.toBase58();
  const scan = useCallback(async () => {
    if (!owner || running.current !== null) return;
    const id = ++version.current;
    running.current = id;
    const deadline = Date.now() + 90000;
    setLoading(true);
    setError("");
    setProgress({ done: 0, total: 0 });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const work = async () => {
        const rc = readClient(connection);
        const markets = (await rc.fetchAllMarkets(443)).filter(m => m.account.collateralMint.toBase58() === COLLATERAL_MINT);
        const publicKey = new PublicKey(owner);
        const out: Position[] = [];
        // Bound concurrency to avoid a burst of per-market RPC requests.
        for (let offset = 0; offset < markets.length; offset += 4) {
          if (id !== version.current || Date.now() > deadline) return;
          const chunk = markets.slice(offset, offset + 4);
          const positions = await Promise.all(
            chunk.map(async (m) => {
              const acct = m.account as any;
              const addresses = [
                getAssociatedTokenAddressSync(acct.yesMint, publicKey),
                getAssociatedTokenAddressSync(acct.noMint, publicKey),
              ];
              const [accounts, lpPosition] = await Promise.all([
                connection.getMultipleAccountsInfo(addresses, "confirmed"),
                rc.fetchLpPosition(m.publicKey, publicKey),
              ]);
              const balances = accounts.map((account) =>
                account ? AccountLayout.decode(account.data).amount : 0n,
              );
              const lp = lpPosition?.shares?.toString?.() ?? "0";
              if (balances[0] === 0n && balances[1] === 0n && lp === "0")
                return null;
              return {
                market: m.publicKey.toBase58(),
                name: decodeMarketName(acct.name),
                marketId: acct.marketId.toString(),
                yes: tokenUnits(balances[0]),
                no: tokenUnits(balances[1]),
                lp,
                resolved: acct.resolved,
              };
            }),
          );
          positions.forEach((p) => {
            if (p) out.push(p);
          });
          if (id === version.current)
            setProgress({
              done: Math.min(offset + 4, markets.length),
              total: markets.length,
            });
        }
        if (id === version.current) setRows(out);
      };
      await Promise.race([
        work(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Scan timed out")), 90000);
        }),
      ]);
    } catch {
      if (id === version.current) {
        version.current++;
        setLoading(false);
        setError(
          "The wallet scan could not complete. Balances are unavailable, not necessarily zero. Check your RPC connection and try again.",
        );
      }
    } finally {
      clearTimeout(timer);
      if (id === version.current) setLoading(false);
      if (running.current === id) running.current = null;
    }
  }, [connection, owner]);
  useEffect(() => {
    version.current++;
    running.current = null;
    setRows([]);
    setError("");
    setLoading(false);
    if (owner) void scan();
    return () => {
      version.current++;
    };
  }, [owner, scan]);
  return (
    <main className="page-container">
      <div className="page-heading">
        <div>
          <div className="eyebrow">YOUR CONVICTION, AT A GLANCE</div>
          <h1>Every position. One perspective.</h1>
          <p>
            On-chain outcome tokens and liquidity positions in your connected
            wallet.
          </p>
        </div>
        <button
          className="button button-outline"
          onClick={() => void scan()}
          disabled={!owner || loading}
        >
          <Icon name="refresh" size={15} className={loading ? "spin" : ""} />
          Rescan wallet
        </button>
      </div>
      {!owner ? (
        <div className="empty-state !py-16 mb-7">
          <span className="empty-icon">
            <Icon name="wallet" size={28} />
          </span>
          <h3>Your wallet is your account.</h3>
          <p>
            Connect a Solana wallet to discover your YES, NO and liquidity
            positions. Your assets stay yours. No sign-up, no custody.
          </p>
          <div className="flex justify-center">
            <WalletMultiButton />
          </div>
          <Link href="/learn" className="quiet-button mt-5">
            New here? Start with the guide <Icon name="arrow" size={13} />
          </Link>
        </div>
      ) : (
        <>
          <div className="portfolio-stats">
            <div className="portfolio-stat">
              <small>Markets with positions</small>
              <strong>{loading || error ? "—" : rows.length}</strong>
              <p>Observed on-chain balances</p>
            </div>
            <div className="portfolio-stat">
              <small>Unresolved positions</small>
              <strong>
                {loading || error
                  ? "—"
                  : rows.filter((r) => !r.resolved).length}
              </strong>
              <p>Resolution remains pending</p>
            </div>
            <div className="portfolio-stat">
              <small>Resolved markets held</small>
              <strong>
                {loading || error ? "—" : rows.filter((r) => r.resolved).length}
              </strong>
              <p>Review eligibility before claiming</p>
            </div>
          </div>
          {loading && (
            <div role="status" className="network-notice">
              <Icon name="refresh" className="spin" />
              <div>
                <strong>Reading your on-chain positions</strong>
                <p>
                  {progress.total
                    ? `${progress.done} of ${progress.total} markets scanned`
                    : "Discovering markets on Solana…"}{" "}
                  · You can leave this page while the network responds.
                </p>
              </div>
            </div>
          )}
          {error && (
            <div role="alert" className="network-notice">
              <Icon name="globe" />
              <div>
                <strong>Scan incomplete</strong>
                <p>{error}</p>
              </div>
              <button
                className="button button-outline"
                onClick={() => void scan()}
                disabled={loading}
              >
                Retry
              </button>
            </div>
          )}
        </>
      )}
      <div className="split-layout">
        <section>
          <div className="section-heading">
            <h2>Your positions</h2>
            {owner && (
              <span className="small-muted font-mono">
                {shortAddress(owner)}
              </span>
            )}
          </div>
          {rows.map((r) => (
            <Link
              key={r.market}
              href={`/market/${r.market}`}
              className="position-card"
            >
              <div className="position-card-top">
                <strong>{r.name || `Market #${r.marketId}`}</strong>
                <Icon name="arrow" size={16} />
              </div>
              <p className="data-note mt-2">
                {shortAddress(r.market)} ·{" "}
                {r.resolved
                  ? "Resolved · review eligible claims"
                  : "Unresolved"}
              </p>
              <div className="balance-strip">
                <div>
                  <small>YES tokens</small>
                  <strong>{r.yes}</strong>
                </div>
                <div>
                  <small>NO tokens</small>
                  <strong>{r.no}</strong>
                </div>
                <div>
                  <small>LP shares (raw)</small>
                  <strong>{r.lp}</strong>
                </div>
              </div>
            </Link>
          ))}
          {!loading && rows.length === 0 && (
            <div className="empty-state">
              <Icon
                name="grid"
                size={25}
                className="mx-auto mb-4 text-slate-500"
              />
              <h3>
                {!owner
                  ? "Your positions belong here."
                  : error
                    ? "Unable to verify positions."
                    : "No positions in discovered markets."}
              </h3>
              <p>
                {!owner
                  ? "Your wallet balances will appear after you connect."
                  : error
                    ? "Retry the scan before drawing conclusions about your balances."
                    : "Explore the markets to find your first position. This scan covers the current program’s binary markets, not every token in your wallet."}
              </p>
              <Link href="/" className="button button-outline">
                Explore markets <Icon name="arrow" size={15} />
              </Link>
            </div>
          )}
        </section>
        <TxHistoryPanel />
      </div>
    </main>
  );
}
