# Phase 1 - Environment and pm-AMM Verification

## 1. Environment Assessment
- **OS/Workspace**: Windows host, project at `\\wsl$\Ubuntu\home\daggy\projects\prediction-perps` (UNC path). Primary working dir is WSL-backed project.
- **Git**: Repo initialized, no commits. Branch `master`. No remotes configured. `.gitignore` present. `git status` initially failed due WSL dubious ownership; fixed with `git config --global --add safe.directory`.
- **Existing files (tracked/untracked scaffold)**: `Anchor.toml`, `Cargo.toml/.lock`, `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.cargo/config.toml`, `programs/perp_engine` (Anchor 0.30.1 stub), empty `apps/*` dirs, `docs/` empty, `tests/pm-amm-verification` with devnet quickstart + verify script and installed deps.
- **Installed toolchain (WSL, verified)**: Node v22.23.5, npm 10.9.8, pnpm not on PATH (`pnpm -v` unresolved via nvm shell), Cargo 1.100.0, rustc 1.100.0, Solana CLI 1.18.26 (Agave), Anchor CLI 0.30.1, Python 3.14.4. Docker not found in WSL probe.
- **Windows PATH**: Node v24.14.0 / npm 11.9.0 present; Rust/Solana/Anchor not on Windows PATH.
- **Solana config (WSL)**: RPC `http://127.0.0.1:8899`, keypair `~/.config/solana/trustlayer-localnet.json`, commitment confirmed. Devnet rotated keypair present: `~/.config/solana/prediction-perps-devnet-rotated.json` (referenced by Anchor.toml).
- **Build artifacts**: `target/deploy/perp_engine-keypair.json` exists; no `target/idl` or `target/types` JSON/TS found.

## 2. Existing Repository Assessment
- **Scaffold only**. `perp_engine` is default Anchor initialize template (`declare_id!("GjcHs56dW9H7EXnD5Hqnaen2RA6o5fojFxWLCWzJK67r")`, Anchor 0.30.1). No prediction market, pm-AMM integration, perpetuals logic, frontend, backend, indexer, or DB.
- **Workspace shape** partially matches requested monorepo (apps/programs/packages/tests/docs/scripts dirs exist) but contents mostly empty.
- **`tests/pm-amm-verification`** contains runnable devnet scripts and `@pm-amm/sdk@0.2.0` (lockfile). `verify-market.cjs` executed successfully against devnet market `86NyCybWtnutv8xEFAVWhRek856zTfVAyCGsw4koeV34`, confirming live program access and SDK read path.

