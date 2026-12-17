-- All tables are private. The RPC checks membership and serializes each stock change.
create schema insurgencia;
revoke all on schema insurgencia from public, anon, authenticated;
create table insurgencia.settings (
 id boolean primary key default true check(id), revision bigint not null default 0,
 base text not null default 'profit' check(base in ('profit','revenue')), activation_hash text
);
insert into insurgencia.settings default values;
create table insurgencia.members (
 email text primary key check(length(email)<=254 and email like '%@%.%'),
 role text not null check(role in ('admin','editor','viewer'))
);
create table insurgencia.products (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 90),
 category text not null check(length(trim(category)) between 1 and 50),
 cost integer not null default 0 check(cost between 0 and 10000000),
 factor integer not null default 300 check(factor between 1 and 2000),
 stock integer not null default 0 check(stock between 0 and 1000000),
 minimum integer not null default 10 check(minimum between 0 and 1000000),
 art integer not null check(art between 1 and 4),
 position bigint generated always as identity
);
create unique index product_name on insurgencia.products(lower(trim(name)));
insert into insurgencia.products(name,category,art) values
 ('HQ 1','HQ',1),('HQ 2','HQ',2),('Pôster – Damian','Pôster',3),('Pôster – Insurgência','Pôster',2),
 ('Marca-páginas','Marca-páginas',4),('Figurinhas','Figurinhas',1),
 ('Papercraft montado','Papercraft',4),('Papercraft desmontado','Papercraft',2);
create table insurgencia.events (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 90),
 date date not null, lines jsonb not null, revenue bigint not null, cost bigint not null, profit bigint not null,
 cash bigint not null, base text not null, created_at timestamptz default now(), actor uuid not null default auth.uid()
);
create index events_by_date on insurgencia.events(date desc,created_at desc);
create table insurgencia.moves (
 seq bigint generated always as identity primary key, product uuid not null references insurgencia.products,
 name text not null, qty integer not null check(qty<>0), stock integer not null,
 reason text not null check(length(trim(reason)) between 1 and 120), date date not null,
 event uuid references insurgencia.events deferrable initially deferred,
 actor uuid not null default auth.uid()
);
create index moves_product on insurgencia.moves(product);
create index moves_event on insurgencia.moves(event);
create table insurgencia.quotes (
 seq bigint generated always as identity primary key, product uuid not null references insurgencia.products,
 name text not null, supplier text not null check(length(trim(supplier)) between 1 and 90),
 date date not null, qty integer not null check(qty between 1 and 1000000),
 total integer not null check(total between 1 and 1000000000), cost bigint not null,
 factor int not null, suggested bigint not null, current bigint not null, profit bigint not null, fixed bigint not null,
 actor uuid not null default auth.uid()
);
create index quotes_product on insurgencia.quotes(product);
create table insurgencia.withdrawals(
 seq bigint generated always as identity primary key, reason text not null check(length(trim(reason)) between 1 and 120),
 amount bigint not null check(amount>0), date date not null, actor uuid not null default auth.uid()
);
alter table insurgencia.settings enable row level security;
alter table insurgencia.members enable row level security;
alter table insurgencia.products enable row level security;
alter table insurgencia.moves enable row level security;
alter table insurgencia.events enable row level security;
alter table insurgencia.quotes enable row level security;
alter table insurgencia.withdrawals enable row level security;

create function public.insurgencia_inventory(action text default 'read', payload jsonb default '{}', expected bigint default null)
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
   insert into insurgencia.members values(me,'admin');
   update insurgencia.settings set activation_hash=null;
 end if;
 select role into access_role from insurgencia.members where email=me;
 if access_role is null then return jsonb_build_object('role','pending','first',cfg.activation_hash is not null); end if;
 if action not in ('read','activate') then
   if expected is distinct from cfg.revision then raise exception 'Dados atualizados por outra pessoa. Recarregue a página e confira os valores.'; end if;
   if access_role='viewer' or (action in ('settings','member','withdraw') and access_role<>'admin') then raise exception 'Acesso restrito.'; end if;
   case action
   when 'member' then
     target:=lower(trim(payload->>'email'));
     if target=me then raise exception 'Você não pode alterar o próprio perfil.'; end if;
     if payload->>'role'='remove' then delete from insurgencia.members where email=target;
     else insert into insurgencia.members values(target,payload->>'role')
       on conflict(email) do update set role=excluded.role; end if;
   when 'settings' then update insurgencia.settings set base=payload->>'base';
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
   'members',case when access_role='admin' then (select jsonb_agg(m order by email) from insurgencia.members m) else '[]'::jsonb end,
   'products',(select jsonb_agg(p1 order by position) from insurgencia.products p1),
   'events',coalesce((select jsonb_agg(e order by date desc,created_at desc) from insurgencia.events e),'[]'),
   'moves',coalesce((select jsonb_agg(m order by seq desc) from insurgencia.moves m),'[]'),
   'quotes',coalesce((select jsonb_agg(q order by seq desc) from insurgencia.quotes q),'[]'),
   'withdrawals',coalesce((select jsonb_agg(w order by seq desc) from insurgencia.withdrawals w),'[]'));
end $$;
revoke all on function public.insurgencia_inventory(text,jsonb,bigint) from public, anon;
grant execute on function public.insurgencia_inventory(text,jsonb,bigint) to authenticated;
