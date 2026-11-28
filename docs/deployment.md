# Deployment: devnet application

## Architecture and connected backend

The Next.js application now includes a same-origin, GET-only `/api` read layer. It reads the `solana predictive` project (`urgbjjxsybdgtsuppoio`, eu-west-1). The project URL and **publishable** key are public metadata in `apps/web/src/lib/supabase-project.ts`. RLS and database grants enforce read-only access; no privileged key is used by the web app. Override both `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` together to change projects.

Wallet signatures execute against the external pm-AMM program on Solana. Supabase is a read model, never the financial authority. The portfolio reads chain balances directly; the `positions` table is not populated by this worker. An empty/unavailable markets API falls back to on-chain discovery.

## Database

The connected project's previously empty database was provisioned on 2026-11-28 using the connector migration `phase3_read_model` (core tables, hardening indexes and read-only grants). Do not reapply the initial CREATE statements to that project. On a new project apply `supabase/schema.sql`, or migrations 0001 through 0004 in order. Existing deployments should apply only missing migrations. The connected project also received `market_display_names` (0004) for on-chain market questions in the discovery UI.

RLS is enabled on all five tables. `anon`/`authenticated` can SELECT markets, snapshots, transactions, and positions, but cannot write. Indexer cursors have no public access. Only the trusted worker uses a service-role key.

## Web deployment

1. Use Node 22 (>=22.14 <23) and pnpm 11.29.0.
2. Both existing Vercel project layouts are supported by checked-in configuration:
   - **Root Directory = repository root (`.` / empty):** root `vercel.json` explicitly builds `apps/web/package.json` with `@vercel/next` and forwards public routes to that build. This intentionally uses Vercel’s explicit `builds`/`routes` configuration: it bypasses framework auto-detection on the workspace coordinator. Do not add `framework`, `buildCommand`, `outputDirectory`, `rewrites` or `redirects` alongside this root configuration. Vercel may warn that project build settings are ignored because `builds` is defined; that is expected. No dummy Next.js dependency is needed in the root package.
   - **Root Directory = `apps/web`:** `apps/web/vercel.json` selects Next.js normally, with no route prefix. Enable **Include source files outside of the Root Directory in the Build Step** so workspace packages and the root lockfile are available.
   - Both layouts use `pnpm install --frozen-lockfile` and `pnpm --filter @prediction-perps/web... build`. The trailing `...` is important: it builds the web app’s workspace dependencies before Next.js rather than relying on stale tracked `dist` files. It does not build or deploy the standalone API/indexer.
   - Use Node **22.x** in Vercel project settings to match the workspace engine. A warning that Node 26 is overridden by Node 22 is not the `NEXT_NO_VERSION` failure. Leave the Output Directory override unset; this is a server-rendered Next.js app with API routes, not a static export.
   - GitHub currently reports two Vercel project integrations. Keep both rooted consistently with one of the above layouts, or disconnect the unused project in Vercel to avoid duplicate deployment checks. No project was disconnected or renamed by this fix.
3. Configure variables from `apps/web/.env.example`. Defaults already select this project and devnet. Leave `NEXT_PUBLIC_API_URL` unset: `/api` runs within Next.js, without a separate API host or browser localhost URL.
4. Use a dedicated HTTPS devnet RPC suitable for browser requests. Public RPC is rate-limited. Rebuild after changing any `NEXT_PUBLIC_*` setting.
5. Verify `/api/health` returns HTTP 200 with `db: true` **from the deployed host**. A successful build alone does not verify connectivity.

Local commands: `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm --filter @prediction-perps/web start --hostname 0.0.0.0`. For development use `pnpm dev:web`. Copy `apps/web/.env.example` to `apps/web/.env.local` only when overriding defaults.

## Indexer: required separate persistent worker

The indexer cannot run inside an ephemeral Next.js request or Vercel build. Deploy one persistent worker with outbound access to Supabase and Solana RPC. Build at repository root using `pnpm install --frozen-lockfile && pnpm build`; run `node services/indexer/dist/index.js` from that root. Inject variables from root `.env.example` through the host's secret manager, including `SUPABASE_SERVICE_ROLE_KEY`. Do not commit that value. When running `pnpm dev:indexer`, dotenv reads `services/indexer/.env`, not the root `.env`; alternatively export the variables in the shell.

