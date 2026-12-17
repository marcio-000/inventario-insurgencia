-- Only the authenticated administrator can edit their own profile.
alter table insurgencia.members
  add column display_name text not null default 'Amazon América'
    check (length(btrim(display_name)) between 1 and 60 and display_name !~ '[[:cntrl:]]'),
  add column avatar text check (
    length(avatar) <= 120000 and avatar ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/=]+$'
  ),
  add column profile_version bigint not null default 0;

-- Reuse the inventory's account and MFA checks before accessing profile data.
create function insurgencia.inventory_with_profile(action text, payload jsonb, expected bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  snapshot jsonb;
  member insurgencia.members;
  label text;
begin
  snapshot := insurgencia.insurgencia_inventory(
    case when action = 'profile' then 'read' else action end, payload, expected
  );
  if (snapshot->>'role') is distinct from 'admin' then return snapshot; end if;

  if action = 'profile' then
    label := btrim(payload->>'displayName');
    if label is null or length(label) not between 1 and 60 or label ~ '[[:cntrl:]]' then
      raise exception 'Informe um nome de exibição de até 60 caracteres.';
    end if;
    update insurgencia.members
    set display_name=label, avatar=payload->>'avatar', profile_version=profile_version+1
    where account=auth.uid() and role='admin' and profile_version=(payload->>'version')::bigint
    returning * into member;
    if not found then raise exception 'O perfil mudou em outra sessão. Recarregue a página antes de editar.'; end if;
  else
    select * into strict member from insurgencia.members where account=auth.uid() and role='admin';
  end if;
  return snapshot || jsonb_build_object('profile', jsonb_build_object(
    'displayName', member.display_name, 'avatar', member.avatar, 'version', member.profile_version
  ));
end $$;
revoke all on function insurgencia.inventory_with_profile(text,jsonb,bigint) from public,anon;
grant execute on function insurgencia.inventory_with_profile(text,jsonb,bigint) to authenticated;

create or replace function public.insurgencia_inventory(action text default 'read', payload jsonb default '{}', expected bigint default null)
returns jsonb language sql security invoker set search_path='' as $$
  select insurgencia.inventory_with_profile(action,payload,expected)
$$;
revoke all on function public.insurgencia_inventory(text,jsonb,bigint) from public,anon;
grant execute on function public.insurgencia_inventory(text,jsonb,bigint) to authenticated;
notify pgrst, 'reload schema';
