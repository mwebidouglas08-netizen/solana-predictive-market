# Hosted devnet release verification — 2026-11-28

Target: `https://solana-predictive-market-one.vercel.app/`.

## Findings from real external checks

GitHub-hosted read-only checks (run `46190406740`, before the routing fix) verified static pages and JS/CSS assets, an executable pm-AMM program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, the six-decimal mock collateral mint, and 1,754 on-chain binary market accounts. **API paths and dynamic market pages returned 404**, despite successful Vercel builds. The first smoke-check version also had a truncated expected devnet genesis string; that test constant was corrected to the complete hash, not treated as a live RPC fault.

The root prefix rewrite previously terminated routing before generated Next.js dynamic handlers. It now explicitly continues into Vercel’s generated routes. Regression coverage requires this property. A green build alone is no longer considered sufficient evidence of deployed functionality.

A raw-Node worker startup check also reproduced `Named export 'BN' not found` from the external SDK’s ESM build. The adapter now has ESM/browser and CommonJS/Node exports; the compiled indexer uses CommonJS to select the upstream SDK’s working require entry. `node scripts/check-indexer-runtime.cjs` verifies real compiled Node startup reaches the credential guard, without network access, secrets or writes. CI runs this after building.

Signing now verifies the actual devnet genesis hash before requesting signatures. Discovery, indexing and portfolio scans select the configured collateral, and the terminal rejects unsupported collateral instead of presenting every program market as six-decimal mock USDC. Solflare is explicitly configured for devnet.

## Reproducible checks

- `node tests/pm-amm-verification/production-smoke.cjs`: read-only hosted pages/assets, API health/validation/read model, RPC identity, executable programs, mint and market discovery. Report: `test-results/production-smoke.json`. The **Read-only live devnet checks** workflow runs the same script externally; its check annotations and artifacts contain evidence. A missing/empty read model is reported as a failure, even when browser on-chain fallback works.
- **Isolated signed devnet lifecycle** workflow: manual opt-in (`confirm_test_transactions=yes`). Generates a new in-memory test keypair, requests only faucet mock collateral/devnet SOL, creates its own five-minute QA market, tests a Phantom-compatible injected test provider against the hosted terminal, purchases both outcomes, deposits/withdraws liquidity, redeems pairs, resolves its own market after expiry and exercises claims. Every successful mutation records and checks its on-chain signature. It does not read a user's wallet or private key; it cannot spend mainnet assets. Test key material is never persisted, logged or uploaded.
- The injected browser provider validates the wallet-adapter integration and actual signing path with a controlled key. It is **not** proof of real Phantom/Solflare extension, mobile deep-link or hardware-wallet compatibility; those still require manual acceptance testing.
- Faucet refusal, RPC rate limits or lack of test funding are **blocked/failed** checks, never simulated successful fills. The signed workflow is opt-in to avoid creating public QA markets on every CI run.
- Local regression tests, production build and browser fixture tests remain useful, but are not substitutes for these live checks.

## Operational blockers observed

The connected `solana predictive` database was queried directly: **0 markets, 0 transactions and no indexer cursors** at the time of inspection. Integration/schema alone does not run a persistent worker. The corrected worker must be deployed with securely injected `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, RPC access, restart policy and monitoring. Do not put a service-role key in Next.js public variables or GitHub logs. See the Dockerfile and deployment guide. No live worker host or private hosting credentials were supplied/provisioned in this session.

The separate `perp_engine` account `GjcHs56dW9H7EXnD5Hqnaen2RA6o5fojFxWLCWzJK67r` was not present on devnet in the external check. Its source implements only `initialize`; deploying that scaffold would not make perpetual trading functional. The prediction-market app executes against the separate external pm-AMM program, which **was** executable.

Production hosting is not financial-production approval. Remaining dependency advisories, resolution/authority responsibilities, indexed-data freshness, monitoring, RPC capacity and manual extension-wallet acceptance tests remain release gates. Do not claim failure-free operation, that every market uses supported collateral, or that all feature claims have passed without the corresponding signed evidence. Latest hosted and signed results should be read from the workflows/PR evidence, including failures and blockers.
