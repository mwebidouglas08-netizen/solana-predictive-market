import { Connection, Commitment } from "@solana/web3.js";
export function getConnection(rpcUrl?: string, commitment: Commitment = "confirmed") {
  const url = rpcUrl ?? (typeof process !== "undefined" ? process.env.SOLANA_RPC_URL : undefined) ?? "https://api.devnet.solana.com";
  return new Connection(url, commitment);
}
export function explorerTx(signature: string, cluster?: string) {
  const c = cluster ?? (typeof process !== "undefined" ? process.env.SOLANA_CLUSTER : undefined) ?? "devnet";
  const suffix = c === "mainnet-beta" ? "" : `?cluster=${c}`;
  return `https://explorer.solana.com/tx/${signature}${suffix}`;
}
