import { test } from "node:test";
import assert from "node:assert/strict";
import { toRawUsdc, parseAmount, assertDevnetConnection } from "../../apps/web/src/lib/pmamm";

test("USDC amounts preserve six-decimal token precision", () => {
  assert.equal(toRawUsdc(0.000001), 1);
  assert.equal(toRawUsdc(1.234567), 1234567);
  assert.equal(toRawUsdc(10), 10000000);
  for (const invalid of [
    0,
    -1,
    NaN,
    Infinity,
    1.0000001,
    0.00000100001,
    Number.MAX_SAFE_INTEGER,
  ]) {
    assert.throws(() => toRawUsdc(invalid));
  }
});
test("empty, nonnumeric and nonpositive order inputs are rejected", () => {
  for (const invalid of ["", " ", "abc", "0", "-1", "Infinity"]) {
    assert.throws(() => parseAmount(invalid));
  }
  assert.equal(parseAmount("1.25"), 1.25);
});

test("signing guard accepts only the actual devnet genesis hash", async () => {
  await assert.doesNotReject(assertDevnetConnection({ getGenesisHash: async () => "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG" }));
  await assert.rejects(assertDevnetConnection({ getGenesisHash: async () => "mainnet-or-another-cluster" }), /not Solana devnet/);
});
