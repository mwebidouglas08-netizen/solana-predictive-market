-- Real-world market metadata for production discovery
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

drop trigger if exists trg_market_metadata_updated_at on public.market_metadata;
create trigger trg_market_metadata_updated_at before update on public.market_metadata
for each row execute function public.set_updated_at();

alter table public.market_metadata enable row level security;
do  begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='market_metadata' and policyname='market_metadata_public_read') then
    create policy market_metadata_public_read on public.market_metadata for select using (true);
  end if;
end ;
grant select on public.market_metadata to anon, authenticated;
grant select, insert, update, delete on public.market_metadata to service_role;
