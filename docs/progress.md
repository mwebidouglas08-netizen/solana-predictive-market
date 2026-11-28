# Development Progress Log

## 2026-11-28 - Phase 1
- Inspected workspace: uncommitted scaffold, no remotes, WSL-backed path.
- Verified toolchain (WSL nvm): Node v22.23.5, npm 10.9.8, pnpm 11.29.0, Cargo 1.100.0, rustc 1.100.0, Solana CLI 1.18.26, Anchor CLI 0.30.1, Python 3.14.4.
- Verified pm-AMM on-chain: program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` executable on devnet/mainnet; upgrade authorities devnet `ETGKSFc7KMu32foPegEGiqFiDX3B2bPXhiFhvm8K7R6Y`, mainnet `2TBg1fasPKnBczbtJpvD6LmEUxNnCoigTDQHB3VnUpv7`.
- Executed `tests/pm-amm-verification/verify-market.cjs` successfully (devnet market read + tx history).
- Wrote `docs/phase1-report.md`.

## In Progress
- Workspace/toolchain stabilization and pm-AMM adapter package.

## Blockers / External Requirements
- Dedicated RPC/WS/Yellowstone provider, Postgres/Supabase credentials, Sentry/hosting secrets.
- Mainnet keys/multisig/audit/legal review required before any mainnet deployment.
- Anchor/Solana version strategy: repo scaffold uses Anchor 0.30.1/Solana 1.18.x; pm-AMM upstream/current docs reference newer stacks. Need explicit compatibility decision before program upgrades.

## 2026-11-28 - Phase 2 (in progress)
- Web app scaffolded (apps/web): Next.js 15, Tailwind, wallet adapter, devnet config.
- Real pm-AMM UI: market fetch, reserve-based quote, wallet-signed swap/deposit/redeem/claim actions, explorer links, portfolio page.
- Build/typecheck: web typecheck and build passing.
- Real devnet e2e txs (wallet ECNYh6fyFrf2nLZZJ6pghhLdqqwdwGA8V19vSrAo4JTS, market 1cV3BwchMbUg65hRRLTEviAWFRzARz5G4CEAwfiX6a9):
  - Swap 1 USDC -> YES: 2HjKhxXzWStgSFxWE2GDhfKTiDniXgin5rvP4AtjCmM9pmRWAvc8wis3AZAXNr3rn6PUwmrQaHAqdLi43YoSkobR
  - Deposit liquidity 1 USDC: 63D9B7Y4sepPgSkvUkhyyDtPwWws3UoyXYcf4QjV3Z3YZu2fHCk7vqkr2RQXYf5kFHqQHSDdcbcfKVXMAwsT1Su
  - Swap 0.5 USDC -> NO: 4EKkoEavCMyXt3xx6VjVKeSgWh4FQuPXBEesEc159F9CDwPZdMxEuM57AS9uXCevMENrKkidtWXL2u83bWZwSTfz
  - Redeem pair 0.1: 26LQqUtmM7WfTTHa1BHRtj4msHojNsYzgDD7PY5GcJFHdTjQ64c9BbsexNfchV9w9b7J5xs8mdKaQuay53P3h73b

## Remaining for Phase 2 signoff
- Market creation flow (real pm-AMM), withdraw/claim/resolution validation on suitable markets, tx history, mobile/error polish.
- Vercel env/deploy; Supabase/indexer/API next phase; perps later.


## 2026-11-28 - Phase 2 completion pass
- Added real pm-AMM market creation UI (CreateMarketPanel) using official SDK send.createMarket.
- Hardened trade panel: withdraw uses raw LP share BN, amount validation, LP share display, tx history recording.
- Added local tx history panel, portfolio rescan/LP display, market refresh/API fallback wiring.
- pnpm --filter @prediction-perps/web typecheck ✅
- pnpm --filter @prediction-perps/web build ✅
- Real devnet validation script 	ests/pm-amm-verification/phase2-devnet-validation.cjs passed:
  - createMarket: 4Fe61SpBnqpjoye1wN5AS2xvv8HhAy5KeogkhdrfnHEi5Y5CHQEEBQ1ChtNr8wESaQH4cxLcDNQj47ieDPA4SCZ3 (market 8LRUN4Q8ZqAh8pyRgEVbrdrQYeAned2TsLXTKwbo3fCH)
  - swap USDC->YES: w1m88H2MPSCQikSUV1UQz1pYqTERZ7cEk21ybX7i6JSfSVCFqoNGdnHEfTPcoUWRFdz7JPHRq3DRxdV3M6vjQDF
  - depositLiquidity: 2KqJMb2JiZHRfybJQpFh2hokekUEzf8v12H75N4gSbxoSgFiQ4rgURqZBWwTHoThRt68KCuXijvHBwiv7girLjWc
  - withdrawLiquidity: 5zgnek5KwLNz2bu34BHDMbLMt1uZbEeFBjFppNkoFmb5a9Yi6RihBAq1ZiJ6GGgpRfkixxD5XQzsneByXmoY1vuT
  - redeemPair: 4vU1eXjttJ3945yb3RLE7jktZ4iA9YRmT1T98fdkE4efu4K4VQ9QnXqMdTKaEfxJFm6vs8braiCghwjUfpuYyVUC
  - claimWinnings unresolved: expected MarketNotResolved (0x1771)
  - claimLpResiduals: 2Wr6q14mUZbvRpQ8BEuVWm2R8pJ4eNyZ7VUCQ6C9q52nZCksCwKNWQk1JbXAZZoLwmdASWaXPc9TTtfEFFT2USo9

## 2026-11-28 - Phase 3 scaffold
- Added Supabase migration supabase/migrations/0001_phase3_core.sql (markets/snapshots/tx_events/positions/cursors, indexes, RLS read-only policies).
- Added services/indexer (pm-AMM polling -> Supabase upserts) and services/api (Express read API).
- Added workspace wiring (services/*), env vars, and web API fallback in use-markets.
- pnpm --filter @prediction-perps/indexer typecheck ✅
- pnpm --filter @prediction-perps/api typecheck ✅
- External blockers remain: Supabase project/credentials, dedicated RPC/WS/Yellowstone, production observability/secrets.
