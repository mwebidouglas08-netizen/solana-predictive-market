import "dotenv/config";

import { collectSignatures } from "./pagination.js";
import { createClient } from "@supabase/supabase-js";
import { Connection, PublicKey } from "@solana/web3.js";
import {
  createReadOnlyPmAmmClient,
  computeMarketState,
} from "@prediction-perps/pm-amm-sdk";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const RPC_URL =
  process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";

const PROGRAM_ID =
  process.env.PM_AMM_PROGRAM_ID ||
  "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";

const COLLATERAL_MINT =
  process.env.PM_AMM_COLLATERAL_MINT ||
  "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";

function positiveInt(
  name: string,
  fallback: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const value = Number(process.env[name] || fallback);

  if (
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > max
  ) {
    throw new Error(`Invalid ${name}: expected an integer between 1 and ${max}`);
  }

  return value;
}

const POLL_MS = positiveInt("INDEXER_POLL_MS", 15000);
const TX_LIMIT = positiveInt("INDEXER_TX_LIMIT", 100, 1000);
const MARKETS_PER_CYCLE = positiveInt(
  "INDEXER_MARKETS_PER_CYCLE",
  25,
  500,
);
const DB_BATCH_SIZE = positiveInt("INDEXER_DB_BATCH_SIZE", 100, 500);
const MARKET_REFRESH_MS = positiveInt(
  "INDEXER_MARKET_REFRESH_MS",
  60000,
);
const SNAPSHOT_INTERVAL_MS = positiveInt(
  "INDEXER_SNAPSHOT_INTERVAL_MS",
  60000,
);

const RUN_ONCE = process.env.INDEXER_RUN_ONCE === "true";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Indexer requires service-role access.",
  );
  process.exit(1);
}

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false },
  },
);

const connection = new Connection(RPC_URL, "confirmed");

const pm = createReadOnlyPmAmmClient({
  rpcUrl: RPC_URL,
  programId: PROGRAM_ID,
  collateralMint: COLLATERAL_MINT,
});

type CursorRow = {
  id: string;
  last_signature: string | null;
  last_slot: number | null;
  metadata: Record<string, any> | null;
};

type SignatureInfo = {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown;
};

type MarketRecord = {
  market_pda: string;
};

let lastMarketRefreshAt = 0;
let lastSnapshotAt = 0;

let shutdownRequested = false;
let sleepTimer: ReturnType<typeof setTimeout> | undefined;
let finishSleep: (() => void) | undefined;

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];

  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }

  return result;
}

async function getCursor(id: string): Promise<CursorRow | null> {
  const { data, error } = await supabase
    .from("indexer_cursors")
    .select("id,last_signature,last_slot,metadata")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;

  return data as CursorRow | null;
}

async function setCursor(
  id: string,
  patch: {
    last_signature?: string | null;
    last_slot?: number | null;
    metadata?: Record<string, any>;
  },
): Promise<void> {
  const { error } = await supabase
    .from("indexer_cursors")
    .upsert(
      {
        id,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );

  if (error) throw error;
}

async function upsertInBatches(
  table: string,
  rows: Record<string, any>[],
  conflictColumn: string,
  options?: { ignoreDuplicates?: boolean },
): Promise<void> {
  for (const batch of chunks(rows, DB_BATCH_SIZE)) {
    const { error } = await supabase
      .from(table)
      .upsert(batch, {
        onConflict: conflictColumn,
        ignoreDuplicates: options?.ignoreDuplicates ?? false,
      });

    if (error) {
      throw new Error(`${table} upsert failed: ${error.message}`);
    }
  }
}

async function insertSnapshotBatches(
  rows: Record<string, any>[],
): Promise<void> {
  for (const batch of chunks(rows, DB_BATCH_SIZE)) {
    const { error } = await supabase
      .from("market_snapshots")
      .upsert(batch, {
        onConflict: "market_pda,slot",
        ignoreDuplicates: true,
      });

    if (error) {
      throw new Error(`market_snapshots upsert failed: ${error.message}`);
    }
  }
}

async function loadAllMarkets(): Promise<MarketRecord[]> {
  const markets: MarketRecord[] = [];

  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from("markets")
      .select("market_pda")
      .order("market_pda")
      .range(offset, offset + 499);

    if (error) throw error;

    markets.push(...((data || []) as MarketRecord[]));

    if (!data || data.length < 500) break;
  }

  return markets;
}

