const fs = require("fs");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");

const RPC = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const WALLET = process.env.WALLET || "/home/daggy/projects/prediction-perps/tests/pm-amm-verification/devnet-wallet.json";

async function bal(conn, ata) { try { return (await conn.getTokenAccountBalance(ata)).value.uiAmountString; } catch { return "0"; } }

async function main() {
  const conn = new Connection(RPC, "confirmed");
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(WALLET, "utf8"))));
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  const client = PmAmmClient.readOnly(conn, PROGRAM_ID, USDC_MINT);
  const signer = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  const markets = await client.fetchAllMarkets(443);
  const active = markets.find((m) => !m.account.resolved && Number(m.account.endTs.toString()) > Math.floor(Date.now() / 1000) + 3600);
  if (!active) throw new Error("no active market");
  const marketPda = active.publicKey;
  console.log("market", marketPda.toBase58());
  const m = await client.fetchMarket(marketPda);
  const yesAta = getAssociatedTokenAddressSync(m.yesMint, kp.publicKey);
  const noAta = getAssociatedTokenAddressSync(m.noMint, kp.publicKey);
  console.log("before", { yes: await bal(conn, yesAta), no: await bal(conn, noAta) });

  const depSig = await signer.send.depositLiquidity(marketPda, 1);
  console.log("depositSig", depSig);
  const lp = await client.fetchLpPosition(marketPda, kp.publicKey);
  console.log("lpShares", lp ? lp.shares.toString() : null);

  const swapSig = await signer.send.swap(marketPda, "usdcToNo", 500000, 1);
  console.log("swapNoSig", swapSig);
  console.log("mid", { yes: await bal(conn, yesAta), no: await bal(conn, noAta) });
  const redSig = await signer.send.redeemPair(marketPda, 100000);
  console.log("redeemSig", redSig);
  console.log("after", { yes: await bal(conn, yesAta), no: await bal(conn, noAta) });
}
main().catch((e) => { console.error(e); process.exit(1); });
