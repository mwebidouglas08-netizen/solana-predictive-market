import { COLLATERAL_MINT } from "@/lib/config";
import { NextRequest, NextResponse } from "next/server";
import { SUPABASE_PROJECT_URL, SUPABASE_PUBLISHABLE_KEY } from "@/lib/supabase-project";

export const dynamic = "force-dynamic";
const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Read-only allowlisted queries; no user-supplied PostgREST expressions or privileged keys.
export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const limitText = request.nextUrl.searchParams.get("limit") ?? "50";
  const offsetText = request.nextUrl.searchParams.get("offset") ?? "0";

  if (!/^\d+$/.test(limitText) || Number(limitText) < 1 || Number(limitText) > 200) {
    return NextResponse.json({ error: "limit must be an integer from 1 to 200" }, { status: 400 });
  }

  if (!/^\d+$/.test(offsetText) || !Number.isSafeInteger(Number(offsetText)) || Number(offsetText) > 1000000) {
    return NextResponse.json({ error: "invalid offset" }, { status: 400 });
  }

  const query = new URLSearchParams({ select: "*", limit: limitText });
  let table: string;
  let field: string;
  if (path.length === 1 && path[0] === "health") {
    table = "markets"; field = "health"; query.set("select", "market_pda"); query.set("limit", "1");
  } else if (path.length === 1 && path[0] === "markets") {
    table = "markets"; field = "markets";
    query.set("select", "market_pda,market_id,market_name,authority,collateral_mint,yes_mint,no_mint,vault,end_ts,initial_price_bps,resolved,winning_side,updated_at");
    query.set("collateral_mint", `eq.${COLLATERAL_MINT}`);
    query.set("order", "market_pda.asc");
    query.set("offset", offsetText);
    const resolved = request.nextUrl.searchParams.get("resolved");
    if (resolved !== null) {
      if (!["true", "false"].includes(resolved)) return NextResponse.json({ error: "invalid resolved filter" }, { status: 400 });
      query.set("resolved", `eq.${resolved}`);
    }
  } else if (path.length === 1 && path[0] === "analytics") {
    table = "tx_events"; field = "tx";
    query.set("select", "signature,action,status,amount_raw,metadata,block_time,market_pda,signer");
    query.set("order", "block_time.desc.nullslast");
    query.set("limit", "1000");
  } else if (path.length === 3 && path[0] === "markets" && address.test(path[1]) && path[2] === "tx") {
    table = "tx_events"; field = "tx";
    query.set("market_pda", `eq.${path[1]}`); query.set("order", "block_time.desc.nullslast");
  } else if (path.length === 2 && path[0] === "positions" && address.test(path[1])) {
    table = "positions"; field = "positions"; query.set("owner", `eq.${path[1]}`); query.set("order", "updated_at.desc");
  } else {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  try {
    const rawUrl = (process.env.SUPABASE_URL || SUPABASE_PROJECT_URL).trim();
    const url = rawUrl.replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
    const key = (process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY).trim();
    const response = await fetch(`${url}/rest/v1/${table}?${query}`, {
      headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Supabase read failed (${response.status})`);
    const data = await response.json();
    return NextResponse.json(field === "health" ? { ok: true, db: true } : { [field]: data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "unknown";
    console.error("Read API unavailable", { path: path.join("/"), table, msg });
    return NextResponse.json({ error: "Backend temporarily unavailable" }, { status: 503 });
  }
}
