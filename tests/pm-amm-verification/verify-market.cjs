const {
  Connection,
  Keypair,
  PublicKey
} = require("@solana/web3.js");

const {
  AnchorProvider,
  Wallet
} = require("@anchor-lang/core");

const {
  getAssociatedTokenAddressSync
} = require("@solana/spl-token");

const {
  PmAmmClient
} = require("@pm-amm/sdk");

const fs = require("fs");

const RPC = "https://api.devnet.solana.com";

const PROGRAM_ID = new PublicKey(
  "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
);

const USDC_MINT = new PublicKey(
  "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"
);

const MARKET = new PublicKey(
  "86NyCybWtnutv8xEFAVWhRek856zTfVAyCGsw4koeV34"
);

async function main() {
  const connection = new Connection(RPC, "confirmed");

  const secret = JSON.parse(
    fs.readFileSync("./devnet-wallet.json", "utf8")
  );

  const keypair = Keypair.fromSecretKey(
    Uint8Array.from(secret)
  );

  const provider = new AnchorProvider(
    connection,
    new Wallet(keypair),
    { commitment: "confirmed" }
  );

  const client = PmAmmClient.fromProvider(
    provider,
    PROGRAM_ID,
    USDC_MINT
  );

  console.log("===== WALLET =====");
  console.log(keypair.publicKey.toBase58());

  console.log("\n===== MARKET ACCOUNT =====");

  const marketInfo = await connection.getAccountInfo(MARKET);

  if (!marketInfo) {
    throw new Error("Market account not found on devnet");
  }

  console.log("Account exists: YES");
  console.log("Owner:", marketInfo.owner.toBase58());
  console.log("Data length:", marketInfo.data.length);

  console.log("\n===== PM-AMM MARKET DATA =====");

  const market = await client.fetchMarket(MARKET);

  console.log("Market fetched successfully: YES");

  console.log("\n===== YES TOKEN =====");

  const yesMint = client.yesMint(MARKET);

  console.log("YES mint:", yesMint.toBase58());

  const yesAta = getAssociatedTokenAddressSync(
    yesMint,
    keypair.publicKey
  );

  const yesBalance = await connection.getTokenAccountBalance(
    yesAta
  );

  console.log("YES token balance:", yesBalance.value.uiAmountString);

  console.log("\n===== MARKET TRANSACTION HISTORY =====");

  const signatures = await connection.getSignaturesForAddress(
    MARKET,
    { limit: 10 },
    "confirmed"
  );

  console.log("Transactions found:", signatures.length);

  for (const tx of signatures) {
    console.log({
      signature: tx.signature,
      slot: tx.slot,
      confirmationStatus: tx.confirmationStatus,
      error: tx.err
    });
  }

  console.log("\n===== VERIFICATION COMPLETE =====");
}

main().catch(error => {
  console.error("VERIFICATION FAILED:", error);
  process.exit(1);
});
