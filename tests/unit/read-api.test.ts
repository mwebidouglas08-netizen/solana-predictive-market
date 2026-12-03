import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "../../apps/web/node_modules/next/server.js";
import { GET } from "../../apps/web/src/app/api/[...path]/route";
import { collectSignatures } from "../../services/indexer/src/pagination";

const call = (path: string[], query = "") => GET(new NextRequest(`http://example.test/api/${path.join("/")}${query}`), { params: Promise.resolve({ path }) });

test("read API validates limits and refuses arbitrary tables", async () => {
  for (const limit of ["0", "-1", "NaN", "1.5", "201"]) {
    assert.equal((await call(["markets"], `?limit=${limit}`)).status, 400);
  }
  for (const offset of ["-1", "NaN", "1.5", "1000001"]) {
    assert.equal((await call(["markets"], `?offset=${offset}`)).status, 400);
  }
  assert.equal((await call(["indexer_cursors"])).status, 404);
  assert.equal((await call(["markets"], "?resolved=bogus")).status, 400);
  assert.equal((await call(["markets", "invalid", "tx"])).status, 404);
});

test("read API uses a publishable key and fixed PostgREST query", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.hostname, "urgbjjxsybdgtsuppoio.supabase.co");
    assert.equal(url.pathname, "/rest/v1/markets");
    assert.equal(url.searchParams.get("limit"), "12");
    assert.equal(url.searchParams.get("offset"), "400");
    assert.equal(url.searchParams.get("order"), "market_pda.asc");
    assert.equal(url.searchParams.get("resolved"), "eq.false");
    assert.match((init?.headers as Record<string, string>).apikey, /^sb_publishable_/);
    return Response.json([{ market_pda: "test" }]);
  };
  try {
    const response = await call(["markets"], "?limit=12&offset=400&resolved=false");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { markets: [{ market_pda: "test" }] });
  } finally { globalThis.fetch = original; }
});

test("analytics API includes transaction signatures in its fixed query", async () => {
  const original = globalThis.fetch;

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));

    assert.equal(url.pathname, "/rest/v1/tx_events");

    const selectedFields = url.searchParams.get("select")?.split(",") ?? [];
    assert.ok(selectedFields.includes("signature"));
    assert.ok(selectedFields.includes("action"));
    assert.ok(selectedFields.includes("metadata"));

    return Response.json([
      { signature: "test-signature", action: "pmamm_tx" },
    ]);
  };

  try {
    const response = await call(["analytics"]);
    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.tx[0].signature, "test-signature");
  } finally {
    globalThis.fetch = original;
  }
});

test("read API reports upstream failures without leaking details", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("sensitive upstream message", { status: 401 });
  try {
    const response = await call(["health"]);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "Backend temporarily unavailable" });
  } finally { globalThis.fetch = original; }
});

test("transaction pagination preserves bursts larger than a page", async () => {
  const signatures = ["newest", "middle", "oldest"].map(signature => ({ signature }));
  const pages: unknown[] = [];
  const result = await collectSignatures(async options => {
    pages.push(options);
    return options.before ? signatures.slice(2) : signatures.slice(0, 2);
  }, 2, "cursor");
  assert.deepEqual(result, signatures);
  assert.deepEqual(pages, [{ limit: 2, before: undefined, until: "cursor" }, { limit: 2, before: "middle", until: "cursor" }]);
});

test("transaction pagination propagates RPC failure instead of advancing", async () => {
  await assert.rejects(collectSignatures(async () => { throw new Error("RPC down"); }, 25), /RPC down/);
});
