-- Keep privileged code in the private schema. Do not expose tables to PostgREST.
alter function public.insurgencia_inventory(text,jsonb,bigint) set schema insurgencia;
revoke all privileges on all tables in schema insurgencia from public, anon, authenticated;
revoke all privileges on all sequences in schema insurgencia from public, anon, authenticated;
grant usage on schema insurgencia to authenticated;
create function public.insurgencia_inventory(action text default 'read', payload jsonb default '{}', expected bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
 select insurgencia.insurgencia_inventory(action,payload,expected)
$$;
revoke all on function public.insurgencia_inventory(text,jsonb,bigint) from public,anon;
grant execute on function public.insurgencia_inventory(text,jsonb,bigint) to authenticated;

-- Only an event trigger uses this preinstalled helper.
do $$
begin
 if exists(select from pg_proc where oid=to_regprocedure('public.rls_auto_enable()')
    and prorettype='event_trigger'::regtype and proowner=current_user::regrole) then
  revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
 end if;
end $$;
