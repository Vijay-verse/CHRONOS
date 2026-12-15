begin;
create function public.activity_report(start_day date default null,end_day date default null) returns jsonb language sql stable security invoker set search_path='' as $$
 with selected as (select * from public.entities where owner_id=auth.uid() and not archived and (start_day is null or event_date>=start_day) and (end_day is null or event_date<=end_day)), months as (select date_trunc('month',event_date)::date as month,count(*) as records from selected group by 1 order by 1), kinds as (select kind,count(*) as records from selected group by kind order by 2 desc)
 select jsonb_build_object('total',(select count(*) from selected),'minutes',(select coalesce(sum(case when details->>'Minutes' ~ '^\d{1,7}$' then (details->>'Minutes')::int else 0 end),0) from selected),'complete',(select count(*) from selected where details->>'Status' in ('Complete','Completion') and modules @> array['Compass']),'months',coalesce((select jsonb_agg(to_jsonb(m)) from months m),'[]'::jsonb),'kinds',coalesce((select jsonb_agg(to_jsonb(k)) from kinds k),'[]'::jsonb))
$$;
create function public.restore_universe(backup jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare e jsonb; v jsonb; inserted integer:=0; eid uuid;
begin
 if auth.uid() is null or backup->>'format' is distinct from 'chronos/1' or jsonb_typeof(backup->'entities') is distinct from 'array' or jsonb_typeof(backup->'relationships') is distinct from 'array' or length(backup::text)>16000000 then raise exception 'Invalid or oversized CHRONOS backup';end if;
 for e in select value from jsonb_array_elements(backup->'entities') loop
 eid:=(e->>'id')::uuid;
 if not exists(select 1 from public.entities where id=eid and owner_id=auth.uid()) then
 insert into public.entities(id,title,content,original,kind,modules,tags,event_date,source,details,ai_allowed,archived)
 values(eid,e->>'title',e->>'content',e->>'original',e->>'kind',array(select jsonb_array_elements_text(e->'modules')),array(select jsonb_array_elements_text(e->'tags')),(e->>'event_date')::date,coalesce(e->>'source',''),e->'details',false,coalesce((e->>'archived')::boolean,false));
 inserted:=inserted+1;
 end if; end loop;
 for v in select value from jsonb_array_elements(backup->'relationships') loop
 insert into public.relationships(from_id,to_id,relation) values((v->>'from_id')::uuid,(v->>'to_id')::uuid,v->>'relation') on conflict(owner_id,from_id,to_id,relation) do nothing;
 end loop;return inserted;
end $$;
revoke all on function public.activity_report(date,date),public.restore_universe(jsonb) from public,anon;
grant execute on function public.activity_report(date,date),public.restore_universe(jsonb) to authenticated;
commit;
