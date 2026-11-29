"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { WalletAdapterNetwork, type Adapter } from "@solana/wallet-adapter-base";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import {
  SolanaMobileWalletAdapter,
  SolanaMobileWalletAdapterWalletName,
  createDefaultAddressSelector,
  createDefaultAuthorizationResultCache,
  createDefaultWalletNotFoundHandler,
} from "@solana-mobile/wallet-adapter-mobile";
import { clusterApiUrl } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RPC_URL } from "@/lib/config";
import "@solana/wallet-adapter-react-ui/styles.css";

const MWA_CHAIN = "solana:devnet" as const;

export function Providers({ children }: { children: React.ReactNode }) {
  const [walletError, setWalletError] = useState("");
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = RPC_URL || clusterApiUrl(network);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const mwa = useMemo<Adapter | null>(() => {
    if (!mounted || typeof navigator === "undefined" || !/android/i.test(navigator.userAgent)) return null;
    const uri = window.location.origin;
    return new SolanaMobileWalletAdapter({
      addressSelector: createDefaultAddressSelector(),
      appIdentity: { name: "Forecast", uri, icon: "/icon-192.png" },
      authorizationResultCache: createDefaultAuthorizationResultCache(),
      chain: MWA_CHAIN,
      onWalletNotFound: createDefaultWalletNotFoundHandler(),
    });
  }, [mounted]);

  const wallets = useMemo(() => {
    const adapters: Adapter[] = [];
    if (mwa) adapters.push(mwa);
    adapters.push(new PhantomWalletAdapter());
    adapters.push(new SolflareWalletAdapter({ network }));
    return adapters;
  }, [mwa, network]);

  const autoConnect = useCallback(async (adapter: Adapter) => {
    // MWA on Android Chrome must be initiated by an explicit user gesture.
    if (adapter?.name === SolanaMobileWalletAdapterWalletName) return false;
    return true;
  }, []);

  const onError = useCallback((error: unknown) => {
    const msg = error instanceof Error ? error.message : String(error);
    setWalletError(msg || "Wallet refused or could not open. Try a different wallet connection option.");
    console.error("[wallet]", msg);
  }, []);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect={autoConnect} onError={onError}>
        <WalletModalProvider>{walletError && <div role="alert" className="wallet-error">Wallet connection: {walletError} <button onClick={() => setWalletError("")}>Dismiss</button></div>}{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
