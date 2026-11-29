# Mobile Connect recovery

## Diagnosed code paths

- `walletName` localStorage restores adapter selection, so the stock wallet button changes from **Select Wallet** to **Connect**. This is selection, not an approved connection.
- The previous `WalletConnect` also wrapped `WalletMultiButton` with a bubbling parent `onClick` that independently called `connect()`. The stock component already calls connect: a single tap could dispatch duplicate connection attempts.
- Both provider errors and caught connect failures were console-only. On phones an unavailable transport or rejected request could appear to do nothing.
- Android Mobile Wallet Adapter is not an iOS transport. A saved adapter selection cannot make an unavailable extension work in a mobile browser.

## Change

Mobile Connect always opens a body-portaled wallet choice dialog regardless of saved selection. Explicit HTTPS links open the current route in Phantom/Solflare's wallet browser. Detected injected wallets and Android MWA remain available as explicit choices; selection and connection are separate clicks so `connect()` executes directly in a fresh user gesture, not an effect. There is one connect handler, visible error feedback, and cancellation of pending attempts. Connected and desktop wallet controls continue using the official adapter component.

Wallet approval remains mandatory. No provider is injected, address invented, or return parameter treated as authentication. An in-wallet-browser session is isolated from Safari/Chrome/installed PWAs; only a supported MWA session can return to the original Android browser. App installation alone does not provide a wallet provider.

## Verification scope

Local: 14 unit tests, full typecheck, production build passed. Local Playwright download was blocked by outbound network restrictions (cdn.playwright.dev ECONNRESET); browser regression checks run on GitHub Actions. New browser checks cover iPhone/Android user agents, saved Phantom selection, refresh, visible actionable links, and preserved return page with no mock wallet. These tests do not prove real device wallet approval or actual signed transactions. A real-device approval/signature remains a manual acceptance gate, not a claimed success.

After deployment, open the production site on phone, refresh, tap Connect wallet, select Open in Phantom/Solflare, unlock, then connect and approve inside the wallet browser. On Android with a supporting wallet, select Mobile Wallet Adapter then tap Connect selected wallet and approve the native request. Rejection must show feedback. Verify the address in the wallet, then sign a devnet transaction and inspect the confirmed signature before calling end-to-end signing verified.
