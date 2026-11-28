"use client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { useMemo, useState } from "react";
import "@solana/wallet-adapter-react-ui/styles.css";

export function Providers({ children }: { children: React.ReactNode }) {
  const [walletError, setWalletError] = useState<string | null>(null);
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
  const wallets = useMemo(() => [new PhantomWalletAdapter(), new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet })], []);
  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect onError={(error) => setWalletError(error.message || "Wallet connection was declined or unavailable. Unlock your wallet and try again.")}>
        <WalletModalProvider>{walletError && <div role="alert" style={{ padding: 12, background: "#40251e", color: "white" }}>Wallet: {walletError} <button onClick={() => setWalletError(null)}>Dismiss</button></div>}{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
