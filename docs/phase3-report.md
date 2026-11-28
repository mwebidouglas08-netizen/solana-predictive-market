# Phase 3 - Supabase / Indexer / API

## Status
Scaffolded in-repo. External Supabase project credentials and a dedicated RPC/WS provider are still required for live deployment.

## Components
- `supabase/migrations/0001_phase3_core.sql`: read-model schema, indexes, RLS public read policies, no public writes.
- `services/indexer`: idempotent pm-AMM market/indexer scaffold; polls markets, upserts market rows/snapshots/cursors into Supabase when env vars are present.
- `services/api`: minimal read API exposing `/health`, `/markets`, `/markets/:pda`, `/markets/:pda/tx` from Supabase.

## Security / Integrity
- DB is **read model only**; on-chain pm-AMM program state remains financial authority.
- Writes intended through service-role indexer only.
- RLS enables public reads for market data; no anon/auth write policies.

## Required env
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` for indexer/API.
- `SOLANA_RPC_URL`, `PM_AMM_PROGRAM_ID`, `PM_AMM_COLLATERAL_MINT`.
- Dedicated RPC/WS/Yellowstone for production reliability (public RPC not sufficient).

## Next implementation steps
1. Create Supabase project, apply migration, set service role secrets.
2. Replace polling indexer with signature/log ingestion (Yellowstone/WebSocket) + idempotent tx decoding.
3. Add worker queue/retries, observability, backfill, and integrity checks against on-chain state.
4. Wire web market list/detail/history to API with on-chain fallback.
