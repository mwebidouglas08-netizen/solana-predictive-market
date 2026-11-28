-- Phase 3 hardening: indexes for read paths
create index if not exists markets_resolved_updated_idx on markets(resolved, updated_at desc);
create index if not exists market_snapshots_sig_idx on market_snapshots(signature);
create index if not exists tx_events_slot_idx on tx_events(slot desc);
