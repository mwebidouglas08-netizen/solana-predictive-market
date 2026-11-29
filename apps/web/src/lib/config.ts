export const PM_AMM_PROGRAM_ID = process.env.NEXT_PUBLIC_PM_AMM_PROGRAM_ID || "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
export const COLLATERAL_MINT = process.env.NEXT_PUBLIC_PM_AMM_COLLATERAL_MINT || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
export const SOLANA_CLUSTER = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";
const configuredRpc = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
export const RPC_URL = typeof window !== "undefined" ? `${window.location.origin}/api/rpc` : configuredRpc;
export const DIRECT_RPC_URL = configuredRpc;
export function explorerTx(sig: string) {
  const suffix = SOLANA_CLUSTER === "mainnet-beta" ? "" : `?cluster=${SOLANA_CLUSTER}`;
  return `https://explorer.solana.com/tx/${sig}${suffix}`;
}
