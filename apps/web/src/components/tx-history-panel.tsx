"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { explorerTx } from "@/lib/config";
import { loadTxHistory, type TxRecord } from "@/lib/tx-history";
import { fetchApiMarketTx } from "@/lib/api";
import { Icon } from "./icon";
import { shortAddress } from "@/lib/market-utils";

const labels: Record<string, string> = {
  buyYes: "Bought YES",
  buyNo: "Bought NO",
  swap: "Swap",
  deposit: "Liquidity added",
  withdraw: "Liquidity withdrawn",
  redeem: "Pair redeemed",
  claimWinnings: "Winnings claimed",
  claimResiduals: "LP residuals claimed",
  createMarket: "Market created",
  pmamm_tx: "PM-AMM transaction",
  unknown_error: "Unclassified transaction",
  resolveMarket: "Market resolved",
  accrue: "Market accrual",
  resolveGroupLeg: "Group market leg resolved",
  attachLegToGroup: "Market attached to group",
};

function transactionLabel(record: TxRecord): string {
  const direction = record.metadata?.direction;
  const directionLabels: Record<string, string> = {
    UsdcToYes: "Bought YES",
    UsdcToNo: "Bought NO",
    YesToUsdc: "Sold YES",
    NoToUsdc: "Sold NO",
    YesToNo: "Swapped YES → NO",
    NoToYes: "Swapped NO → YES",
  };
  if (record.action === "swap" && direction) return directionLabels[direction] || "Swap";
  return labels[record.action] || record.action;
}

function displayAmount(record: TxRecord): string | null {
  if (record.amount) {
    const unit = record.action === "withdraw" ? "raw LP shares" : record.action === "redeem" || record.action === "claimWinnings" ? "tokens/pairs (raw units)" : "USDC";
    return `${record.amount} ${unit}`;
  }
  const raw = record.amountRaw || record.metadata?.collateral_volume_raw || record.metadata?.requested_amount_raw;
  if (!raw || !/^\d+$/.test(String(raw))) return null;
  const formatted = formatRawAmount(String(raw));
  if (!formatted) return null;
  if (record.action === "withdraw") return `${formatted} raw LP units`;
  if (record.action === "swap") return `${formatted} USDC volume`;
  return `${formatted} USDC`;
}

function formatRawAmount(value: string | null | undefined): string {
  if (!value || !/^\d+$/.test(value)) return "";

  const amount = Number(value) / 1_000_000;

  if (!Number.isFinite(amount)) return "";

  return amount.toLocaleString(undefined, {
    maximumFractionDigits: 6,
  });
}
export function TxHistoryPanel({ market }: { market?: string }) {
  const [rows, setRows] = useState<TxRecord[]>([]);
  const [source, setSource] = useState<"local" | "api">("local");
  const [filter, setFilter] = useState("all");
  useEffect(() => {
    let active = true;
    let running = false;
    const load = async () => {
      if (running) return;
      running = true;
      const local = loadTxHistory().filter(
        (r) => !market || r.market === market,
      );
      try {
        if (market) {
          const api = await fetchApiMarketTx(market, 30);
          if (active && api?.tx?.length) {
            const indexed: TxRecord[] = api.tx.map((t: any) => ({
              signature: t.signature,
              action: t.action || "pmamm_tx",
              market: t.market_pda,
              signer: t.signer || null,
              amountRaw: t.amount_raw ?? null,
              metadata: t.metadata || {},
              status:
                t.status === "failed" ||
                t.action === "unknown_error" ||
                t.raw?.err ||
                t.raw?.transaction_error
                  ? "failed"
                  : "confirmed",
              timestamp: t.block_time
                ? new Date(t.block_time).getTime()
                : new Date(t.ingested_at).getTime(),
            }));
            const merged = new Map(indexed.map((r) => [r.signature, r]));
            local.forEach((r) => {
              if (!merged.has(r.signature)) merged.set(r.signature, r);
            });
            setSource("api");
            setRows(
              [...merged.values()].sort((a, b) => b.timestamp - a.timestamp),
            );
            return;
          }
        }
        if (active) {
          setSource("local");
          setRows(local);
        }
      } catch {
        if (active) {
          setSource("local");
          setRows(local);
        }
      } finally {
        running = false;
      }
    };
    void load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [market]);
  const visible = rows.filter((r) => filter === "all" || r.status === filter);
  return (
    <section className="surface">
      <div className="panel-heading">
        <div>
          <h2>Transaction activity</h2>
          <p>
            {source === "api"
              ? "Indexed network activity + this browser"
              : "History on this device · all connected wallets"}
          </p>
        </div>
        <Icon name="activity" size={18} />
      </div>
      <div
        className="filter-tabs mb-4"
        role="group"
        aria-label="Filter transactions"
      >
        {["all", "confirmed", "failed"].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={filter === f ? "selected" : ""}
            aria-pressed={filter === f}
          >
            {f === "all" ? "All activity" : f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <div className="empty-state !border-0 !bg-none !px-2">
          <span className="empty-icon">
            <Icon name="activity" size={25} />
          </span>
          <h3>Your story starts with a position.</h3>
          <p>
            {filter === "all"
              ? "Your recent transactions will appear here after execution. Every on-chain signature is independently verifiable."
              : `No ${filter} transactions in this history.`}
          </p>
          {!market && (
            <Link href="/" className="button button-outline">
              Discover markets <Icon name="arrow" size={15} />
            </Link>
          )}
        </div>
      ) : (
        <div className="history-list">
          {visible.slice(0, 30).map((r) => (
            <div className="history-item" key={r.signature}>
              <span className={`history-icon ${r.status}`}>
                <Icon
                  name={r.status === "failed" ? "close" : "arrow"}
                  size={15}
                />
              </span>
              <div className="history-main">
                <strong>
                  {transactionLabel(r)}
                  {r.side && !r.action.startsWith("buy") && !r.metadata?.direction ? ` · ${r.side}` : ""}
                </strong>
                {displayAmount(r) && <p>{displayAmount(r)}</p>}
                {r.signer && <p>Signer {shortAddress(r.signer)}</p>}
                {r.market && <p>Market {shortAddress(r.market)}</p>}
                <a
                  href={explorerTx(r.signature)}
                  target="_blank"
                  rel="noreferrer"
                >
                  {shortAddress(r.signature)}
                  <Icon name="external" size={11} />
                </a>
                {r.error && <p className="!text-red-300">{r.error}</p>}
              </div>
              <span className={`history-status ${r.status}`}>
                {r.status}
                <span className="history-time">
                  {new Date(r.timestamp).toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                  })}
                  <br />
                  {new Date(r.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="data-note mt-4">
        Network indexing can lag. A submitted transaction is not a confirmed
        transaction.
      </p>
    </section>
  );
}
