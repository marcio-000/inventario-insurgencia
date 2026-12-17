import { sale, estimate, balance, today, categories } from './domain.js'
export const products = [
  ['HQ 1', 0, 1000, 374, 1],
  ['HQ 2', 0, 1200, 290, 2],
  ['Pôster – Damian', 1, 500, 116, 3],
  ['Pôster – Insurgência', 1, 500, 62, 2],
  ['Marca-páginas', 2, 100, 178, 4],
  ['Figurinhas', 3, 200, 150, 1],
  ['Papercraft montado', 4, 800, 14, 4],
  ['Papercraft desmontado', 4, 600, 100, 2],
].map(([name, c, cost, stock, art], i) => ({
  id: String(i + 1),
  sku: 'INS-' + String(i + 1).padStart(4, '0'),
  name,
  category: categories[c],
  cost,
  stock,
  art,
  mode: 'markup',
  factor: 400,
  minimum: 15,
}))
export function demo() {
  const events = [
    'CCXP SP',
    'Bienal do Livro RJ',
    'FIC Goiás',
    'AVEC',
    'Anime Friends SP',
    'Ludus BH',
  ]
    .map((name, i) => {
      const items = [
        [19, 28, 23, 16, 29, 25],
        [15, 32, 13, 12, 18, 15],
        [9, 14, 10, 9, 11, 7],
        [5, 8, 6, 7, 9, 6],
        [8, 11, 9, 8, 10, 7],
      ].map((arr, j) => ({ id: String(j + 1), qty: arr[i] }))
      return {
        id: String(i),
        name,
        date: '2026-' + ['02', '04', '06', '07', '09', '11'][i] + '-12',
        ...sale(products, items, 'revenue'),
      }
    })
    .reverse()
  return {
    revision: 0,
    stockCount: true,
    role: 'admin',
    base: 'revenue',
    products: structuredClone(products),
    deletedProducts: [],
    events,
    quotes: [],
    moves: [],
    withdrawals: [],
    members: [],
  }
}
// Reconstruct the initial quantities, then replay sales to keep the ledger balanced.
export function sampleInventory() {
  const state = demo()
  state.profile = {
    displayName: 'Equipe de demonstração',
    avatar: null,
    version: 0,
  }
  state.products.push(
    {
      ...products[2],
      id: '9',
      sku: 'INS-0009',
      name: 'Pôster – Horizonte',
      stock: 0,
    },
    {
      ...products[4],
      id: '10',
      sku: 'INS-0010',
      name: 'Marca-páginas – Edição especial',
      cost: 0,
      stock: 0,
    },
  )
  const events = state.events.splice(0).reverse()
  const daysAgo = (n) => {
    const date = new Date(today() + 'T12:00:00Z')
    date.setUTCDate(date.getUTCDate() - n)
    return date.toISOString().slice(0, 10)
  }
  const names = [
    'Feira do Quadrinho',
    'Encontro de Fanzines',
    'Festival de Ilustração',
    'Feira do Livro',
    'Circuito Independente',
    'Mostra de HQs',
  ]
  const sales = events.map((event, i) => ({
    name: names[i],
    date: daysAgo([160, 124, 85, 53, 29, 5][i]),
    items: [
      ...event.lines.map(({ id, qty }) => ({ id, qty })),
      { id: '6', qty: 8 + i * 2 },
      { id: '7', qty: 2 + i },
      { id: '8', qty: 5 + i },
      { id: '9', qty: 4 },
    ],
  }))
  for (const item of sales.flatMap((e) => e.items)) {
    state.products.find((p) => p.id === item.id).stock += item.qty
  }
  state.moves = state.products
    .filter((p) => p.stock)
    .map((p) => ({
      product: p.id,
      name: p.name,
      qty: p.stock,
      stock: p.stock,
      reason: 'Estoque inicial',
      date: daysAgo(180),
    }))
  let result = state
  for (const event of sales) result = change(result, 'event', event)
  for (const [id, supplier, qty, total, days] of [
    ['1', 'Oficina do Traço', 200, 180000, 15],
    ['2', 'Papel & Cor', 100, 105000, 7],
    ['9', 'Impressão Central', 50, 22500, 2],
  ]) {
    result = change(result, 'quote', { id, supplier, qty, total })
    result.quotes[0].date = daysAgo(days)
  }
  for (const [reason, amount, days] of [
    ['Sinal da impressão', 35000, 20],
    ['Material para a banca', 12500, 3],
  ]) {
    result = change(result, 'withdraw', { reason, amount })
    result.withdrawals[0].date = daysAgo(days)
  }
  return result
}
export function change(state, action, d) {
  const s = structuredClone(state)
  const p = s.products.find((p) => p.id === d.id)
  const id = crypto.randomUUID()
  const move = (p, qty, reason, date = today()) => {
    if (!Number.isInteger(qty) || !qty || qty + p.stock < 0)
      throw Error('Quantidade inválida ou saldo insuficiente.')
    p.stock += qty
    s.moves.unshift({
      product: p.id,
      name: p.name,
      qty,
      reason,
      date,
      stock: p.stock,
    })
  }
  switch (action) {
    case 'product': {
      if (
        s.products.some(
          (x) => x.id !== d.id && x.name.toLowerCase() === d.name.toLowerCase(),
        )
      )
        throw Error('Já existe um produto com esse nome.')
      if (p) {
        const { new_stock, reason, ...fields } = d
        Object.assign(p, { ...fields, stock: p.stock })
        if (new_stock !== undefined && new_stock !== p.stock)
          move(p, new_stock - p.stock, reason)
      } else {
        const sku =
          'INS-' +
          String(s.products.length + s.deletedProducts.length + 1).padStart(
            4,
            '0',
          )
        const item = { ...d, id, sku, stock: 0 }
        s.products.push(item)
        if (d.stock) move(item, d.stock, 'Estoque inicial')
      }
      break
    }
    case 'delete_product':
      s.deletedProducts.unshift({ ...p })
      if (p.stock) move(p, -p.stock, 'Produto enviado à lixeira')
      s.products = s.products.filter((x) => x.id !== d.id)
      break
    case 'restore_product': {
      if (s.products.some((x) => x.name.toLowerCase() === d.name.toLowerCase()))
        throw Error('Já existe um produto com esse nome.')
      const item = s.deletedProducts.find((x) => x.id === d.id)
      const restored = { ...item, name: d.name, stock: 0 }
      s.deletedProducts = s.deletedProducts.filter((x) => x.id !== d.id)
      s.products.push(restored)
      if (item.stock) move(restored, item.stock, 'Produto restaurado')
      break
    }
    case 'stock_count':
      for (const item of d.items) {
        const current = s.products.find((x) => x.id === item.id)
        move(current, item.stock - current.stock, d.reason)
        s.moves[0].count_id = id
      }
      break
    case 'move':
      move(p, d.qty, d.reason)
      break
    case 'event': {
      const e = {
        name: d.name,
        date: d.date,
        id,
        ...sale(s.products, d.items, s.base),
      }
      for (const line of e.lines)
        move(
          s.products.find((p) => p.id === line.id),
          -line.qty,
          e.name,
          e.date,
        )
      s.events.unshift(e)
      s.events.sort((a, b) => b.date.localeCompare(a.date))
      break
    }
    case 'quote':
      s.quotes.unshift({
        id,
        ...d,
        ...estimate(p, d.total, d.qty),
        date: today(),
      })
      break
    case 'withdraw':
      if (d.amount > balance(s) || d.amount <= 0)
        throw Error('Saldo de caixa insuficiente.')
      s.withdrawals.unshift({ ...d, date: today() })
      break
    default:
      throw Error('Entre no espaço da equipe para continuar.')
  }
  s.revision++
  return s
}
