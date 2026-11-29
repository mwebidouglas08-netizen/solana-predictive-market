"use client";
import { WalletConnect } from "./wallet-connect";
import { Icon } from "./icon";
import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { assertDevnetConnection, explainSendError, signerClient, toRawUsdc } from "@/lib/pmamm";
import { COLLATERAL_MINT, explorerTx } from "@/lib/config";
import { checkMarketFunding, formatMockUsdc, marketCreationError } from "@/lib/market-funding";
import { upsertTx } from "@/lib/tx-history";

export function CreateMarketPanel({
  onCreated,
}: {
  onCreated?: (marketPda: string) => void;
}) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [name, setName] = useState("");
  const [durationHours, setDurationHours] = useState("24");
  const [initialYesPct, setInitialYesPct] = useState("50");
  const [depositUsdc, setDepositUsdc] = useState("0");
  const [status, setStatus] = useState("");
  const [tx, setTx] = useState("");
  const [marketPda, setMarketPda] = useState("");
  const [busy, setBusy] = useState(false);
  const [balanceLabel, setBalanceLabel] = useState("Connect your wallet to check its mock-USDC balance.");
  useEffect(() => {
    let active = true;
    setBalanceLabel(wallet.publicKey ? "Checking mock-USDC balance…" : "Connect your wallet to check its mock-USDC balance.");
    if (wallet.publicKey) checkMarketFunding(connection, wallet.publicKey, new PublicKey(COLLATERAL_MINT), 0n)
      .then(({ availableRaw }) => { if (active) setBalanceLabel(`Available: ${formatMockUsdc(availableRaw)} devnet mock USDC`); })
      .catch(() => { if (active) setBalanceLabel("Balance unavailable. A deposit requires a fresh successful RPC balance check."); });
    return () => { active = false; };
  }, [connection, wallet.publicKey]);

  async function run() {
    try {
      if (!wallet.publicKey || !wallet.signTransaction)
        throw new Error("Connect wallet to create market");
      const trimmed = name.trim();
      if (trimmed.length < 1 || new TextEncoder().encode(trimmed).length > 64)
        throw new Error("Market name must be 1-64 UTF-8 bytes");
      const hours = Number(durationHours);
      if (!Number.isFinite(hours) || hours < 1)
        throw new Error("Duration must be >= 1 hour");
      const pct = Number(initialYesPct);
      if (!Number.isFinite(pct) || pct < 1 || pct > 99)
        throw new Error("Initial YES % must be 1-99");
      const dep = Number(depositUsdc);
      if (!depositUsdc.trim() || !Number.isFinite(dep) || dep < 0)
        throw new Error("Deposit must be >= 0");

      if (dep > 0) toRawUsdc(dep);
      if (!Number.isSafeInteger(Math.floor(hours * 3600)))
        throw new Error("Duration is too large");

      setBusy(true);
      setStatus("Checking devnet and funding before requesting wallet approval…");
      setTx("");
      setMarketPda("");
      await assertDevnetConnection(connection);
      // Recheck immediately before signing; never trust a stale displayed balance.
      if (dep > 0) {
        const funding = await checkMarketFunding(connection, wallet.publicKey, new PublicKey(COLLATERAL_MINT), BigInt(toRawUsdc(dep)));
        setBalanceLabel(`Available: ${formatMockUsdc(funding.availableRaw)} devnet mock USDC`);
      }
      setStatus("Requesting wallet approval and on-chain confirmation…");
      const sc = signerClient(connection, wallet as any);
      // Preflight USDC balance when depositing liquidity.
      if (dep > 0) {
        const { getAssociatedTokenAddressSync } = await import("@solana/spl-token");
        const ata = getAssociatedTokenAddressSync(new PublicKey(COLLATERAL_MINT), wallet.publicKey);
        let bal = 0;
        try { bal = Number((await connection.getTokenAccountBalance(ata)).value.amount); } catch { bal = 0; }
        const needed = Math.round(dep * 1_000_000);
        if (bal < needed) {
          throw new Error(`Insufficient USDC balance. Needed ${dep} USDC, wallet has ${(bal / 1_000_000).toFixed(6)} USDC. Reduce initial liquidity or fund devnet USDC.`);
        }
      }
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
      upsertTx({
        signature: result.signature,
        action: "createMarket",
        market: result.marketPda,
        amount: dep > 0 ? String(dep) : undefined,
        status: "confirmed",
        timestamp: Date.now(),
      });
      onCreated?.(result.marketPda);
    } catch (e: any) {
      setStatus(await marketCreationError(e, connection));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="surface"
      onSubmit={(e) => {
        e.preventDefault();
        void run();
      }}
    >
      <div className="panel-heading">
        <div>
          <h2>Make room for a new possibility.</h2>
          <p>Create a binary prediction market on Solana devnet.</p>
        </div>
        <Icon name="plus" />
      </div>
      <fieldset disabled={busy} className="m-0 min-w-0 border-0 p-0">
        <div className="form-section">
          <h3 className="form-section-title">
            <span>01</span>Define your market
          </h3>
          <label className="form-field">
            Market question
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={64}
              className="form-input"
              placeholder="Will SOL reach $250 by the end of the month?"
            />
            <small>
              Be specific. Use a verifiable question with a clear yes or no
              outcome. Maximum 64 UTF-8 bytes.
            </small>
          </label>
        </div>
        <div className="form-section">
          <h3 className="form-section-title">
            <span>02</span>Set the parameters
          </h3>
          <div className="form-grid">
            <label className="form-field">
              Trading duration
              <div className="field-suffix">
                <input
                  required
                  value={durationHours}
                  onChange={(e) => setDurationHours(e.target.value)}
                  className="form-input"
                  inputMode="decimal"
                />
                <span>hours</span>
              </div>
              <small>Trading ends after this duration. Minimum 1 hour.</small>
            </label>
            <label className="form-field">
              Initial YES probability
              <div className="field-suffix">
                <input
                  required
                  value={initialYesPct}
                  onChange={(e) => setInitialYesPct(e.target.value)}
                  className="form-input"
                  inputMode="decimal"
                />
                <span>% YES</span>
              </div>
              <small>
                Between 1% and 99%. Sets the initial price, not a guarantee.
              </small>
            </label>
          </div>
        </div>
        <div className="form-section">
          <h3 className="form-section-title">
            <span>03</span>Provide initial liquidity
          </h3>
          <label className="form-field">
            Starting liquidity <span className="small-muted">Optional</span>
            <div className="field-suffix">
              <input
                required
                value={depositUsdc}
                onChange={(e) => setDepositUsdc(e.target.value)}
                className="form-input"
                inputMode="decimal"
              />
              <span>USDC</span>
            </div>
            <small>
              {balanceLabel}. Deposits use only the configured devnet mock-USDC mint, up to 6 decimal places. SOL pays rent and fees separately.
            </small>
            <small>Collateral mint: <code style={{ overflowWrap: "anywhere" }}>{COLLATERAL_MINT}</code></small>
            <small>
              Set 0 to create without a token deposit. An unfunded market has no trading liquidity until liquidity is added. A positive deposit and market creation execute atomically; an unfunded deposit will reject the entire transaction.
            </small>
          </label>
        </div>
        <div className="info-box amber">
          <Icon name="shield" size={18} />
          <span>
            The connected wallet becomes the market authority. Make sure you
            understand the program’s resolution rules. Creating a market does
            not establish an independent oracle or a resolution service.
          </span>
        </div>
        {wallet.connected ? (
          <button
            type="submit"
            disabled={busy}
            className="button button-primary mt-5 w-full"
          >
            {busy ? (
              <>
                <Icon name="refresh" className="spin" size={16} />
                Awaiting wallet & confirmation…
              </>
            ) : (
              <>
                Create market on-chain <Icon name="arrow" size={16} />
              </>
            )}
          </button>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <span className="small-muted">
              Connect your wallet to create this market.
            </span>
            <WalletConnect />
          </div>
        )}
      </fieldset>
      {status && (
        <div
          role="status"
          aria-live="polite"
          className={`status-message ${marketPda ? "success" : busy ? "" : "error"}`}
        >
          {status}
        </div>
      )}
      {marketPda && (
        <a
          className="button button-outline mt-3 w-full"
          href={`/market/${marketPda}`}
        >
          Open your market <Icon name="arrow" size={15} />
        </a>
      )}
      {tx && (
        <a
          className="quiet-button mt-3"
          href={explorerTx(tx)}
          target="_blank"
          rel="noreferrer"
        >
          View transaction on Solana Explorer <Icon name="external" size={13} />
        </a>
      )}
    </form>
  );
}
