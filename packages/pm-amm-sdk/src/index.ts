import { Connection, PublicKey } from "@solana/web3.js";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN } from "@anchor-lang/core";
import { i80f48ToNumber, priceFromReserves } from "@pm-amm/sdk/math";

export { BN, PmAmmClient };
export type { CreateMarketInput } from "@pm-amm/sdk";

export const PM_AMM_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const DEVNET_MOCK_USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");

export interface PmAmmAdapterConfig {
  rpcUrl?: string;
  programId?: string;
  collateralMint?: string;
  commitment?: "processed" | "confirmed" | "finalized";
}

export function createReadOnlyPmAmmClient(cfg: PmAmmAdapterConfig = {}) {
  const connection = new Connection(cfg.rpcUrl ?? "https://api.devnet.solana.com", cfg.commitment ?? "confirmed");
  return PmAmmClient.readOnly(
    connection,
    new PublicKey(cfg.programId ?? PM_AMM_PROGRAM_ID.toBase58()),
    new PublicKey(cfg.collateralMint ?? DEVNET_MOCK_USDC.toBase58()),
  );
}

export function computeMarketState(m: any) {
  const now = Math.floor(Date.now() / 1000);
  const endTs = Number(m.endTs.toString());
  const lZero = i80f48ToNumber(m.lZero);
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - Number(m.lastAccrualTs.toString()), 1));
  const scale = lLast === 0 ? 1 : lEff / lLast;
  const x = i80f48ToNumber(m.reserveYes) * scale;
  const y = i80f48ToNumber(m.reserveNo) * scale;
  const price = Math.max(0, Math.min(1, priceFromReserves(x, y, lEff)));
  return { x, y, lEff, price, yesPrice: price, noPrice: 1 - price, endTs };
}

export async function fetchMarketSummary(marketPda: string, cfg: PmAmmAdapterConfig = {}) {
  const client = createReadOnlyPmAmmClient(cfg);
  const account = await client.fetchMarket(new PublicKey(marketPda));
  if (!account) return null;
  const s = computeMarketState(account);
  return {
    marketPda,
    marketId: account.marketId.toString(),
    authority: account.authority.toBase58(),
    yesMint: account.yesMint.toBase58(),
    noMint: account.noMint.toBase58(),
    vault: account.vault.toBase58(),
    collateralMint: account.collateralMint.toBase58(),
    resolved: account.resolved,
    winningSide: account.winningSide,
    endTs: account.endTs.toString(),
    initialPriceBps: account.initialPriceBps,
    yesPrice: s.yesPrice,
    noPrice: s.noPrice,
  };
}
