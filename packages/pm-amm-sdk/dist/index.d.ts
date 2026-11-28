import { PublicKey } from "@solana/web3.js";
import { PmAmmClient } from "@pm-amm/sdk";
import { BN } from "@anchor-lang/core";
export { BN, PmAmmClient };
export type { CreateMarketInput } from "@pm-amm/sdk";
export declare const PM_AMM_PROGRAM_ID: PublicKey;
export declare const DEVNET_MOCK_USDC: PublicKey;
export interface PmAmmAdapterConfig {
    rpcUrl?: string;
    programId?: string;
    collateralMint?: string;
    commitment?: "processed" | "confirmed" | "finalized";
}
export declare function createReadOnlyPmAmmClient(cfg?: PmAmmAdapterConfig): PmAmmClient;
export declare function computeMarketState(m: any): {
    x: number;
    y: number;
    lEff: number;
    price: number;
    yesPrice: number;
    noPrice: number;
    endTs: number;
};
export declare function fetchMarketSummary(marketPda: string, cfg?: PmAmmAdapterConfig): Promise<{
    marketPda: string;
    marketId: any;
    authority: string;
    yesMint: string;
    noMint: string;
    vault: string;
    collateralMint: string;
    resolved: boolean;
    winningSide: number;
    endTs: any;
    initialPriceBps: number;
    yesPrice: number;
    noPrice: number;
} | null>;
