import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeMarketName,
  endLabel,
  marketStatus,
  shortAddress,
} from "../../apps/web/src/lib/market-utils";

test("market status distinguishes ended from resolved", () => {
  const now = 200000;
  assert.equal(marketStatus({ resolved: false, endTs: "201" }, now), "active");
  assert.equal(marketStatus({ resolved: false, endTs: "200" }, now), "ended");
  assert.equal(marketStatus({ resolved: true, endTs: "201" }, now), "resolved");
});
test("market names decode UTF-8 without zero padding", () => {
  assert.equal(
    decodeMarketName([...new TextEncoder().encode("Will SOL rise?"), 0, 0]),
    "Will SOL rise?",
  );
  assert.equal(decodeMarketName("  Human question\0  "), "Human question");
  assert.equal(decodeMarketName(undefined), undefined);
  assert.equal(decodeMarketName([0, 0]), undefined);
});
test("time and address helpers describe real state without implied resolution", () => {
  assert.equal(endLabel("0", 1000), "Awaiting resolution");
  assert.equal(endLabel("3600", 0), "Ends in 1h");
  assert.equal(endLabel("172800", 0), "Ends in 2d");
  assert.equal(endLabel("invalid"), "Date unavailable");
  assert.equal(shortAddress("11111111111111111111111111111111"), "11111…11111");
});