/**
 * Refresh on-chain market accounts and persist them in batches.
 * Metadata rows are inserted only when missing, preserving user-edited metadata.
 */
async function refreshMarkets(): Promise<{
  indexed: number;
  total: number;
  snapshots: number;
}> {
  const markets = await pm.fetchAllMarkets(443);

  const matchingMarkets = markets.filter(
    (market) =>
      market.account.collateralMint.toBase58() === COLLATERAL_MINT,
  );

  const now = new Date().toISOString();
  const slot = await connection.getSlot("confirmed");
  const captureSnapshots =
    Date.now() - lastSnapshotAt >= SNAPSHOT_INTERVAL_MS;

  const marketRows: Record<string, any>[] = [];
  const metadataRows: Record<string, any>[] = [];
  const snapshotRows: Record<string, any>[] = [];

  for (const market of matchingMarkets) {
    const account: any = market.account;
    const marketPda = market.publicKey.toBase58();
    const state = computeMarketState(account);

    const endTimestamp = Number(account.endTs.toString());

    if (!Number.isFinite(endTimestamp)) {
      throw new Error(`Invalid end timestamp for market ${marketPda}`);
    }

    marketRows.push({
      market_pda: marketPda,
      market_id: account.marketId.toString(),
      market_name:
        new TextDecoder()
          .decode(new Uint8Array(account.name || []))
          .replace(/\0/g, "")
          .trim() || null,
      authority: account.authority.toBase58(),
      collateral_mint: account.collateralMint.toBase58(),
      yes_mint: account.yesMint.toBase58(),
      no_mint: account.noMint.toBase58(),
      vault: account.vault.toBase58(),
      end_ts: new Date(endTimestamp * 1000).toISOString(),
      initial_price_bps: account.initialPriceBps,
      resolved: account.resolved,
      winning_side: account.winningSide,
      updated_at: now,
    });

    metadataRows.push({
      market_pda: marketPda,
      source: "onchain",
      updated_at: now,
    });

    if (captureSnapshots) {
      snapshotRows.push({
        market_pda: marketPda,
        slot,
        signature: null,
        yes_price: state.yesPrice,
        no_price: state.noPrice,
        reserve_yes: state.x,
        reserve_no: state.y,
        l_eff: state.lEff,
        captured_at: now,
      });
    }
  }

  await upsertInBatches(
    "markets",
    marketRows,
    "market_pda",
  );

  await upsertInBatches(
    "market_metadata",
    metadataRows,
    "market_pda",
    { ignoreDuplicates: true },
  );

  if (snapshotRows.length > 0) {
    await insertSnapshotBatches(snapshotRows);
    lastSnapshotAt = Date.now();
  }

  await setCursor("pmamm-markets", {
    last_slot: slot,
    last_signature: null,
    metadata: {
      indexed_markets: matchingMarkets.length,
      total_program_markets: markets.length,
      refreshed_at: now,
    },
  });

  lastMarketRefreshAt = Date.now();

  return {
    indexed: matchingMarkets.length,
    total: markets.length,
    snapshots: snapshotRows.length,
  };
}

function toTransactionRows(
  signatures: SignatureInfo[],
  marketPda: string,
): Record<string, any>[] {
  const ingestedAt = new Date().toISOString();

  return signatures.map((signature) => ({
    signature: signature.signature,
    slot: signature.slot,
    block_time: signature.blockTime
      ? new Date(signature.blockTime * 1000).toISOString()
      : null,
    market_pda: marketPda,
    signer: null,
    action: signature.err ? "unknown_error" : "pmamm_tx",
    raw: signature as any,
    ingested_at: ingestedAt,
  }));
}

async function persistSignatures(
  marketPda: string,
  signatures: SignatureInfo[],
): Promise<void> {
  if (signatures.length === 0) return;

  const rows = toTransactionRows(signatures, marketPda);

  await upsertInBatches(
    "tx_events",
    rows,
    "signature,market_pda",
  );
}

/**
 * Initialize the live cursor at the current chain head.
 * Historical indexing starts independently from the newest available signature.
 */
async function initializeMarketCursor(
  marketPda: string,
): Promise<CursorRow> {
  const cursorId = `tx:${marketPda}`;
  const existing = await getCursor(cursorId);

  if (existing) return existing;

  const newest = await connection.getSignaturesForAddress(
    new PublicKey(marketPda),
    { limit: 1 },
    "confirmed",
  );

  const head = newest[0];

  const initialCursor: CursorRow = {
    id: cursorId,
    last_signature: head?.signature ?? null,
    last_slot: head?.slot ?? null,
    metadata: {
      backfill_before: null,
      backfill_complete: false,
      backfill_batches: 0,
      backfill_transactions: 0,
      backfill_started_at: new Date().toISOString(),
    },
  };

  await setCursor(cursorId, {
    last_signature: initialCursor.last_signature,
    last_slot: initialCursor.last_slot,
    metadata: initialCursor.metadata || {},
  });

  return initialCursor;
}

