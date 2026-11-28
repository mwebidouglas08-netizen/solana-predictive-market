const fs = require("fs");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const { BN } = require("@anchor-lang/core");

const RPC = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const WALLET = process.env.WALLET || "/home/daggy/projects/prediction-perps/tests/pm-amm-verification/devnet-wallet.json";

async function run(name, fn, out) {
  try { const r = await fn(); out.push({ name, ok: true, ...r }); console.log("OK", name, r); }
  catch (e) { out.push({ name, ok: false, error: e?.message || String(e), logs: e?.logs }); console.log("FAIL", name, e?.message || String(e)); }
}

async function main() {
  const conn = new Connection(RPC, "confirmed");
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(WALLET, "utf8"))));
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  const client = PmAmmClient.readOnly(conn, PROGRAM_ID, USDC_MINT);
  const signer = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  const out = [];
  let marketPda;

  await run("createMarket", async () => {
    const res = await signer.send.createMarket({
      name: `PP Phase2 ${Date.now()}`,
      durationSecs: 3600 * 24,
      initialPriceBps: 5000,
      depositUsdc: 1,
      collateralMint: USDC_MINT,
    });
    marketPda = new PublicKey(res.marketPda);
    return res;
  }, out);

  if (!marketPda) throw new Error("createMarket failed; cannot continue");

  await run("swapUsdcToYes", async () => ({ signature: await signer.send.swap(marketPda, "usdcToYes", 500000, 1) }), out);

  await run("depositLiquidity", async () => {
    const signature = await signer.send.depositLiquidity(marketPda, 0.5);
    const lp = await client.fetchLpPosition(marketPda, kp.publicKey);
    return { signature, lpShares: lp?.shares?.toString() };
  }, out);

  await run("withdrawLiquidity", async () => {
    const lp = await client.fetchLpPosition(marketPda, kp.publicKey);
    if (!lp || lp.shares.isZero()) throw new Error("No LP shares");
    const burn = lp.shares.div(new BN(10));
    const signature = await signer.send.withdrawLiquidity(marketPda, burn);
    const after = await client.fetchLpPosition(marketPda, kp.publicKey);
    return { signature, burned: burn.toString(), remaining: after?.shares?.toString() };
  }, out);

  await run("redeemPair", async () => {
    const m = await client.fetchMarket(marketPda);
    const yesAta = getAssociatedTokenAddressSync(m.yesMint, kp.publicKey);
    const noAta = getAssociatedTokenAddressSync(m.noMint, kp.publicKey);
    const yes = Number((await conn.getTokenAccountBalance(yesAta)).value.amount);
    const no = Number((await conn.getTokenAccountBalance(noAta)).value.amount);
    const amt = Math.min(yes, no, 100000);
    if (amt <= 0) throw new Error("No pair balance to redeem");
    return { signature: await signer.send.redeemPair(marketPda, amt), amount: amt };
  }, out);

  await run("claimWinningsUnresolved", async () => {
    try { return { signature: await signer.send.claimWinnings(marketPda), unexpected: true }; }
    catch (e) { return { expectedFailure: true, error: e?.message || String(e) }; }
  }, out);

  await run("claimResidualsCheck", async () => {
    try { return { signature: await signer.send.claimLpResiduals(marketPda) }; }
    catch (e) { return { handledFailure: true, error: e?.message || String(e) }; }
  }, out);

  fs.mkdirSync("/home/daggy/projects/prediction-perps/reports", { recursive: true });
  fs.writeFileSync("/home/daggy/projects/prediction-perps/reports/phase2-devnet-validation.json", JSON.stringify({ wallet: kp.publicKey.toBase58(), market: marketPda?.toBase58(), results: out, ts: new Date().toISOString() }, null, 2));
  console.log("WROTE report");
}
main().catch((e) => { console.error(e); process.exit(1); });
