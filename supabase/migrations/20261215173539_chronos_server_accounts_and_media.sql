-- Private backend for Chronos. Account keys are derived by the authenticated
-- application server. No client role has direct read or write privileges.
create table public.chronos_accounts (
  account_key text primary key check (length(account_key) between 1 and 255),
  revision uuid not null default gen_random_uuid(),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.chronos_entries (
  account_key text not null references public.chronos_accounts(account_key) on delete cascade,
  entry_id uuid not null,
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (account_key, entry_id)
);
alter table public.chronos_accounts enable row level security;
alter table public.chronos_entries enable row level security;
revoke all on public.chronos_accounts, public.chronos_entries from public, anon, authenticated;
grant select, insert, update, delete on public.chronos_accounts, public.chronos_entries to service_role;

-- Read the metadata, revision and all entries from one consistent snapshot.
create function public.chronos_read_account(p_key text)
returns jsonb
language sql stable security invoker
set search_path = ''
as $body$
  select jsonb_build_object(
    'revision', a.revision,
    'state', a.state,
    'entries', coalesce((
      select jsonb_object_agg(e.entry_id, e.record)
      from public.chronos_entries e where e.account_key=a.account_key
    ), '{}'::jsonb)
  ) from public.chronos_accounts a where a.account_key=p_key
$body$;

-- A null expected revision only permits initial creation. On a conflict, the
-- caller must reload current state before it can attempt another transaction.
create function public.chronos_write_account(p_key text, p_expected uuid, p_state jsonb, p_entries jsonb)
returns uuid
language plpgsql volatile security invoker
set search_path = ''
as $body$
declare
  next_revision uuid;
begin
  if jsonb_typeof(p_state) is distinct from 'object'
     or jsonb_typeof(p_entries) is distinct from 'object' then
    raise exception 'Invalid Chronos snapshot' using errcode = '22023';
  end if;
  if p_expected is null then
    insert into public.chronos_accounts(account_key,state)
    values (p_key,p_state)
    on conflict (account_key) do nothing
    returning revision into next_revision;
  else
    update public.chronos_accounts
    set state=p_state, revision=gen_random_uuid(), updated_at=now()
    where account_key=p_key and revision=p_expected
    returning revision into next_revision;
  end if;
  if next_revision is null then
    raise exception 'Chronos revision conflict' using errcode='PT409';
  end if;
  delete from public.chronos_entries e
    where e.account_key=p_key and not (p_entries ? e.entry_id::text);
  insert into public.chronos_entries as e(account_key,entry_id,record)
    select p_key, t.key::uuid, t.value from jsonb_each(p_entries) t
    on conflict (account_key,entry_id) do update
    set record=excluded.record, updated_at=now()
    where e.record is distinct from excluded.record;
  return next_revision;
end
$body$;
revoke all on function public.chronos_read_account(text),
  public.chronos_write_account(text,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.chronos_read_account(text),
  public.chronos_write_account(text,uuid,jsonb,jsonb) to service_role;

-- Private originals, media chunks and encrypted vault objects. Downloads
-- are authorized by the server, with no public object listing or URLs.
insert into storage.buckets(id, name, public)
values ('chronos-media', 'chronos-media', false);
