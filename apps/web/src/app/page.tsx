"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { useMarkets } from "@/lib/use-markets";
import { endLabel, marketStatus, shortAddress } from "@/lib/market-utils";

export default function Home() {
  const { markets, loading, error, refresh, updatedAt } = useMarkets();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("ending");
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [storageNote, setStorageNote] = useState("");
  const [now, setNow] = useState(0);
  const [visibleCount, setVisibleCount] = useState(24);
  useEffect(() => {
    setNow(Date.now());
    try {
      const saved = JSON.parse(
        localStorage.getItem("forecast:watchlist") || "[]",
      );
      if (Array.isArray(saved))
        setWatchlist(saved.filter((x) => typeof x === "string"));
    } catch {}
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const active = markets.filter(
    (m) => marketStatus(m, now || Date.now()) === "active",
  ).length;
  const resolved = markets.filter((m) => m.resolved).length;
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of markets) {
      const c = (m.meta?.category || m.meta?.region || "world").toLowerCase();
      counts.set(c, (counts.get(c) || 0) + 1);
    }
    return ["all", ...Array.from(counts.entries()).sort((a,b)=>b[1]-a[1]).map(([c])=>c)];
  }, [markets]);
  const visible = useMemo(
    () =>
      markets
        .filter((m) => {
          const cat = (m.meta?.category || m.meta?.region || "world").toLowerCase();
          const match = `${m.name || ""} ${m.marketId} ${m.publicKey} ${cat}`
            .toLowerCase()
            .includes(query.toLowerCase());
          return (
            match &&
            (category === "all" || cat === category) &&
            (filter === "all" ||
              (filter === "watchlist"
                ? watchlist.includes(m.publicKey)
                : marketStatus(m, now || Date.now()) === filter))
          );
        })
        .sort((a, b) =>
          sort === "ending"
            ? ["active", "ended", "resolved"].indexOf(
                marketStatus(a, now || Date.now()),
              ) -
                ["active", "ended", "resolved"].indexOf(
                  marketStatus(b, now || Date.now()),
                ) || Number(a.endTs) - Number(b.endTs)
            : sort === "id"
              ? b.marketId.localeCompare(a.marketId, undefined, {
                  numeric: true,
                })
              : a.initialPriceBps - b.initialPriceBps,
        ),
    [markets, query, filter, category, sort, watchlist, now],
  );
  useEffect(() => {
    setVisibleCount(24);
  }, [query, filter, category, sort]);

  const displayedMarkets = visible.slice(0, visibleCount);

  function toggle(address: string) {
    const next = watchlist.includes(address)
      ? watchlist.filter((x) => x !== address)
      : [...watchlist, address];
    setWatchlist(next);
    try {
      localStorage.setItem("forecast:watchlist", JSON.stringify(next));
    } catch {
      setStorageNote(
        "Watchlist updated for this visit. Browser storage is unavailable.",
      );
    }
  }
  return (
    <main className="page-container explore-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">THE FUTURE IS AN OPEN MARKET</div>
          <h1>Ahead of the curve.</h1>
          <p>Discover possibilities. Take a position. Own your conviction.</p>
        </div>
        <Link href="/create" className="button button-outline">
          <Icon name="plus" size={17} />
          Create market
        </Link>
      </div>
      <section className="hero-grid" aria-label="Welcome to Forecast">
        <div className="hero-panel">
          <div className="hero-gridlines" />
          <div className="hero-copy">
            <span className="hero-badge">
              <span className="status-dot" />
              POWERED BY SOLANA
            </span>
            <h2>
              Your perspective.
              <br />
              Your <em>edge.</em>
            </h2>
            <p>
              The world doesn’t stand still.
              <br />
              Trade what you believe comes next.
            </p>
            <a href="#markets" className="button button-primary">
              Explore markets <Icon name="arrow" size={17} />
            </a>
            <div className="hero-note">
              <Icon name="shield" size={14} />
              Your wallet. Your assets. Always.
            </div>
          </div>
          <div className="orbital-art" aria-hidden="true">
            <div className="orbital-ring r1" />
            <div className="orbital-ring r2" />
            <div className="orbital-ring r3" />
            <div className="orbital-core">
              <span>THE NEXT</span>
              <b>possibility</b>
              <span>IS YOURS TO SEE ↗</span>
            </div>
            <span className="orbit-label label-yes">
              YES <span>↗</span>
            </span>
            <span className="orbit-label label-no">
              NO <span>↘</span>
            </span>
            <span className="orbit-point p1" />
            <span className="orbit-point p2" />
          </div>
        </div>
        <Link href="/learn" className="learn-card">
          <div className="learn-card-top">
            <span className="pill">THE FORECAST FIELD GUIDE</span>
            <Icon name="external" size={17} />
          </div>
          <div className="learn-illustration" aria-hidden="true">
            <span className="mini-card back">
              NO <b>↘</b>
            </span>
            <span className="mini-card front">
              YES <b>↗</b>
            </span>
          </div>
          <h3>
            A little knowledge.
            <br />A different perspective.
          </h3>
          <p>New to prediction markets? Start with the essentials.</p>
          <span className="text-link">
            Get up to speed <Icon name="arrow" size={16} />
          </span>
        </Link>
      </section>
      <section className="metric-strip" aria-label="Loaded market statistics">
        <div>
          <span className="metric-icon">
            <Icon name="grid" />
          </span>
          <span>
            <small>Markets discovered</small>
            <strong>
              {updatedAt ? markets.length : "—"}
              <em>in this view</em>
            </strong>
          </span>
        </div>
        <div>
          <span className="metric-icon green">
            <Icon name="activity" />
          </span>
          <span>
            <small>Open for trading</small>
            <strong>
              {updatedAt ? active : "—"}
              <em>active markets</em>
            </strong>
          </span>
        </div>
        <div>
          <span className="metric-icon purple">
            <Icon name="check" />
          </span>
          <span>
            <small>Resolved markets</small>
            <strong>
              {updatedAt ? resolved : "—"}
              <em>settled outcomes</em>
            </strong>
          </span>
        </div>
        <div>
          <span className="metric-icon">
            <Icon name="star" />
          </span>
          <span>
            <small>Your watchlist</small>
            <strong>
              {watchlist.length}
              <em>saved on this device</em>
            </strong>
          </span>
        </div>
      </section>
      <section id="markets" className="markets-section">
        <div className="section-heading">
          <h2>
            Discover markets{" "}
            <span className="count-badge">{markets.length}</span>
          </h2>
          <button
            className="quiet-button"
            onClick={() => void refresh()}
            disabled={loading}
          >
            <Icon name="refresh" size={14} className={loading ? "spin" : ""} />
            {loading ? "Syncing markets" : "Refresh"}
          </button>
        </div>
        <div className="market-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter markets">
            {[
              { id: "all", label: "All markets" },
              { id: "active", label: "Active" },
              { id: "ended", label: "Awaiting resolution" },
              { id: "resolved", label: "Resolved" },
              { id: "watchlist", label: "Watchlist" },
            ].map((f) => (
              <button
                key={f.id}
                className={filter === f.id ? "selected" : ""}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.id === "watchlist" && <Icon name="star" size={14} />}{" "}
                {f.label}
              </button>
            ))}
          </div>
          <div className="market-tools">
            <label className="search-field">
              <Icon name="search" size={17} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search markets, region, or address"
                aria-label="Search markets"
              />
              {query && (
                <button aria-label="Clear search" onClick={() => setQuery("")}>
                  <Icon name="close" size={14} />
                </button>
              )}
            </label>
            <select className="sort-select" value={category} onChange={(e)=>setCategory(e.target.value)} aria-label="Filter by category">
              {categories.map(c => <option key={c} value={c}>{c === "all" ? "All regions" : c[0].toUpperCase()+c.slice(1)}</option>)}
            </select>
            <select
              className="sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort markets"
            >
              <option value="ending">Ending soon</option>
              <option value="id">Market ID ↓</option>
              <option value="seed">Seed price ↑</option>
            </select>
          </div>
        </div>
        {storageNote && (
          <p role="status" className="notice">
            {storageNote}
          </p>
        )}
        {error && (
          <div className="network-notice" role="alert">
            <Icon name="globe" />
            <div>
              <strong>Market connection interrupted</strong>
              <p>{error}</p>
            </div>
            <button
              className="button button-outline"
              onClick={() => void refresh()}
              disabled={loading}
            >
              Try again
            </button>
          </div>
        )}
        {loading && markets.length === 0 ? (
          <div
            className="market-grid"
            aria-label="Loading markets"
            aria-busy="true"
          >
            {[0, 1, 2].map((n) => (
              <div className="market-skeleton" key={n}>
                <div />
                <div />
                <div />
                <div />
              </div>
            ))}
          </div>
        ) : visible.length ? (
          <div className="market-grid">
            {displayedMarkets.map((m, i) => {
              const state = marketStatus(m, now || Date.now());
              const yes = Math.min(100, Math.max(0, m.initialPriceBps / 100));
              return (
                <article className="market-card" key={m.publicKey}>
                  <div className="market-card-top">
                    <span className={`market-avatar avatar-${i % 4}`}>
                      <Icon name={i % 2 ? "activity" : "globe"} size={22} />
                    </span>
                    <span className={`market-state ${state}`}>
                      <span />
                      {state === "ended"
                        ? "Ended"
                        : state === "resolved"
                          ? "Resolved"
                          : "Active"}
                    </span>
                    <button
                      className={`watch-button ${watchlist.includes(m.publicKey) ? "saved" : ""}`}
                      onClick={() => toggle(m.publicKey)}
                      aria-pressed={watchlist.includes(m.publicKey)}
                      aria-label={`${watchlist.includes(m.publicKey) ? "Remove" : "Save"} market ${m.marketId} ${watchlist.includes(m.publicKey) ? "from" : "to"} watchlist`}
                    >
                      <Icon name="star" size={18} />
                    </button>
                  </div>
                  <Link
                    href={`/market/${m.publicKey}`}
                    className="market-card-title"
                  >
                    <span className="market-overline">
                      {(m.meta?.category || m.meta?.region || "BINARY").toUpperCase()} · #{m.marketId}
                    </span>
                    <h3>{m.name || m.meta?.question || `Prediction market #${m.marketId}`}</h3>
                  </Link>
                  <div className="seed-label">
                    <span>Initial probability</span>
                    <span>
                      {m.meta?.source === "polymarket" ? "Real-world sourced" : "Seed price"} · not a live quote{" "}
                      <Icon name="book" size={12} />
                    </span>
                  </div>
                  <div className="probability-track">
                    <span style={{ width: `${yes}%` }} />
                  </div>
                  <div className="outcome-row">
                    <Link
                      href={`/market/${m.publicKey}?side=yes`}
                      className="yes-outcome"
                    >
                      YES <b>{yes}%</b>
                      <Icon name="arrow" size={14} />
                    </Link>
                    <Link
                      href={`/market/${m.publicKey}?side=no`}
                      className="no-outcome"
                    >
                      NO <b>{Number((100 - yes).toFixed(2))}%</b>
                      <Icon name="arrow" size={14} />
                    </Link>
                  </div>
                  <div className="market-card-foot">
                    <span>
                      <Icon name="clock" size={13} />
                      {m.resolved
                        ? "Outcome settled"
                        : endLabel(m.endTs, now || Date.now())}
                    </span>
                    <span title={m.publicKey}>{shortAddress(m.publicKey)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">
              <Icon
                name={filter === "watchlist" ? "star" : "search"}
                size={27}
              />
            </span>
            <h3>
              {error
                ? "A clearer view is one connection away."
                : filter === "watchlist"
                  ? "Keep your next move in sight."
                  : query
                    ? "No matches. New possibilities await."
                    : "An open space for your next idea."}
            </h3>
            <p>
              {error
                ? "Live market data is temporarily unavailable. You can still explore the guide or connect your wallet."
                : filter === "watchlist"
                  ? "Star a market to keep it here. Your watchlist stays on this device."
                  : query
                    ? "Try another name, market ID or on-chain address."
                    : "No markets match this view. Explore another filter or create a new prediction market."}
            </p>
            {query || filter !== "all" ? (
              <button
                className="button button-outline"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Clear filters <Icon name="arrow" size={16} />
              </button>
            ) : (
              <Link
                href={error ? "/learn" : "/create"}
                className="button button-outline"
              >
                {error ? "Explore the guide" : "Create a market"}
                <Icon name="arrow" size={16} />
              </Link>
            )}
          </div>
        )}
        {visible.length > displayedMarkets.length && (
          <div className="market-load-more">
            <button
              className="button button-outline"
              onClick={() => setVisibleCount((count) => count + 24)}
            >
              Load more markets ({visible.length - displayedMarkets.length} remaining)
            </button>
          </div>
        )}
        <div className="results-footer">
          <span>
            {displayedMarkets.length} of {visible.length} matching markets · {markets.length} loaded · all indexed markets
            view
          </span>
          <span>
            {updatedAt
              ? `Last synced ${updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · refreshes every minute`
              : "Waiting for network data"}
          </span>
        </div>
      </section>
      <div className="trust-strip">
        <div>
          <Icon name="shield" />
          <span>
            <strong>Non-custodial</strong>
            <small>Only you control your wallet</small>
          </span>
        </div>
        <div>
          <Icon name="globe" />
          <span>
            <strong>Verifiable by default</strong>
            <small>Every trade settles on Solana</small>
          </span>
        </div>
        <div>
          <Icon name="activity" />
          <span>
            <strong>A place to learn</strong>
            <small>Devnet uses test collateral</small>
          </span>
        </div>
        <Link href="/learn">
          Built different. Learn why <Icon name="arrow" size={16} />
        </Link>
      </div>
    </main>
  );
}