/**
 * Live sync is independent from historical backfill.
 * All pages newer than the saved live cursor are fetched before advancing it.
 */
async function syncLiveTransactions(
  marketPda: string,
  cursor: CursorRow,
): Promise<number> {
  // While historical backfill is incomplete, a null live cursor must
  // not trigger an unbounded scan. Historical indexing handles this market.
  // A market with no historical activity can still receive its first
  // transaction later. Check only the latest signature, never its full history.
  if (!cursor.last_signature) {
    const latest = await connection.getSignaturesForAddress(
      new PublicKey(marketPda),
      { limit: 1 },
      "confirmed",
    );

    if (latest.length === 0) return 0;

    await persistSignatures(marketPda, latest as SignatureInfo[]);

    await setCursor(`tx:${marketPda}`, {
      last_signature: latest[0].signature,
      last_slot: latest[0].slot,
      metadata: cursor.metadata || {},
    });

    return 1;
  }

  const signatures = await collectSignatures<SignatureInfo>(
    (options) =>
      connection.getSignaturesForAddress(
        new PublicKey(marketPda),
        options,
        "confirmed",
      ) as Promise<SignatureInfo[]>,
    TX_LIMIT,
    cursor.last_signature || undefined,
  );

  if (signatures.length === 0) return 0;

  // The RPC returns newest first. Persist oldest first.
  const ordered = signatures.slice().reverse();

  await persistSignatures(marketPda, ordered);

  // Advance only after every returned transaction has been persisted.
  const newest = signatures[0];

  await setCursor(`tx:${marketPda}`, {
    last_signature: newest.signature,
    last_slot: newest.slot,
    metadata: cursor.metadata || {},
  });

  return ordered.length;
}

/**
 * Historical backfill advances by exactly one RPC page per selected market.
 * The checkpoint moves only after the corresponding database write succeeds.
 */
async function backfillMarketTransactions(
  marketPda: string,
  cursor: CursorRow,
): Promise<{
  ingested: number;
  complete: boolean;
}> {
  const metadata = { ...(cursor.metadata || {}) };

  if (metadata.backfill_complete === true) {
    return { ingested: 0, complete: true };
  }

  const options: {
    limit: number;
    before?: string;
  } = {
    limit: TX_LIMIT,
  };

  if (typeof metadata.backfill_before === "string") {
    options.before = metadata.backfill_before;
  }

  const page = await connection.getSignaturesForAddress(
    new PublicKey(marketPda),
    options,
    "confirmed",
  ) as SignatureInfo[];

  if (page.length === 0) {
    metadata.backfill_complete = true;
    metadata.backfill_completed_at = new Date().toISOString();

    await setCursor(`tx:${marketPda}`, {
      metadata,
    });

    return { ingested: 0, complete: true };
  }

  // Persist the page before changing its historical checkpoint.
  await persistSignatures(marketPda, page.slice().reverse());

  const newest = page[0];
  const oldest = page[page.length - 1];

  // If the market had no activity when its cursor was created,
  // establish its live boundary from this first non-empty history page.
  const cursorPatch: {
    last_signature?: string | null;
    last_slot?: number | null;
    metadata: Record<string, any>;
  } = { metadata };

  if (!cursor.last_signature) {
    cursorPatch.last_signature = newest.signature;
    cursorPatch.last_slot = newest.slot;
  }

  metadata.backfill_before = oldest.signature;
  metadata.backfill_batches =
    Number(metadata.backfill_batches || 0) + 1;
  metadata.backfill_transactions =
    Number(metadata.backfill_transactions || 0) + page.length;
  metadata.last_backfill_at = new Date().toISOString();

  // A short page means the RPC has returned the oldest available page.
  if (page.length < TX_LIMIT) {
    metadata.backfill_complete = true;
    metadata.backfill_completed_at = new Date().toISOString();
  }

  cursorPatch.metadata = metadata;

  await setCursor(`tx:${marketPda}`, cursorPatch);

  return {
    ingested: page.length,
    complete: metadata.backfill_complete === true,
  };
}

