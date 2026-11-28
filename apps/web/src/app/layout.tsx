import "./globals.css";
import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Forecast" },
  icons: { apple: "/icons/icon-192.png" },
  title: "Forecast · On-chain prediction markets",
  description:
    "A clearer view of what comes next. Discover, create and trade prediction markets on Solana devnet.",
};

export const viewport: Viewport = { themeColor: "#10181c" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
