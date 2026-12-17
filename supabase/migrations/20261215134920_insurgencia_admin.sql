alter table insurgencia.members add column account uuid not null unique references auth.users(id) on delete restrict,
 add constraint admins_only check(role='admin');
alter table insurgencia.products add column description text not null default '' check(length(description)<=800),
 add column image text check(length(image)<=150000 and image ~ '^data:image/webp;base64,[A-Za-z0-9+/=]+$'),
 add column mode text not null default 'markup' check(mode in ('markup','percent')),
 alter column factor set default 400;
update insurgencia.products set factor=400;
update insurgencia.settings set base='revenue';
alter table insurgencia.settings alter column base set default 'revenue';
create or replace function public.insurgencia_inventory(action text default 'read', payload jsonb default '{}', expected bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 me text; access_role text; target text; cfg insurgencia.settings;
 p insurgencia.products; line jsonb; items jsonb:='[]'; event_id uuid:=gen_random_uuid();
 qty_in integer; amount_in bigint; unit_price bigint; proposed bigint; rev bigint:=0; production bigint:=0;
 title text:=trim(payload->>'name'); reason_in text:=trim(payload->>'reason');
 day date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 select lower(email) into me from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if me is null then raise exception 'Confirme seu e-mail para entrar.'; end if;
 if action='read' then select * into cfg from insurgencia.settings for share;
 else select * into cfg from insurgencia.settings for update; end if;
 if action='activate' then
   if cfg.activation_hash is null or cfg.activation_hash is distinct from encode(sha256(convert_to(payload->>'code','UTF8')),'hex')
   then raise exception 'Código inválido ou já utilizado.'; end if;
   insert into insurgencia.members(email,role,account) values(me,'admin',auth.uid());
   update insurgencia.settings set activation_hash=null;
 end if;
 select role into access_role from insurgencia.members where account=auth.uid();
 if exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
   and (auth.jwt()->>'aal') is distinct from 'aal2' then return '{"role":"mfa"}'::jsonb;end if;
 if access_role is null then return jsonb_build_object('role','pending','first',cfg.activation_hash is not null); end if;
 if action is null then raise exception 'Ação inválida.';end if;
 if action not in ('read','activate') then
   if expected is distinct from cfg.revision then raise exception 'Dados atualizados por outra pessoa. Recarregue a página e confira os valores.'; end if;
   if access_role<>'admin' then raise exception 'Acesso restrito.'; end if;
   case action
   when 'product' then
     if payload->>'id' is null then
       insert into insurgencia.products(name,category,cost,factor,minimum,art,stock)
       values(title,payload->>'category',(payload->>'cost')::int,(payload->>'factor')::int,(payload->>'minimum')::int,(payload->>'art')::int,(payload->>'stock')::int) returning * into p;
       if p.stock>0 then insert into insurgencia.moves(product,name,qty,stock,reason,date) values(p.id,p.name,p.stock,p.stock,'Estoque inicial',day); end if;
     else
       update insurgencia.products set name=title,category=payload->>'category',cost=(payload->>'cost')::int,
        factor=(payload->>'factor')::int,minimum=(payload->>'minimum')::int,art=(payload->>'art')::int
        where id=(payload->>'id')::uuid returning * into strict p;
     end if;
     update insurgencia.products set description=coalesce(payload->>'description',''), image=payload->>'image',
       mode=coalesce(payload->>'mode','markup') where id=p.id;
   when 'move' then
     qty_in:=(payload->>'qty')::int;
     update insurgencia.products set stock=stock+qty_in where id=(payload->>'id')::uuid returning * into strict p;
     insert into insurgencia.moves(product,name,qty,stock,reason,date) values(p.id,p.name,qty_in,p.stock,reason_in,day);
   when 'event' then
     if (payload->>'date')::date>day then raise exception 'Data de fechamento futura.'; end if;
     for line in select value from jsonb_array_elements(payload->'items') loop
       qty_in:=(line->>'qty')::int;
       select * into strict p from insurgencia.products where id=(line->>'id')::uuid;
       if qty_in<1 or qty_in>p.stock or p.cost=0 or items @> jsonb_build_array(jsonb_build_object('id',p.id))
       then raise exception 'Confira o custo e a quantidade de %.',p.name; end if;
       unit_price:=round(p.cost::numeric*p.factor/100);
       production:=production+qty_in::bigint*p.cost;
       rev:=rev+qty_in*unit_price;
       items:=items||jsonb_build_object('id',p.id,'name',p.name,'qty',qty_in,'cost',p.cost,'price',unit_price);
       update insurgencia.products set stock=stock-qty_in where id=p.id;
       insert into insurgencia.moves(product,name,qty,stock,reason,date,event)
         values(p.id,p.name,-qty_in,p.stock-qty_in,title,(payload->>'date')::date,event_id);
     end loop;
     if items='[]' then raise exception 'Informe as vendas.'; end if;
     insert into insurgencia.events(id,name,date,lines,revenue,cost,profit,cash,base)
     values(event_id,title,(payload->>'date')::date,items,rev,production,rev-production,
       round(greatest(0,case cfg.base when 'profit' then rev-production else rev end)::numeric/5),cfg.base);
   when 'quote' then
     select * into strict p from insurgencia.products where id=(payload->>'id')::uuid;
     qty_in:=(payload->>'qty')::int; amount_in:=(payload->>'total')::bigint;
     proposed:=round(amount_in::numeric*p.factor/(100::bigint*qty_in));
     unit_price:=round(p.cost::numeric*p.factor/100);
     insert into insurgencia.quotes(product,name,supplier,date,qty,total,cost,factor,suggested,current,profit,fixed)
       values(p.id,p.name,trim(payload->>'supplier'),day,qty_in,amount_in,round(amount_in::numeric/qty_in),p.factor,
       proposed,unit_price,proposed*qty_in-amount_in,unit_price*qty_in-amount_in);
   when 'withdraw' then
     amount_in:=(payload->>'amount')::bigint;
     if amount_in>(select coalesce(sum(cash),0) from insurgencia.events)-(select coalesce(sum(amount),0) from insurgencia.withdrawals)
     then raise exception 'Saldo de caixa insuficiente.'; end if;
     insert into insurgencia.withdrawals(reason,amount,date) values(reason_in,amount_in,day);
   else raise exception 'Ação inválida.';
   end case;
   update insurgencia.settings set revision=revision+1 returning * into cfg;
 end if;
 return jsonb_build_object('role',access_role,'base',cfg.base,'revision',cfg.revision,
      'products',(select jsonb_agg(p1 order by position) from insurgencia.products p1),
   'events',coalesce((select jsonb_agg(e order by date desc,created_at desc) from insurgencia.events e),'[]'),
   'moves',coalesce((select jsonb_agg(m order by seq desc) from insurgencia.moves m),'[]'),
   'quotes',coalesce((select jsonb_agg(q order by seq desc) from insurgencia.quotes q),'[]'),
   'withdrawals',coalesce((select jsonb_agg(w order by seq desc) from insurgencia.withdrawals w),'[]'));
end $$;
revoke all on function public.insurgencia_inventory(text,jsonb,bigint) from public, anon;
grant execute on function public.insurgencia_inventory(text,jsonb,bigint) to authenticated;


create extension if not exists pg_cron;
create table insurgencia.weekly_check (
 id boolean primary key default true check(id),
 checked_at timestamptz not null default now()
);
alter table insurgencia.weekly_check enable row level security;
insert into insurgencia.weekly_check default values;
select cron.schedule('insurgencia-weekly-check','0 12 * * 1',
  $job$update insurgencia.weekly_check set checked_at=now() where id=true$job$);
