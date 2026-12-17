import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Monitor, Smartphone, RotateCcw, X, Check } from 'lucide-react'
import PageBanner, { pages, pageKeys } from './PageBanner'
import Access from './Access'
import { emptyArt, prepareBanner, useBanner, saveBanner } from './banners'

const choices = [
  ['login', 'Tela de login'],
  ['default', 'Padrão das páginas internas'],
  ...pages.map((title, i) => [pageKeys[i], title]),
]

// A separate viewport keeps the real breakpoints and vw/vh units in the preview.
function Preview({ slot, mobile, art }) {
  const [root, setRoot] = useState(null)
  const [scale, setScale] = useState(0)
  const frame = useRef()
  const login = slot === 'login'
  const page = Math.max(0, pageKeys.indexOf(slot))
  const width = mobile ? 390 : 1440
  const height = mobile ? 844 : 900
  const contentWidth = login
    ? width
    : mobile
      ? 370
      : width * (1 - 0.164 - 0.0264)
  const contentHeight = login
    ? height
    : mobile
      ? page
        ? 128
        : 168
      : width * 0.1545
  function setup(e) {
    const doc = e.currentTarget.contentDocument
    document.head
      .querySelectorAll('link[rel="stylesheet"],style')
      .forEach((n) => doc.head.append(n.cloneNode(true)))
    setRoot(doc.getElementById('root'))
  }
  useEffect(() => {
    function fit() {
      const size =
        frame.current.clientWidth -
        2 * parseFloat(getComputedStyle(frame.current).paddingLeft)
      const maxHeight = Math.min(
        mobile && login ? 370 : 410,
        window.innerHeight * (size < 500 ? 0.34 : 0.56),
      )
      setScale(Math.min(size / contentWidth, maxHeight / contentHeight, 1))
    }
    const observer = new ResizeObserver(fit)
    observer.observe(frame.current)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [contentHeight, contentWidth, mobile, login])
  return (
    <div className="preview-stage" ref={frame}>
      <div
        style={{ width: scale * contentWidth, height: scale * contentHeight }}
        className="preview-window"
      >
        <iframe
          title="Prévia do banner"
          tabIndex={-1}
          inert
          sandbox="allow-same-origin"
          width={width}
          height={height}
          style={{ transform: 'scale(' + scale + ')' }}
          srcDoc={
            '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head><body style="margin:0;overflow:hidden"><div id="root" inert></div></body></html>'
          }
          onLoad={setup}
        />
        {root &&
          createPortal(
            login ? (
              <Access mode="login" preview banner={art} />
            ) : (
              <div className="app">
                <div
                  className="workspace"
                  style={{ width: contentWidth, padding: 0, margin: 0 }}
                >
                  <PageBanner page={page} art={art} />
                  {page === 5 && <div className="preferences" />}
                </div>
              </div>
            ),
            root,
          )}
      </div>
    </div>
  )
}

function Slider({ label, value, set, max = 100 }) {
  return (
    <label className="banner-slider">
      <span>
        {label}
        <output>{value}%</output>
      </span>
      <input
        type="range"
        min="0"
        max={max}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  )
}

export default function BannerEditor({ close, onChange, phoneMode }) {
  const [slot, select] = useState('login')
  const [mobile, phone] = useState(() => window.innerWidth <= 780 || phoneMode)
  const [draft, edit] = useState(null)
  const [busy, work] = useState(false)
  const [error, fail] = useState('')
  const [message, announce] = useState('')
  const dialog = useRef(),
    picker = useRef()
  const {
    row,
    fallback,
    loading,
    error: readError,
    reload,
    accept,
  } = useBanner(slot)
  const current = draft ?? row
  const art = current?.image ? current : fallback
  const device = mobile ? 'mobile' : 'desktop'
  const specific = pageKeys.includes(slot)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  function clear() {
    fail('')
    announce('')
    edit(null)
  }
  function discard() {
    return !draft || window.confirm('Descartar as alterações deste banner?')
  }
  function cancel() {
    if (!busy && discard()) close()
  }
  async function choose(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    work(true)
    fail('')
    announce('')
    try {
      edit({
        ...emptyArt,
        image: await prepareBanner(file),
        shade: slot === 'login' ? 0 : 20,
      })
    } catch (err) {
      fail(err.message)
    } finally {
      work(false)
    }
  }
  function adjust(key, value) {
    const fields = Object.fromEntries(
      Object.keys(emptyArt).map((k) => [k, current[k]]),
    )
    edit({ ...fields, [key]: value })
    announce('')
    fail('')
  }
  async function save() {
    if (!draft || busy) return
    work(true)
    fail('')
    try {
      const saved = await saveBanner(row, draft)
      accept(saved)
      edit(null)
      onChange()
      announce('Banner salvo.')
    } catch (err) {
      fail(err.message)
    } finally {
      work(false)
    }
  }
  return (
    <dialog
      className="banner-editor"
      aria-labelledby="editor-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
    >
      <header>
        <h2 id="editor-title">Banners do site</h2>
        <button
          className="plain"
          aria-label="Fechar"
          onClick={cancel}
          disabled={busy}
        >
          <X />
        </button>
      </header>
      <div className="banner-tools">
        <label>
          Página
          <select
            disabled={busy}
            value={slot}
            onChange={(e) => {
              if (discard()) {
                clear()
                select(e.target.value)
              }
            }}
          >
            {choices.map(([key, title]) => (
              <option value={key} key={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <div
          className="device-switch"
          role="group"
          aria-label="Pré-visualização"
        >
          <button aria-pressed={!mobile} onClick={() => phone(false)}>
            <Monitor />
            Computador
          </button>
          <button aria-pressed={mobile} onClick={() => phone(true)}>
            <Smartphone />
            Celular
          </button>
        </div>
      </div>
      {readError ? (
        <div role="alert">
          Não foi possível carregar o banner.{' '}
          <button className="plain" onClick={reload}>
            Tentar novamente
          </button>
        </div>
      ) : loading ? (
        <p>Carregando imagem…</p>
      ) : (
        <>
          <div className="banner-body">
            <div className="banner-sample">
              <Preview slot={slot} mobile={mobile} art={art} />
              <small>
                {mobile ? 'Celular · 390 × 844' : 'Computador · 1440 × 900'}
                {draft ? ' · Prévia sem salvar' : ''}
              </small>
            </div>
            <fieldset disabled={busy} className="banner-options">
              <input
                ref={picker}
                type="file"
                hidden
                aria-label="Imagem do banner"
                accept="image/jpeg,image/png,image/webp"
                onChange={choose}
              />
              <button
                className="secondary"
                onClick={() => picker.current.click()}
              >
                <Camera />
                Escolher imagem
              </button>
              <small>JPG, PNG ou WebP de até 10 MB</small>
              <p>
                {slot === 'login'
                  ? 'Esta arte fica visível antes de entrar na conta.'
                  : specific
                    ? 'Uma imagem própria substitui o padrão apenas nesta página.'
                    : 'Aplica-se às páginas sem imagem própria. A prévia usa a Visão geral.'}
              </p>
              {current.image && (
                <>
                  <strong>
                    Enquadramento · {mobile ? 'Celular' : 'Computador'}
                  </strong>
                  <Slider
                    label="Horizontal"
                    value={current[device + '_x']}
                    set={(v) => adjust(device + '_x', v)}
                  />
                  <Slider
                    label="Vertical"
                    value={current[device + '_y']}
                    set={(v) => adjust(device + '_y', v)}
                  />
                  <Slider
                    label="Escurecer nos dois formatos"
                    max={80}
                    value={current.shade}
                    set={(v) => adjust('shade', v)}
                  />
                  <button
                    className="plain restore-banner"
                    onClick={() => {
                      clear()
                      edit({ ...emptyArt })
                    }}
                  >
                    <RotateCcw />
                    {specific
                      ? 'Usar padrão das páginas'
                      : 'Restaurar imagem original'}
                  </button>
                </>
              )}
            </fieldset>
          </div>
          {error && <div role="alert">{error}</div>}
          <footer>
            <span aria-live="polite">{message}</span>
            <button
              className="plain"
              disabled={busy}
              onClick={draft ? clear : close}
            >
              {draft ? 'Descartar' : 'Fechar editor'}
            </button>
            <button
              className="primary"
              onClick={save}
              disabled={!draft || busy}
            >
              <Check />
              {busy ? 'Aguarde…' : 'Salvar banner'}
            </button>
          </footer>
        </>
      )}
    </dialog>
  )
}
