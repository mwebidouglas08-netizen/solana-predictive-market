# Deployment Guide (Supabase + Vercel)

## 1. Supabase (complete schema)
1. Create a Supabase project.
2. In SQL editor, run the complete schema:
   - `supabase/schema.sql` (recommended, single file, idempotent)
   - Or apply migrations in order: `supabase/migrations/0001_phase3_core.sql`, `supabase/migrations/0002_phase3_hardening.sql`
3. Copy project URL and keys:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY` (read-only/public API)
   - `SUPABASE_SERVICE_ROLE_KEY` (indexer only; never expose to web)

## 2. Environment variables
Set from `.env.example`. Frontend-specific complete env is in `apps/web/.env.example` (and `.env.local.example`, `.env.production.example`).

Minimum for live testing:
- Web: `NEXT_PUBLIC_SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, `NEXT_PUBLIC_PM_AMM_PROGRAM_ID`, `NEXT_PUBLIC_PM_AMM_COLLATERAL_MINT`, optional `NEXT_PUBLIC_API_URL`
- API: `SUPABASE_URL`, `SUPABASE_ANON_KEY` or service role, `API_PORT`
- Indexer: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SOLANA_RPC_URL`, `PM_AMM_PROGRAM_ID`, `PM_AMM_COLLATERAL_MINT`

## 3. Run locally (WSL)
```bash
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
pnpm install
pnpm --filter @prediction-perps/web dev
pnpm --filter @prediction-perps/api dev
pnpm --filter @prediction-perps/indexer dev
```

## 4. Vercel
- Import repo; set Root Directory to `apps/web` for web-only deploy, or use monorepo build command `pnpm --filter @prediction-perps/web build`.
- Set web env vars in Vercel from `apps/web/.env.production.example`.
- Deploy API/indexer separately (Fly/Render/Railway/VPS) with service role key; point `NEXT_PUBLIC_API_URL` to API.

## 5. Production cautions
- Public RPC is rate-limited; use dedicated RPC/WS/Yellowstone for indexing reliability.
- DB is read model only; on-chain program is financial authority.
- Do not expose service role key to browser/Vercel public env.
- Mainnet requires audit, legal/compliance, multisig authority controls, monitoring, and explicit authorization.
