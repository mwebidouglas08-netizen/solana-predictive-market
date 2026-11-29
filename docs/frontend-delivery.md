# Forecast frontend delivery

## Experience

The application is presented as **Forecast**, with a shared desktop workspace and mobile navigation. The redesigned pages are:

- `/`: discovery dashboard with genuine loaded-market statistics, search by question/ID/address, active/ended/resolved filters, sorting, device-local watchlists, loading skeletons, timed refresh, retry and empty states.
- `/market/[address]`: validated Solana addresses, on-chain probability overview, authority/end-time details, copyable address, trade/liquidity/settlement modes, amount presets, quote breakdown, review-before-wallet-approval, transaction feedback and history.
- `/create`: structured market-creation form, parameter guidance, wallet connection and links to the confirmed market and signature.
- `/portfolio`: wallet-first onboarding, bounded-concurrency position discovery, progress, explicit failure states and on-chain token/LP balances. Wallet changes invalidate earlier scans.
- `/activity`: local transaction records with status filters and explorer verification; market history merges indexed records with unmatched local signatures.
- `/learn`: practical field guide, fees, collateral, authority and financial risk explanations.
- Custom page-error and not-found recovery states.

All market questions, prices and balances come from the real data paths. The dashboard clearly labels **seed probability, not live quote**. The terminal shows an on-chain AMM snapshot, not a fabricated chart. No mock activity, volume, positions or market data ships in the app. Test fixtures exist only in browser tests. The sidebar’s Solana indicator identifies the configured network; it is not an RPC-health guarantee.

The `market_display_names` migration was applied to the connected project and is tracked as `0004_market_display_names.sql`. The indexer now saves decoded on-chain questions. Existing rows receive names on the next successful indexing pass. Unknown questions fall back to their market IDs rather than invented titles.

## Responsive and accessibility work

- Desktop sidebar becomes compact sticky mobile navigation; layouts adapt across desktop, tablet and narrow phones.
- Browser checks cover 1440px and 390px viewport widths, including all primary pages and the market terminal with no horizontal overflow.
- Semantic headings, labels, visible focus states, skip-to-content link, named icon actions, live status/error regions and reduced-motion support.
- Native wallet adapter dialog retains its keyboard/focus behavior. Transaction mutations remain wallet-signed; unavailable/stale reads do not masquerade as zero balances.
- Supabase/API and chain discovery have explicit timeout/retry presentation. Portfolio concurrency is bounded to four markets, with a 90-second overall scan deadline. Very large programs still need a server-side wallet index for optimal scale.

## Verification

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
pnpm exec playwright install --with-deps chromium
pnpm test:e2e
```

The Playwright suite starts the production server (build first). It uses browser-only fixture responses for market discovery, not a live blockchain. It covers search, filters, sorting, watchlist persistence, disconnected-wallet creation flow, wallet-dialog opening, portfolio onboarding, FAQ expansion, activity empty states, route widths and invalid-address 404s across desktop/mobile. It does **not** exercise real wallet signatures or prove deployed Supabase/RPC availability. Browser tests also run in the GitHub CI workflow.

In restricted environments, a provisioned Chromium binary may be selected using `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`; `PLAYWRIGHT_BASE_URL` overrides browser navigation origin. Local desktop/mobile screenshots were reviewed during implementation. No browser runtime exceptions occurred in the navigation smoke check.

Verification result for this delivery: **10 unit/regression tests and 8 desktop/mobile browser tests passed**, along with workspace typechecking, optimized production builds, frozen-lockfile install and diff whitespace checks.

## Production boundary

This redesign does not remove the financial release blockers in `audit-2026-11-28.md`. Default deployment is devnet; no mainnet activation or real-money readiness claim is made. A hosted persistent indexer, dedicated RPC, real signed devnet E2E tests and security review remain necessary. A failed network request is presented as unavailable data, not replaced with invented market cards. On-chain execution, LP accounting, fees and authority-driven resolution remain governed by the external pm-AMM program.
