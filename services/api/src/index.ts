import "dotenv/config";
import express from "express";
import cors from "cors";
import { createClient } from "@supabase/supabase-js";

const PORT = Number(process.env.PORT || process.env.API_PORT || 8787);
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY/SUPABASE_ANON_KEY");
  process.exit(1);
}
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
const app = express();
app.use(cors());
app.disable("x-powered-by");
app.use((req, res, next) => {
  if (req.query.limit !== undefined && (!/^\d+$/.test(String(req.query.limit)) || Number(req.query.limit) < 1 || Number(req.query.limit) > 200)) {
    return res.status(400).json({ error: "limit must be an integer from 1 to 200" });
  }
  if (req.query.resolved !== undefined && !["true", "false"].includes(String(req.query.resolved))) {
    return res.status(400).json({ error: "invalid resolved filter" });
  }
  next();
});

// Vercel routes public /api/* requests to this service.
// Strip /api before matching the existing Express routes.
app.use((req, _res, next) => {
  if (req.url === "/api") {
    req.url = "/";
  } else if (req.url.startsWith("/api/")) {
    req.url = req.url.slice(4);
  }
  next();
});

app.get("/health", async (_req, res) => {
  const { error } = await supabase.from("markets").select("market_pda", { head: true, count: "exact" }).limit(1);
  res.status(error ? 500 : 200).json({ ok: !error, ts: new Date().toISOString(), db: !error, error: error?.message });
});

app.get("/markets", async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const resolved = req.query.resolved;
  let q = supabase.from("markets").select("*").order("updated_at", { ascending: false }).limit(limit);
  if (resolved === "true") q = q.eq("resolved", true);
  if (resolved === "false") q = q.eq("resolved", false);
  const { data, error } = await q;
  if (error) return res.status(500).json({ error: error.message });
  res.json({ markets: data ?? [] });
});

app.get("/markets/:pda", async (req, res) => {
  const { data, error } = await supabase.from("markets").select("*").eq("market_pda", req.params.pda).maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: "not_found" });
  const { data: snapshots, error: snapshotError } = await supabase.from("market_snapshots").select("*").eq("market_pda", req.params.pda).order("captured_at", { ascending: false }).limit(50);
  if (snapshotError) return res.status(503).json({ error: "snapshot_read_failed" });
  res.json({ market: data, snapshots: snapshots ?? [] });
});

app.get("/markets/:pda/tx", async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 200);
  const { data, error } = await supabase.from("tx_events").select("*").eq("market_pda", req.params.pda).order("block_time", { ascending: false }).limit(limit);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ tx: data ?? [] });
});

app.get("/positions/:owner", async (req, res) => {
  const { data, error } = await supabase.from("positions").select("*").eq("owner", req.params.owner).order("updated_at", { ascending: false }).limit(200);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ positions: data ?? [] });
});

app.listen(PORT, "0.0.0.0", () => console.log(`api listening on :${PORT}`));
