import { Connection, PublicKey, SendTransactionError } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";

export function formatMockUsdc(raw: bigint): string {
  return `${raw / 1_000_000n}.${(raw % 1_000_000n).toString().padStart(6, "0")}`;
}

// The SDK debits this exact mint's associated token account, NOT wallet SOL,
// mainnet USDC, another devnet mint, or another non-associated token account.
export async function checkMarketFunding(
  connection: Pick<Connection, "getAccountInfo" | "getTokenAccountBalance">,
  owner: PublicKey,
  mint: PublicKey,
  requiredRaw: bigint,
) {
  const ata = getAssociatedTokenAddressSync(mint, owner);
  const info = await connection.getAccountInfo(ata, "confirmed");
  const balance = info ? (await connection.getTokenAccountBalance(ata, "confirmed")).value : null;
  if (balance && balance.decimals !== 6) throw new Error("Configured collateral is not a six-decimal mock-USDC token.");
  const availableRaw = balance ? BigInt(balance.amount) : 0n;
  if (requiredRaw > availableRaw) {
    throw new Error(`Insufficient devnet mock USDC: this wallet has ${formatMockUsdc(availableRaw)}, but starting liquidity requires ${formatMockUsdc(requiredRaw)}. Fund this wallet with the configured devnet mint (${mint.toBase58()}), lower the deposit, or explicitly set starting liquidity to 0 to create an unfunded market. SOL pays fees only; mainnet USDC and other token mints do not count.`);
  }
  return { availableRaw, ata };
}

export async function marketCreationError(error: unknown, connection: Connection): Promise<string> {
  let logs: string[] = [];
  if (error instanceof SendTransactionError) {
    try { logs = (await error.getLogs(connection)) ?? []; } catch { /* Preserve original error if RPC log retrieval fails. */ }
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/insufficient funds/i.test([...logs, message].join("\n"))) {
    return "Creation failed: insufficient funds. If DepositLiquidity or Tokenkeg appears in the logs, the wallet lacks the required devnet mock USDC for the deposit (not SOL). Lower starting liquidity or explicitly set it to 0. Otherwise check devnet SOL for rent and fees. No market creation is confirmed by this attempt.";
  }
  return message;
}
