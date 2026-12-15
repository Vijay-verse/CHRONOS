begin;
create table public.entities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check(length(trim(title)) between 1 and 240),
  content text not null default '' check(length(content)<=64000),
  original text not null default '' check(length(original)<=64000),
  kind text not null default 'Note' check(length(kind) between 1 and 80),
  modules text[] not null default '{}' check(modules <@ array['Genesis','Atlas','Archive','Ascend','Compass','Horizon','Mirror','Legacy']::text[] and cardinality(modules)<=8),
  tags text[] not null default '{}' check(cardinality(tags)<=32 and length(array_to_string(tags,','))<=1200),
  event_date date not null default current_date,
  source text not null default '' check(source='' or (source ~ '^https?://' and length(source)<=2000)),
  details jsonb not null default '{}' check(jsonb_typeof(details)='object' and length(details::text)<=32000),
  ai_allowed boolean not null default false,
  archived boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (to_tsvector('simple',title||' '||content||' '||kind)) stored,
  unique(owner_id,id)
);
create index entity_recent on public.entities(owner_id,archived,event_date desc,id);
create index entity_search on public.entities using gin(search_vector);
create index entity_modules on public.entities using gin(modules);
create index entity_tags on public.entities using gin(tags);
create table public.relationships (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  from_id uuid not null, to_id uuid not null,
  relation text not null check(relation in ('Related to','Learned from','Inspired by','Requires','Supports','Contradicts','Contributed to','Experienced with','Part of','Influenced by','Led to')),
  check(from_id<>to_id), unique(owner_id,from_id,to_id,relation),
  foreign key(owner_id,from_id) references public.entities(owner_id,id) on delete cascade,
  foreign key(owner_id,to_id) references public.entities(owner_id,id) on delete cascade
);
create index edges_in on public.relationships(owner_id,to_id);
create table public.versions(id bigint generated always as identity primary key, owner_id uuid not null, entity_id uuid not null, revision integer not null, snapshot jsonb not null, recorded_at timestamptz not null default now(), foreign key(owner_id,entity_id) references public.entities(owner_id,id) on delete cascade);
create index entity_versions on public.versions(owner_id,entity_id,revision desc);
create table public.preferences(owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade, name text not null default '' check(length(name)<=80), chapter text not null default '' check(length(chapter)<=160), theme text not null default 'dark' check(theme in ('dark','light')), mirror_ai boolean not null default false, dashboard text[] not null default array['Compass','Atlas','Archive','Mirror']);
create table public.vault_files(id uuid primary key,owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade, label text not null check(length(label) between 1 and 160), folder text not null default '' check(length(folder)<=120), bytes bigint not null check(bytes between 1 and 15728640),created_at timestamptz not null default now());
create table public.ai_usage(owner_id uuid not null references auth.users(id) on delete cascade,hour timestamptz not null,calls integer not null default 0,primary key(owner_id,hour));
do $$ declare n text; begin
 foreach n in array array['entities','relationships','versions','preferences','vault_files','ai_usage'] loop
 execute format('alter table public.%I enable row level security',n);
 execute format('revoke all on table public.%I from public, anon, authenticated',n);
 if n in ('versions','ai_usage') then
 execute format('grant select on public.%I to authenticated',n);
 execute format('create policy own_read on public.%I for select to authenticated using (owner_id=(select auth.uid()))',n);
 else
 execute format('grant select, insert, update, delete on public.%I to authenticated',n);
 execute format('create policy own_rows on public.%I for all to authenticated using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()))',n);
 end if;
 end loop; end $$;
create function public.version_entity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then new.revision:=1; new.created_at:=now();
 else
 insert into public.versions(owner_id,entity_id,revision,snapshot) values(old.owner_id,old.id,old.revision,to_jsonb(old)-'search_vector'-'owner_id');
 new.id:=old.id; new.owner_id:=old.owner_id; new.original:=old.original; new.revision:=old.revision+1; new.created_at:=old.created_at;
 end if; new.updated_at:=now(); return new;
end $$;
create trigger entity_version before insert or update on public.entities for each row execute function public.version_entity();
create function public.universe_counts() returns table(module text,total bigint) language sql stable security invoker set search_path='' as $$
  select m,count(*) from public.entities e cross join lateral unnest(e.modules) m where not e.archived and e.owner_id=auth.uid() group by m
$$;
create function public.reserve_ai_call() returns boolean language plpgsql security definer set search_path='' as $$
declare used integer; begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 insert into public.ai_usage values(auth.uid(),date_trunc('hour',now()),1) on conflict(owner_id,hour) do update set calls=public.ai_usage.calls+1 where public.ai_usage.calls<10 returning calls into used;
 return used is not null;
end $$;
create function public.delete_my_account(confirmation text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or confirmation is distinct from 'DELETE MY UNIVERSE' then raise exception 'Confirmation required'; end if;
 if exists(select 1 from storage.objects where bucket_id='chronos-vault' and split_part(name,'/',1)=auth.uid()::text) then raise exception 'Remove remaining vault objects first'; end if;
 delete from auth.users where id=auth.uid();
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('chronos-vault','chronos-vault',false,15728640,array['application/octet-stream']) on conflict(id) do nothing;
create policy chronos_vault_read on storage.objects for select to authenticated using(bucket_id='chronos-vault' and split_part(name,'/',1)=(select auth.uid())::text);
create policy chronos_vault_insert on storage.objects for insert to authenticated with check(bucket_id='chronos-vault' and split_part(name,'/',1)=(select auth.uid())::text);
create policy chronos_vault_delete on storage.objects for delete to authenticated using(bucket_id='chronos-vault' and split_part(name,'/',1)=(select auth.uid())::text);
do $$ declare sig text; begin foreach sig in array array['public.universe_counts()','public.reserve_ai_call()','public.delete_my_account(text)'] loop
 execute 'revoke all on function '||sig||' from public,anon'; execute 'grant execute on function '||sig||' to authenticated';
end loop; end $$;
revoke all on function public.version_entity() from public,anon,authenticated;
commit;
