# Deployment: devnet application

## Architecture and connected backend

The Next.js application now includes a same-origin, GET-only `/api` read layer. It reads the `solana predictive` project (`urgbjjxsybdgtsuppoio`, eu-west-1). The project URL and **publishable** key are public metadata in `apps/web/src/lib/supabase-project.ts`. RLS and database grants enforce read-only access; no privileged key is used by the web app. Override both `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` together to change projects.

Wallet signatures execute against the external pm-AMM program on Solana. Supabase is a read model, never the financial authority. The portfolio reads chain balances directly; the `positions` table is not populated by this worker. An empty/unavailable markets API falls back to on-chain discovery.

## Database

The connected project's previously empty database was provisioned on 2026-11-28 using the connector migration `phase3_read_model` (core tables, hardening indexes and read-only grants). Do not reapply the initial CREATE statements to that project. On a new project apply `supabase/schema.sql`, or migrations 0001 through 0004 in order. Existing deployments should apply only missing migrations. The connected project also received `market_display_names` (0004) for on-chain market questions in the discovery UI.

RLS is enabled on all five tables. `anon`/`authenticated` can SELECT markets, snapshots, transactions, and positions, but cannot write. Indexer cursors have no public access. Only the trusted worker uses a service-role key.

## Web deployment

1. Use Node 22 (>=22.14 <23) and pnpm 11.29.0.
2. Set Vercel's Root Directory to `apps/web`, enabling access to files outside the root. Install at workspace root with `pnpm install --frozen-lockfile`; build workspace dependencies and web with `pnpm build` from the repository root (or `cd ../.. && pnpm build` when the host starts in `apps/web`). Let Vercel detect the Next.js output for that root.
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
