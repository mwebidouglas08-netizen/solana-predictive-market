"use client";
import Link from "next/link";
import { Icon } from "@/components/icon";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="page-container">
      <div className="empty-state !py-20">
        <span className="empty-icon">
          <Icon name="globe" size={28} />
        </span>
        <h1 className="text-2xl">Let’s get your view back.</h1>
        <p>
          This page couldn’t finish loading. No transaction is submitted by
          reloading this view. If you already approved a transaction, verify its
          status in your wallet before retrying it.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button className="button button-primary" onClick={reset}>
            Try again <Icon name="refresh" size={15} />
          </button>
          <Link href="/" className="button button-outline">
            Back to markets
          </Link>
        </div>
      </div>
    </main>
  );
}
