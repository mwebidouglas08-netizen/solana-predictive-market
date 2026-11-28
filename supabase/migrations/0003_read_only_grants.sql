-- Defense in depth: clients only read the public read model. Only the trusted indexer writes.
revoke all on public.markets, public.market_snapshots, public.tx_events, public.positions, public.indexer_cursors from anon, authenticated;
grant select on public.markets, public.market_snapshots, public.tx_events, public.positions to anon, authenticated;
grant all on public.markets, public.market_snapshots, public.tx_events, public.positions, public.indexer_cursors to service_role;
grant usage, select on sequence public.market_snapshots_id_seq to service_role;
