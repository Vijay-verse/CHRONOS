-- Scoped keyset pagination also counts nested audio and video parts.
create function public.chronos_list_media(p_prefix text, p_cursor text, p_limit int)
returns jsonb
language sql stable security invoker
set search_path = ''
as $body$
  select coalesce(jsonb_agg(jsonb_build_object(
    'url', name, 'size', coalesce((metadata->>'size')::bigint, 0)
  ) order by name), '[]'::jsonb)
  from (
    select name, metadata from storage.objects
    where bucket_id = 'chronos-media' and starts_with(name, p_prefix)
      and name > coalesce(p_cursor,'')
    order by name limit least(greatest(1,p_limit),1000) + 1
  ) items
$body$;

create function public.chronos_delete_account(p_key text, p_expected uuid)
returns boolean
language plpgsql volatile security invoker
set search_path = ''
as $body$
begin
  delete from public.chronos_accounts where account_key=p_key and revision=p_expected
    and state->>'closing'='true';
  return found;
end
$body$;

revoke all on function public.chronos_list_media(text,text,int),
  public.chronos_delete_account(text,uuid) from public, anon, authenticated;
grant execute on function public.chronos_list_media(text,text,int),
  public.chronos_delete_account(text,uuid) to service_role;
