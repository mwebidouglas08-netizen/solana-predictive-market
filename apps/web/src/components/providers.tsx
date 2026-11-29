"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import {
  SolanaMobileWalletAdapter,
  createDefaultAddressSelector,
  createDefaultAuthorizationResultCache,
  createDefaultWalletNotFoundHandler,
} from "@solana-mobile/wallet-adapter-mobile";
import { clusterApiUrl } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import "@solana/wallet-adapter-react-ui/styles.css";

const MWA_CHAIN = "solana:devnet" as const;

export function Providers({ children }: { children: React.ReactNode }) {
  const [walletError, setWalletError] = useState("");
  const network = WalletAdapterNetwork.Devnet;
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl(network);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const wallets = useMemo(() => {
    const uri = typeof window !== "undefined" ? window.location.origin : "https://solana-predictive-market-one.vercel.app";
    const adapters: any[] = [];
    const isAndroid = mounted && /android/i.test(navigator.userAgent);
    if (isAndroid) {
      adapters.push(
        new SolanaMobileWalletAdapter({
          addressSelector: createDefaultAddressSelector(),
          appIdentity: { name: "Forecast", uri, icon: "/icon-192.png" },
          authorizationResultCache: createDefaultAuthorizationResultCache(),
          chain: MWA_CHAIN,
          onWalletNotFound: createDefaultWalletNotFoundHandler(),
        }),
      );
    }
    adapters.push(new PhantomWalletAdapter());
    adapters.push(new SolflareWalletAdapter({ network }));
    return adapters;
  }, [mounted, network]);
  const onError = useCallback((error: unknown) => {
    const msg = error instanceof Error ? error.message : String(error);
    setWalletError(msg || "Wallet refused or could not open. Try a different wallet connection option.");
    console.error("[wallet]", msg);
  }, []);
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect onError={onError}>
        <WalletModalProvider>{walletError && <div role="alert" className="wallet-error">Wallet connection: {walletError} <button onClick={() => setWalletError("")}>Dismiss</button></div>}{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
