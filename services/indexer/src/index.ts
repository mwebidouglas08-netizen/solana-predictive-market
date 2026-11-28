import "dotenv/config";
import { collectSignatures } from "./pagination.js";
import { createClient } from "@supabase/supabase-js";
import { Connection, PublicKey } from "@solana/web3.js";
import { createReadOnlyPmAmmClient, computeMarketState } from "@prediction-perps/pm-amm-sdk";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RPC_URL = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = process.env.PM_AMM_PROGRAM_ID || "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
const COLLATERAL_MINT = process.env.PM_AMM_COLLATERAL_MINT || "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
function positiveInt(name: string, fallback: number, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(process.env[name] || fallback);
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw new Error(`Invalid ${name}`);
  return n;
}
const POLL_MS = positiveInt("INDEXER_POLL_MS", 15000);
const TX_LIMIT = positiveInt("INDEXER_TX_LIMIT", 100, 1000);
const SNAPSHOT_INTERVAL_MS = Math.max(1000, positiveInt("INDEXER_SNAPSHOT_INTERVAL_MS", 60000));

let lastSnapshotAt = 0;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Indexer requires service role for writes.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const connection = new Connection(RPC_URL, "confirmed");
const pm = createReadOnlyPmAmmClient({ rpcUrl: RPC_URL, programId: PROGRAM_ID, collateralMint: COLLATERAL_MINT });

async function getCursor(id: string) {
  const { data, error } = await supabase.from("indexer_cursors").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}
async function setCursor(id: string, patch: Record<string, any>) {
  const { error } = await supabase.from("indexer_cursors").upsert({ id, ...patch, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw error;
}

async function upsertMarkets() {
  const markets = await pm.fetchAllMarkets(443);
  const now = new Date().toISOString();
  const slice = markets.filter(m => m.account.collateralMint.toBase58() === COLLATERAL_MINT);
  const slot = await connection.getSlot("confirmed");
  const captureSnapshots = Date.now() - lastSnapshotAt >= SNAPSHOT_INTERVAL_MS;
  for (const m of slice) {
    const acct: any = m.account;
    const pda = m.publicKey.toBase58();
    const s = computeMarketState(acct);
      const row = {
        market_pda: pda,
        market_id: acct.marketId.toString(),
        market_name: new TextDecoder().decode(new Uint8Array(acct.name || [])).replace(/\0/g, "").trim() || null,
        authority: acct.authority.toBase58(),
        collateral_mint: acct.collateralMint.toBase58(),
        yes_mint: acct.yesMint.toBase58(),
        no_mint: acct.noMint.toBase58(),
        vault: acct.vault.toBase58(),
        end_ts: new Date(Number(acct.endTs.toString()) * 1000).toISOString(),
        initial_price_bps: acct.initialPriceBps,
        resolved: acct.resolved,
        winning_side: acct.winningSide,
        updated_at: now,
      };
      const { error } = await supabase.from("markets").upsert(row, { onConflict: "market_pda" });
      if (error) throw error;
      // Best-effort: preserve existing metadata; only seed source=onchain if missing.
      await supabase.from("market_metadata").upsert({ market_pda: pda, source: "onchain", updated_at: now }, { onConflict: "market_pda", ignoreDuplicates: true });
      if (captureSnapshots) {
      const { error: snapErr } = await supabase.from("market_snapshots").insert({
        market_pda: pda, slot, signature: null, yes_price: s.yesPrice, no_price: s.noPrice, reserve_yes: s.x, reserve_no: s.y, l_eff: s.lEff, captured_at: now,
      });
      if (snapErr) throw snapErr;
    }
  }
  await setCursor("pmamm-markets", { last_slot: slot, last_signature: null });
  if (captureSnapshots) lastSnapshotAt = Date.now();
  return { indexed: slice.length, total: markets.length };
}

async function ingestMarketTx(marketPda: string) {
  const cursorId = `tx:${marketPda}`;
  const cursor = await getCursor(cursorId);
  const sigs = await collectSignatures(
    (options) => connection.getSignaturesForAddress(new PublicKey(marketPda), options),
    TX_LIMIT, cursor?.last_signature || undefined,
  );
  const ordered = sigs.slice().reverse();
  for (const s of ordered) {
    const row = {
      signature: s.signature,
      slot: s.slot,
      block_time: s.blockTime ? new Date(s.blockTime * 1000).toISOString() : null,
      market_pda: marketPda,
      signer: null,
      action: s.err ? "unknown_error" : "pmamm_tx",
      raw: s as any,
      ingested_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("tx_events").upsert(row, { onConflict: "signature" });
    if (error) throw error;
  }
  const newest = sigs[0]?.signature;
  if (newest) await setCursor(cursorId, { last_signature: newest, last_slot: sigs[0]?.slot ?? null });
  return { marketPda, ingested: ordered.length };
}

async function ingestTxForTopMarkets() {
  const markets: { market_pda: string }[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("markets").select("market_pda").order("market_pda").range(offset, offset + 499);
    if (error) throw error;
    markets.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  let total = 0;
  for (const m of markets || []) {
    try { total += (await ingestMarketTx(m.market_pda)).ingested; }
    catch (e: any) { console.warn("tx ingest failed", m.market_pda, e?.message || e); }
  }
  return total;
}

let shutdownRequested = false;
let sleepTimer: ReturnType<typeof setTimeout> | undefined;
let finishSleep: (() => void) | undefined;

function requestShutdown(signal: string) {
  if (shutdownRequested) return;

  console.log(`Received ${signal}. Stopping indexer after the current operation.`);
  shutdownRequested = true;

  if (sleepTimer) {
    clearTimeout(sleepTimer);
    sleepTimer = undefined;
    finishSleep?.();
    finishSleep = undefined;
  }
}

process.on("SIGTERM", () => requestShutdown("SIGTERM"));
process.on("SIGINT", () => requestShutdown("SIGINT"));

function waitForNextPoll(): Promise<void> {
  return new Promise((resolve) => {
    finishSleep = resolve;

    sleepTimer = setTimeout(() => {
      sleepTimer = undefined;
      finishSleep = undefined;
      resolve();
    }, POLL_MS);
  });
}

async function main() {
  console.log("pm-amm indexer starting", {
    RPC_URL,
    PROGRAM_ID,
    POLL_MS,
    SNAPSHOT_INTERVAL_MS,
  });

  while (!shutdownRequested) {
    try {
      const m = await upsertMarkets();
      const tx = await ingestTxForTopMarkets();

      console.log(
        `indexed markets=${m.indexed}/${m.total} tx_ingested=${tx}`
      );
    } catch (e) {
      console.error("indexer loop error", e);
    }

    if (!shutdownRequested) {
      await waitForNextPoll();
    }
  }

  console.log("pm-amm indexer stopped cleanly.");
}

main().catch((e) => {
  console.error("Fatal indexer error:", e);
  process.exitCode = 1;
});
