"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useCallback } from "react";

/**
 * Wallet connect button. WalletMultiButton handles modal/extension/mobile selection.
 * autoConnect in Providers restores session after mobile deep-link return.
 */
export function WalletConnect() {
  const { wallet, connect, connected, connecting } = useWallet();
  const onClick = useCallback(async () => {
    if (wallet && !connected && !connecting) {
      try { await connect(); } catch (e) { console.error("[wallet-connect]", e); }
    }
  }, [wallet, connected, connecting, connect]);
  return <div onClick={onClick}><WalletMultiButton /></div>;
}