/**
 * Persistent round-robin scheduling prevents the first markets from
 * monopolizing every cycle, including after an indexer restart.
 */
async function selectMarketsForCycle(
  markets: MarketRecord[],
): Promise<{
  selected: MarketRecord[];
  nextOffset: number;
}> {
  if (markets.length === 0) {
    return { selected: [], nextOffset: 0 };
  }

  const scheduler = await getCursor("scheduler:transactions");
  const storedOffset = Number(
    scheduler?.metadata?.next_offset ?? 0,
  );

  const start =
    Number.isSafeInteger(storedOffset) && storedOffset >= 0
      ? storedOffset % markets.length
      : 0;

  const count = Math.min(MARKETS_PER_CYCLE, markets.length);
  const selected: MarketRecord[] = [];

  for (let i = 0; i < count; i++) {
    selected.push(markets[(start + i) % markets.length]);
  }

  return {
    selected,
    nextOffset: (start + count) % markets.length,
  };
}

async function processTransactionMarkets(): Promise<{
  marketsProcessed: number;
  liveTransactions: number;
  historicalTransactions: number;
  historicalComplete: number;
  failures: number;
}> {
  const markets = await loadAllMarkets();

  if (markets.length === 0) {
    return {
      marketsProcessed: 0,
      liveTransactions: 0,
      historicalTransactions: 0,
      historicalComplete: 0,
      failures: 0,
    };
  }

  const { selected, nextOffset } =
    await selectMarketsForCycle(markets);

  let liveTransactions = 0;
  let historicalTransactions = 0;
  let historicalComplete = 0;
  let failures = 0;

  for (const market of selected) {
    const marketPda = market.market_pda;

    try {
      let cursor = await initializeMarketCursor(marketPda);

      liveTransactions += await syncLiveTransactions(
        marketPda,
        cursor,
      );

      // Reload because live sync may have updated the cursor.
      cursor = (await getCursor(`tx:${marketPda}`)) || cursor;

      const backfill = await backfillMarketTransactions(
        marketPda,
        cursor,
      );

      historicalTransactions += backfill.ingested;

      if (backfill.complete) {
        historicalComplete++;
      }
    } catch (error: any) {
      failures++;

      console.error(
        "Transaction indexing failed",
        marketPda,
        error?.message || error,
      );
    }
  }

  // Move the scheduler only after the selected batch has been attempted.
  // Individual market failures retain their own unchanged transaction cursors.
  await setCursor("scheduler:transactions", {
    metadata: {
      next_offset: nextOffset,
      market_count: markets.length,
      updated_at: new Date().toISOString(),
    },
  });

  return {
    marketsProcessed: selected.length,
    liveTransactions,
    historicalTransactions,
    historicalComplete,
    failures,
  };
}

function requestShutdown(signal: string): void {
  if (shutdownRequested) return;

  console.log(
    `Received ${signal}. Stopping after the current operation.`,
  );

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

async function main(): Promise<void> {
  console.log("PM-AMM indexer starting", {
    rpc: RPC_URL.replace(/\?.*$/, "?api-key=[REDACTED]"),
    programId: PROGRAM_ID,
    collateralMint: COLLATERAL_MINT,
    pollMs: POLL_MS,
    transactionPageSize: TX_LIMIT,
    marketsPerCycle: MARKETS_PER_CYCLE,
    databaseBatchSize: DB_BATCH_SIZE,
    marketRefreshMs: MARKET_REFRESH_MS,
  });

  while (!shutdownRequested) {
    try {
      let marketRefresh:
        | { indexed: number; total: number; snapshots: number }
        | null = null;

      if (
        lastMarketRefreshAt === 0 ||
        Date.now() - lastMarketRefreshAt >= MARKET_REFRESH_MS
      ) {
        marketRefresh = await refreshMarkets();
      }

      const tx = await processTransactionMarkets();

      console.log("Indexer cycle completed", {
        marketRefresh,
        ...tx,
      });

      if (tx.failures > 0) {
        process.exitCode = 1;
      }
    } catch (error) {
      console.error("Indexer cycle error:", error);

      if (RUN_ONCE) {
        process.exitCode = 1;
        break;
      }
    }

    if (RUN_ONCE) break;

    if (!shutdownRequested) {
      await waitForNextPoll();
    }
  }

  console.log("PM-AMM indexer stopped cleanly.");
}

main().catch((error) => {
  console.error("Fatal indexer error:", error);
  process.exitCode = 1;
});
