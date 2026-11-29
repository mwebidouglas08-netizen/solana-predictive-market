"use client";
import { Connection, PublicKey, SendTransactionError } from "@solana/web3.js";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN } from "@anchor-lang/core";
import {
  i80f48ToNumber,
  priceFromReserves,
  estimateSwapOutput,
} from "@pm-amm/sdk/math";
import { AnchorProvider } from "@anchor-lang/core";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { COLLATERAL_MINT, PM_AMM_PROGRAM_ID } from "./config";

export function readClient(connection: Connection) {
  return PmAmmClient.readOnly(
    connection,
    new PublicKey(PM_AMM_PROGRAM_ID),
    new PublicKey(COLLATERAL_MINT),
  );
}

export function signerClient(connection: Connection, wallet: any) {
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  return PmAmmClient.fromProvider(
    provider,
    new PublicKey(PM_AMM_PROGRAM_ID),
    new PublicKey(COLLATERAL_MINT),
  );
}

export function computeMarketState(m: any) {
  const now = Math.floor(Date.now() / 1000);
  const endTs = Number(m.endTs.toString());
  const lZero = i80f48ToNumber(m.lZero);
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lLast =
    lZero * Math.sqrt(Math.max(endTs - Number(m.lastAccrualTs.toString()), 1));
  const scale = lLast === 0 ? 1 : lEff / lLast;
  const x = i80f48ToNumber(m.reserveYes) * scale;
  const y = i80f48ToNumber(m.reserveNo) * scale;
  const price = Math.max(0, Math.min(1, priceFromReserves(x, y, lEff)));
  return { x, y, lEff, price, yesPrice: price, noPrice: 1 - price, endTs };
}

export function quoteBuy(market: any, side: "yes" | "no", usdcAmount: number) {
  const s = computeMarketState(market);
  const amountIn = Math.floor(usdcAmount * 1_000_000);
  if (!Number.isSafeInteger(amountIn) || amountIn <= 0)
    return { ...s, amountIn: 0, output: 0, minOutput: 0 };
  const { output } = estimateSwapOutput(
    s.x,
    s.y,
    s.lEff,
    amountIn * 0.98,
    side,
  );
  return {
    ...s,
    amountIn,
    output,
    minOutput: Math.max(0, Math.floor(output * 0.99)),
  };
}

export function toRawUsdc(amount: number) {
  const raw = Math.round(amount * 1_000_000);
  if (
    !Number.isSafeInteger(raw) ||
    raw <= 0 ||
    raw / 1_000_000 !== amount
  ) {
    throw new Error(
      "Amount must be positive, within safe range, and have at most 6 decimals",
    );
  }
  return raw;
}

export function parseAmount(input: string) {
  const n = Number(input);
  if (!Number.isFinite(n) || n <= 0)
    throw new Error("Amount must be greater than 0");
  return n;
}

export async function explainSendError(connection: Connection, e: unknown): Promise<string> {
  let logs: string[] | undefined;
  if (e instanceof SendTransactionError) {
    try { logs = await e.getLogs(connection); } catch {}
  }
  const msg = e instanceof Error ? e.message : String(e);
  const text = [...(logs || []), msg].join("\n");
  if (/insufficient funds|insufficient lamports|custom program error: 0x1/i.test(text) && /Tokenkeg|insufficient funds/i.test(text)) {
    return "Insufficient USDC balance for the requested deposit. Reduce the initial liquidity amount or fund your devnet USDC wallet, then retry.";
  }
  if (/insufficient funds for rent|Attempt to debit an account but found no record of a prior credit/i.test(text)) {
    return "Insufficient SOL for transaction fees/rent. Fund your wallet with devnet SOL and retry.";
  }
  if (logs?.length) return `${msg}\nLogs:\n${logs.slice(-8).join("\n")}`;
  return msg;
}

export async function fetchWalletBalances(
  connection: Connection,
  owner: PublicKey,
  market: any,
) {
  const usdcAta = getAssociatedTokenAddressSync(
    new PublicKey(market.collateralMint.toBase58()),
    owner,
  );
  const yesAta = getAssociatedTokenAddressSync(
    new PublicKey(market.yesMint.toBase58()),
    owner,
  );
  const noAta = getAssociatedTokenAddressSync(
    new PublicKey(market.noMint.toBase58()),
    owner,
  );
  const readBal = async (ata: PublicKey) => {
    try {
      return (
        (await connection.getTokenAccountBalance(ata)).value.uiAmountString ||
        "0"
      );
    } catch (error) {
      if (
        error instanceof Error &&
        /could not find account|account not found/i.test(error.message)
      )
        return "0";
      throw error;
    }
  };
  const [usdc, yes, no] = await Promise.all([
    readBal(usdcAta),
    readBal(yesAta),
    readBal(noAta),
  ]);
  return { usdc, yes, no };
}

// Signing is intentionally devnet-only. Never rely solely on the UI network badge.
export async function assertDevnetConnection(connection: Pick<Connection, "getGenesisHash">) {
  const genesis = await connection.getGenesisHash();
  if (genesis !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") {
    throw new Error("Signing blocked: the configured RPC is not Solana devnet.");
  }
}
export function assertSupportedCollateral(market: { collateralMint: PublicKey }) {
  if (market.collateralMint.toBase58() !== COLLATERAL_MINT) {
    throw new Error("This market uses unsupported collateral. Only the configured devnet mock USDC is supported.");
  }
}
