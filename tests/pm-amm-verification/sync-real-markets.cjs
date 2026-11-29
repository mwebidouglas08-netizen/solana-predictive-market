/**
 * Fetch real-world active markets from Polymarket and create corresponding
 * devnet pm-AMM markets. Idempotent via local state and on-chain name check.
 */
const fs = require('fs');
const path = require('path');
const { Connection, Keypair, PublicKey } = require('@solana/web3.js');
const { AnchorProvider, Wallet } = require('@anchor-lang/core');
const { PmAmmClient } = require('@pm-amm/sdk');

const RPC = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const PROGRAM_ID = new PublicKey(process.env.PM_AMM_PROGRAM_ID || 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
const USDC_MINT = new PublicKey(process.env.PM_AMM_COLLATERAL_MINT || '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ');
const WALLET = process.env.WALLET || '/home/daggy/projects/prediction-perps/tests/pm-amm-verification/devnet-wallet.json';
const STATE_FILE = process.env.SYNC_STATE || '/home/daggy/projects/prediction-perps/reports/real-market-sync-state.json';
const MAX_CREATE = Number(process.env.MAX_CREATE || 10);
const DEPOSIT_USDC = Number(process.env.DEPOSIT_USDC || 1);

const REGIONS = [
  { tag: 'kenya', q: 'Kenya', limit: 20 },
  { tag: 'africa', q: 'Nigeria', limit: 15 },
  { tag: 'world', q: '', limit: 40 },
  { tag: 'politics', q: 'election', limit: 15 },
  { tag: 'crypto', q: 'Bitcoin', limit: 15 },
  { tag: 'sports', q: 'Premier League', limit: 10 },
];

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { created: {}, skipped: {} }; }
}
function saveState(s) { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); }

async function fetchPolymarketMarkets() {
  const seen = new Set();
  const out = [];
  for (const r of REGIONS) {
    const baseUrl = 'https://gamma-api.polymarket.com/markets?limit=' + r.limit + '&active=true&closed=false&archived=false';
    let items = [];
    try {
      const res = await fetch(baseUrl, { headers: { accept: 'application/json' } });
      if (res.ok) items = await res.json();
    } catch {}
    if (r.q) {
      try {
        const searchUrl = 'https://gamma-api.polymarket.com/public-search?q=' + encodeURIComponent(r.q) + '&limit_per_type=' + r.limit;
        const res2 = await fetch(searchUrl, { headers: { accept: 'application/json' } });
        if (res2.ok) {
          const s = await res2.json();
          for (const e of (s.events || [])) for (const m of (e.markets || [])) items.push(m);
        }
      } catch {}
    }
    for (const m of items) {
      if (!m || !m.question) continue;
      if (m.closed || m.archived || m.active === false) continue;
      const id = m.conditionId || m.id || m.slug;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ ...m, _region: r.tag });
    }
  }
  return out;
}

function toMarketName(question) {
  let name = String(question).replace(/\s+/g, ' ').trim();
  const enc = new TextEncoder();
  while (enc.encode(name).length > 64) name = name.slice(0, -1);
  return name.trim();
}

function parseYesProb(m) {
  try {
    const prices = typeof m.outcomePrices === 'string' ? JSON.parse(m.outcomePrices) : m.outcomePrices;
    if (Array.isArray(prices) && prices.length >= 2) {
      const yes = Number(prices[0]);
      if (Number.isFinite(yes) && yes > 0.01 && yes < 0.99) return Math.round(yes * 10000);
    }
  } catch {}
  return 5000;
}

function parseEndTs(m) {
  for (const c of [m.endDate, m.endDateIso, m.end_date]) {
    if (!c) continue;
    const t = Date.parse(c);
    if (Number.isFinite(t) && t > Date.now() + 3600_000) return Math.floor(t / 1000);
  }
  return Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
}

async function main() {
  const state = loadState();
  const conn = new Connection(RPC, 'confirmed');
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(WALLET, 'utf8'))));
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: 'confirmed' });
  const signer = PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
  const read = PmAmmClient.readOnly(conn, PROGRAM_ID, USDC_MINT);

  console.log('Fetching existing on-chain markets...');
  const existing = await read.fetchAllMarkets(443);
  const existingNames = new Set(existing.map(m => Buffer.from(m.account.name).toString('utf8').replace(/\0/g,'').trim().toLowerCase()));
  console.log('Existing on-chain:', existing.length);

  const candidates = await fetchPolymarketMarkets();
  console.log('Candidates:', candidates.length);

  let created = 0, skipped = 0, failed = 0;
  for (const m of candidates) {
    if (created >= MAX_CREATE) break;
    const key = String(m.conditionId || m.id || m.slug);
    if (state.created[key] || state.skipped[key]) { skipped++; continue; }
    const name = toMarketName(m.question);
    if (!name) { state.skipped[key] = 'empty-name'; skipped++; continue; }
    if (existingNames.has(name.toLowerCase())) { state.skipped[key] = 'name-exists'; skipped++; continue; }
    const initialPriceBps = Math.max(100, Math.min(9900, parseYesProb(m)));
    const endTs = parseEndTs(m);
    const durationSecs = Math.max(3600, endTs - Math.floor(Date.now() / 1000));
    try {
      console.log('Creating:', name, '|', m._region, '|', initialPriceBps);
      const res = await signer.send.createMarket({ name, durationSecs, initialPriceBps, depositUsdc: DEPOSIT_USDC, collateralMint: USDC_MINT });
      state.created[key] = { name, marketPda: res.marketPda, signature: res.signature, region: m._region, source: 'polymarket', question: m.question, ts: new Date().toISOString() };
      existingNames.add(name.toLowerCase());
      created++;
      console.log('  OK', res.marketPda);
      saveState(state);
    } catch (e) {
      failed++;
      const msg = e && e.message ? e.message : String(e);
      console.error('  FAIL', msg);
      state.skipped[key] = 'error:' + msg.slice(0, 120);
      saveState(state);
    }
  }
  saveState(state);
  console.log(JSON.stringify({ created, skipped, failed, totalOnChainApprox: existing.length + created }));
}
main().catch(e => { console.error(e); process.exit(1); });
