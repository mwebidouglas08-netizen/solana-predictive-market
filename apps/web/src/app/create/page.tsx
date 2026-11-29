import { CreateMarketPanel } from "@/components/create-market-panel";
import { Icon } from "@/components/icon";
import Link from "next/link";
export default function CreatePage() {
  return (
    <main className="page-container">
      <div className="page-heading">
        <div>
          <div className="eyebrow">FROM A QUESTION TO A MARKET</div>
          <h1>Put an idea on-chain.</h1>
          <p>Bring a new perspective to the conversation.</p>
        </div>
      </div>
      <div className="split-layout">
        <CreateMarketPanel />
        <aside>
          <div className="surface">
            <div className="panel-heading">
              <h2>A good market starts here.</h2>
              <Icon name="book" />
            </div>
            <ol className="step-list">
              <li>
                <span>1</span>
                <div>
                  Keep it objective.
                  <p>
                    Ask a question that can be answered with a clear, verifiable
                    YES or NO.
                  </p>
                </div>
              </li>
              <li>
                <span>2</span>
                <div>
                  Set a meaningful timeline.
                  <p>
                    Allow enough time for trading and specify when the outcome
                    can be determined.
                  </p>
                </div>
              </li>
              <li>
                <span>3</span>
                <div>
                  Understand your responsibility.
                  <p>
                    Your wallet is the authority. Plan the resolution process
                    before creating a market.
                  </p>
                </div>
              </li>
            </ol>
            <Link href="/learn" className="text-link">
              Read the field guide <Icon name="arrow" size={15} />
            </Link>
          </div>
          <div className="info-box amber mt-5">
            <Icon name="shield" size={18} />
            <span>
              Devnet is for learning and testing. Collateral uses mock USDC, not
              real USDC. Market creation and optional liquidity are submitted
              through your wallet.
            </span>
          </div>
        </aside>
      </div>
    </main>
  );
}
