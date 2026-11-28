const { Connection, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");

const PM_AMM_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const DEVNET_MOCK_USDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");

async function main() {
  const rpc = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
  const market = process.argv[2] || "86NyCybWtnutv8xEFAVWhRek856zTfVAyCGsw4koeV34";
  const client = PmAmmClient.readOnly(new Connection(rpc, "confirmed"), PM_AMM_PROGRAM_ID, DEVNET_MOCK_USDC);
  const markets = await client.fetchAllMarkets(443);
  const account = await client.fetchMarket(new PublicKey(market));
  console.log(JSON.stringify({
    rpc,
    marketsCount: markets.length,
    sampleMarket: markets[0]?.publicKey?.toBase58?.() ?? null,
    summary: account ? {
      marketPda: market,
      marketId: account.marketId.toString(),
      authority: account.authority.toBase58(),
      resolved: account.resolved,
      winningSide: account.winningSide,
      endTs: account.endTs.toString(),
    } : null,
  }, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
