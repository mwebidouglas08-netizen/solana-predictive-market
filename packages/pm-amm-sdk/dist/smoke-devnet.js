import { createReadOnlyPmAmmClient, fetchMarketSummary } from "./index.js";
const market = process.argv[2] ?? "86NyCybWtnutv8xEFAVWhRek856zTfVAyCGsw4koeV34";
const rpc = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
async function main() {
    const client = createReadOnlyPmAmmClient({ rpcUrl: rpc });
    const markets = await client.fetchAllMarkets(443);
    const summary = await fetchMarketSummary(market, { rpcUrl: rpc });
    console.log(JSON.stringify({
        rpc,
        marketsCount: markets.length,
        sampleMarket: markets[0]?.publicKey?.toBase58?.() ?? null,
        summary,
    }, null, 2));
}
main().catch((e) => {
    console.error(e);
    process.exit(1);
});
