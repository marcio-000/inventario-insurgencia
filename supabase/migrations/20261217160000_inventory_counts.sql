-- One reconciliation is a single revision, with a common identifier across movement rows.
alter table insurgencia.moves add column count_id uuid;
alter table insurgencia.moves add constraint moves_count_without_sale
  check (count_id is null or event is null);
create unique index moves_count_product on insurgencia.moves(count_id, product) where count_id is not null;

alter table insurgencia.products add column sku text generated always as
  ('INS-' || lpad(position::text, greatest(4,length(position::text)), '0')) stored;
create unique index products_sku on insurgencia.products(sku);

create or replace view public.insurgencia_movimentacoes with (security_invoker = true) as
select seq as id, date as data, name as produto, qty as variacao,
       stock as saldo, reason as motivo, event as evento_id, product as produto_id,
       count_id as contagem_id
from insurgencia.moves order by seq desc offset 0;

create or replace view public.insurgencia_produtos with (security_invoker = true) as
select id, name as produto, category as categoria, stock as estoque,
       minimum as estoque_minimo, stock <= minimum as repor,
       round(cost / 100.0, 2) as custo_unitario,
       case mode when 'markup' then 'Acréscimo' else 'Percentual do custo' end as regra,
       case mode when 'markup' then factor-100 else factor end as percentual,
       round(round(cost::numeric * factor / 100) / 100, 2) as preco_venda,
       description as descricao, sku as codigo,
       case when stock=0 then 'Esgotado' when stock<=minimum then 'A repor' else 'Disponível' end as situacao,
       round(cost::numeric * stock / 100, 2) as custo_estoque
from insurgencia.products
where deleted_at is null
order by position offset 0;

create or replace function insurgencia.insurgencia_inventory(action text default 'read', payload jsonb default '{}', expected bigint default null)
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
   update insurgencia.settings set activation_hash=null where id=true;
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
        where id=(payload->>'id')::uuid and deleted_at is null returning * into strict p;
       -- Older clients send stock=0 on edits. Only an explicit new_stock changes the balance.
       if payload ? 'new_stock' then
         qty_in:=(payload->>'new_stock')::int-p.stock;
         if qty_in<>0 then
           update insurgencia.products set stock=stock+qty_in where id=p.id returning * into p;
           insert into insurgencia.moves(product,name,qty,stock,reason,date)
             values(p.id,p.name,qty_in,p.stock,coalesce(nullif(reason_in,''),'Ajuste de estoque'),day);
         end if;
       end if;
     end if;
     update insurgencia.products set description=coalesce(payload->>'description',''), image=payload->>'image',
       mode=coalesce(payload->>'mode','markup') where id=p.id;
   when 'delete_product' then
     update insurgencia.products set deleted_at=now()
       where id=(payload->>'id')::uuid and deleted_at is null returning * into strict p;
     if p.stock>0 then
       insert into insurgencia.moves(product,name,qty,stock,reason,date)
         values(p.id,p.name,-p.stock,0,'Produto enviado à lixeira',day);
     end if;
   when 'restore_product' then
     update insurgencia.products set deleted_at=null,name=coalesce(nullif(title,''),name)
       where id=(payload->>'id')::uuid and deleted_at is not null returning * into strict p;
     if p.stock>0 then
       insert into insurgencia.moves(product,name,qty,stock,reason,date)
         values(p.id,p.name,p.stock,p.stock,'Produto restaurado',day);
     end if;
   when 'stock_count' then
     if coalesce(length(reason_in),0) not between 1 and 120
       or jsonb_typeof(payload->'items') is distinct from 'array' then
       raise exception 'Confira o motivo e os produtos da contagem.';
     end if;
     if jsonb_array_length(payload->'items') not between 1 and 1000 then
       raise exception 'Selecione de 1 a 1000 produtos por contagem.';
     end if;
     for line in select value from jsonb_array_elements(payload->'items') loop
       if jsonb_typeof(line->'stock') is distinct from 'number'
         or line->>'stock' !~ '^[0-9]{1,7}$' then raise exception 'Quantidade inválida.'; end if;
       select * into strict p from insurgencia.products where id=(line->>'id')::uuid and deleted_at is null;
       qty_in:=(line->>'stock')::int-p.stock;
       if qty_in=0 or p.stock+qty_in>1000000 or items @> jsonb_build_array(p.id) then
         raise exception 'Confira a contagem de %.',p.name;
       end if;
       items:=items||jsonb_build_array(p.id);
       update insurgencia.products set stock=stock+qty_in where id=p.id returning * into p;
       insert into insurgencia.moves(product,name,qty,stock,reason,date,count_id)
         values(p.id,p.name,qty_in,p.stock,reason_in,day,event_id);
     end loop;
   when 'move' then
     qty_in:=(payload->>'qty')::int;
     update insurgencia.products set stock=stock+qty_in where id=(payload->>'id')::uuid and deleted_at is null returning * into strict p;
     insert into insurgencia.moves(product,name,qty,stock,reason,date) values(p.id,p.name,qty_in,p.stock,reason_in,day);
   when 'event' then
     if (payload->>'date')::date>day then raise exception 'Data de fechamento futura.'; end if;
     for line in select value from jsonb_array_elements(payload->'items') loop
       qty_in:=(line->>'qty')::int;
       select * into strict p from insurgencia.products where id=(line->>'id')::uuid and deleted_at is null;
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
     select * into strict p from insurgencia.products where id=(payload->>'id')::uuid and deleted_at is null;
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
   update insurgencia.settings set revision=revision+1 where id=true returning * into cfg;
 end if;
 return jsonb_build_object('role',access_role,'stockCount',true,'base',cfg.base,'revision',cfg.revision,
   'products',coalesce((select jsonb_agg(p1 order by position) from insurgencia.products p1 where deleted_at is null),'[]'),
   'deletedProducts',coalesce((select jsonb_agg(p1 order by deleted_at desc) from insurgencia.products p1 where deleted_at is not null),'[]'),
   'events',coalesce((select jsonb_agg(e order by date desc,created_at desc) from insurgencia.events e),'[]'),
   'moves',coalesce((select jsonb_agg(m order by seq desc) from insurgencia.moves m),'[]'),
   'quotes',coalesce((select jsonb_agg(q order by seq desc) from insurgencia.quotes q),'[]'),
   'withdrawals',coalesce((select jsonb_agg(w order by seq desc) from insurgencia.withdrawals w),'[]'));
exception when no_data_found then
 raise exception 'Produto indisponível. Recarregue o estoque e tente novamente.';
end $$;
notify pgrst, 'reload schema';
