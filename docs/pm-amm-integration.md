# pm-AMM Integration (Phase 1)

## Verified on 2026-11-28
- Program: `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (devnet/mainnet executable, upgradeable).
- Devnet mock USDC: `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`.
- Mainnet USDC: `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`.
- SDK: `@pm-amm/sdk@0.2.0` (official). Adapter package: `packages/pm-amm-sdk`.

## Executed smoke
- `tests/pm-amm-verification/verify-market.cjs`: fetched devnet market, owner/program match, 2 finalized txs.
- `packages/pm-amm-sdk/src/smoke-devnet.ts`: read-only client fetches markets and market summary.

## Integration rules
- Use official SDK; do not fork pm-AMM math.
- Keep single `@solana/web3.js` copy across workspace.
- Swap/redeemPair amounts are raw 6dp; most helpers human USDC.
- `estimateSwapOutput` is fee-unaware (2% USDC-leg fee on USDC<->YES/NO).
- Swap requires both user YES and NO ATAs.
- Display tx signatures/explorer links for all financial actions.

## Known upstream constraints
- Centralized resolution authority; single-key upgrade authority; no third-party audit claim in docs.
- Multi-outcome Σp_i coherence maintained at seed/resolution and by arbitrage between trades.
