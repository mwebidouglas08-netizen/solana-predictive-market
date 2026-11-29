export type MarketStatus = "active" | "ended" | "resolved";
export type MarketMeta = {
  source?: string;
  sourceId?: string;
  category?: string;
  region?: string;
  question?: string;
  name?: string;
  imageUrl?: string;
  sourceUrl?: string;
};
export function marketStatus(
  market: { resolved: boolean; endTs: string },
  now = Date.now(),
): MarketStatus {
  return market.resolved
    ? "resolved"
    : Number(market.endTs) * 1000 <= now
      ? "ended"
      : "active";
}
export function decodeMarketName(value: unknown): string | undefined {
  if (typeof value === "string")
    return value.replace(/\0/g, "").trim() || undefined;
  if (Array.isArray(value) || value instanceof Uint8Array) {
    return (
      new TextDecoder()
        .decode(new Uint8Array(value as number[]))
        .replace(/\0/g, "")
        .trim() || undefined
    );
  }
  return undefined;
}
export function shortAddress(address: string) {
  return `${address.slice(0, 5)}…${address.slice(-5)}`;
}
export function endLabel(endTs: string, now = Date.now()) {
  const delta = Number(endTs) * 1000 - now;
  if (!Number.isFinite(delta)) return "Date unavailable";
  if (delta <= 0) return "Awaiting resolution";
  const hours = Math.ceil(delta / 3600000);
  return hours < 24 ? `Ends in ${hours}h` : `Ends in ${Math.ceil(hours / 24)}d`;
}

