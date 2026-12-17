import React from 'react'
import { Plus, ArrowDownUp, Download, Wallet, LogOut } from 'lucide-react'
import { bannerStyle } from './banners'
export const pages = [
  'Visão geral',
  'Estoque',
  'Eventos',
  'Financeiro',
  'Orçamentos',
  'Configurações',
]

export const pageKeys = [
  'overview',
  'stock',
  'events',
  'finance',
  'quotes',
  'settings',
]
export default function PageBanner({ page, art, open, onExport, onExit }) {
  const act = (action, title, Icon = Plus, style = 'primary') => (
    <button className={style} onClick={() => open(action)}>
      <Icon />
      {title}
    </button>
  )
  const event = act('event', 'Novo evento'),
    move = act('move', 'Movimentar estoque', ArrowDownUp, 'secondary')
  return (
    <div style={bannerStyle(art)} className={'banner ' + (page ? 'inner' : '')}>
      <h1>{pages[page]}</h1>
      <div className="actions">
        {(page === 0 || page === 2) && event}
        {page === 1 && act('product', 'Novo produto')}
        {page <= 1 && move}
        {page === 3 && act('withdraw', 'Retirada de caixa', Wallet)}
        {(page === 2 || page === 3) && (
          <button className="secondary" onClick={onExport}>
            <Download />
            Exportar CSV
          </button>
        )}
        {page === 4 && act('quote', 'Novo orçamento')}
        {page === 5 && (
          <button className="secondary" onClick={onExit}>
            <LogOut />
            Sair
          </button>
        )}
      </div>
    </div>
  )
}
