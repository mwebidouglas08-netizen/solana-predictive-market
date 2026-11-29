import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_METHODS = new Set([
  "getAccountInfo","getMultipleAccounts","getProgramAccounts","getTokenAccountBalance","getBalance",
  "getLatestBlockhash","getBlockHeight","getGenesisHash","getVersion","getHealth","getSlot",
  "sendTransaction","simulateTransaction","getSignatureStatuses","getTransaction","getRecentPrioritizationFees",
  "getMinimumBalanceForRentExemption","getFeeForMessage",
]);
const FALLBACK_RPC = "https://api.devnet.solana.com";

async function forward(upstream: string, body: unknown) {
  const r = await fetch(upstream, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  const text = await r.text();
  return { status: r.status, text, contentType: r.headers.get("content-type") || "application/json" };
}

export async function POST(req: NextRequest) {
  const configured = (process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC_URL || FALLBACK_RPC).trim();
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }
  const items = Array.isArray(body) ? body : [body];
  if (!items.length || !items.every((b: any) => typeof b?.method === "string" && ALLOWED_METHODS.has(b.method))) {
    return NextResponse.json({ error: "method not allowed" }, { status: 400 });
  }
  const upstreams = configured === FALLBACK_RPC ? [configured] : [configured, FALLBACK_RPC];
  let lastError = "unknown";
  for (const upstream of upstreams) {
    try {
      const out = await forward(upstream, body);
      if (out.status < 500) return new NextResponse(out.text, { status: out.status, headers: { "content-type": out.contentType } });
      lastError = `upstream ${out.status}`;
    } catch (e) {
      lastError = e instanceof Error ? e.message : "unknown";
      console.error("RPC proxy upstream failed", { upstream: upstream.includes("api-key") ? "[redacted]" : upstream, error: lastError });
    }
  }
  return NextResponse.json({ error: "RPC upstream unavailable", detail: lastError }, { status: 503 });
}
