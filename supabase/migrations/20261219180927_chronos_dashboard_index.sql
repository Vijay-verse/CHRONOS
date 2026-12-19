-- Composite index supporting Dashboard recent-entry and activity queries per account.
create index if not exists chronos_entries_account_updated_idx
  on public.chronos_entries (account_key, updated_at desc);
