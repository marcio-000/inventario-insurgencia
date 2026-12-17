-- Read-only reports for the Supabase dashboard, with monetary values in BRL.
-- OFFSET 0 prevents automatic updates through otherwise simple views.
create view public.insurgencia_produtos with (security_invoker = true) as
select id, name as produto, category as categoria, stock as estoque,
       minimum as estoque_minimo, stock <= minimum as repor,
       round(cost / 100.0, 2) as custo_unitario,
       case mode when 'markup' then 'Acréscimo' else 'Percentual do custo' end as regra,
       case mode when 'markup' then factor-100 else factor end as percentual,
       round(round(cost::numeric * factor / 100) / 100, 2) as preco_venda,
       description as descricao
from insurgencia.products
order by position offset 0;

create view public.insurgencia_eventos with (security_invoker = true) as
select id, name as evento, date as data,
       (select sum((item->>'qty')::integer) from jsonb_array_elements(lines) item) as unidades,
       round(revenue / 100.0, 2) as faturamento,
       round(cost / 100.0, 2) as custo_producao,
       round(profit / 100.0, 2) as lucro, round(cash / 100.0, 2) as caixa
from insurgencia.events
order by date desc, created_at desc offset 0;

create view public.insurgencia_movimentacoes with (security_invoker = true) as
select seq as id, date as data, name as produto, qty as variacao,
       stock as saldo, reason as motivo, event as evento_id, product as produto_id
from insurgencia.moves
order by seq desc offset 0;

create view public.insurgencia_orcamentos with (security_invoker = true) as
select seq as id, date as data, name as produto, supplier as grafica, qty as tiragem,
       round(total / 100.0, 2) as custo_total,
       round(cost / 100.0, 2) as custo_unitario,
       round(current / 100.0, 2) as preco_atual,
       round(suggested / 100.0, 2) as preco_sugerido,
       round(fixed / 100.0, 2) as lucro_preco_atual,
       round(profit / 100.0, 2) as lucro_preco_sugerido
from insurgencia.quotes
order by seq desc offset 0;

create view public.insurgencia_retiradas with (security_invoker = true) as
select seq as id, date as data, reason as motivo, round(amount / 100.0, 2) as valor
from insurgencia.withdrawals
order by seq desc offset 0;

create view public.insurgencia_financeiro with (security_invoker = true) as
select count(*) as eventos,
       round(coalesce(sum(revenue), 0) / 100, 2) as faturamento,
       round(coalesce(sum(cost), 0) / 100, 2) as custo_producao,
       round(coalesce(sum(profit), 0) / 100, 2) as lucro,
       round(coalesce(sum(cash), 0) / 100, 2) as reservado,
       round((select coalesce(sum(amount),0) from insurgencia.withdrawals) / 100, 2) as retiradas,
       round((coalesce(sum(cash), 0) -
         (select coalesce(sum(amount),0) from insurgencia.withdrawals)) / 100, 2) as saldo_caixa
from insurgencia.events;

revoke all on public.insurgencia_produtos, public.insurgencia_eventos,
 public.insurgencia_movimentacoes, public.insurgencia_orcamentos,
 public.insurgencia_retiradas, public.insurgencia_financeiro
from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
