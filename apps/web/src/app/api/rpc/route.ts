import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_METHODS = new Set([
  "getAccountInfo","getMultipleAccounts","getProgramAccounts","getTokenAccountBalance","getBalance",
  "getLatestBlockhash","getBlockHeight","getGenesisHash","getVersion","getHealth","getSlot",
  "sendTransaction","simulateTransaction","getSignatureStatuses","getTransaction","getRecentPrioritizationFees",
  "getMinimumBalanceForRentExemption","getFeeForMessage",
]);

export async function POST(req: NextRequest) {
  const upstream = (process.env.SOLANA_RPC_URL || process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com").trim();
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid json" }, { status: 400 }); }
  const items = Array.isArray(body) ? body : [body];
  if (!items.length || !items.every((b: any) => typeof b?.method === "string" && ALLOWED_METHODS.has(b.method))) {
    return NextResponse.json({ error: "method not allowed" }, { status: 400 });
  }
  try {
    const r = await fetch(upstream, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    const text = await r.text();
    return new NextResponse(text, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json" } });
  } catch (e) {
    console.error("RPC proxy failed", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "RPC upstream unavailable" }, { status: 503 });
  }
}
