# PROJECT_COMPLETION_TRACKER.md

## Status Legend
- `NOT STARTED` | `IN PROGRESS` | `BLOCKED` | `IMPLEMENTED` | `TESTED` | `VERIFIED` | `DEPLOYED`

## Audit Snapshot (2026-12-01, `main` @ `c5fa22b`+local work pending)

### Stack / Existing Assets
- Monorepo: pnpm, `apps/web` (Next 15), `services/indexer`, `services/api`, `packages/pm-amm-sdk`, `packages/solana-client`, `packages/shared-types`, `programs/perp_engine` (scaffold only).
- External pm-AMM program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (Devnet), collateral mint `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`.
- Supabase project: `https://urgbjjxsybdgtsuppoio.supabase.co`; schema/migrations present.
- Live frontend: `https://solana-predictive-market-one.vercel.app/`.

### Key Findings
- **Working/implemented**: wallet connect (desktop+mobile MWA fixes), market discovery API-first + on-chain fallback, create/trade/deposit/withdraw/redeem/claim UI via `@pm-amm/sdk`, tx history panel, indexer with cursor/backfill/redecode, Supabase read-only web API proxy, RPC proxy with devnet fallback, global error boundary.
- **Gaps/risks**: tx history mislabels indexed swaps and omits indexed amountRaw; portfolio scans chain but lacks robust P&L accounting from indexed tx; no positions table population; analytics dashboard incomplete/not verified; API/indexer has no auth/rate limiting beyond basic validation; Supabase RLS public read ok but needs review; mobile UX needs end-to-end verification; many docs/security/hackathon artifacts missing; perp_engine is unrelated scaffold; no comprehensive automated test suite.

## Milestones

| Milestone | Status | Notes |
|---|---|---|
| P0 Audit & tracker | IMPLEMENTED | This file created; code audit completed. |
| P0 Indexer & tx integrity | IN PROGRESS | Decoder exists; need amount/fee/duplicate/failure verification, cursor safety, API exposure of decoded fields. |
| P0 On-chain trading lifecycle | IMPLEMENTED | UI/SDK flows exist; need real-devnet E2E evidence and error handling polish. |
| P0 Wallet/tx reliability | IMPLEMENTED | Devnet guard, SendTransactionError logs, MWA/desktop fixes; needs mobile real-device verification. |
| P0 Portfolio accuracy | IN PROGRESS | Chain scan exists; needs realized/unrealized/claimable accounting, clear estimates, tx history. |
| P0 Analytics/traction integrity | IN PROGRESS | Basic metrics on home; needs verified dashboard, SQL/views, no fabricated numbers. |
| P1 Market discovery/detail pages | IMPLEMENTED | Search/filter/sort/detail/tx history; needs shareable metadata, empty/error states. |
| P1 Liquidity UX | IMPLEMENTED | Deposit/withdraw/residuals in trade panel; needs clearer LP economics. |
| P1 Security review | IN PROGRESS | Read-only API allowlist, no service key in web; needs SECURITY.md, rate limits, RLS audit, secrets scan. |
| P1 API/DB/perf | IN PROGRESS | Indexes/migrations exist; needs pagination/limits/health checks/cache discipline. |
| P1 Automated testing | IN PROGRESS | Existing unit/e2e scripts; needs focused tests for tx decode/accounting and build/typecheck pass. |
| P1 Live deployment verification | BLOCKED | Requires Vercel redeploy + production checks; GitHub push possible. |
| P2 UI/UX refinement | IN PROGRESS | Responsive/trust states exist; needs polish and mobile QA. |
| P2 Documentation | NOT STARTED | README/ARCHITECTURE/INDEXER/SECURITY/USER_GUIDE/DEPLOYMENT/HACKATHON_SUBMISSION needed. |
| P2 Hackathon competitiveness | NOT STARTED | Honest traction, demo script, pitch materials. |
| P3 Mainnet readiness | BLOCKED | Explicit authorization, audit, legal/compliance, config required. |

## Detailed Task Log

### M1 - Indexer & Data Integrity
| Task | Status | Evidence/Notes |
|---|---|---|
| Audit tx classification / unknown_error causes | IN PROGRESS | Decoder handles known pm-AMM discriminators; unknown instructions fallback to pmamm_tx. |
| Verify redecode cursor resume/checkpoint | IMPLEMENTED | `redecode:transactions` cursor in indexer; workflow exists. Needs runtime verification. |
| Improve RPC retry/backoff for temporary failures | NOT STARTED | Add bounded retry around getTransaction/getSignatures. |
| Verify swap amounts use collateral balance deltas | IMPLEMENTED | Swap uses token balance delta; USDC->YES/NO and YES/NO->USDC handled; YES<->NO volume 0. |
| Verify fee extraction | IN PROGRESS | DAO/creator deltas recorded; total fee computed. Need validation against known tx. |
| DB integrity/idempotency | IMPLEMENTED | Unique `(signature,market_pda)`, snapshot unique `(market_pda,slot)`, batch upserts. |
| Tx history UI shows decoded indexed fields | IN PROGRESS | Fixing labels/amountRaw/direction display. |

### M2 - Trading Lifecycle
| Task | Status | Evidence/Notes |
|---|---|---|
| Wallet connect/disconnect/switch/network | IMPLEMENTED | Wallet adapter, devnet genesis guard. Mobile real-device BLOCKED. |
| Create market | IMPLEMENTED | CreateMarketPanel + funding preflight. |
| Buy/sell YES/NO | IMPLEMENTED | TradePanel swap with quote/minOutput/slippage. |
| Deposit/withdraw liquidity | IMPLEMENTED | SDK send methods; withdraw raw shares. |
| Redeem pair/claim winnings/claim residuals | IMPLEMENTED | TradePanel settle actions. |
| Resolution | IN PROGRESS | SDK supports resolveMarket; UI/admin controls need careful authorization check. |

### M5/P0 - Analytics
| Task | Status | Evidence/Notes |
|---|---|---|
| Verified platform metrics | NOT STARTED | Build `/analytics` or dashboard from Supabase tx_events/markets. |
| Accounting rules (no double count, exclude failed) | NOT STARTED | Implement SQL/views/API. |

### M8 - Security
| Task | Status | Evidence/Notes |
|---|---|---|
| Secrets scan / .gitignore | IN PROGRESS | `.env` ignored; service-role not exposed in web. Need scan report. |
| Supabase RLS review | IMPLEMENTED | Public read policies only; no public writes. |
| API rate limiting/validation | IN PROGRESS | Input validation in web API; no rate limit. |

## Blockers Requiring Human Action
- Vercel production env/secrets and redeploy confirmation.
- Persistent production indexer worker deployment and secure secrets.
- Real mobile device wallet verification.
- Mainnet/real-funds: explicit authorization, audits, legal/compliance.
- Any exposed credentials previously shared should be rotated.

## Next Actions
1. Fix tx history display for indexed decoded swaps/amounts/signers.
2. Add analytics API/page with verified SQL-backed metrics.
3. Add security/docs files and test/build verification.
4. Commit, push, report exact deployment blockers.
