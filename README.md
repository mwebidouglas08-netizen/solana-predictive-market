# Prediction Perps

Solana devnet prediction-market application using the external $PREDICT pm-AMM. The independent perpetual futures engine is an unfinished scaffold, not a live feature.

## Status
- Phase 1: pm-AMM devnet verification complete.
- Phase 2: web market creation/trade/liquidity/redeem/claim flows implemented and devnet-validated.
- Supabase: connected project `solana predictive` provisioned with read-model tables, RLS and read-only grants. Same-origin Next.js read API integrated. Persistent indexer deployment and hosted end-to-end verification remain required.

## Verified pm-AMM
- Program ID (devnet/mainnet): `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`
- Devnet collateral (mock USDC): `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`
- Mainnet collateral (USDC): `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
- Official SDK: `@pm-amm/sdk@0.2.0`

## Workspace
- `apps/web` - Next.js frontend (wallet, market creation, trade, portfolio, tx history)
- `services/api` - Supabase read API
- `services/indexer` - on-chain pm-AMM -> Supabase indexer
- `packages/pm-amm-sdk` - pm-AMM adapter/helpers
- `supabase/schema.sql` - complete Supabase schema (idempotent)
- `docs/` - reports and deployment guide

## Quick start (WSL)
```bash
export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm build
pnpm --filter @prediction-perps/web dev
```

## Supabase
The connected project is already provisioned. For a new project use `supabase/schema.sql`. See [deployment instructions](docs/deployment.md) and the [audit and verification report](docs/audit-2026-11-28.md). Only publishable project metadata is stored in the web configuration; the worker needs a separately hosted service-role secret.

## Safety
This repo is devnet-ready for live testing after credentials are configured. It is not mainnet/financial-production ready without audit, legal/compliance, multisig controls, monitoring, and explicit authorization.
