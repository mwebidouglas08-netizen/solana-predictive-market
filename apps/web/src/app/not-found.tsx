import Link from "next/link";
import { Icon } from "@/components/icon";
export default function NotFound() {
  return (
    <main className="page-container">
      <div className="empty-state !py-20">
        <div className="eyebrow mb-5">404 · OUTSIDE THE FORECAST</div>
        <h1 className="text-2xl">This possibility isn’t here.</h1>
        <p>
          The page or market address isn’t valid. Check the link and the
          selected network, or explore the markets to find your next position.
        </p>
        <Link href="/" className="button button-primary">
          Back to markets <Icon name="arrow" size={16} />
        </Link>
      </div>
    </main>
  );
}
