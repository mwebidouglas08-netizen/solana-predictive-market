"use client";

export type TxAction =
  | "swap"
  | "deposit"
  | "withdraw"
  | "redeem"
  | "claimWinnings"
  | "claimResiduals"
  | "createMarket";

export interface TxRecord {
  signature: string;
  action: TxAction;
  market?: string;
  amount?: string;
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
  localStorage.setItem(KEY, JSON.stringify(records.slice(0, MAX)));
}

export function upsertTx(record: TxRecord) {
  const all = loadTxHistory();
  const idx = all.findIndex((r) => r.signature === record.signature && r.timestamp === record.timestamp);
  const next = idx >= 0 ? all.map((r, i) => (i === idx ? record : r)) : [record, ...all];
  saveTxHistory(next);
  return next;
}
