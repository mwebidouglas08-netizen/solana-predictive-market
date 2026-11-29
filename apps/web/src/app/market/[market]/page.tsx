import { TradePanel } from "@/components/trade-panel";
import { PublicKey } from "@solana/web3.js";
import { notFound } from "next/navigation";
export default async function MarketPage({
  params,
  searchParams,
}: {
  params: Promise<{ market: string }>;
  searchParams: Promise<{ side?: string }>;
}) {
  const { market } = await params;
  const { side } = await searchParams;
  try {
    new PublicKey(market);
  } catch {
    notFound();
  }
  return (
    <main className="page-container">
      <TradePanel
        marketPda={market}
        initialSide={side === "no" ? "no" : "yes"}
      />
    </main>
  );
}
