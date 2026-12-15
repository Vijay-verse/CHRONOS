begin;
set local role service_role;
do $test$
declare
  a text := 'verify-' || gen_random_uuid()::text;
  b text := 'verify-' || gen_random_uuid()::text;
  id text := gen_random_uuid()::text;
  rev uuid;
  changed uuid;
  initial jsonb;
begin
  initial := jsonb_build_object(id,jsonb_build_object('title','Offline test'));
  rev := public.chronos_write_account(a,null,'{}',initial);
  perform public.chronos_write_account(b,null,'{}','{}');
  if public.chronos_read_account(a)->'entries' is distinct from initial or
     public.chronos_read_account(b)->'entries' is distinct from '{}'::jsonb then
    raise exception 'Account isolation failed';
  end if;
  changed := public.chronos_write_account(a,rev,'{"version":2}',jsonb_build_object(id,'{"title":"Edited"}'::jsonb));
  begin
    perform public.chronos_write_account(a,rev,'{}','{}');
    raise exception 'Unexpected stale write';
  exception when sqlstate 'PT409' then null;
  end;
  begin
    perform public.chronos_write_account(a,null,'{}','{}');
    raise exception 'Unexpected duplicate creation';
  exception when sqlstate 'PT409' then null;
  end;
  if public.chronos_read_account(a)->'entries'->id->>'title' is distinct from 'Edited' then
    raise exception 'Conflict lost edits';
  end if;
  perform public.chronos_write_account(a,changed,'{}','{}');
  if public.chronos_read_account(a)->'entries' is distinct from '{}'::jsonb then
    raise exception 'Delete failed';
  end if;
end
$test$;
rollback;
