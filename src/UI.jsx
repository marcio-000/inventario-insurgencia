import React from 'react'
import { money } from './domain'
export function Table({ headers, rows, empty = 'Nenhum registro ainda.' }) {
  return rows.length ? (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((c, j) => (
                <td key={j} data-label={headers[j]}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty">{empty}</div>
  )
}
export function Product({ p, details }) {
  return (
    <div className="item">
      <img alt="" src={p.image || '/arte' + p.art + '.webp'} />
      {details ? (
        <div className="item-title">
          <strong>{p.name}</strong>
          <small>{[p.sku, p.category].filter(Boolean).join(' · ')}</small>
        </div>
      ) : (
        <strong>{p.name}</strong>
      )}
    </div>
  )
}
export function Summary({ items }) {
  return (
    <div className="summary">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{typeof value === 'number' ? money(value) : value}</strong>
        </div>
      ))}
    </div>
  )
}
export const totals = (e) => [
  ['Faturamento', e.revenue],
  ['Produção', e.cost],
  ['Lucro', e.profit],
  ['Caixa (20%)', e.cash],
]
export function Panel({ title, extra, children }) {
  return (
    <section className="panel">
      <header>
        <h2>{title}</h2>
        {extra}
      </header>
      {children}
    </section>
  )
}
