import { test } from 'node:test'
import assert from 'node:assert/strict'
import { price, estimate, sale, balance } from '../src/domain.js'
const hq = { name: 'HQ 1', id: '1', cost: 1000, factor: 400, stock: 25 }
test('acréscimo de 300% e percentual do custo', () => {
  assert.equal(price(hq), 4000)
  assert.equal(price({ ...hq, factor: 300 }), 3000)
})
test('20% da receita entra no caixa, inclusive com lucro menor', () => {
  const event = sale([hq], [{ id: '1', qty: 25 }], 'revenue')
  assert.equal(event.revenue, 100000)
  assert.equal(event.cost, 25000)
  assert.equal(event.profit, 75000)
  assert.equal(event.cash, 20000)
  assert.equal(
    balance({ events: [event], withdrawals: [{ amount: 900 }] }),
    19100,
  )
})
test('baixas inválidas não fecham', () => {
  for (const qty of [0, 26, -2, 1.5])
    assert.throws(() => sale([hq], [{ id: '1', qty }], 'revenue'))
  assert.throws(() =>
    sale(
      [hq],
      [
        { id: '1', qty: 2 },
        { id: '1', qty: 1 },
      ],
      'revenue',
    ),
  )
})
test('orçamento preserva custo exato do lote e preço original', () => {
  const q = estimate(hq, 1000, 3)
  assert.equal(q.cost, 333)
  assert.equal(q.suggested, 1333)
  assert.equal(q.profit, 2999)
  assert.equal(q.fixed, 11000)
  assert.equal(hq.cost, 1000)
})
