// Read-only live release checks. No wallet, funding, signatures or database writes.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { Connection, PublicKey } = require("@solana/web3.js");
const { getMint } = require("@solana/spl-token");
const { PmAmmClient } = require("@pm-amm/sdk");
const origin = new URL(process.env.LIVE_APP_URL || "https://solana-predictive-market-one.vercel.app");
if (origin.protocol !== "https:") throw new Error("Live checks require HTTPS");
const rpc = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const program = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const mint = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const connection = new Connection(rpc, { commitment: "confirmed", disableRetryOnRateLimit: true, fetch: (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(20000) }) });
const result = { origin: origin.origin, checkedAt: new Date().toISOString(), checks: [], limitations: ["Read-only checks cannot prove wallet signing, funded transaction execution, or eligibility-dependent claims.", "The repository perpetuals program is an initialize-only scaffold, not a functional perps engine."] };
async function check(name, work, required = true) {
  try { const evidence = await work(); result.checks.push({ name, required, status: "passed", evidence }); console.log(`PASS ${name}: ${JSON.stringify(evidence)}`); return evidence; }
  catch (error) { const message = error instanceof Error ? error.message : String(error); result.checks.push({ name, required, status: "failed", error: message }); console.error(`FAIL ${name}: ${message}`); return null; }
}
async function request(route) {
  const url = new URL(route, origin);
  assert.equal(url.origin, origin.origin);
  const response = await fetch(url, { signal: AbortSignal.timeout(25000), headers: { "cache-control": "no-cache" } });
  const text = await response.text();
  assert.equal(response.status, 200, `${route}: HTTP ${response.status}; ${text.slice(0, 160)}`);
  return { response, text };
}
(async () => {
  let html;
  await check("hosted homepage", async () => { const r = await request("/"); html = r.text; assert.match(html, /Ahead of the curve/); return { status: 200 }; });
  for (const route of ["/create", "/portfolio", "/activity", "/learn"]) await check(`hosted ${route}`, async () => { const r = await request(route); assert.match(r.response.headers.get("content-type") || "", /text\/html/); return { status: 200 }; });
  if (html) for (const [name, pattern, type] of [["javascript", /src="([^\"]+\/_next\/static\/[^\"]+\.js[^\"]*)"|src="(\/_next\/static\/[^\"]+\.js[^\"]*)"/, /javascript/], ["stylesheet", /href="(\/_next\/static\/[^\"]+\.css[^\"]*)"/, /text\/css/]]) {
    await check(`hosted ${name}`, async () => { const match = html.match(pattern); assert.ok(match, `No ${name} asset link`); const r = await request(match[1] || match[2]); assert.match(r.response.headers.get("content-type") || "", type); return { status: 200 }; });
  }
  await check("hosted API health", async () => { const r = await request("/api/health"); const data = JSON.parse(r.text); assert.equal(data.ok, true); assert.equal(data.db, true); return data; });
  await check("hosted API validation", async () => { const r = await fetch(new URL("/api/markets?limit=-1", origin), { signal: AbortSignal.timeout(25000) }); assert.equal(r.status, 400); return { status: r.status }; });
  const api = await check("hosted indexed markets", async () => { const r = await request("/api/markets?limit=200"); const data = JSON.parse(r.text); assert.ok(Array.isArray(data.markets)); assert.ok(data.markets.length > 0, "Read model has no markets"); return { count: data.markets.length, sample: data.markets[0].market_pda, updatedAt: data.markets[0].updated_at }; });
  await check("Solana devnet identity", async () => { const genesis = await connection.getGenesisHash(); assert.equal(genesis, "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG", "RPC is not devnet; do not sign transactions"); return { genesis }; });
  await check("pm-AMM executable program", async () => { const info = await connection.getAccountInfo(program); assert.ok(info?.executable, "Configured pm-AMM program is missing or not executable"); return { address: program.toBase58(), executable: info.executable, owner: info.owner.toBase58() }; });
  await check("devnet collateral mint", async () => { const info = await getMint(connection, mint); assert.equal(info.decimals, 6); return { address: mint.toBase58(), decimals: info.decimals, supply: info.supply.toString() }; });
  await check("perpetuals scaffold account (informational only)", async () => { const address = new PublicKey("GjcHs56dW9H7EXnD5Hqnaen2RA6o5fojFxWLCWzJK67r"); const info = await connection.getAccountInfo(address); return { address: address.toBase58(), exists: !!info, executable: !!info?.executable, functionalPerpsImplemented: false }; }, false);
  const chain = await check("on-chain market discovery", async () => { const client = PmAmmClient.readOnly(connection, program, mint); const all = await client.fetchAllMarkets(443); assert.ok(all.length > 0); const active = all.find(m => !m.account.resolved && Number(m.account.endTs.toString()) * 1000 > Date.now()); return { count: all.length, activeSample: active?.publicKey.toBase58(), sample: all[0].publicKey.toBase58() }; });
  const sample = chain?.activeSample || chain?.sample || api?.sample;
  if (sample) {
    await check("hosted market detail", async () => { const r = await request(`/market/${sample}?side=yes`); assert.match(r.text, /Market terminal|market-detail|Market overview/); return { address: sample, status: 200 }; });
    await check("hosted transaction history", async () => { const r = await request(`/api/markets/${sample}/tx?limit=5`); const data = JSON.parse(r.text); assert.ok(Array.isArray(data.tx)); return { count: data.tx.length }; });
  }
  result.ok = result.checks.every(c => !c.required || c.status === "passed");
  const file = process.env.PRODUCTION_REPORT_PATH || "test-results/production-smoke.json";
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(result, null, 2));
  // GitHub annotations keep evidence accessible even when artifact storage is unreachable.
  if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Live read-only evidence::${JSON.stringify(result).replace(/%/g, "%25")}`);
  if (!result.ok) process.exitCode = 1;
})().catch(error => { console.error(error.message); process.exitCode = 1; });
