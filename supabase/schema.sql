-- Prediction Perps - Complete Supabase schema
-- Apply in Supabase SQL Editor (or via supabase db push). Idempotent where possible.
-- Financial authority remains on-chain; this DB is an indexed read model/cache.

create extension if not exists pgcrypto;

-- =========================
-- Markets (pm-AMM read model)
-- =========================
create table if not exists public.markets (
  market_pda text primary key,
  market_id numeric not null,
  authority text not null,
  collateral_mint text not null,
  yes_mint text not null,
  no_mint text not null,
  vault text not null,
  end_ts timestamptz not null,
  initial_price_bps integer not null default 5000 check (initial_price_bps >= 0 and initial_price_bps <= 10000),
  resolved boolean not null default false,
  winning_side smallint not null default 0 check (winning_side in (0,1,2)),
  last_signature text,
  last_slot bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists markets_updated_idx on public.markets(updated_at desc);
create index if not exists markets_resolved_updated_idx on public.markets(resolved, updated_at desc);
create index if not exists markets_end_ts_idx on public.markets(end_ts desc);
create index if not exists markets_market_id_idx on public.markets(market_id);

-- =========================
-- Market snapshots (time series)
-- =========================
create table if not exists public.market_snapshots (
  id bigserial primary key,
  market_pda text not null references public.markets(market_pda) on delete cascade,
  slot bigint not null default 0,
  signature text,
  yes_price double precision,
  no_price double precision,
  reserve_yes double precision,
  reserve_no double precision,
  l_eff double precision,
  captured_at timestamptz not null default now()
);

create index if not exists market_snapshots_market_captured_idx on public.market_snapshots(market_pda, captured_at desc);
create index if not exists market_snapshots_sig_idx on public.market_snapshots(signature);
create index if not exists market_snapshots_captured_idx on public.market_snapshots(captured_at desc);

-- =========================
-- Transaction events
-- =========================
create table if not exists public.tx_events (
  signature text primary key,
  slot bigint,
  block_time timestamptz,
  market_pda text references public.markets(market_pda) on delete set null,
  signer text,
  action text not null default 'unknown',
  status text not null default 'confirmed',
  amount_raw numeric,
  metadata jsonb not null default '{}'::jsonb,
  raw jsonb not null default '{}'::jsonb,
  ingested_at timestamptz not null default now()
);

create index if not exists tx_events_market_time_idx on public.tx_events(market_pda, block_time desc);
create index if not exists tx_events_slot_idx on public.tx_events(slot desc);
create index if not exists tx_events_signer_idx on public.tx_events(signer);
create index if not exists tx_events_action_idx on public.tx_events(action);
create index if not exists tx_events_ingested_idx on public.tx_events(ingested_at desc);

-- =========================
-- Positions (read model, optional/indexer-populated)
-- =========================
create table if not exists public.positions (
  owner text not null,
  market_pda text not null references public.markets(market_pda) on delete cascade,
  yes_balance numeric not null default 0,
  no_balance numeric not null default 0,
  lp_shares numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner, market_pda)
);

create index if not exists positions_owner_idx on public.positions(owner);
create index if not exists positions_market_idx on public.positions(market_pda);
create index if not exists positions_updated_idx on public.positions(updated_at desc);

-- =========================
-- Indexer cursors / operational state
-- =========================
create table if not exists public.indexer_cursors (
  id text primary key,
  last_signature text,
  last_slot bigint,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- =========================
-- App config / feature flags (optional read model)
-- =========================
create table if not exists public.app_config (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- =========================
-- Real-world market metadata
-- =========================
create table if not exists public.market_metadata (
  market_pda text primary key references public.markets(market_pda) on delete cascade,
  source text not null default 'onchain',
  source_id text,
  category text,
  region text,
  question text,
  image_url text,
  source_url text,
  tags jsonb not null default '[]'::jsonb,
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists market_metadata_category_idx on public.market_metadata(category);
create index if not exists market_metadata_region_idx on public.market_metadata(region);
create index if not exists market_metadata_updated_idx on public.market_metadata(updated_at desc);

-- =========================
-- Updated-at trigger
-- =========================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_markets_updated_at on public.markets;
create trigger trg_markets_updated_at before update on public.markets
for each row execute function public.set_updated_at();

drop trigger if exists trg_positions_updated_at on public.positions;
create trigger trg_positions_updated_at before update on public.positions
for each row execute function public.set_updated_at();

drop trigger if exists trg_cursors_updated_at on public.indexer_cursors;
create trigger trg_cursors_updated_at before update on public.indexer_cursors
for each row execute function public.set_updated_at();

drop trigger if exists trg_app_config_updated_at on public.app_config;
create trigger trg_app_config_updated_at before update on public.app_config
for each row execute function public.set_updated_at();

drop trigger if exists trg_market_metadata_updated_at on public.market_metadata;
create trigger trg_market_metadata_updated_at before update on public.market_metadata
for each row execute function public.set_updated_at();

-- =========================
-- RLS: public read, service-role writes only
-- =========================
alter table public.markets enable row level security;
alter table public.market_snapshots enable row level security;
alter table public.tx_events enable row level security;
alter table public.positions enable row level security;
alter table public.indexer_cursors enable row level security;
alter table public.app_config enable row level security;
alter table public.market_metadata enable row level security;

drop policy if exists "public read markets" on public.markets;
create policy "public read markets" on public.markets for select to anon, authenticated using (true);

drop policy if exists "public read market_snapshots" on public.market_snapshots;
create policy "public read market_snapshots" on public.market_snapshots for select to anon, authenticated using (true);

drop policy if exists "public read tx_events" on public.tx_events;
create policy "public read tx_events" on public.tx_events for select to anon, authenticated using (true);

drop policy if exists "public read positions" on public.positions;
create policy "public read positions" on public.positions for select to anon, authenticated using (true);

drop policy if exists "public read app_config" on public.app_config;
create policy "public read app_config" on public.app_config for select to anon, authenticated using (true);

drop policy if exists "public read market_metadata" on public.market_metadata;
create policy "public read market_metadata" on public.market_metadata for select to anon, authenticated using (true);

-- indexer_cursors: no public read policy (internal). Service role bypasses RLS.

-- Grants for Supabase API roles
grant usage on schema public to anon, authenticated, service_role;
grant select on public.markets, public.market_snapshots, public.tx_events, public.positions, public.app_config, public.market_metadata to anon, authenticated;
grant all on public.markets, public.market_snapshots, public.tx_events, public.positions, public.indexer_cursors, public.app_config, public.market_metadata to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- Seed default config
insert into public.app_config (key, value)
values
  ('pm_amm', jsonb_build_object(
    'program_id', 'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y',
    'collateral_mint_devnet', '3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ',
    'collateral_mint_mainnet', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    'cluster', 'devnet'
  ))
on conflict (key) do update set value = excluded.value, updated_at = now();
-- Defense in depth: clients only read the public read model. Only the trusted indexer writes.
revoke all on public.markets, public.market_snapshots, public.tx_events, public.positions, public.indexer_cursors, public.market_metadata from anon, authenticated;
grant select on public.markets, public.market_snapshots, public.tx_events, public.positions, public.market_metadata to anon, authenticated;
grant all on public.markets, public.market_snapshots, public.tx_events, public.positions, public.indexer_cursors, public.market_metadata to service_role;
grant usage, select on sequence public.market_snapshots_id_seq to service_role;
-- Preserve on-chain questions in the read model for market discovery and search.
alter table public.markets add column if not exists market_name text;