## 3. Official $PREDICT pm-AMM Verification Findings
- **Official docs**: https://predict-pm-amm.dev/ , hackathon kit https://predict-pm-amm.dev/hackathon.md , llms reference https://predict-pm-amm.dev/llms.txt . GitHub: https://github.com/sparkfun-labs/pm-amm . SDK: https://www.npmjs.com/package/@pm-amm/sdk (`@pm-amm/sdk@0.2.0` latest observed).
- **Program ID (devnet + mainnet)**: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`.
- **Devnet collateral**: mock USDC mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 dp). Faucet: `POST https://pm-amm-devnet.vercel.app/api/faucet`.
- **Mainnet collateral**: real USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` (per SDK/docs).
- **Instruction surface (SDK/docs)**: 34 instructions total; 10 binary market, 5 group, 11 commitment vault, 8 bet vault. Includes market init/deposit/swap/withdraw/accrue/claim LP residuals/redeem pair/suggest L0/resolve/claim winnings, group/vault/bet flows.
- **Math/model**: Paradigm dynamic pm-AMM (`L_eff = L0*sqrt(T-t)`), uniform LVR; reserves virtual; YES/NO SPL tokens; 2% swap fee on USDC leg of USDC<->YES/NO swaps (50% protocol DAO / 50% market creator), YES<->NO and redeem/claim winnings fee-free. Solvency guard `vault >= max(yes_supply+reserve_yes, no_supply+reserve_no)`.
- **SDK compatibility**: Local verification used `@pm-amm/sdk@0.2.0` with `@anchor-lang/core@1.2.2`, `@solana/web3.js@1.99.0`, `@solana/spl-token@0.4.15` (Node 22, CJS). Read/fetch market and tx history succeeded on devnet.
- **On-chain verification (RPC/program show)**:
  - Devnet: executable, upgradeable loader, ProgramData `4wBVEijk6s6F9NuYmTRxbMWPfAaFXRsNq54haAf88piF`, **upgrade authority `ETGKSFc7KMu32foPegEGiqFiDX3B2bPXhiFhvm8K7R6Y`**, last deployed slot 511269300, data len 1532584.
  - Mainnet: same program ID, ProgramData same address, **upgrade authority `2TBg1fasPKnBczbtJpvD6LmEUxNnCoigTDQHB3VnUpv7`**, last deployed slot 457158853, data len 1550000.
- **Live devnet smoke test (executed)**: `node tests/pm-amm-verification/verify-market.cjs` returned market account exists, owner is pm-AMM program, data length 443, fetched market, YES mint `Crp7KeRotVStWXV6XJrQeKWCwadVSPBYenP4htko8x5r`, wallet YES balance 9.512016, 2 finalized txs with no errors.

## 4. Verified Program Addresses / Network Availability
| Item | Value | Verified |
|---|---|---|
| pm-AMM Program ID | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` | Devnet+Mainnet `getAccountInfo` executable, `solana program show` |
| Devnet mock USDC | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` | Docs/SDK/verification script |
| Mainnet USDC | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | SDK/docs |
| Devnet upgrade authority | `ETGKSFc7KMu32foPegEGiqFiDX3B2bPXhiFhvm8K7R6Y` | `solana program show --url devnet` |
| Mainnet upgrade authority | `2TBg1fasPKnBczbtJpvD6LmEUxNnCoigTDQHB3VnUpv7` | `solana program show --url mainnet-beta` |
| Protocol DAO (docs/SDK) | `4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph` | pm-AMM docs/llms.txt; not independently re-derived on-chain here |

## 5. SDK Compatibility Assessment
- **Use `@pm-amm/sdk@0.2.0`** (matches current docs/llms; includes bet-vault and current DAO behavior). Peer deps: `@anchor-lang/core ^1.0.1`, `@solana/web3.js ^1.98.4`, `@solana/spl-token ^0.4.14`.
- **Observed working**: Node 22 + CJS require pattern; `PmAmmClient.fromProvider/readOnly`, `fetchMarket`, PDA helpers, tx history reads.
- **Constraints**: `@anchor-lang/core` CJS quirks under raw Node ESM; keep single `@solana/web3.js` copy; browser needs Buffer polyfill; `swap/redeemPair` use raw 6dp amounts while most send helpers take human USDC; `estimateSwapOutput` fee-unaware; swap requires both user YES/NO ATAs.
- **Integration strategy**: wrap official SDK in `packages/pm-amm-sdk` adapter; no fork/rewrite of pm-AMM math. Pin versions and isolate web3/anchor versions via workspace overrides.

## 6. Identified Protocol Security / Trust Limitations
- **Upstream pm-AMM risks (from docs)**: centralized/admin resolution authority (no oracle/timelock/dispute as default); single-key upgrade authority; no third-party audit claim in docs; multi-outcome Σp_i coherence maintained at seed/resolution and by arbitrage between trades; mainnet program is upgradeable.
- **Fee/trust**: 2% swap fee on USDC leg split DAO/creator; creator can be market authority - transparent but requires disclosure. Protocol fee routing depends on deployed program behavior; we must not redirect upstream fees.
- **Operational**: devnet faucet/rate limits/public RPC rate limits; reliance on external reference app for faucet. Program upgrade by authority can change behavior - integrate via verified IDL/address and monitor upgrades.
- **Our planned mitigations**: use real program/SDK only; explicit risk disclosures; independent resolution/oracle layer for our markets where possible (without misrepresenting upstream guarantees); multisig-controlled authorities for our own programs; indexer reconciliation; no admin settlement; conservative limits; audit before unrestricted mainnet.

## 7. Proposed Final Architecture
- **Monorepo** (pnpm/turborepo optional) with clear boundaries:
  - `programs/perpetuals`: Anchor/Rust perps engine (collateral, positions, funding, liquidations, insurance, risk).
  - `programs/treasury` (optional) / treasury accounts in perps or separate program for protocol fees/insurance accounting.
  - `programs/resolution` or on-chain resolution adapter: market resolution proposals/disputes/finalization authority mapping; never bypass upstream pm-AMM constraints.
  - `packages/pm-amm-sdk`: thin adapter over official `@pm-amm/sdk` + typed helpers.
  - `packages/solana-client`: RPC, tx build/send/confirm, PDA/address utils, IDL clients.
  - `packages/shared-types`: zod/types, events, API DTOs.
  - `packages/database`: Prisma/Drizzle migrations + typed DB client.
  - `apps/web`: Next.js App Router, Tailwind/shadcn, Wallet Standard/adapter, trading UI.
  - `apps/api`: Node/TS Fastify/Nest-lite API for indexed reads, auth nonce/session, metadata, analytics; no financial authority.
  - `apps/indexer`: Yellowstone/gRPC or RPC+WS log ingestion, signature verification, idempotent event decoding, backfill/reconciliation.
  - `apps/oracle-worker`: Pyth/Switchboard price ingestion, staleness/conf checks, publish/monitor.
  - `apps/liquidation-worker`: detect liquidatable perp positions, submit permissionless liquidation txs; on-chain validates.
- **Data flow**: Wallet signs tx -> Solana programs (pm-AMM / perps) -> confirmed tx/events -> indexer -> Postgres -> API/WebSocket -> UI. UI displays on-chain derived state; DB is read model.

## 8. Required External Services
- Dedicated Solana RPC + WebSocket (devnet/mainnet) and preferably Yellowstone gRPC for indexing.
- PostgreSQL/Supabase (with migrations, RLS, backups).
- Pyth price feeds (and/or Switchboard) for BTC/ETH/SOL.
- Wallet providers: Phantom/Solflare/Backpack via Wallet Standard.
- Hosting: Vercel (web), worker host (Fly/Render/K8s) for indexer/api/workers.
- Sentry/monitoring/logging/alerts; secrets manager.
- Domain/TLS, object storage if evidence/media needed.

## 9. Missing Credentials / Dependencies / Blockers
- **Toolchain mismatch**: Anchor CLI 0.30.1 + Solana CLI 1.18.26 installed; pm-AMM upstream repo uses Anchor 1.0.x/Solana v3+ in docs. Our perps program should target compatible modern Anchor/Solana stack; need deliberate version selection and install.
- **pnpm not available in WSL PATH** (npm/node present). Need pnpm install or use npm/yarn consistently.
- **No dedicated RPC/API keys** (Helius/Triton/QuickNode/etc.), no DB URL/Supabase credentials, no Sentry DSN, no deployment credentials.
- **No mainnet wallet authority / multisig**; no audit/legal review.
- **No verified USDC devnet faucet key control beyond public faucet**; may need devnet SOL airdrop reliability.
- **IDL/package management**: target has no pm-AMM IDL artifact; rely on SDK. For perps, need Anchor build toolchain compatible with chosen version.

## 10. Prioritized Implementation Roadmap
1. **Foundation**: lock toolchain versions (Node 22 LTS, pnpm, Anchor/Solana compatible), workspace config, lint/type/test/CI, env templates, secrets handling.
2. **pm-AMM integration package**: wrap official SDK, devnet smoke tests, market read/quote/trade/liquidity flows, tx confirmation & explorer links.
3. **Database + indexer skeleton**: Postgres schema/migrations, idempotent tx ingestion for pm-AMM accounts/events, reconciliation.
4. **Web app MVP (devnet)**: wallet connect, market discovery/detail, real quotes, buy/sell YES/NO, LP deposit/withdraw, portfolio/history from indexed+on-chain data.
5. **Resolution/oracle integration**: evaluate upstream resolution constraints; implement metadata/resolution request workflow and on-chain-compatible resolution adapter where possible.
6. **Perpetuals program**: account model, collateral vault, oracle validation, open/close/size/margin, funding, liquidation, insurance, risk controls, comprehensive tests.
7. **Perps backend/indexer/UI**: market pages, position management, liquidation worker, analytics.
8. **Security hardening**: invariants, fuzz/property tests, static analysis, authority/multisig, monitoring, runbooks.
9. **Devnet beta & traction**: real on-chain metrics, referral/leaderboard from verified data, docs.
10. **Audit/legal/mainnet gated launch**: external audit, legal/compliance controls, mainnet deployment with explicit authorization.

## Evidence / Commands Executed
- Inspected files/configs: `ls/Get-ChildItem`, `git status`, `Anchor.toml`, `Cargo.toml`, `package.json`, `programs/perp_engine/*`, `tests/pm-amm-verification/*`.
- Toolchain: WSL `node/npm/cargo/rustc/solana/anchor/python3`; Windows `node/npm`.
- pm-AMM verification: fetched official docs/hackathon/llms, GitHub README/API/SDK docs, npm version query (`0.2.0`), devnet/mainnet `getAccountInfo` RPC, `solana program show` devnet/mainnet, executed `node tests/pm-amm-verification/verify-market.cjs` successfully.
