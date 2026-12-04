"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WalletConnect } from "./wallet-connect";
import { PublicKey } from "@solana/web3.js";
import { BN } from "@anchor-lang/core";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  assertDevnetConnection,
  assertSupportedCollateral,
  computeMarketState,
  fetchWalletBalances,
  parseAmount,
  quoteBuy,
  readClient,
  signerClient,
  toRawUsdc,
} from "@/lib/pmamm";
import { explorerTx } from "@/lib/config";
import { upsertTx, type TxAction } from "@/lib/tx-history";
import { decodeMarketName, shortAddress } from "@/lib/market-utils";
import { Icon } from "./icon";
import { TxHistoryPanel } from "./tx-history-panel";

type Action =
  | "buyYes"
  | "buyNo"
  | "deposit"
  | "withdraw"
  | "redeem"
  | "claimWinnings"
  | "claimResiduals";
const labels: Record<Action, string> = {
  buyYes: "Buy YES",
  buyNo: "Buy NO",
  deposit: "Add liquidity",
  withdraw: "Withdraw liquidity",
  redeem: "Redeem a YES + NO pair",
  claimWinnings: "Claim winnings",
  claimResiduals: "Claim LP residuals",
};
export function TradePanel({
  marketPda,
  initialSide = "yes",
}: {
  marketPda: string;
  initialSide?: "yes" | "no";
}) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [market, setMarket] = useState<any>(null);
  const [action, setAction] = useState<Action>(
    initialSide === "no" ? "buyNo" : "buyYes",
  );
  const [amount, setAmount] = useState("10");
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState("");
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [balances, setBalances] = useState<{
    usdc?: string;
    yes?: string;
    no?: string;
    lp?: string;
  }>({});
  const version = useRef(0);
  const lastRefreshAt = useRef(0);
  const rc = useMemo(() => readClient(connection), [connection]);
  const owner = wallet.publicKey?.toBase58();
  const refresh = useCallback(async (options?: { silent?: boolean }) => {
    const id = ++version.current;
    const silent = options?.silent ?? false;
    lastRefreshAt.current = Date.now();

    if (!silent) {
      setReviewing(false);
      setLoading(true);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const pk = new PublicKey(marketPda);
      const m = await Promise.race([
        rc.fetchMarket(pk),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("Request timed out")),
            15000,
          );
        }),
      ]);
      if (id !== version.current) return;
      if (!m) throw new Error("Market not found");
      assertSupportedCollateral(m);
      setMarket(m);
      setUpdatedAt(new Date());
      setLoadError("");

      if (owner) {
        const ownerKey = new PublicKey(owner);
        const [b, pos] = await Promise.all([
          fetchWalletBalances(connection, ownerKey, m),
          rc.fetchLpPosition(pk, ownerKey),
        ]);

        if (id === version.current) {
          setBalances({
            ...b,
            lp: pos?.shares?.toString?.() ?? "0",
          });
        }
      } else {
        setBalances({});
      }
    } catch (e) {
      if (id === version.current && !silent) {
        setLoadError(
          e instanceof Error && e.message === "Market not found"
            ? "This market does not exist on the selected network."
            : "Market or wallet data could not be refreshed. Check the network and retry before trading.",
        );
      }
    } finally {
      clearTimeout(timer);
      if (id === version.current && !silent) setLoading(false);
    }
  }, [rc, connection, owner, marketPda]);
  useEffect(() => {
    setBalances({});
    setMarket(null);
    setReviewing(false);
    void refresh();

    return () => {
      version.current++;
    };
  }, [refresh]);

  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState !== "visible") return;

      // Avoid duplicate RPC reads when focus and visibility events fire together.
      if (Date.now() - lastRefreshAt.current < 15_000) return;

      void refresh({ silent: true });
    };

    const timer = window.setInterval(refreshIfStale, 30_000);
    window.addEventListener("focus", refreshIfStale);
    document.addEventListener("visibilitychange", refreshIfStale);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshIfStale);
      document.removeEventListener("visibilitychange", refreshIfStale);
    };
  }, [refresh]);
  const q = useMemo(() => {
    if (!market) return null;
    try {
      const s = computeMarketState(market);
      if (!Number.isFinite(s.yesPrice)) return null;
      if (action === "buyYes" || action === "buyNo")
        return {
          ...s,
          ...quoteBuy(
            market,
            action === "buyYes" ? "yes" : "no",
            Number(amount || 0),
          ),
        };
      return { ...s, amountIn: 0, output: 0, minOutput: 0 };
    } catch {
      return null;
    }
  }, [market, action, amount]);
  const isBuy = action === "buyYes" || action === "buyNo";
  const mode = isBuy
    ? "trade"
    : ["deposit", "withdraw"].includes(action)
      ? "liquidity"
      : "settle";
  const needsAmount = !["claimWinnings", "claimResiduals"].includes(action);
  const ended = market && Number(market.endTs.toString()) * 1000 <= Date.now();
  let validation =
    isBuy && market && !q
      ? "Pricing is unavailable. Refresh the market before trading."
      : "";
  try {
    if (needsAmount) {
      if (action === "withdraw") {
        if (
          !/^\d+$/.test(amount.trim()) ||
          new BN(amount.trim()).isZero() ||
          new BN(amount.trim()).bitLength() > 64
        )
          throw new Error("Enter positive raw LP shares within the u64 range.");
      } else toRawUsdc(parseAmount(amount));
    }
    if (market?.resolved && ["buyYes", "buyNo", "deposit"].includes(action))
      validation =
        "This market is resolved. Use the settlement tab for eligible claims.";
    else if (ended && ["buyYes", "buyNo", "deposit"].includes(action))
      validation = "Trading has ended. Resolution may still be pending.";
    else if (isBuy && q && (!Number.isFinite(q.minOutput) || q.minOutput < 1))
      validation =
        "No executable quote for this amount. Try another amount or refresh.";
  } catch (e) {
    validation = e instanceof Error ? e.message : "Enter a valid amount.";
  }
  function changeAction(a: Action) {
    setAction(a);
    setReviewing(false);
    setStatus("");
  }
  async function run() {
    if (
      validation ||
      !market ||
      !wallet.publicKey ||
      !wallet.signTransaction ||
      busy
    )
      return;
    setBusy(true);
    setStatus(
      "Approve the transaction in your wallet. Waiting for on-chain confirmation…",
    );
    setTx("");
    try {
      if (
        ["buyYes", "buyNo", "deposit"].includes(action) &&
        Number(market.endTs.toString()) * 1000 <= Date.now()
      ) {
        throw new Error(
          "Trading has ended. Refresh the market to review settlement options.",
        );
      }
      await assertDevnetConnection(connection);
      assertSupportedCollateral(market);
      const sc = signerClient(connection, wallet as any);
      const pk = new PublicKey(marketPda);
      const amt =
        needsAmount && action !== "withdraw" ? parseAmount(amount) : 0;
      let sig: string;
      if (action === "buyYes" || action === "buyNo") {
        if (!q || q.minOutput < 1)
          throw new Error("No valid quote. Refresh this market.");
        sig = await sc.send.swap(
          pk,
          action === "buyYes" ? "usdcToYes" : "usdcToNo",
          toRawUsdc(amt),
          q.minOutput,
        );
      } else if (action === "deposit")
        sig = await sc.send.depositLiquidity(pk, amt);
      else if (action === "withdraw")
        sig = await sc.send.withdrawLiquidity(pk, new BN(amount.trim()));
      else if (action === "redeem")
        sig = await sc.send.redeemPair(pk, toRawUsdc(amt));
      else if (action === "claimWinnings")
        sig = await sc.send.claimWinnings(pk);
      else sig = await sc.send.claimLpResiduals(pk);
      setTx(sig);
      setStatus("Transaction confirmed on Solana.");
      setReviewing(false);
      upsertTx({
        signature: sig,
        action: action as TxAction,
        market: marketPda,
        amount: needsAmount ? amount : undefined,
        side:
          action === "buyYes" ? "YES" : action === "buyNo" ? "NO" : undefined,
        status: "confirmed",
        timestamp: Date.now(),
      });
      await refresh();
    } catch (e) {
      setStatus(
        e instanceof Error
          ? e.message
          : "Transaction did not complete. Check your wallet and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(marketPda);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  const title =
    decodeMarketName(market?.name) ||
    (market
      ? `Prediction market #${market.marketId.toString()}`
      : "Market terminal");
  return (
    <>
      <div className="market-detail-header">
        <Link href="/" className="back-link">
          <Icon name="arrow" size={14} />
          Back to all markets
        </Link>
        <div className="eyebrow">BINARY PREDICTION · SOLANA DEVNET</div>
        <h1>{title}</h1>
        <button
          className="address-button"
          onClick={() => void copy()}
          aria-label="Copy market address"
        >
          {shortAddress(marketPda)}
          <Icon name={copied ? "check" : "copy"} size={12} />
          {copied ? "Copied" : "Copy address"}
        </button>
      </div>
      {loadError && (
        <div className="network-notice" role="alert">
          <Icon name="globe" />
          <div>
            <strong>Data needs your attention</strong>
            <p>{loadError}</p>
          </div>
          <button
            className="button button-outline"
            disabled={loading || busy}
            onClick={() => void refresh()}
          >
            Retry
          </button>
        </div>
      )}
      <div className="market-detail-grid">
        <section>
          <div className="surface mb-6">
            <div className="panel-heading">
              <div>
                <h2>Market overview</h2>
                <p>Indicative probability from on-chain AMM reserves</p>
              </div>
              <button
                className="quiet-button"
                onClick={() => {
                  setReviewing(false);
                  void refresh();
                }}
                disabled={loading || busy}
              >
                <Icon
                  name="refresh"
                  size={14}
                  className={loading ? "spin" : ""}
                />
                Refresh
              </button>
            </div>
            <div className="quote-overview">
              <div className="quote-tile">
                <small>YES probability</small>
                <strong>{q ? `${(q.yesPrice * 100).toFixed(1)}%` : "—"}</strong>
                <small>The outcome happens</small>
              </div>
              <div className="quote-tile no">
                <small>NO probability</small>
                <strong>{q ? `${(q.noPrice * 100).toFixed(1)}%` : "—"}</strong>
                <small>The outcome doesn’t happen</small>
              </div>
            </div>
            <div className="probability-large">
              <span style={{ width: q ? `${q.yesPrice * 100}%` : "0%" }} />
            </div>
            <p className="data-note">
              A snapshot, not a price-history chart.{" "}
              {updatedAt
                ? `Read at ${updatedAt.toLocaleTimeString()}. Refresh before placing a trade.`
                : "Waiting for on-chain data."}
            </p>
            <div className="summary-divider" />
            <dl className="summary-list">
              <div>
                <dt>Market status</dt>
                <dd>
                  {market
                    ? market.resolved
                      ? `Resolved · winning side ${market.winningSide}`
                      : ended
                        ? "Ended · awaiting resolution"
                        : "Open for trading"
                    : "Loading…"}
                </dd>
              </div>
              <div>
                <dt>Trading ends</dt>
                <dd>
                  {market
                    ? new Date(
                        Number(market.endTs.toString()) * 1000,
                      ).toLocaleString()
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Market authority</dt>
                <dd
                  className="font-mono text-[10px]"
                  title={market?.authority?.toBase58()}
                >
                  {market ? shortAddress(market.authority.toBase58()) : "—"}
                </dd>
              </div>
              <div>
                <dt>Settlement collateral</dt>
                <dd>Devnet mock USDC</dd>
              </div>
            </dl>
            <div className="summary-divider" />
            <div className="info-box amber">
              <Icon name="shield" size={17} />
              <span>
                Resolution depends on the market authority and external program.
                Read the question carefully. Ending does not automatically
                resolve a market. Test collateral only.
              </span>
            </div>
          </div>
          <TxHistoryPanel market={marketPda} />
        </section>
        <aside className="surface">
          <div className="panel-heading">
            <h2>Your next move.</h2>
            <Icon name="activity" size={18} />
          </div>
          <fieldset disabled={busy} className="m-0 min-w-0 border-0 p-0">
            <div
              className="tab-buttons"
              role="group"
              aria-label="Transaction type"
            >
              {["trade", "liquidity", "settle"].map((m) => (
                <button
                  key={m}
                  className={mode === m ? "selected" : ""}
                  aria-pressed={mode === m}
                  onClick={() =>
                    changeAction(
                      m === "trade"
                        ? "buyYes"
                        : m === "liquidity"
                          ? "deposit"
                          : "redeem",
                    )
                  }
                >
                  {m === "trade"
                    ? "Trade"
                    : m === "liquidity"
                      ? "Liquidity"
                      : "Settle"}
                </button>
              ))}
            </div>
            {mode === "trade" ? (
              <div className="side-buttons">
                <button
                  className={action === "buyYes" ? "selected" : ""}
                  aria-pressed={action === "buyYes"}
                  onClick={() => changeAction("buyYes")}
                >
                  Buy YES <b>{q ? `${(q.yesPrice * 100).toFixed(1)}¢` : "—"}</b>
                </button>
                <button
                  className={`no ${action === "buyNo" ? "selected" : ""}`}
                  aria-pressed={action === "buyNo"}
                  onClick={() => changeAction("buyNo")}
                >
                  Buy NO <b>{q ? `${(q.noPrice * 100).toFixed(1)}¢` : "—"}</b>
                </button>
              </div>
            ) : (
              <label className="form-field mb-5">
                Action
                <select
                  className="form-input"
                  value={action}
                  onChange={(e) => changeAction(e.target.value as Action)}
                >
                  {(mode === "liquidity"
                    ? ["deposit", "withdraw"]
                    : ["redeem", "claimWinnings", "claimResiduals"]
                  ).map((a) => (
                    <option key={a} value={a}>
                      {labels[a as Action]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {needsAmount && (
              <div className="amount-input-box">
                <div className="amount-input-top">
                  <label htmlFor="trade-amount">
                    {action === "withdraw"
                      ? "Raw LP shares"
                      : action === "redeem"
                        ? "Pairs to redeem"
                        : "You pay"}
                  </label>
                  <span>
                    Balance:{" "}
                    {action === "withdraw"
                      ? (balances.lp ?? "—")
                      : action === "redeem"
                        ? "see below"
                        : (balances.usdc ?? "—")}
                  </span>
                </div>
                <div className="amount-input-main">
                  <input
                    id="trade-amount"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setReviewing(false);
                    }}
                    placeholder="0.00"
                    inputMode={action === "withdraw" ? "numeric" : "decimal"}
                    autoComplete="off"
                  />
                  <span className="token-label">
                    <span>◉</span>
                    {action === "withdraw"
                      ? "LP"
                      : action === "redeem"
                        ? "PAIRS"
                        : "USDC"}
                  </span>
                </div>
                {action !== "withdraw" && (
                  <div className="amount-shortcuts">
                    {[1, 5, 10, 25].map((n) => (
                      <button
                        key={n}
                        onClick={() => {
                          setAmount(String(n));
                          setReviewing(false);
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="summary-divider" />
            <dl className="summary-list">
              {isBuy && (
                <>
                  <div>
                    <dt>Estimated tokens received</dt>
                    <dd>
                      {q ? (q.output / 1e6).toFixed(6) : "—"}{" "}
                      {action === "buyYes" ? "YES" : "NO"}
                    </dd>
                  </div>
                  <div>
                    <dt>Minimum received</dt>
                    <dd>{q ? (q.minOutput / 1e6).toFixed(6) : "—"}</dd>
                  </div>
                  <div>
                    <dt>Slippage tolerance</dt>
                    <dd>1%</dd>
                  </div>
                  <div>
                    <dt>USDC-leg swap fee</dt>
                    <dd>2% · included in quote</dd>
                  </div>
                </>
              )}
              <div>
                <dt>Network fee</dt>
                <dd>Estimated by your wallet</dd>
              </div>
            </dl>
            {validation && (
              <p className="notice" role="status">
                {validation}
              </p>
            )}
            {action === "withdraw" && (
              <p className="data-note mt-4">
                Enter raw integer LP share units, not a USDC amount. The program
                determines the assets returned.
              </p>
            )}
            {mode === "settle" && (
              <p className="data-note mt-4">
                Pair redemption burns matching YES + NO tokens. Claims depend on
                resolution, winning side and program eligibility.
              </p>
            )}
            {reviewing && (
              <div className="info-box amber mt-4">
                <Icon name="shield" size={16} />
                <span>
                  Review: {labels[action]}
                  {needsAmount
                    ? ` · ${amount} ${action === "withdraw" ? "raw LP shares" : action === "redeem" ? "pairs" : "USDC"}`
                    : ""}
                  . This submits an on-chain transaction. Verify all details in
                  your wallet before approving.
                </span>
              </div>
            )}
            <div className="mt-5">
              {!wallet.connected ? (
                <div className="flex justify-center">
                  <WalletConnect />
                </div>
              ) : (
                <button
                  className="button button-primary w-full"
                  disabled={
                    busy || loading || !market || !!loadError || !!validation
                  }
                  onClick={() => (reviewing ? void run() : setReviewing(true))}
                >
                  {busy ? (
                    <>
                      <Icon name="refresh" size={15} className="spin" />
                      Awaiting confirmation…
                    </>
                  ) : reviewing ? (
                    <>
                      Confirm in wallet <Icon name="arrow" size={16} />
                    </>
                  ) : (
                    <>
                      Review {labels[action].toLowerCase()}{" "}
                      <Icon name="arrow" size={16} />
                    </>
                  )}
                </button>
              )}
            </div>
            {reviewing && !busy && (
              <button
                className="quiet-button mx-auto mt-2 flex"
                onClick={() => setReviewing(false)}
              >
                Back to editing
              </button>
            )}
          </fieldset>
          <div className="trade-bottom">
            <Icon name="shield" size={12} />
            Non-custodial. Wallet signature required.
          </div>
          {status && (
            <div
              role="status"
              aria-live="polite"
              className={`status-message ${tx ? "success" : busy ? "" : "error"}`}
            >
              {status}
            </div>
          )}
          {tx && (
            <a
              className="quiet-button mt-3"
              href={explorerTx(tx)}
              target="_blank"
              rel="noreferrer"
            >
              Verify transaction <Icon name="external" size={12} />
            </a>
          )}
          <div className="summary-divider" />
          <span className="small-muted">Your market balances</span>
          <div className="balance-strip" aria-label="Market token balances">
            <div>
              <small>YES</small>
              <strong>{balances.yes ?? "—"}</strong>
            </div>
            <div>
              <small>NO</small>
              <strong>{balances.no ?? "—"}</strong>
            </div>
            <div>
              <small>LP (raw)</small>
              <strong>{balances.lp ?? "—"}</strong>
            </div>
          </div>
          <p className="data-note" aria-live="polite">
            {owner
              ? `Read from the connected wallet${updatedAt ? `. Updated ${updatedAt.toLocaleTimeString()}.` : "."}`
              : "Connect a wallet to see your positions."}
          </p>
        </aside>
      </div>
    </>
  );
}
