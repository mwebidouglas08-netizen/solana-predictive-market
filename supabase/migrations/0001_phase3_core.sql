-- Phase 3: pm-AMM read model (not financial authority)
create extension if not exists pgcrypto;

create table if not exists markets (
  market_pda text primary key,
  market_id numeric not null,
  authority text not null,
  collateral_mint text not null,
  yes_mint text not null,
  no_mint text not null,
  vault text not null,
  end_ts timestamptz not null,
  initial_price_bps integer not null default 5000,
  resolved boolean not null default false,
  winning_side smallint not null default 0,
  last_signature text,
  last_slot bigint,
  updated_at timestamptz not null default now()
);

create table if not exists market_snapshots (
  id bigserial primary key,
  market_pda text not null references markets(market_pda) on delete cascade,
  slot bigint not null,
  signature text,
  yes_price double precision,
  no_price double precision,
  reserve_yes double precision,
  reserve_no double precision,
  l_eff double precision,
  captured_at timestamptz not null default now()
);
create index if not exists market_snapshots_market_captured_idx on market_snapshots(market_pda, captured_at desc);

create table if not exists tx_events (
  signature text primary key,
  slot bigint,
  block_time timestamptz,
  market_pda text references markets(market_pda) on delete set null,
  signer text,
  action text not null,
  raw jsonb not null,
  ingested_at timestamptz not null default now(),
  unique(signature)
);
create index if not exists tx_events_market_time_idx on tx_events(market_pda, block_time desc);

create table if not exists positions (
  owner text not null,
  market_pda text not null references markets(market_pda) on delete cascade,
  yes_balance numeric not null default 0,
  no_balance numeric not null default 0,
  lp_shares numeric not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner, market_pda)
);
create index if not exists positions_owner_idx on positions(owner);

create table if not exists indexer_cursors (
  id text primary key,
  last_signature text,
  last_slot bigint,
  updated_at timestamptz not null default now()
);

alter table markets enable row level security;
alter table market_snapshots enable row level security;
alter table tx_events enable row level security;
alter table positions enable row level security;
alter table indexer_cursors enable row level security;

drop policy if exists "public read markets" on markets;
create policy "public read markets" on markets for select using (true);
drop policy if exists "public read market_snapshots" on market_snapshots;
create policy "public read market_snapshots" on market_snapshots for select using (true);
drop policy if exists "public read tx_events" on tx_events;
create policy "public read tx_events" on tx_events for select using (true);
drop policy if exists "public read positions" on positions;
create policy "public read positions" on positions for select using (true);
