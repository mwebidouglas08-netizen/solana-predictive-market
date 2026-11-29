"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  console.error("Global app error", error);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui,sans-serif", background: "#090f1c", color: "#e5e7eb", padding: 24 }}>
        <main style={{ maxWidth: 720, margin: "40px auto" }}>
          <h1 style={{ fontSize: 28, marginBottom: 12 }}>Forecast couldn’t load</h1>
          <p style={{ opacity: 0.85, lineHeight: 1.6 }}>A client error prevented the app from starting. No transaction is submitted by reloading. If you approved a transaction, verify it in your wallet before retrying.</p>
          <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
            <button onClick={reset} style={{ padding: "10px 14px", borderRadius: 10, border: 0, background: "#6ee7b7", color: "#042014", fontWeight: 600 }}>Try again</button>
            <a href="/" style={{ padding: "10px 14px", borderRadius: 10, border: "1px solid #334155", color: "#e5e7eb", textDecoration: "none" }}>Back to markets</a>
          </div>
        </main>
      </body>
    </html>
  );
}
