import { TxHistoryPanel } from "@/components/tx-history-panel";
import { Icon } from "@/components/icon";
export default function ActivityPage() {
  return (
    <main className="page-container">
      <div className="page-heading">
        <div>
          <div className="eyebrow">A RECORD OF YOUR NEXT MOVES</div>
          <h1>Activity, in the open.</h1>
          <p>Follow your recent transactions and verify them on Solana.</p>
        </div>
      </div>
      <div className="split-layout">
        <TxHistoryPanel />
        <aside className="info-box">
          <Icon name="shield" size={20} />
          <span>
            This history is saved in your browser, across wallets used on this
            device. It is not a complete wallet statement. Market pages also
            show indexed network activity when available. Always use the
            transaction link to independently verify settlement.
          </span>
        </aside>
      </div>
    </main>
  );
}
