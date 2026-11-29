-- Preserve on-chain questions in the read model for market discovery and search.
alter table public.markets add column if not exists market_name text;
