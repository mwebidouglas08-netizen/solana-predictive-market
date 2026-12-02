"use client";

export type TxAction =
  | "swap"
  | "deposit"
  | "withdraw"
  | "redeem"
  | "claimWinnings"
  | "claimResiduals"
  | "createMarket"
  | "resolveMarket"
  | "accrue"
  | "resolveGroupLeg"
  | "attachLegToGroup"
  | "pmamm_tx"
  | "unknown_error";

export interface TxRecord {
  signature: string;
  action: TxAction;
  market?: string;
  amount?: string;
  amountRaw?: string | null;
  signer?: string | null;
  metadata?: Record<string, any>;
  side?: string;
  status: "submitted" | "confirmed" | "failed";
  timestamp: number;
  error?: string;
}

const KEY = "pp:tx-history:v1";
const MAX = 100;

export function loadTxHistory(): TxRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTxHistory(records: TxRecord[]) {
  if (typeof window === "undefined") return;
  // A storage quota/privacy error must never turn a confirmed transaction into a failure.
  try { localStorage.setItem(KEY, JSON.stringify(records.slice(0, MAX))); } catch {}
}

export function upsertTx(record: TxRecord) {
  const all = loadTxHistory();
  const idx = all.findIndex((r) => r.signature === record.signature);
  const next = idx >= 0 ? all.map((r, i) => (i === idx ? record : r)) : [record, ...all];
  saveTxHistory(next);
  return next;
}
