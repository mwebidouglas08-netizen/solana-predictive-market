"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletConnect } from "./wallet-connect";
import { WalletBalance } from "./wallet-balance";
import { Icon, type IconName } from "./icon";
import { SOLANA_CLUSTER } from "@/lib/config";

const navigation: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Explore markets", icon: "grid" },
  { href: "/portfolio", label: "Portfolio", icon: "wallet" },
  { href: "/activity", label: "Activity", icon: "activity" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
];
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const title =
    path === "/"
      ? "Explore"
      : path.startsWith("/market/")
        ? "Market terminal"
        : path === "/create"
          ? "Create a market"
          : path.slice(1).replace(/^./, (s) => s.toUpperCase());
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Forecast home">
          <span className="brand-mark">
            <i />
            <i />
            <i />
          </span>
          forecast<span className="brand-period">.</span>
        </Link>
        <div className="sidebar-section">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-item ${path === item.href || (item.href === "/" && path.startsWith("/market/")) ? "active" : ""}`}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {path === item.href && <span className="nav-active-dot" />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-section mt-8">BUILD ON YOUR CONVICTION</div>
        <Link
          href="/create"
          className={`nav-item ${path === "/create" ? "active" : ""}`}
        >
          <Icon name="plus" />
          <span>Create market</span>
        </Link>
        <Link
          href="/learn"
          className={`nav-item ${path === "/learn" ? "active" : ""}`}
        >
          <Icon name="book" />
          <span>How it works</span>
        </Link>
        <div className="sidebar-bottom">
          <div className="network-card">
            <span className="status-dot" />
            <span>Solana {SOLANA_CLUSTER}</span>
            <span className="network-wave">≋</span>
          </div>
          <p>
            Built for conviction.
            <br />
            Settled on-chain.
          </p>
          <div className="sidebar-foot">
            <span>Non-custodial by design</span>
            <Icon name="shield" size={14} />
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span className="desktop-only">Workspace</span>
            <span className="desktop-only">/</span>
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <span className="network-badge">
              <span className="status-dot" />
              {SOLANA_CLUSTER === "devnet" ? "Devnet" : SOLANA_CLUSTER}
            </span>
            <WalletBalance />\n            <WalletConnect />
          </div>
        </header>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {[
            ...navigation,
            { href: "/create", label: "Create", icon: "plus" as IconName },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={path === item.href ? "active" : ""}
            >
              <Icon name={item.icon} size={17} />
              {item.label.replace(" markets", "")}
            </Link>
          ))}
        </nav>
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
        <footer className="app-footer">
          <span>
            © {new Date().getFullYear()} Forecast{" "}
            <span className="footer-divider">/</span> Powered by Solana & pm-AMM
          </span>
          <Link href="/learn">
            Understand the risks <Icon name="external" size={12} />
          </Link>
          <span className="footer-devnet">
            {SOLANA_CLUSTER === "devnet"
              ? "Test tokens. Real on-chain execution."
              : "On-chain execution. Capital at risk."}
          </span>
        </footer>
      </div>
    </div>
  );
}
