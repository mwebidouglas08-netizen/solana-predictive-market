export type MarketKind = "prediction" | "perp";
export interface TxRef {
    signature: string;
    cluster: "devnet" | "mainnet-beta" | "localnet";
}
export interface PredictionMarketSummary {
    marketPda: string;
    marketId: string;
    authority: string;
    yesMint: string;
    noMint: string;
    vault: string;
    collateralMint: string;
    resolved: boolean;
    winningSide: number;
    endTs: string;
    initialPriceBps: number;
}
