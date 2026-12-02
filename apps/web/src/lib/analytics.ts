import { API_URL } from "./api";

export type AnalyticsSummary = {
  totalMarkets: number;
  activeMarkets: number;
  resolvedMarkets: number;
  totalTx: number;
  confirmedTx: number;
  failedTx: number;
  uniqueSigners: number;
  swaps: number;
  usdcVolume: number;
  daoFees: number;
  creatorFees: number;
  totalFees: number;
  liquidityDeposits: number;
  liquidityWithdrawals: number;
  claims: number;
  redeems: number;
  creates: number;
};

type AnalyticsEvent = {
  action?: string;
  signer?: string | null;
  amount_raw?: string | number | null;
  metadata?: Record<string, any> | null;
};

type AnalyticsTransaction = {
  signature?: string;
  status?: string;
  action?: string;
  signer?: string | null;
  metadata?: Record<string, any> | null;
};

function rawAmount(value: unknown): bigint {
  if (value === null || value === undefined) return 0n;

  try {
    const amount = BigInt(String(value));
    return amount > 0n ? amount : 0n;
  } catch {
    return 0n;
  }
}

function usdc(raw: bigint): number {
  return Number(raw) / 1_000_000;
}

export function summarizeAnalytics(
  markets: any[],
  transactions: AnalyticsTransaction[],
  now = Date.now(),
): AnalyticsSummary {
  const totalMarkets = markets.length;

  const resolvedMarkets = markets.filter(
    (market) => market.resolved,
  ).length;

  const activeMarkets = markets.filter(
    (market) =>
      !market.resolved &&
      new Date(market.end_ts).getTime() > now,
  ).length;

  const transactionSignatures = new Set<string>();
  const confirmedSignatures = new Set<string>();
  const failedSignatures = new Set<string>();
  const signers = new Set<string>();

  let swaps = 0;
  let liquidityDeposits = 0;
  let liquidityWithdrawals = 0;
  let claims = 0;
  let redeems = 0;
  let creates = 0;

  let volumeRaw = 0n;
  let daoFeesRaw = 0n;
  let creatorFeesRaw = 0n;

  transactions.forEach((transaction, rowIndex) => {
    const signature = transaction.signature || `row:${rowIndex}`;
    transactionSignatures.add(signature);

    if (transaction.status === "failed") {
      failedSignatures.add(signature);
      return;
    }

    if (
      transaction.action === "unknown_error" ||
      transaction.action === "unrelated_tx"
    ) {
      return;
    }

    confirmedSignatures.add(signature);

    const storedEvents = transaction.metadata?.events;

    const events: AnalyticsEvent[] =
      Array.isArray(storedEvents) && storedEvents.length > 0
        ? storedEvents
        : [{
            action: transaction.action,
            signer: transaction.signer,
            metadata: transaction.metadata,
          }];

    for (const event of events) {
      const signer = event.signer || transaction.signer;
      if (signer) signers.add(signer);

      const metadata = event.metadata || {};

      if (event.action === "swap") {
        swaps += 1;
        volumeRaw += rawAmount(metadata.collateral_volume_raw);
        daoFeesRaw += rawAmount(metadata.dao_fee_raw);
        creatorFeesRaw += rawAmount(metadata.creator_fee_raw);
      }

      if (event.action === "deposit") liquidityDeposits += 1;
      if (event.action === "withdraw") liquidityWithdrawals += 1;

      if (
        event.action === "claimWinnings" ||
        event.action === "claimResiduals"
      ) {
        claims += 1;
      }

      if (event.action === "redeem") redeems += 1;
      if (event.action === "createMarket") creates += 1;
    }
  });

  const daoFees = usdc(daoFeesRaw);
  const creatorFees = usdc(creatorFeesRaw);

  return {
    totalMarkets,
    activeMarkets,
    resolvedMarkets,
    totalTx: transactionSignatures.size,
    confirmedTx: confirmedSignatures.size,
    failedTx: failedSignatures.size,
    uniqueSigners: signers.size,
    swaps,
    usdcVolume: usdc(volumeRaw),
    daoFees,
    creatorFees,
    totalFees: daoFees + creatorFees,
    liquidityDeposits,
    liquidityWithdrawals,
    claims,
    redeems,
    creates,
  };
}

export async function fetchAnalytics(): Promise<AnalyticsSummary | null> {
  const [marketsRes, txRes] = await Promise.all([
    fetch(`${API_URL}/markets?limit=200`, {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    }),
    fetch(`${API_URL}/analytics`, {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    }).catch(() => null),
  ]);

  if (!marketsRes.ok) {
    throw new Error(`Analytics markets failed: ${marketsRes.status}`);
  }

  const marketsJson = await marketsRes.json();
  const markets = marketsJson.markets || [];

  let transactions: AnalyticsTransaction[] = [];

  if (txRes?.ok) {
    const json = await txRes.json();
    transactions = json.tx || json.events || [];
  }

  return summarizeAnalytics(markets, transactions);
}
