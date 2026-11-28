# Prediction Perps

Decentralized Solana protocol combining $PREDICT pm-AMM prediction markets and an independent perpetual futures engine.

## Status
- Phase 1: pm-AMM devnet verification complete.
- Phase 2: web market creation/trade/liquidity/redeem/claim flows implemented and devnet-validated.
- Phase 3: Supabase schema, indexer, and read API scaffolded and wired; ready for live testing once Supabase/env credentials are provided.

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
pnpm --filter @prediction-perps/web dev
```

## Supabase
Run `supabase/schema.sql` in Supabase SQL Editor. Configure env vars from `.env.example` and `apps/web/.env.example`.

## Safety
This repo is devnet-ready for live testing after credentials are configured. It is not mainnet/financial-production ready without audit, legal/compliance, multisig controls, monitoring, and explicit authorization.
