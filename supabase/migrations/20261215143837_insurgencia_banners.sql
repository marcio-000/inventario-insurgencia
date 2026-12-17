-- Only the login artwork must be readable before authentication.
create table public.insurgencia_banners (
  slot text primary key check (slot in ('login','default','overview','stock','events','finance','quotes','settings')),
  image text check (octet_length(image) <= 1500000 and
    image ~ '^data:image/(webp|jpeg);base64,[A-Za-z0-9+/=]+$'),
  desktop_x smallint not null default 50 check (desktop_x between 0 and 100),
  desktop_y smallint not null default 50 check (desktop_y between 0 and 100),
  mobile_x smallint not null default 50 check (mobile_x between 0 and 100),
  mobile_y smallint not null default 50 check (mobile_y between 0 and 100),
  shade smallint not null default 0 check (shade between 0 and 80),
  version bigint not null default 0
);
insert into public.insurgencia_banners(slot) values
 ('login'),('default'),('overview'),('stock'),('events'),('finance'),('quotes'),('settings');

alter table public.insurgencia_banners enable row level security;
revoke all on public.insurgencia_banners from public,anon,authenticated;
grant select on public.insurgencia_banners to anon,authenticated;
grant update (image,desktop_x,desktop_y,mobile_x,mobile_y,shade) on public.insurgencia_banners to authenticated;

create function insurgencia.can_edit_banners()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from insurgencia.members m join auth.users u on m.account=u.id
    where m.account=auth.uid() and m.role='admin' and u.email_confirmed_at is not null
  ) and (
    coalesce(auth.jwt()->>'aal','')='aal2' or not exists (
      select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified'
    )
  )
$$;
revoke all on function insurgencia.can_edit_banners() from public,anon;
grant execute on function insurgencia.can_edit_banners() to authenticated;

create policy login_art on public.insurgencia_banners
 for select to anon,authenticated using (slot='login');
create policy admin_art_read on public.insurgencia_banners
 for select to authenticated using ((select insurgencia.can_edit_banners()));
create policy admin_art_edit on public.insurgencia_banners
 for update to authenticated using ((select insurgencia.can_edit_banners()))
 with check ((select insurgencia.can_edit_banners()));

create function insurgencia.bump_banner_version() returns trigger
language plpgsql set search_path='' as $$
begin
  new.version := old.version + 1;
  return new;
end $$;
revoke all on function insurgencia.bump_banner_version() from public,anon,authenticated;
create trigger bump_banner_version before update on public.insurgencia_banners
 for each row execute function insurgencia.bump_banner_version();
notify pgrst,'reload schema';
