"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { walletBrowseLinks } from "@/lib/wallet-links";
export function WalletAccess() {
  const { connected, wallets } = useWallet();
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<ReturnType<typeof walletBrowseLinks> | null>(null);
  useEffect(() => {
    setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    setLinks(walletBrowseLinks(window.location.href));
  }, [open]);
  const installed = wallets.some(w => w.readyState === WalletReadyState.Installed);
  if (connected || !mobile || installed) return <WalletMultiButton />;
  return <div className="wallet-access">
    <button className="wallet-adapter-button wallet-adapter-button-trigger" onClick={() => setOpen(!open)}>Connect wallet</button>
    {open && <section className="wallet-handoff" aria-label="Open a real wallet">
      <strong>Connect your wallet</strong>
      <p>Open this page in your wallet app, unlock it, then select Connect and approve access. Never share your recovery phrase.</p>
      {links && <><a href={links.phantom}>Open in Phantom</a><a href={links.solflare}>Open in Solflare</a></>}
      <p>The connected session stays in the wallet browser. Returning to this browser or the installed app does not transfer that session. Transactions use devnet test assets only.</p>
      <WalletMultiButton />
      <button onClick={() => setOpen(false)}>Close</button>
    </section>}
  </div>;
}
