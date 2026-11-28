const fs = require("fs");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");

const RPC = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const USDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const WALLET = process.env.WALLET || "/home/daggy/projects/prediction-perps/tests/pm-amm-verification/devnet-wallet.json";

function marketState(m) {
  const now = Math.floor(Date.now() / 1000);
  const endTs = Number(m.endTs.toString());
  const lZero = i80f48ToNumber(m.lZero);
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - Number(m.lastAccrualTs.toString()), 1));
  const scale = lLast === 0 ? 1 : lEff / lLast;
  const x = i80f48ToNumber(m.reserveYes) * scale;
  const y = i80f48ToNumber(m.reserveNo) * scale;
  return { x, y, lEff, price: priceFromReserves(x, y, lEff) };
}

async function main() {
  const conn = new Connection(RPC, "confirmed");
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(WALLET, "utf8"))));
  console.log("wallet", kp.publicKey.toBase58());
  console.log("sol", await conn.getBalance(kp.publicKey));
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  const client = PmAmmClient.readOnly(conn, PROGRAM_ID, USDC_MINT);
  const signer = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  const markets = await client.fetchAllMarkets(443);
  const active = markets.find((m) => !m.account.resolved && Number(m.account.endTs.toString()) > Math.floor(Date.now() / 1000) + 600);
  if (!active) throw new Error("No active market found");
  const marketPda = active.publicKey;
  console.log("market", marketPda.toBase58());
  const before = await client.fetchMarket(marketPda);
  const st = marketState(before);
  const amountIn = 1_000_000;
  const { output } = estimateSwapOutput(st.x, st.y, st.lEff, amountIn * 0.98, "yes");
  const minOut = Math.max(0, Math.floor(output * 0.99));
  console.log("quote", { price: st.price, output, minOut });
  const sig = await signer.send.swap(marketPda, "usdcToYes", amountIn, minOut);
  console.log("swapSig", sig);
  const after = await client.fetchMarket(marketPda);
  console.log("afterPrice", marketState(after).price);
  const yesAta = getAssociatedTokenAddressSync(client.yesMint(marketPda), kp.publicKey);
  try { console.log("yesBalance", (await conn.getTokenAccountBalance(yesAta)).value.uiAmountString); } catch (e) { console.log("yesBalanceErr", e.message); }
}
main().catch((e) => { console.error(e); process.exit(1); });
