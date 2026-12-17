export const money = (c) =>
  (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const units = (n) => n.toLocaleString('pt-BR')
export const date = (d) => d.split('-').reverse().join('/')
export const today = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
export const cents = (x) => Math.round((Number(x) + Number.EPSILON) * 100)
export const price = (p) => Math.round((p.cost * p.factor) / 100)
export const sum = (arr, fn) => arr.reduce((v, x) => v + fn(x), 0)
export const categories = [
  'HQ',
  'Pôster',
  'Marca-páginas',
  'Figurinhas',
  'Papercraft',
  'Outro',
]
export function sale(products, items, base) {
  const lines = items.map(({ id, qty }) => {
    const p = products.find((p) => p.id === id)
    if (!p || !Number.isInteger(qty) || qty < 1 || qty > p.stock)
      throw Error('Quantidade inválida ou estoque insuficiente.')
    if (!p.cost)
      throw Error('Configure o custo de produção de ' + p.name + ' no estoque.')
    return { id, name: p.name, qty, cost: p.cost, price: price(p) }
  })
  if (!lines.length || new Set(lines.map((x) => x.id)).size !== lines.length)
    throw Error(
      'Informe as vendas de pelo menos um produto, sem repetir itens.',
    )
  const revenue = sum(lines, (l) => l.qty * l.price),
    cost = sum(lines, (l) => l.qty * l.cost),
    profit = revenue - cost
  return {
    lines,
    revenue,
    cost,
    profit,
    base,
    cash: Math.round(Math.max(0, base === 'profit' ? profit : revenue) / 5),
  }
}
export function estimate(p, total, qty) {
  const cost = Math.round(total / qty),
    suggested = Math.round((total * p.factor) / (qty * 100))
  return {
    name: p.name,
    qty,
    total,
    cost,
    suggested,
    current: price(p),
    factor: p.factor,
    profit: suggested * qty - total,
    fixed: price(p) * qty - total,
  }
}
export const balance = (s) =>
  sum(s.events, (e) => e.cash) - sum(s.withdrawals, (w) => w.amount)
