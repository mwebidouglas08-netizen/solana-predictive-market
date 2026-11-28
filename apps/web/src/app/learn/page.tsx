import Link from "next/link";
import { Icon } from "@/components/icon";
export default function LearnPage() {
  return (
    <main className="page-container">
      <div className="page-heading">
        <div>
          <div className="eyebrow">THE FORECAST FIELD GUIDE</div>
          <h1>Conviction, with context.</h1>
          <p>
            A clearer understanding of prediction markets. A more informed next
            move.
          </p>
        </div>
        <Link href="/" className="button button-outline">
          Explore markets <Icon name="arrow" size={16} />
        </Link>
      </div>
      <div className="guide-grid">
        {[
          {
            n: "01",
            title: "Find your perspective.",
            text: "Every binary market asks a question. YES and NO represent its possible outcomes. Explore the question, end time, collateral and market authority before you take a position.",
          },
          {
            n: "02",
            title: "Take a position.",
            text: "Connect a Solana wallet, fund it with devnet SOL and the specified mock collateral, and choose a side. Review the on-chain quote and minimum output. Every transaction needs your wallet’s approval.",
          },
          {
            n: "03",
            title: "Follow the outcome.",
            text: "When trading ends, resolution depends on the market authority and program rules. Once resolved, eligible holders can claim winnings or LP residuals. Trading end time alone does not resolve a market.",
          },
        ].map((step) => (
          <article key={step.n} className="surface guide-card">
            <div className="guide-step">{step.n}</div>
            <h2>{step.title}</h2>
            <p>{step.text}</p>
          </article>
        ))}
      </div>
      <section className="faq-list">
        <h2>Before your first position.</h2>
        {[
          {
            q: "Is this real money?",
            a: "This deployment defaults to Solana devnet and uses mock USDC. Test collateral has no promised monetary value. Never send mainnet assets to a devnet address expecting them to appear here. Always check your wallet’s network and the exact collateral mint.",
          },
          {
            q: "What does the probability mean?",
            a: "The explore page displays each market’s initial (seed) YES probability, not a current executable price. The market terminal calculates an indicative price and trade output from the on-chain AMM state. Prices can change before confirmation, and probabilities are not forecasts or guarantees.",
          },
          {
            q: "Who holds my assets?",
            a: "Your wallet authorizes transactions directly against the external pm-AMM program. Forecast does not ask for your seed phrase or hold a custodial account. Non-custodial does not mean risk-free: smart contracts, market authority actions, liquidity conditions and wallet approvals all carry risks.",
          },
          {
            q: "What fees and slippage apply?",
            a: "The swap quote accounts for a 2% fee on the USDC leg, with a 1% minimum-output tolerance. Solana transaction fees and account rent are additional. Quotes are indicative, not guaranteed. Review your wallet’s simulation and reject any transaction you do not understand.",
          },
          {
            q: "How does liquidity work?",
            a: "Liquidity deposits receive LP shares under the program’s rules. Withdrawals use raw integer LP share units, not USDC amounts. Providing liquidity carries pricing and outcome risks. Eligible residuals can be claimed after resolution; returns are not guaranteed.",
          },
          {
            q: "Why are markets or positions unavailable?",
            a: "Market discovery reads a Supabase index and falls back to Solana RPC. RPC rate limits, an indexer delay or a network interruption may prevent loading. Retry the request, verify your network and consult Solana Explorer. An unavailable balance must never be interpreted as proof that an asset is missing.",
          },
          {
            q: "Is the application approved for financial production?",
            a: "No. This is a devnet application. Hosted worker operation, fresh wallet end-to-end verification, remaining dependency risk review and independent security and financial audits are still required before any real-money deployment. Perpetual futures are not implemented.",
          },
        ].map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>
      <div className="info-box amber">
        <Icon name="shield" size={20} />
        <span>
          Never share your recovery phrase or private keys. Forecast will never
          ask for them. This interface is not investment advice. Understand the
          program, the market authority and the risks before signing.
        </span>
      </div>
    </main>
  );
}
