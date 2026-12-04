"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { COLLATERAL_MINT } from "@/lib/config";

function formatUnits(raw: string, decimals: number, maximumFractionDigits: number) {
  const value = BigInt(raw);
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(decimals, "0");
  const trimmed = fraction.slice(0, maximumFractionDigits).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole.toString();
}

export function WalletBalance() {
  const { connection } = useConnection();
  const { publicKey, connected } = useWallet();
  const [sol, setSol] = useState<string | null>(null);
  const [collateral, setCollateral] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;

    if (!connected || !publicKey) {
      setSol(null);
      setCollateral(null);
      setLoading(false);
      return;
    }

    setLoading(true);

    const solRequest = connection.getBalance(publicKey)
      .then((lamports) => formatUnits(String(lamports), 9, 4));

    const collateralRequest = (async () => {
      const mint = new PublicKey(COLLATERAL_MINT);
      const ata = getAssociatedTokenAddressSync(
        mint,
        publicKey,
        false,
        TOKEN_PROGRAM_ID,
      );
      const account = await connection.getAccountInfo(ata, "confirmed");
      if (!account) return "0";
      const balance = await connection.getTokenAccountBalance(ata, "confirmed");
      return formatUnits(balance.value.amount, balance.value.decimals, 2);
    })();

    const [solResult, collateralResult] = await Promise.allSettled([
      solRequest,
      collateralRequest,
    ]);

    if (id === requestId.current) {
      setSol(solResult.status === "fulfilled" ? solResult.value : "Unavailable");
      setCollateral(
        collateralResult.status === "fulfilled"
          ? collateralResult.value
          : "Unavailable",
      );
      setLoading(false);
    }
  }, [connection, connected, publicKey]);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = async () => {
      if (!disposed) await refresh();
    };

    void load();
    timer = setInterval(() => void load(), 30_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      disposed = true;
      requestId.current++;
      if (timer) clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  if (!connected || !publicKey) return null;

  return (
    <div className="wallet-balances" aria-label="Wallet balances">
      <span title={publicKey.toBase58()}>
        <small>SOL</small>
        <strong>{sol ?? "Loading…"}</strong>
      </span>
      <span>
        <small>USDC</small>
        <strong>{collateral ?? "Loading…"}</strong>
      </span>
      <button
        type="button"
        className="wallet-balance-refresh"
        onClick={() => void refresh()}
        disabled={loading}
        aria-label="Refresh wallet balances"
        title="Refresh balances"
      >
        {loading ? "…" : "↻"}
      </button>
    </div>
  );
}
