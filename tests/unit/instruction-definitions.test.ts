import { test } from "node:test";
import assert from "node:assert/strict";
import { decodePmAmmInstruction } from "../../services/indexer/src/instruction-definitions";

test("accrue maps its only account to the market", () => {
  const data = Uint8Array.from([
    23, 76, 128, 149, 229, 247, 72, 228,
  ]);

  const result = decodePmAmmInstruction(data, [41]);

  assert.ok(result);
  assert.equal(result.definition.name, "accrue");
  assert.equal(result.accountMap.market, 41);
  assert.equal(result.legIndex, undefined);
});

test("resolve_group_leg maps market separately from group_market", () => {
  const data = Uint8Array.from([
    177, 186, 101, 235, 171, 48, 122, 23, 3,
  ]);

  const result = decodePmAmmInstruction(data, [12, 27]);

  assert.ok(result);
  assert.equal(result.definition.name, "resolve_group_leg");
  assert.equal(result.accountMap.group_market, 12);
  assert.equal(result.accountMap.market, 27);
  assert.equal(result.legIndex, 3);
});

test("attach_leg_to_group maps authority, group market and market correctly", () => {
  const data = Uint8Array.from([
    28, 153, 111, 127, 89, 110, 164, 253, 5,
  ]);

  const result = decodePmAmmInstruction(data, [8, 19, 31]);

  assert.ok(result);
  assert.equal(result.definition.name, "attach_leg_to_group");
  assert.equal(result.accountMap.authority, 8);
  assert.equal(result.accountMap.group_market, 19);
  assert.equal(result.accountMap.market, 31);
  assert.equal(result.legIndex, 5);
});

test("unknown discriminators are not decoded", () => {
  const result = decodePmAmmInstruction(
    Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]),
    [1, 2, 3],
  );

  assert.equal(result, null);
});

test("truncated instruction data is not decoded", () => {
  const result = decodePmAmmInstruction(
    Uint8Array.from([23, 76, 128, 149, 229, 247, 72]),
    [1],
  );

  assert.equal(result, null);
});
