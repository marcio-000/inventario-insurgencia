import React, { useState } from 'react'
import {
  House,
  Box,
  Calendar,
  Settings,
  DollarSign,
  TrendingUp,
  Wallet,
  FileText,
  ArrowRight,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  X,
  Pencil,
  Trash2,
  RotateCcw,
  ArrowDownUp,
  ClipboardList,
  Search,
} from 'lucide-react'
import { price, date, units, sum, balance, money } from './domain'
import { signOut } from './api'
import { Product, Table, Panel, Summary } from './UI'
import Preferences, { Avatar, defaultProfile, useDisplay } from './Preferences'

import PageBanner, { pages, pageKeys } from './PageBanner'
import { useBanner } from './banners'
const Forms = React.lazy(() => import('./Forms'))
const BannerEditor = React.lazy(() => import('./BannerEditor'))
const icons = [House, Box, Calendar, DollarSign, FileText, Settings]
function Metrics({ s, finance }) {
  const values = [
    finance
      ? ['Produção', money(sum(s.events, (e) => e.cost)), Box]
      : ['Itens em estoque', units(sum(s.products, (p) => p.stock)), Box],
    ['Faturamento', money(sum(s.events, (e) => e.revenue)), DollarSign],
    ['Lucro', money(sum(s.events, (e) => e.profit)), TrendingUp],
    ['Caixa', money(balance(s)), Wallet],
  ]
  return (
    <div className="metrics">
      {values.map(([title, value, Icon]) => (
        <div className="metric" key={title}>
          <i>
            <Icon />
          </i>
          <div>
            <span>{title}</span>
            <b style={{ fontSize: value.length > 13 ? '1.35rem' : undefined }}>
              {value}
            </b>
          </div>
        </div>
      ))}
    </div>
  )
}
function Graph({ s }) {
  const [key, choose] = useState('revenue')
  const data = s.events.slice(0, 6).reverse()
  const top = Math.max(1, ...data.map((e) => Math.abs(e[key])))
  const scale = 10 ** Math.floor(Math.log10(top / 5))
  const step = Math.ceil(top / 5 / scale) * scale
  const items = s.products
    .concat(s.deletedProducts || [])
    .map((p) => ({
      ...p,
      total: sum(s.events, (e) =>
        sum(e.lines, (l) => (l.id === p.id ? l.qty : 0)),
      ),
    }))
    .filter((p) => p.total)
    .sort((a, b) => b.total - a.total)
    .slice(0, 4)
  return (
    <div className="graphs">
      <Panel
        title="Vendas por evento"
        extra={
          <label className="chart-label">
            Indicador
            <select
              aria-label="Indicador"
              value={key}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="revenue">Faturamento</option>
              <option value="profit">Lucro</option>
              <option value="cash">Caixa</option>
            </select>
          </label>
        }
      >
        {data.length ? (
          <div className="chartScroll">
            <div className="chart">
              <div className="axis">
                {[5, 4, 3, 2, 1, 0].map((n) => (
                  <span key={n}>{money(n * step)}</span>
                ))}
              </div>
              <div className="bars">
                {data.map((e) => (
                  <div
                    key={e.id}
                    className="bar"
                    style={{ '--amount': (Math.abs(e[key]) * 20) / step + '%' }}
                    title={e.name + ' • ' + money(e[key])}
                  >
                    <div className={e[key] < 0 ? 'negative' : ''} />
                    <b>{money(e[key])}</b>
                    <span>{e.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="empty">
            Feche um evento para acompanhar as vendas.
          </div>
        )}
      </Panel>
      <Panel title="Mais vendidos">
        {items.length ? (
          items.map((p) => (
            <div key={p.id} className="rank">
              <Product p={p} />
              <b>{units(p.total)} un.</b>
            </div>
          ))
        ) : (
          <div className="empty">Os produtos vendidos aparecerão aqui.</div>
        )}
      </Panel>
    </div>
  )
}
function Events({ events, open, home, go }) {
  return (
    <Panel
      title={home ? 'Eventos recentes' : 'Histórico de eventos'}
      extra={
        home && (
          <button className="text" onClick={() => go(2)}>
            Ver todos <ArrowRight />
          </button>
        )
      }
    >
      <Table
        headers={[
          'Evento',
          'Data',
          'Itens vendidos',
          'Faturamento',
          'Lucro',
          'Caixa',
        ]}
        rows={events.slice(0, home ? 5 : events.length).map((e) => [
          <button className="plain" onClick={() => open('details', e)}>
            {e.name}
          </button>,
          date(e.date),
          sum(e.lines, (l) => l.qty),
          money(e.revenue),
          money(e.profit),
          money(e.cash),
        ])}
      />
    </Panel>
  )
}
function StockActions({ p, open, trash }) {
  const actions = trash
    ? [['restore_product', 'Restaurar', RotateCcw]]
    : [
        ['move', 'Ajustar', ArrowDownUp],
        ['product', 'Editar', Pencil],
        ['delete_product', 'Excluir', Trash2],
      ]
  return (
    <div className="stock-actions">
      {actions.map(([action, label, Icon]) => (
        <button
          key={action}
          className={action === 'delete_product' ? 'warn' : ''}
          title={label}
          aria-label={label + ' ' + p.name}
          onClick={() => open(action, p)}
        >
          <Icon size={18} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}
const stockViews = [
  ['all', 'Todos', () => true],
  ['out', 'Esgotados', (p) => p.stock === 0],
  ['low', 'A repor', (p) => p.stock <= p.minimum],
  ['cost', 'Sem custo', (p) => !p.cost],
]
function StockLinks({ products, active, select }) {
  return (
    <div className="stock-links">
      {stockViews.map(([id, label, match]) => (
        <button
          key={id}
          aria-pressed={active === id}
          onClick={() => select(id)}
        >
          {label} <b>{products.filter(match).length}</b>
        </button>
      ))}
    </div>
  )
}
const normalize = (value) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
function Stock({ s, open, initial }) {
  const [q, search] = useState(''),
    [status, choose] = useState(initial),
    [order, sort] = useState('position'),
    [filter, set] = useState(''),
    [trash, setTrash] = useState(false)
  const deleted = s.deletedProducts || []
  const source = trash ? deleted : s.products
  const categories = [...new Set(source.map((p) => p.category))]
  const activeFilter = categories.includes(filter) ? filter : ''
  const match = stockViews.find(([key]) => key === status)[2]
  const term = normalize(q)
  const found = source.filter(
    (p) =>
      (!activeFilter || p.category === activeFilter) &&
      normalize([p.name, p.category, p.sku].join(' ')).includes(term),
  )
  const products = trash ? found : found.filter(match)
  function resetFilters() {
    search('')
    set('')
    choose('all')
    sort('position')
  }
  if (order === 'name')
    products.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  if (order === 'stock') products.sort((a, b) => a.stock - b.stock)
  if (order === 'value')
    products.sort((a, b) => b.cost * b.stock - a.cost * a.stock)
  return (
    <>
      <Summary
        items={[
          ['Unidades', units(sum(s.products, (p) => p.stock))],
          [
            'A repor',
            String(s.products.filter((p) => p.stock <= p.minimum).length),
          ],
          ['Custo em estoque', sum(s.products, (p) => p.cost * p.stock)],
          ['Valor de venda', sum(s.products, (p) => price(p) * p.stock)],
        ]}
      />
      <Panel
        title={(trash ? 'Lixeira' : 'Produtos') + ' · ' + products.length}
        extra={
          <div className="actions">
            {!trash && s.stockCount && s.products.length > 0 && (
              <button className="secondary" onClick={() => open('stock_count')}>
                <ClipboardList />
                Conferir saldos
              </button>
            )}
            <button
              className="secondary"
              onClick={() => {
                resetFilters()
                setTrash(!trash)
              }}
            >
              {trash ? <Box /> : <Trash2 />}
              {trash
                ? 'Voltar aos produtos'
                : 'Lixeira (' + deleted.length + ')'}
            </button>
          </div>
        }
      >
        <div className="catalog-tools">
          <label>
            Buscar produto
            <Search />
            <input
              type="search"
              aria-label="Buscar produto"
              placeholder="Nome, categoria ou código"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label>
            Categoria
            <select
              aria-label="Filtrar por categoria"
              value={activeFilter}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Ordenar por
            <select
              aria-label="Ordenar produtos"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option value="position">
                {trash ? 'Exclusões recentes' : 'Ordem de cadastro'}
              </option>
              <option value="name">Nome de A a Z</option>
              <option value="stock">Menor saldo</option>
              <option value="value">Maior custo em estoque</option>
            </select>
          </label>
        </div>
        {!trash && (
          <StockLinks products={found} active={status} select={choose} />
        )}
        <Table
          headers={[
            'Produto',
            trash ? 'Saldo anterior' : 'Estoque',
            'Custo unit.',
            'Preço',
            'Lucro unit.',
            '',
          ]}
          empty={
            trash && !deleted.length ? (
              'A lixeira está vazia.'
            ) : source.length ? (
              <button className="text" onClick={resetFilters}>
                Nenhum resultado · Limpar filtros
              </button>
            ) : (
              'Cadastre um produto para começar.'
            )
          }
          rows={products.map((p) => [
            <button
              className="plain"
              onClick={() => open(trash ? 'restore_product' : 'product', p)}
            >
              <Product p={p} details />
            </button>,
            <span className="stock-quantity">
              {units(p.stock)} un.
              {!trash && (
                <small className={p.stock <= p.minimum ? 'warn' : ''}>
                  {!p.stock
                    ? 'Esgotado'
                    : p.stock <= p.minimum
                      ? 'A repor'
                      : 'Disponível'}{' '}
                  · mín. {units(p.minimum)}
                </small>
              )}
            </span>,
            p.cost ? money(p.cost) : 'A definir',
            p.cost ? money(price(p)) : '—',
            p.cost ? money(price(p) - p.cost) : '—',
            <StockActions p={p} open={open} trash={trash} />,
          ])}
        />
      </Panel>
      <Panel title="Movimentações">
        <Table
          headers={['Data', 'Produto', 'Motivo', 'Variação', 'Saldo']}
          rows={s.moves.map((m) => [
            date(m.date),
            m.name,
            m.count_id ? 'Contagem · ' + m.reason : m.reason,
            (m.qty > 0 ? '+' : '') + m.qty,
            m.stock,
          ])}
        />
      </Panel>
    </>
  )
}
function exportCSV(events, demo) {
  const rows = [
    ['Evento', 'Data', 'Unidades', 'Faturamento', 'Producao', 'Lucro', 'Caixa'],
    ...events.map((e) => [
      e.name,
      date(e.date),
      sum(e.lines, (l) => l.qty),
      ...[e.revenue, e.cost, e.profit, e.cash].map((v) =>
        (v / 100).toFixed(2).replace('.', ','),
      ),
    ]),
  ]
  const csv = rows
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[=+@\-\t\r]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(';'),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }),
  )
  a.download = demo ? 'eventos-demonstracao.csv' : 'eventos.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
export default function Dashboard({
  state: s,
  load,
  demo = false,
  switchMode,
  resetDemo,
}) {
  const display = useDisplay(demo)
  const profile = s.profile || defaultProfile
  const [page, setPage] = useState(0),
    [menu, setMenu] = useState(false),
    [modal, setModal] = useState(),
    [notice, notify] = useState('')
  const banner = useBanner(demo ? null : pageKeys[page])
  const exit = demo
    ? (switchMode ?? (() => location.assign(location.pathname)))
    : signOut
  const demoSwitch = switchMode && (
    <button
      className="demo-switch"
      role="switch"
      aria-checked={demo}
      onClick={switchMode}
    >
      <span aria-hidden="true" />
      Modo demonstração
    </button>
  )
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem('insurgencia.compact') === '1'
    } catch {
      return false
    }
  })
  const trigger = React.useRef(null)
  const sidebar = React.useRef(null)
  const low = s.products.filter((p) => p.stock <= p.minimum).length
  const restock = low === 1 ? '1 produto a repor' : low + ' produtos a repor'
  function toggleCompact() {
    setCompact(!compact)
    if (demo) return
    try {
      localStorage.setItem('insurgencia.compact', compact ? '0' : '1')
    } catch {
      /* session only */
    }
  }
  React.useEffect(() => {
    if (!menu) return
    const opener = trigger.current
    const close = sidebar.current.querySelector('.closeMenu')
    close.focus()
    const observer = new ResizeObserver(() => {
      if (!opener.offsetWidth) setMenu(false)
    })
    observer.observe(opener)
    return () => {
      observer.disconnect()
      opener.focus({ preventScroll: true })
    }
  }, [menu])
  const [stockView, setStockView] = useState('all')
  const go = (n, view = 'all') => {
    setStockView(view)
    setPage(n)
    setMenu(false)
    window.scrollTo(0, 0)
  }
  const open = (action, item) => setModal({ action, item })
  const nav = (i) => {
    const Icon = icons[i]
    return (
      <button
        key={i}
        className={page === i ? 'active' : ''}
        aria-label={pages[i]}
        aria-description={i === 1 && low ? restock : undefined}
        aria-current={page === i ? 'page' : undefined}
        title={i === 1 && low ? pages[i] + ' · ' + restock : pages[i]}
        onClick={() => go(i)}
      >
        <Icon />
        <span>{pages[i]}</span>
        {i === 1 && low > 0 ? (
          <b aria-hidden="true">{low}</b>
        ) : (
          page === i && <ChevronRight className="nav-arrow" />
        )}
      </button>
    )
  }
  async function save(action, data) {
    await load(action, data, s.revision)
    setModal(null)
    notify(
      {
        delete_product: 'Produto enviado à lixeira.',
        stock_count: 'Contagem salva no estoque.',
        restore_product: 'Produto restaurado no estoque.',
        move: 'Estoque atualizado.',
      }[action] || 'Alterações salvas.',
    )
    setTimeout(() => notify(''), 2800)
  }
  return (
    <div
      className={[
        'app',
        compact ? 'compact' : '',
        display.phone ? 'phone' : '',
        display.large ? 'large-type' : '',
      ].join(' ')}
    >
      <a className="skip-main" href="#conteudo" inert={menu}>
        Ir para o conteúdo
      </a>
      <div className="mobile" inert={menu}>
        <button
          ref={trigger}
          aria-expanded={menu}
          aria-controls="navigation"
          className="plain"
          aria-label="Menu"
          onClick={() => setMenu(true)}
        >
          <Menu />
        </button>
        <img src="/marca.webp" alt="Insurgência" />
        <button
          className="quick-profile"
          aria-label="Abrir meu perfil"
          onClick={() => go(5)}
        >
          <Avatar profile={profile} />
        </button>
      </div>
      {display.phone && (
        <div
          className="dock"
          inert={menu}
          role="navigation"
          aria-label="Atalhos do celular"
        >
          {[0, 1, 2, 3, 4].map((i) => {
            const Icon = icons[i]
            return (
              <button
                key={i}
                aria-current={page === i ? 'page' : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                {['Início', 'Estoque', 'Eventos', 'Finanças', 'Orçamentos'][i]}
              </button>
            )
          })}
        </div>
      )}
      {menu && <div className="shade" onClick={() => setMenu(false)} />}
      <aside
        ref={sidebar}
        id="navigation"
        aria-label="Menu principal"
        role={menu ? 'dialog' : undefined}
        aria-modal={menu || undefined}
        onKeyDown={(e) => {
          if (menu && e.key === 'Escape') setMenu(false)
        }}
        className={menu ? 'show' : ''}
      >
        <div className="rail-head">
          <img className="brand" src="/marca.webp" alt="Insurgência" />
          <button
            className="rail-switch"
            onClick={toggleCompact}
            aria-expanded={!compact}
            aria-label={compact ? 'Expandir menu' : 'Recolher menu'}
            title={compact ? 'Expandir menu' : 'Recolher menu'}
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <button
            aria-label="Fechar menu"
            className="closeMenu plain"
            onClick={() => setMenu(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Inventário">
          <small>Inventário</small>
          {pages.slice(0, 5).map((_, i) => nav(i))}
        </nav>
        <nav aria-label="Conta">{nav(5)}</nav>
        <div className="account">
          <button
            className="account-profile"
            aria-label="Abrir configurações de perfil"
            title={profile.displayName}
            onClick={() => go(5)}
          >
            <Avatar profile={profile} />
            <span>
              <strong title={profile.displayName}>{profile.displayName}</strong>
              <small>Administrador</small>
            </span>
          </button>
          <button
            aria-label={demo ? 'Encerrar demonstração' : 'Sair'}
            title={demo ? 'Encerrar demonstração' : 'Sair'}
            className="plain"
            onClick={exit}
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="workspace" id="conteudo" tabIndex={-1} inert={menu}>
        {!demo && (page === 0 || page === 5) && (
          <div className="demo-control">
            {demoSwitch}
            <small>
              Teste o painel com dados fictícios sem alterar o estoque real.
            </small>
          </div>
        )}
        {demo && (
          <div className="demo-bar">
            <div>
              {demoSwitch || <strong>Demonstração</strong>}
              <small>
                Dados fictícios. Sair ou recarregar descarta os testes.
              </small>
            </div>
            <button className="plain" onClick={resetDemo}>
              Reiniciar
            </button>
            <button className="secondary" onClick={exit}>
              Sair da demonstração
            </button>
          </div>
        )}
        <PageBanner
          page={page}
          art={banner.current}
          open={open}
          onExport={() => exportCSV(s.events, demo)}
          onExit={exit}
        />
        {(page === 0 || page === 3) && <Metrics s={s} finance={page === 3} />}
        {page === 0 && (
          <>
            <div className="inventory-overview">
              <h2>Estoque</h2>
              <StockLinks
                products={s.products}
                select={(view) => go(1, view)}
              />
              {s.stockCount && s.products.length > 0 && (
                <button className="text" onClick={() => open('stock_count')}>
                  Conferir saldos <ArrowRight />
                </button>
              )}
            </div>
            <Graph s={s} />
          </>
        )}
        {page === 1 && <Stock s={s} open={open} initial={stockView} />}
        {[0, 2, 3].includes(page) && (
          <Events events={s.events} open={open} home={!page} go={go} />
        )}
        {page === 3 && (
          <Panel title="Retiradas do caixa">
            <p>
              O saldo disponível soma 20% do faturamento de cada evento e
              desconta as retiradas.
            </p>
            <Table
              headers={['Data', 'Motivo', 'Valor']}
              rows={s.withdrawals.map((w) => [
                date(w.date),
                w.reason,
                money(w.amount),
              ])}
            />
          </Panel>
        )}
        {page === 4 && (
          <Panel title="Orçamentos de impressão">
            <Table
              headers={[
                'Produto',
                'Gráfica',
                'Data',
                'Tiragem',
                'Total',
                'Custo unit.',
                'Venda sugerida',
                'Lucro previsto',
              ]}
              rows={s.quotes.map((q) => [
                <button className="plain" onClick={() => open('quotation', q)}>
                  {q.name}
                </button>,
                q.supplier,
                date(q.date),
                q.qty,
                money(q.total),
                money(q.cost),
                money(q.suggested),
                money(q.profit),
              ])}
              empty="Crie um orçamento para comparar os custos de impressão."
            />
          </Panel>
        )}
        {page === 5 && (
          <Preferences
            demo={demo}
            state={s}
            display={display}
            open={open}
            save={save}
            go={go}
          />
        )}
      </main>
      {modal?.action === 'banners' ? (
        <React.Suspense fallback={<div role="status">Carregando editor…</div>}>
          <BannerEditor
            phoneMode={display.phone}
            close={() => setModal(null)}
            onChange={banner.reload}
          />
        </React.Suspense>
      ) : (
        modal && (
          <React.Suspense
            fallback={<div role="status">Abrindo formulário…</div>}
          >
            <Forms {...modal} s={s} save={save} close={() => setModal(null)} />
          </React.Suspense>
        )
      )}
      {notice && <div role="status">{notice}</div>}
    </div>
  )
}
