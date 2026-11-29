import test from "node:test";
import assert from "node:assert/strict";
import { PublicKey, SendTransactionError } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { checkMarketFunding, formatMockUsdc, marketCreationError } from "../../apps/web/src/lib/market-funding";
const owner = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const mint = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
function rpc(amount: string | null, decimals = 6) {
  return {
    async getAccountInfo(address: PublicKey) {
      assert.ok(address.equals(getAssociatedTokenAddressSync(mint, owner)));
      return amount === null ? null : {} as any;
    },
    async getTokenAccountBalance() { return { context: { slot: 1 }, value: { amount: amount!, decimals, uiAmount: null } }; },
  };
}
test("missing collateral ATA fails positive deposit but permits explicit zero", async () => {
  await assert.rejects(checkMarketFunding(rpc(null), owner, mint, 1_000_000n), /has 0.000000.*requires 1.000000/);
  assert.equal((await checkMarketFunding(rpc(null), owner, mint, 0n)).availableRaw, 0n);
});
test("funding comparison uses exact raw integers and six decimal collateral", async () => {
  await assert.rejects(checkMarketFunding(rpc("999999"), owner, mint, 1_000_000n), /Insufficient devnet mock USDC/);
  assert.equal((await checkMarketFunding(rpc("1000000"), owner, mint, 1_000_000n)).availableRaw, 1_000_000n);
  await assert.rejects(checkMarketFunding(rpc("1000000", 9), owner, mint, 1n), /six-decimal/);
  assert.equal(formatMockUsdc(1234567n), "1.234567");
});
test("RPC failures block deposit instead of being interpreted as a zero or sufficient balance", async () => {
  const broken = { ...rpc(null), getAccountInfo: async () => { throw new Error("RPC unavailable"); } };
  await assert.rejects(checkMarketFunding(broken, owner, mint, 1n), /RPC unavailable/);
});

test("simulation failure retrieves SendTransactionError logs and explains token funding", async () => {
  const error = new SendTransactionError({ action: "simulate", signature: "", transactionMessage: "custom program error: 0x1", logs: ["Instruction: DepositLiquidity", "Program log: Error: insufficient funds"] });
  let retrieved = false;
  error.getLogs = async () => { retrieved = true; return ["Instruction: DepositLiquidity", "Error: insufficient funds"]; };
  const message = await marketCreationError(error, {} as any);
  assert.ok(retrieved);
  assert.match(message, /devnet mock USDC/);
  assert.match(message, /No market creation is confirmed/);
  assert.equal(await marketCreationError(new Error("User rejected signature"), {} as any), "User rejected signature");
});
