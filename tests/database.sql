begin;
do $$
declare
 uid uuid:=gen_random_uuid(); result jsonb; prod jsonb; eid text;
 initial_balance numeric; report_count int; before_delete jsonb; blocked text;
 counted jsonb; second_id text;
begin
 select count(*) into report_count from pg_catalog.pg_class c
 join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind='v' and c.relname like 'insurgencia_%'
   and not has_table_privilege('anon',c.oid,'select')
   and not has_table_privilege('authenticated',c.oid,'select');
 if report_count<>6 then raise exception 'Check dashboard report permissions';end if;
 select saldo_caixa into strict initial_balance from public.insurgencia_financeiro;
 if has_function_privilege('anon','public.insurgencia_inventory(text,jsonb,bigint)','execute') then raise exception 'anon'; end if;
 set local role anon;
 if (select array_agg(slot) from public.insurgencia_banners) is distinct from array['login'] then raise exception 'public banners'; end if;
 if has_column_privilege('anon','public.insurgencia_banners','image','UPDATE') then raise exception 'anonymous edit';end if;
 reset role;
 insert into auth.users(id,email,email_confirmed_at)values(uid,uid||'@example.invalid',now());
 perform set_config('request.jwt.claim.sub',uid::text,true);
 if public.insurgencia_inventory()->>'role'<>'pending' then raise exception 'pending';end if;
 if has_table_privilege('authenticated','insurgencia.products','select') then raise exception 'direct';end if;
 -- The SQL editor may not preload safeupdate as the REST API does.
 if pg_get_functiondef('insurgencia.insurgencia_inventory(text,jsonb,bigint)'::regprocedure)
      ~* 'update\s+insurgencia\.settings\s+set\s+[^;]+;'
    and exists (
      select from regexp_split_to_table(pg_get_functiondef('insurgencia.insurgencia_inventory(text,jsonb,bigint)'::regprocedure), ';') stmt
      where stmt ~* 'update\s+insurgencia\.settings\s+set\s+' and stmt !~* '\mwhere\M'
    ) then raise exception 'Unfiltered settings update rejected by REST safeupdate'; end if;
 update insurgencia.settings set activation_hash=encode(sha256(convert_to(uid::text,'UTF8')),'hex') where id=true;
 set local role authenticated;
 update public.insurgencia_banners set shade=30 where slot='login';
 if found or (select count(*) from public.insurgencia_banners)<>1 then raise exception 'nonadmin banners'; end if;
 perform public.insurgencia_inventory('activate',jsonb_build_object('code',uid));
 if (select count(*) from public.insurgencia_banners)<>8 then raise exception 'admin banners'; end if;
 update public.insurgencia_banners set image='data:image/webp;base64,QUJD',mobile_x=25,shade=30 where slot='login';
 if not found then raise exception 'admin edit';end if;
 if not exists(select from public.insurgencia_banners where slot='login' and mobile_x=25 and shade=30 and version>0) then raise exception 'banner save';end if;
 begin
   update public.insurgencia_banners set image='https://example.invalid/' where slot='default';
   raise exception 'unsafe banner';
 exception when check_violation then null;end;
 begin
 perform public.insurgencia_inventory('activate',jsonb_build_object('code',uid));
 raise exception 'reused';
 exception when others then if sqlerrm not like 'Código inválido%' then raise; end if;end;
 result:=public.insurgencia_inventory();
 if result#>>'{profile,displayName}' is distinct from 'Amazon América' then raise exception 'profile_default';end if;
 result:=public.insurgencia_inventory('profile','{"displayName":"  Teste  ","version":0,"avatar":"data:image/webp;base64,QUJD"}');
 if result#>>'{profile,displayName}' is distinct from 'Teste'
    or result#>>'{profile,avatar}' is distinct from 'data:image/webp;base64,QUJD' then raise exception 'profile_save';end if;
 begin
   perform public.insurgencia_inventory('profile','{"displayName":"Duplicado","version":0}');
   raise exception 'stale profile';
 exception when others then if sqlerrm not like 'O perfil mudou%' then raise;end if;end;
 begin
   perform public.insurgencia_inventory('profile','{"displayName":"Teste","version":1,"avatar":"https://example.invalid/"}');
   raise exception 'external image';
 exception when check_violation then null;end;
 perform public.insurgencia_inventory('profile','{"displayName":"Teste","version":1,"avatar":null}');
 result:=public.insurgencia_inventory();
 if result#>>'{profile,avatar}' is not null or result#>>'{profile,version}' is distinct from '2' then raise exception 'profile_clear';end if;
 result:=public.insurgencia_inventory('product',jsonb_build_object('name',uid,'category','HQ','cost',1000,
   'factor',400,'minimum',2,'art',1,'stock',0),(result->>'revision')::bigint);
 prod:=result->'products'->-1;
 eid:=prod->>'id';
 result:=public.insurgencia_inventory('product',prod||'{"cost":1000,"factor":400}',(result->>'revision')::bigint);
 result:=public.insurgencia_inventory('move',jsonb_build_object('id',eid,'qty',10,'reason','teste'),(result->>'revision')::bigint);
 result:=public.insurgencia_inventory('event',jsonb_build_object('date','2025-12-15','name','teste','items',jsonb_build_array(jsonb_build_object('id',eid,'qty',3))),(result->>'revision')::bigint);
 if not (result->'events' @> '[{"name":"teste","revenue":12000,"cost":3000,"profit":9000,"cash":2400}]') or (result#>>'{products,-1,stock}')::int<>7 then raise exception 'event';end if;
 result:=public.insurgencia_inventory('quote',jsonb_build_object('id',eid,'qty',3,'total',1000,'supplier','teste'),(result->>'revision')::bigint);
 if result#>>'{quotes,0,profit}'<>'2999' then raise exception 'quote';end if;
 result:=public.insurgencia_inventory('withdraw','{"reason":"teste","amount":500}',(result->>'revision')::bigint);
 result:=public.insurgencia_inventory('product',prod,(result->>'revision')::bigint);
 if result#>>'{products,-1,stock}' is distinct from '7' then raise exception 'legacy edit';end if;
 result:=public.insurgencia_inventory('product',prod||'{"new_stock":4,"reason":"Contagem"}',(result->>'revision')::bigint);
 if not (result#>'{moves,0}' @> '{"stock":4,"qty":-3,"reason":"Contagem"}') then raise exception 'edit count';end if;
 before_delete:=result;
 result:=public.insurgencia_inventory('delete_product',prod,(result->>'revision')::bigint);
 if result->'products' @> jsonb_build_array(jsonb_build_object('id',eid))
   or not (result->'deletedProducts' @> jsonb_build_array(jsonb_build_object('id',eid,'stock',4)))
   or not (result#>'{moves,0}' @> '{"stock":0,"qty":-4}') then raise exception 'trash';end if;
 reset role;
 if exists(select from public.insurgencia_produtos where id=eid::uuid) then raise exception 'trash report';end if;
 set local role authenticated;
 foreach blocked in array array['product','move','event','quote','delete_product'] loop
   begin
     perform public.insurgencia_inventory(blocked,prod||jsonb_build_object('qty',1,'items',jsonb_build_array(prod)),(result->>'revision')::bigint);
     raise exception 'action allowed on deleted item %',blocked;
   exception when others then if sqlerrm not like 'Produto indisponível%' then raise;end if;end;
 end loop;
 result:=public.insurgencia_inventory('product',prod-'id',(result->>'revision')::bigint);
 begin
   perform public.insurgencia_inventory('restore_product',prod,(result->>'revision')::bigint);
   raise exception 'duplicate restored';
 exception when unique_violation then null;end;
 result:=public.insurgencia_inventory('restore_product',prod||jsonb_build_object('name',uid||' B'),(result->>'revision')::bigint);
 if not (result->'products' @> jsonb_build_array(jsonb_build_object('id',eid,'stock',4,'name',uid||' B')))
   or not (result#>'{moves,0}' @> '{"stock":4,"qty":4}')
   or result->'quotes' is distinct from before_delete->'quotes'
   or result->'events' is distinct from before_delete->'events'
   or result->'withdrawals' is distinct from before_delete->'withdrawals' then raise exception 'restore';end if;
 if result->>'stockCount' is distinct from 'true' or coalesce(result#>>'{products,-1,sku}','') !~ '^INS-[0-9]{4,}$' then raise exception 'count support'; end if;
 second_id:=result#>>'{products,-1,id}';
 begin
   perform public.insurgencia_inventory('stock_count',jsonb_build_object('reason','Teste','items',
     jsonb_build_array(jsonb_build_object('id',eid,'stock',2),jsonb_build_object('id',eid,'stock',3))),(result->>'revision')::bigint);
   raise exception 'duplicate count accepted';
 exception when others then if sqlerrm not like 'Confira a contagem%' then raise;end if;end;
 if public.insurgencia_inventory() is distinct from result then raise exception 'partial count'; end if;
 begin
   perform public.insurgencia_inventory('stock_count',jsonb_build_object('reason','Teste','items',
     jsonb_build_array(jsonb_build_object('id',eid,'stock',2),jsonb_build_object('id',second_id,'stock',-1))),(result->>'revision')::bigint);
   raise exception 'negative count accepted';
 exception when others then if sqlerrm not like 'Quantidade inválida%' then raise;end if;end;
 if public.insurgencia_inventory() is distinct from result then raise exception 'negative count not rolled back'; end if;
 counted:=public.insurgencia_inventory('stock_count',jsonb_build_object('reason','Teste','items',
   jsonb_build_array(jsonb_build_object('id',eid,'stock',0),jsonb_build_object('id',second_id,'stock',9))),(result->>'revision')::bigint);
 if counted#>>'{moves,0,count_id}' is null or counted#>>'{moves,0,count_id}' is distinct from counted#>>'{moves,1,count_id}'
    or counted#>>'{moves,1,qty}' is distinct from '-4' or counted#>>'{moves,0,qty}' is distinct from '9'
    or counted->'events' is distinct from result->'events' or (counted->>'revision')::bigint<>(result->>'revision')::bigint+1
 then raise exception 'count result';end if;
 begin
 perform public.insurgencia_inventory('move',jsonb_build_object('id',eid,'qty',10,'reason','teste'),-1);
 raise exception 'stale';
 exception when others then if sqlerrm not like 'Dados atualizados%' then raise;end if;end;
 reset role;
 if (select saldo_caixa from public.insurgencia_financeiro) is distinct from initial_balance+19
    or (select count(*) from public.insurgencia_movimentacoes where contagem_id=(counted#>>'{moves,0,count_id}')::uuid)<>2
    or not exists(select from public.insurgencia_produtos where id=eid::uuid and situacao='Esgotado' and custo_estoque=0 and codigo=prod->>'sku')
    or not exists (select from public.insurgencia_produtos where id=eid::uuid and preco_venda=40)
    or not exists (select from public.insurgencia_eventos where evento='teste' and faturamento=120 and caixa=24)
    or not exists (select from public.insurgencia_movimentacoes where produto_id=eid::uuid and variacao=-3)
    or not exists (select from public.insurgencia_orcamentos where grafica='teste' and lucro_preco_sugerido=29.99)
    or not exists (select from public.insurgencia_retiradas where motivo='teste' and valor=5)
 then raise exception 'Dashboard report values';end if;
 delete from insurgencia.members where account=uid;
 if public.insurgencia_inventory('profile','{"displayName":"Teste","version":2}') ? 'profile' then raise exception 'profile_nonadmin';end if;
 if public.insurgencia_inventory('move','{}',0)->>'role'<>'pending' then raise exception 'nonadmin';end if;
end $$;
select 'ok' as tests, jobname, schedule,active from cron.job where jobname='insurgencia-weekly-check';
rollback;
