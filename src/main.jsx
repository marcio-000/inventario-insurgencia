import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Access from './Access'
import { useBanner } from './banners'
import { auth, inventory, signOut, demoMode } from './api'
import Dashboard from './Dashboard'
import '@fontsource-variable/inter/index.css'
import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import './preferences.css'
import './banners.css'
import './navigation.css'
import './inventory.css'

const Demo = React.lazy(() => import('./DemoPanel'))

function AdminPanel({ state, load }) {
  const [preview, setPreview] = useState(false)
  function switchMode() {
    window.scrollTo(0, 0)
    setPreview((current) => !current)
  }
  return preview ? (
    <Demo onExit={switchMode} />
  ) : (
    <Dashboard state={state} load={load} switchMode={switchMode} />
  )
}

function App() {
  const [state, setState] = useState(),
    [mode, setMode] = useState('loading'),
    [error, setError] = useState('')
  const login = useBanner(mode === 'ready' ? null : 'login')
  async function load(action, payload, expected) {
    let s
    try {
      s = await inventory(action, payload, expected)
    } catch (err) {
      if (action === 'activate') {
        // A previous submission may have committed even if its response was lost.
        s = await inventory()
        if (s.role === 'pending' && s.first) throw err
      } else if (!action) {
        setError(err.message)
        setMode('failure')
        return
      } else throw err
    }
    if (s.role === 'admin') {
      setState(s)
      setMode('ready')
    } else {
      setState(null)
      setMode(s.role === 'mfa' ? 'mfa' : s.first ? 'activate' : 'denied')
    }
  }
  useEffect(() => {
    let recovery = false
    const { data } = auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        recovery = true
        setMode('reset')
      }
      if (event === 'SIGNED_OUT') {
        setState(null)
        setMode('login')
      }
    })
    auth.getSession().then(({ data }) => {
      if (recovery) return
      if (!data.session) setMode('login')
      else
        load().catch((e) => {
          setMode('failure')
          setError(e.message)
        })
    })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (mode !== 'ready') return
    let timer
    function reset() {
      clearTimeout(timer)
      timer = setTimeout(signOut, 30 * 60 * 1000)
    }
    const events = ['pointerdown', 'keydown', 'scroll']
    reset()
    events.forEach((e) => window.addEventListener(e, reset))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [mode])
  return mode === 'ready' ? (
    <AdminPanel state={state} load={load} />
  ) : (
    <Access
      banner={login.current}
      mode={mode}
      setMode={setMode}
      load={load}
      initialError={error}
    />
  )
}
const root = createRoot(document.getElementById('root'))
root.render(
  <React.Suspense fallback={<div role="status">Abrindo demonstração…</div>}>
    {demoMode ? <Demo /> : <App />}
  </React.Suspense>,
)
