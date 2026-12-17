import React, { useState, useRef, useEffect } from 'react'
import { X } from 'lucide-react'
import {
  money,
  price,
  date,
  today,
  categories,
  balance,
  sale,
  cents,
  estimate,
} from './domain'
import { Summary, Table, totals, Product } from './UI'
import { auth, verify } from './api'
import { PasswordForm } from './Preferences'

function ProductForm({ item, submit, busy }) {
  const [cost, setCost] = useState(item ? item.cost / 100 : ''),
    [stock, setStock] = useState(String(item?.stock ?? 0)),
    [mode, setMode] = useState(item?.mode || 'markup'),
    [percent, setPercent] = useState(
      item ? item.factor - (item.mode === 'percent' ? 0 : 100) : 300,
    )
  const [image, setImage] = useState(item?.image),
    [processing, process] = useState(false),
    [error, setError] = useState('')
  const factor = Number(percent) + (mode === 'markup' ? 100 : 0)
  const value = price({ cost: cents(cost), factor })
  const adjusting = item && stock !== '' && Number(stock) !== item.stock
  const pendingCost = item?.cost === 0 && cost !== '' && Number(cost) === 0
  async function upload(e) {
    const f = e.target.files[0]
    if (!f) return
    process(true)
    setError('')
    try {
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
        f.size > 5000000
      )
        throw Error()
      const bitmap = await createImageBitmap(f)
      const canvas = document.createElement('canvas'),
        scale = Math.min(1, 420 / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      canvas
        .getContext('2d')
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const url = canvas.toDataURL('image/webp', 0.79)
      if (url.length > 150000 || !url.startsWith('data:image/webp'))
        throw Error()
      setImage(url)
    } catch {
      setError('Escolha uma imagem JPEG, PNG ou WebP menor, de até 5 MB.')
    } finally {
      process(false)
    }
  }
  return (
    <form
      onSubmit={submit((d) => ({
        ...d,
        id: item?.id,
        cost: cents(cost),
        stock: item ? undefined : Number(stock),
        new_stock: adjusting ? Number(stock) : undefined,
        art: item?.art || 2,
        image,
        mode,
        factor,
        minimum: +d.minimum,
      }))}
    >
      <div className="pair">
        <label>
          Nome do produto
          <input
            name="name"
            required
            maxLength={90}
            defaultValue={item?.name}
          />
        </label>
        <label>
          Categoria
          <input
            name="category"
            list="categories"
            defaultValue={item?.category || 'HQ'}
            required
            maxLength={50}
          />
          <datalist id="categories">
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </datalist>
        </label>
      </div>
      <label>
        Descrição
        <textarea
          rows={2}
          name="description"
          maxLength={800}
          defaultValue={item?.description}
        />
      </label>
      <div className="actions">
        <img
          width="65"
          src={image || '/arte' + (item?.art || 2) + '.webp'}
          alt="Prévia"
        />
        <label>
          Imagem
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={upload}
          />
        </label>
        {image && (
          <button
            type="button"
            className="plain"
            onClick={() => setImage(null)}
          >
            Remover
          </button>
        )}
      </div>
      {error && <div role="alert">{error}</div>}
      <div className="pair">
        <label>
          Custo unitário (R$)
          <input
            type="number"
            step=".01"
            min={item?.cost === 0 ? 0 : 0.01}
            max="100000"
            required
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </label>
        <label>
          Estoque mínimo
          <input
            type="number"
            name="minimum"
            defaultValue={item?.minimum ?? 10}
            min="0"
            max="1000000"
            required
          />
        </label>
        <label>
          {item ? 'Estoque atual' : 'Estoque inicial'}
          <input
            type="number"
            inputMode="numeric"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            min="0"
            max="1000000"
            required
          />
        </label>
        {adjusting && (
          <label>
            Motivo do ajuste
            <input
              name="reason"
              defaultValue="Ajuste de estoque"
              maxLength={120}
              required
            />
          </label>
        )}
      </div>
      {adjusting && (
        <small>
          O saldo passará de {item.stock} para {stock} un. O ajuste não gera
          venda.
        </small>
      )}
      {pendingCost && (
        <small>Informe o custo para liberar as vendas deste produto.</small>
      )}
      <div className="pair">
        <label>
          Regra de preço
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="markup">Acréscimo sobre custo</option>
            <option value="percent">Percentual do custo</option>
          </select>
        </label>
        <label>
          Percentual (%)
          <input
            type="number"
            required
            min={mode === 'markup' ? 0 : 1}
            max={mode === 'markup' ? 1900 : 2000}
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
          />
        </label>
      </div>
      <Summary
        items={[
          ['Preço de venda', value],
          ['Lucro unitário', value - cents(cost)],
        ]}
      />
      <button
        disabled={processing || busy || (!value && !pendingCost)}
        className="primary"
      >
        Salvar produto
      </button>
    </form>
  )
}
function StockCount({ s, submit, busy }) {
  const [counts, setCounts] = useState({})
  const [review, setReview] = useState(false)
  const form = useRef()
  useEffect(() => {
    form.current.closest('dialog').scrollTop = 0
    const list = form.current.querySelector('.scroll')
    if (list) list.scrollTop = 0
  }, [review])
  const changes = s.products.filter(
    (p) =>
      counts[p.id] !== undefined &&
      counts[p.id] !== '' &&
      Number(counts[p.id]) !== p.stock,
  )
  const items = changes.map((p) => ({ id: p.id, stock: Number(counts[p.id]) }))
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        if (!review) {
          e.preventDefault()
          if (!e.currentTarget.elements.reason.value.trim()) {
            e.currentTarget.elements.reason.focus()
            return
          }
          if (items.length) setReview(true)
          return
        }
        return submit((d) => ({ items, reason: d.reason }))(e)
      }}
    >
      <small>
        {review
          ? 'Revise os saldos alterados antes de confirmar.'
          : 'Informe o saldo físico de cada produto. Campos em branco mantêm o saldo atual. Para registrar vendas, use Novo evento.'}
      </small>
      <label>
        Motivo
        <input
          required
          maxLength={120}
          name="reason"
          defaultValue="Conferência de estoque"
          pattern=".*\S.*"
          readOnly={review}
        />
      </label>
      <Table
        headers={['Produto', 'Atual', 'Contado', 'Variação']}
        rows={(review ? changes : s.products).map((p) => {
          const value = counts[p.id] ?? ''
          const delta = value === '' ? 0 : Number(value) - p.stock
          return [
            p.name,
            p.stock,
            review ? (
              value
            ) : (
              <input
                type="number"
                min="0"
                max="1000000"
                inputMode="numeric"
                aria-label={'Contagem de ' + p.name}
                value={value}
                placeholder="—"
                onChange={(e) =>
                  setCounts({ ...counts, [p.id]: e.target.value })
                }
              />
            ),
            delta > 0 ? '+' + delta : delta || '—',
          ]
        })}
      />
      <small>
        {items.length}{' '}
        {items.length === 1
          ? 'produto com alteração'
          : 'produtos com alteração'}
        . O caixa permanece igual.
      </small>
      {review && (
        <button
          className="secondary"
          type="button"
          disabled={busy}
          onClick={() => setReview(false)}
        >
          Voltar e corrigir
        </button>
      )}
      {items.length > 1000 && (
        <div role="alert">Confira até 1.000 produtos por vez.</div>
      )}
      <button
        className="primary"
        disabled={busy || !items.length || items.length > 1000}
      >
        {review ? 'Confirmar contagem' : 'Revisar contagem'}
      </button>
    </form>
  )
}
function EventForm({ s, submit, busy }) {
  const [count, setCount] = useState(false),
    [values, set] = useState({}),
    [review, setReview] = useState(false)
  const items = s.products
    .map((p) => ({
      id: p.id,
      qty:
        values[p.id] == null || values[p.id] === ''
          ? 0
          : count
            ? p.stock - Number(values[p.id])
            : Number(values[p.id]),
    }))
    .filter((l) => l.qty)
  let result, error
  if (items.length)
    try {
      result = sale(s.products, items, s.base)
    } catch (e) {
      error = e.message
    }
  return (
    <form
      onSubmit={(e) => {
        if (!review) {
          e.preventDefault()
          if (result) setReview(true)
        } else submit((d) => ({ name: d.name, date: d.date, items }))(e)
      }}
    >
      <div className="pair">
        <label>
          Nome do evento
          <input name="name" required maxLength={90} readOnly={review} />
        </label>
        <label>
          Data
          <input
            type="date"
            name="date"
            defaultValue={today()}
            max={today()}
            required
            readOnly={review}
          />
        </label>
      </div>
      {review ? (
        <Lines e={result} />
      ) : (
        <>
          <div className="choices">
            {['Unidades vendidas', 'Contagem final'].map((text, i) => (
              <button
                type="button"
                key={i}
                className={count === !!i ? 'active' : ''}
                onClick={() => {
                  if (count !== !!i) {
                    setCount(!!i)
                    set({})
                  }
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <small>
            {count
              ? 'Informe o estoque total que sobrou. O sistema registra a diferença como venda.'
              : 'Informe quantas unidades foram vendidas.'}{' '}
            Campos vazios mantêm o saldo atual. Registre perdas à parte em
            Movimentar estoque.
          </small>
          <Table
            headers={[
              'Produto',
              'Estoque',
              'Preço',
              count ? 'Sobrou' : 'Vendeu',
              'Baixa',
            ]}
            rows={s.products.map((p) => [
              p.name,
              p.stock,
              money(price(p)),
              <input
                aria-label={p.name}
                type="number"
                inputMode="numeric"
                disabled={!p.stock || !p.cost}
                min="0"
                max={p.stock}
                placeholder={String(count ? p.stock : 0)}
                value={values[p.id] ?? ''}
                onChange={(e) => set({ ...values, [p.id]: e.target.value })}
              />,
              items.find((l) => l.id === p.id)?.qty || 0,
            ])}
          />
          {s.products.some((p) => !p.cost || !p.stock) && (
            <small>
              Para liberar um item, cadastre o custo e dê entrada nas unidades
              em Estoque.
            </small>
          )}
        </>
      )}
      {error && <div role="alert">{error}</div>}
      <Summary
        items={totals(result || { revenue: 0, cost: 0, profit: 0, cash: 0 })}
      />
      {review && (
        <button
          type="button"
          className="secondary"
          onClick={() => setReview(false)}
        >
          Voltar e corrigir
        </button>
      )}
      <button className="primary" disabled={!result || busy}>
        {review ? 'Confirmar fechamento' : 'Revisar vendas'}
      </button>
    </form>
  )
}
function Lines({ e }) {
  return (
    <Table
      headers={['Produto', 'Vendas', 'Custo unit.', 'Preço', 'Subtotal']}
      rows={e.lines.map((l) => [
        l.name,
        l.qty,
        money(l.cost),
        money(l.price),
        money(l.qty * l.price),
      ])}
    />
  )
}
function Quote({ q }) {
  return (
    <Summary
      items={[
        ['Custo unitário', q.cost],
        ['Preço atual', q.current],
        ['Preço sugerido', q.suggested],
        ['Lucro com preço atual', q.fixed],
        ['Lucro com preço sugerido', q.profit],
        ['Regra de venda', q.factor + '% do custo'],
      ]}
    />
  )
}
function ProductStatus({ item, action, submit, busy, close }) {
  const restore = action === 'restore_product'
  return (
    <form onSubmit={submit((d) => ({ id: item.id, ...d }))}>
      <Product p={item} />
      {restore ? (
        <>
          <p>
            O produto voltará ao estoque com o saldo anterior de {item.stock}{' '}
            un.
          </p>
          <label>
            Nome do produto
            <input
              name="name"
              defaultValue={item.name}
              required
              maxLength={90}
            />
          </label>
        </>
      ) : (
        <p>
          O produto irá para a lixeira e seu saldo de {item.stock} un. sairá do
          estoque ativo. Você poderá restaurá-lo depois. Vendas, orçamentos e
          caixa ficam preservados.
        </p>
      )}
      <div className="pair">
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={close}
        >
          Cancelar
        </button>
        <button className="primary" disabled={busy}>
          {restore ? 'Restaurar produto' : 'Confirmar exclusão'}
        </button>
      </div>
    </form>
  )
}
function Entry({ s, action, submit, busy, item }) {
  const [id, set] = useState(item?.id ?? s.products[0].id),
    [qty, setQty] = useState(item ? String(item.stock) : ''),
    [total, setTotal] = useState(''),
    [direction, dir] = useState(item ? 'count' : 'in')
  const p = s.products.find((p) => p.id === id)
  const change =
    direction === 'out' ? -qty : direction === 'count' ? qty - p.stock : +qty
  const quote = action === 'quote'
  return (
    <form
      onSubmit={submit((d) =>
        quote
          ? { id, qty: +qty, total: cents(total), supplier: d.supplier }
          : { id, qty: change, reason: d.reason },
      )}
    >
      {item ? (
        <Product p={p} />
      ) : (
        <label>
          Produto
          <select
            value={id}
            onChange={(e) => {
              set(e.target.value)
              setQty('')
            }}
          >
            {s.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {quote ? (
        <label>
          Gráfica
          <input required name="supplier" maxLength={90} />
        </label>
      ) : (
        <label>
          Movimentação
          <select
            value={direction}
            onChange={(e) => {
              dir(e.target.value)
              setQty('')
            }}
          >
            <option value="in">Entrada</option>
            <option value="out">Saída sem venda</option>
            <option value="count">Ajuste por contagem</option>
          </select>
        </label>
      )}
      <div className="pair">
        <label>
          {direction === 'count' ? 'Saldo contado' : 'Quantidade'}
          <input
            required
            type="number"
            inputMode="numeric"
            min={direction === 'count' ? 0 : 1}
            max={
              direction === 'out'
                ? p.stock
                : !quote && direction === 'in'
                  ? 1000000 - p.stock
                  : 1000000
            }
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        {quote ? (
          <label>
            Preço total (R$)
            <input
              required
              type="number"
              min=".01"
              step=".01"
              max="10000000"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
        ) : (
          <label>
            Motivo
            <input
              key={direction}
              name="reason"
              maxLength={120}
              defaultValue={direction === 'count' ? 'Ajuste de contagem' : ''}
              required
            />
          </label>
        )}
      </div>
      {quote ? (
        <>
          <small>
            O cálculo usa a regra do produto e o custo total da tiragem. Salvar
            não altera o estoque nem o preço cadastrado.
          </small>
          {qty > 0 && total > 0 && (
            <Quote q={estimate(p, cents(total), +qty)} />
          )}
        </>
      ) : (
        <>
          <small>
            Esta movimentação não gera receita. Para registrar vendas, use Novo
            evento.
          </small>
          <Summary
            items={[
              ['Estoque atual', p.stock + ' un.'],
              ['Novo saldo', p.stock + (qty !== '' ? change : 0) + ' un.'],
            ]}
          />
        </>
      )}
      <button
        className="primary"
        disabled={
          busy || qty === '' || (!quote && (!change || p.stock + change < 0))
        }
      >
        {quote ? 'Salvar orçamento' : 'Confirmar movimentação'}
      </button>
    </form>
  )
}
function MFA({ close }) {
  const [factor, set] = useState(),
    [error, show] = useState('')
  useEffect(() => {
    async function setup() {
      const { data, error } = await auth.mfa.listFactors()
      if (error) throw error
      if (data.totp.length) {
        set({ active: true })
        return
      }
      for (const f of data.all.filter(
        (f) =>
          f.status === 'unverified' &&
          f.factor_type === 'totp' &&
          f.friendly_name === 'Insurgência',
      ))
        await auth.mfa.unenroll({ factorId: f.id })
      const r = await auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Insurgência',
      })
      if (r.error) throw r.error
      set(r.data)
    }
    setup().catch(() => show('Não foi possível configurar. Tente novamente.'))
  }, [])
  if (factor?.active) return <p>Verificação em duas etapas ativa.</p>
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await verify(factor.id, e.currentTarget.code.value)
          set({ active: true })
        } catch (err) {
          show(err.message)
        }
      }}
    >
      {factor && (
        <>
          <p>
            Escaneie com o autenticador e guarde uma cópia segura do acesso
            antes de confirmar.
          </p>
          <img
            className="qr"
            src={factor.totp.qr_code}
            alt="Código QR do autenticador"
          />
          <label>
            Código de seis dígitos
            <input
              name="code"
              inputMode="numeric"
              required
              pattern="[0-9]{6}"
            />
          </label>
          <button className="primary">Ativar verificação</button>
        </>
      )}
      {error && <div role="alert">{error}</div>}
    </form>
  )
}
export default function Forms({ action, item, s, close, save }) {
  const dialog = useRef(),
    [error, report] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  const submit = (build) => async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    report('')
    try {
      const d = Object.fromEntries(new FormData(e.currentTarget))
      for (const k in d) {
        d[k] = d[k].trim()
        if (!d[k] && k !== 'description')
          throw Error('Preencha os campos obrigatórios.')
      }
      await save(action, build(d))
    } catch (err) {
      report(err.message)
    } finally {
      setBusy(false)
    }
  }
  const props = { submit, s, busy, item, action }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="modalTitle"
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <header>
        <h2 id="modalTitle">
          {
            {
              move: item ? 'Ajustar estoque' : 'Movimentar estoque',
              product: item ? 'Editar produto' : 'Novo produto',
              stock_count: 'Conferir saldos',
              delete_product: 'Excluir produto?',
              restore_product: 'Restaurar produto',
              event: 'Novo evento',
              details: item?.name,
              quotation: item?.name,
              withdraw: 'Retirada de caixa',
              quote: 'Orçamento de impressão',
              mfa: 'Verificação em duas etapas',
              password: 'Alterar senha',
            }[action]
          }
        </h2>
        <button
          className="plain"
          disabled={busy}
          onClick={close}
          aria-label="Fechar"
        >
          <X />
        </button>
      </header>
      {action === 'product' && <ProductForm {...props} />}
      {action === 'stock_count' && <StockCount {...props} />}
      {['delete_product', 'restore_product'].includes(action) && (
        <ProductStatus {...props} close={close} />
      )}
      {['move', 'quote', 'event'].includes(action) &&
        (!s.products.length ? (
          <p>
            Cadastre um produto ou restaure um item da lixeira em Estoque para
            continuar.
          </p>
        ) : action === 'event' ? (
          <EventForm {...props} />
        ) : (
          <Entry {...props} />
        ))}
      {action === 'details' && (
        <>
          <p>{date(item.date)}</p>
          <Lines e={item} />
          <Summary items={totals(item)} />
        </>
      )}
      {action === 'quotation' && (
        <>
          <p>
            {item.supplier} · {item.qty} un. · {money(item.total)}
          </p>
          <Quote q={item} />
        </>
      )}
      {action === 'withdraw' && (
        <form onSubmit={submit((d) => ({ ...d, amount: cents(d.amount) }))}>
          <p>Disponível em caixa · {money(balance(s))}</p>
          <label>
            Valor (R$)
            <input
              type="number"
              name="amount"
              required
              step=".01"
              min=".01"
              max={balance(s) / 100}
            />
          </label>
          <label>
            Motivo
            <input name="reason" required maxLength={120} />
          </label>
          <button className="primary" disabled={busy || balance(s) <= 0}>
            Confirmar retirada
          </button>
        </form>
      )}
      {action === 'mfa' && <MFA close={close} />}
      {action === 'password' && (
        <PasswordForm busy={busy} setBusy={setBusy} close={close} />
      )}
      {error && <div role="alert">{error}</div>}
    </dialog>
  )
}
