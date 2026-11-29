"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Mobile always offers a transport choice, even when a stale selection was restored. */
export function WalletConnect() {
  const { wallets, wallet, select, connect, connected, connecting, disconnect } = useWallet();
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  }, []);
  useEffect(() => { if (connected) { setOpen(false); setError(""); } }, [connected]);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open]);
  if (!mobile || connected) return <WalletMultiButton />;
  const supported = wallets.filter(w => w.readyState === WalletReadyState.Installed || /mobile wallet/i.test(w.adapter.name));
  return <>
    <button type="button" className="wallet-adapter-button wallet-adapter-button-trigger" onClick={() => {
      setUrl(window.location.href); setError(""); setOpen(true);
    }}>Connect wallet</button>
    {open && createPortal(<div className="mobile-wallet-backdrop" onClick={() => setOpen(false)}>
      <section className="mobile-wallet-dialog" role="dialog" aria-modal="true" aria-label="Connect a mobile wallet" onClick={event => event.stopPropagation()}>
        <button type="button" autoFocus onClick={() => setOpen(false)} aria-label="Close wallet choices">Close</button>
        <h2>Connect a mobile wallet</h2>
        <p>Choose how to open your real wallet. Unlock it and approve the connection. Never enter your recovery phrase here.</p>
        <a href={`https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`}>Open in Phantom</a>
        <a href={`https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`}>Open in Solflare</a>
        <p>These links open this page inside the wallet app. Connect there; its session stays in that wallet browser, not this browser.</p>
        {supported.map(w => <button type="button" key={w.adapter.name} onClick={() => { select(w.adapter.name); setError(""); }}>
          {wallet?.adapter.name === w.adapter.name ? "Selected: " : "Select: "}{w.adapter.name}
        </button>)}
        {wallet && supported.some(w => w.adapter.name === wallet.adapter.name) && <button type="button" disabled={connecting} onClick={async () => {
          setError("");
          try { await connect(); } catch (e) { setError(e instanceof Error ? e.message : "Wallet connection failed. Try opening your wallet above."); }
        }}>{connecting ? "Waiting for wallet approval…" : `Connect selected wallet: ${wallet.adapter.name}`}</button>}
        {connecting && <button type="button" onClick={() => { void disconnect().catch(() => {}); select(null); }}>Cancel pending connection</button>}
        {error && <p role="alert">{error} Try another connection option above.</p>}
        <p>Android Mobile Wallet Adapter can return to this browser after approval if your wallet supports it. iOS Safari has no Android MWA transport; use a wallet browser above. Transactions use Solana devnet test assets.</p>
      </section>
    </div>, document.body)}
  </>;
}
