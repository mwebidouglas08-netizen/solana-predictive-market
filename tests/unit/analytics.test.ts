import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeAnalytics } from "../../apps/web/src/lib/analytics";

test("analytics counts multiple decoded instructions in one transaction", () => {
  const result = summarizeAnalytics(
    [],
    [{
      signature: "multi-instruction-signature",
      status: "confirmed",
      action: "createMarket",
      signer: "authority",
      metadata: {
        instruction: "initialize_market",
        events: [
          {
            instruction_index: 1,
            action: "createMarket",
            signer: "authority",
            metadata: { instruction: "initialize_market" },
          },
          {
            instruction_index: 2,
            action: "deposit",
            signer: "liquidity-provider",
            amount_raw: "10000000",
            metadata: { instruction: "deposit_liquidity" },
          },
        ],
      },
    }],
  );

  assert.equal(result.totalTx, 1);
  assert.equal(result.confirmedTx, 1);
  assert.equal(result.creates, 1);
  assert.equal(result.liquidityDeposits, 1);
  assert.equal(result.uniqueSigners, 2);
});

test("analytics remains compatible with historical transaction rows", () => {
  const result = summarizeAnalytics(
    [],
    [{
      signature: "legacy-swap",
      status: "confirmed",
      action: "swap",
      signer: "trader",
      metadata: {
        collateral_volume_raw: "25000000",
        dao_fee_raw: "250000",
        creator_fee_raw: "125000",
      },
    }],
  );

  assert.equal(result.totalTx, 1);
  assert.equal(result.swaps, 1);
  assert.equal(result.usdcVolume, 25);
  assert.equal(result.daoFees, 0.25);
  assert.equal(result.creatorFees, 0.125);
  assert.equal(result.totalFees, 0.375);
});

test("analytics counts unique transaction signatures and excludes failed events", () => {
  const result = summarizeAnalytics(
    [],
    [
      {
        signature: "shared-signature",
        status: "confirmed",
        action: "swap",
        signer: "trader",
        metadata: {
          collateral_volume_raw: "1000000",
        },
      },
      {
        signature: "shared-signature",
        status: "confirmed",
        action: "deposit",
        signer: "trader",
        metadata: {},
      },
      {
        signature: "failed-signature",
        status: "failed",
        action: "swap",
        signer: "failed-trader",
        metadata: {
          collateral_volume_raw: "9000000",
        },
      },
    ],
  );

  assert.equal(result.totalTx, 2);
  assert.equal(result.confirmedTx, 1);
  assert.equal(result.failedTx, 1);
  assert.equal(result.swaps, 1);
  assert.equal(result.liquidityDeposits, 1);
  assert.equal(result.usdcVolume, 1);
  assert.equal(result.uniqueSigners, 1);
});

test("analytics calculates market status using the supplied clock", () => {
  const result = summarizeAnalytics(
    [
      { resolved: false, end_ts: "2026-01-02T00:00:00.000Z" },
      { resolved: false, end_ts: "2025-12-31T00:00:00.000Z" },
      { resolved: true, end_ts: "2026-01-03T00:00:00.000Z" },
    ],
    [],
    Date.parse("2026-01-01T00:00:00.000Z"),
  );

  assert.equal(result.totalMarkets, 3);
  assert.equal(result.activeMarkets, 1);
  assert.equal(result.resolvedMarkets, 1);
});