The worker discovers all markets, saves snapshots with an observed confirmed slot, paginates transaction history, and advances cursors only after writes succeed. Historical bootstrap may be RPC-intensive. Run one instance; add scheduled snapshot retention and operational monitoring before long-term use. Snapshot slots are observation slots, not exact atomic account context slots. The signature-primary-key model only associates one market per transaction; multi-market event normalization remains future work.

The standalone Express API is optional/legacy. It accepts `SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_ANON_KEY`, never needs a service-role key, and binds to `0.0.0.0`. Its routes also expose single-market snapshots; the built-in API currently serves only the routes used by the web app plus health and positions.

## Release verification and remaining gates

Run `pnpm test`, `pnpm typecheck`, `pnpm build`, and `pnpm test:e2e` (install Playwright Chromium first). See `docs/frontend-delivery.md` for UI and browser-test coverage. See `docs/audit-2026-11-28.md` for evidence and limitations. Then verify live markets, worker cursor advancement, wallet creation, buy, liquidity withdrawal, redemption and resolution-dependent claims with a funded **devnet** wallet. Do not use real-money mainnet as a test environment.

No frontend deployment or persistent worker was provisioned in this session. The sandbox cannot reach Supabase REST or Solana RPC directly, so hosted end-to-end testing remains required. Mainnet release additionally requires remediation/review of remaining dependency advisories, an independent financial/security audit, a resolution/authority operational model, legal review, monitoring and explicit mainnet authorization. The repo's own perpetuals program is a scaffold, not a working perpetual futures engine.


## Deployment incident: `NEXT_NO_VERSION`

The failed deployment of `7441528` installed the workspace correctly, then Vercel’s Next.js builder inspected the repository-root package. That package has no Next.js dependency because the application lives at `apps/web`. A custom `buildCommand` alone did not fix detection: the builder checks the Next.js version **before** running it. The previous root `framework: "nextjs"` configuration was therefore inconsistent with the app’s location.

The root configuration now gives the builder the actual app package as its entrypoint. Its routes preserve `/`, `/market/...`, `/api/...`, `/_next/...` and public files at their existing browser URLs. App-root projects get a separate modern framework configuration. Regression tests cover both configurations and routing.

Validation was performed from a fresh isolated source copy, with no preinstalled dependencies, no `.next` cache and no workspace `dist` directories, by invoking the official `@vercel/next@33.0.0` builder using the exact root `builds[0]` entrypoint and config. It detected **Next.js 15.5.29**, built all four web/dependency workspace projects and produced **64 deployable output entries**, including dynamic market and API serverless functions and static assets. This verifies framework discovery **and** serverless packaging, beyond an ordinary `next build`. Remote Vercel deployment status must still be checked after the commit is pushed; local validation is not evidence of a completed hosted deployment or live backend connectivity.


## Merge with main (`9804947`)

The conflict resolution retains the repository-root/app-root deployment configurations already verified on both Vercel projects. The alternative multi-service/daemon root configuration from main is not activated: the Next.js app already owns `/api`, and switching its routing and provisioning a daemon would be a separate infrastructure change. Main’s indexer Dockerfile and Docker exclusions are retained for deploying the worker independently. Build it from repository root with `docker build -f services/indexer/Dockerfile -t forecast-indexer .`; inject worker secrets at runtime, never into the image. This Docker image has not been runtime-tested in the sandbox.

Main’s graceful SIGTERM/SIGINT handling and snapshot throttling are combined with full transaction pagination, checked writes/cursors, observed slot numbers and market-name persistence. `INDEXER_SNAPSHOT_INTERVAL_MS` defaults to 60000 and is validated; market polling remains independent. Snapshot throttling advances only after the full market pass and cursor write succeed. Transaction history retains the redesigned interface and local/indexed merge, while adopting main’s 15-second polling interval and skipping requests when the page is hidden. API URL normalization and request timeouts remain in place.
