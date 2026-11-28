import test from "node:test";
import assert from "node:assert/strict";
import { walletBrowseLinks } from "../../apps/web/src/lib/wallet-links";
import { readFileSync } from "node:fs";
test("wallet app links preserve market and trade side without inventing a session", () => {
  const links = walletBrowseLinks("https://solana-predictive-market-one.vercel.app/market/abc?side=no");
  for (const [name, link] of Object.entries(links)) {
    const target = new URL(link);
    assert.equal(target.hostname, name === "phantom" ? "phantom.app" : "solflare.com");
    const returnUrl = new URL(decodeURIComponent(target.pathname.split("/").pop()!));
    assert.equal(returnUrl.pathname, "/market/abc");
    assert.equal(returnUrl.searchParams.get("side"), "no");
    assert.equal(returnUrl.searchParams.get("walletReturn"), "1");
    assert.equal(target.searchParams.get("ref"), returnUrl.origin);
  }
  assert.throws(() => walletBrowseLinks("javascript:alert(1)"));
  assert.throws(() => walletBrowseLinks("http://example.com"));
});
test("install manifest defines standalone app, scope and real sized PNG icons", () => {
  const manifest = JSON.parse(readFileSync("../../apps/web/public/manifest.webmanifest", "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  for (const icon of manifest.icons) {
    const bytes = readFileSync(`../../apps/web/public${icon.src}`);
    assert.equal(bytes.readUInt32BE(16), Number(icon.sizes.split("x")[0]));
    assert.equal(bytes.readUInt32BE(20), Number(icon.sizes.split("x")[1]));
  }
});
