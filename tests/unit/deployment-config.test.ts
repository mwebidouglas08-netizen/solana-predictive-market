import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const json = (path: string) => JSON.parse(readFileSync(new URL(path, root), "utf8"));

test("repository-root Vercel builds target the package that actually owns Next.js", () => {
  const config = json("vercel.json");
  assert.equal(config.framework, undefined, "Do not auto-detect Next.js from the workspace coordinator");
  assert.equal(config.builds.length, 1);
  const target = config.builds[0];
  assert.equal(target.src, "apps/web/package.json");
  assert.equal(target.use, "@vercel/next");
  assert.ok(json(target.src).dependencies.next);
  assert.equal(target.config.installCommand, "pnpm install --frozen-lockfile");
  assert.equal(target.config.buildCommand, "pnpm --filter @prediction-perps/web... build");
});

test("repository-root routing forwards pages, static assets and API requests to the web build", () => {
  const config = json("vercel.json");
  const route = config.routes[0];
  assert.equal(route.continue, true, "The prefix rewrite must continue into generated dynamic Next.js routes");
  for (const path of ["/", "/portfolio", "/market/address", "/api/health", "/_next/static/chunks/app.js", "/favicon.ico"]) {
    assert.equal(path.replace(new RegExp(`^${route.src}$`), route.dest), `/apps/web${path}`);
  }
});

test("app-root Vercel projects use the same dependency-first build without path prefixes", () => {
  const config = json("apps/web/vercel.json");
  assert.equal(config.framework, "nextjs");
  assert.equal(config.installCommand, "pnpm install --frozen-lockfile");
  assert.equal(config.buildCommand, json("vercel.json").builds[0].config.buildCommand);
  assert.equal(config.routes, undefined, "Do not prefix routes when apps/web is already the project root");
  assert.equal(config.outputDirectory, undefined, "Let the Next.js builder handle server routes; do not export a static site");
});
