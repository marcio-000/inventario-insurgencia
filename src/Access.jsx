import React, { useState } from 'react'
import { Mail, Lock, ArrowRight, Eye, EyeOff } from 'lucide-react'
import { auth, signOut, verify } from './api'
import { bannerStyle } from './banners'
function activationCode(value) {
  const code = value.replace(/\s/g, '').toLowerCase()
  if (!/^[a-f0-9]{40}$/.test(code))
    throw Error(
      'O código de ativação tem 40 caracteres. Selecione o arquivo Insurgencia-ativacao.txt ou cole o conteúdo completo.',
    )
  return code
}

export default function Access({
  mode,
  setMode,
  load,
  initialError,
  banner,
  preview = false,
}) {
  const [visible, toggle] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [info, setInfo] = useState('')
  const titles = {
    login: 'Acesso administrativo',
    signup: 'Primeiro acesso',
    forgot: 'Recuperar senha',
    reset: 'Nova senha',
    activate: 'Ativar administrador',
    denied: 'Acesso restrito',
    mfa: 'Verificação em duas etapas',
    loading: 'Carregando…',
    failure: 'Falha ao abrir inventário',
  }
  const change = (m) => {
    setMode(m)
    setInfo('')
    setError('')
    toggle(false)
  }
  async function importCode(e) {
    const input = e.currentTarget
    const file = input.files[0]
    if (!file) return
    const field = input.form.elements.namedItem('code')
    field.value = ''
    input.value = ''
    setError('')
    setInfo('')
    try {
      if (file.size > 256 || !file.name.toLowerCase().endsWith('.txt'))
        throw Error('Escolha o arquivo Insurgencia-ativacao.txt.')
      field.value = activationCode(await file.text())
      setInfo('Código carregado. Clique em Ativar para confirmar.')
    } catch (err) {
      setError(err.message)
    }
  }
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const { email, password, code } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    setError('')
    setInfo('')
    setBusy(true)
    try {
      if (mode === 'login') {
        const r = await auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (r.error)
          throw Error('Não foi possível entrar. Verifique o e-mail e a senha.')
        await load()
      } else if (mode === 'signup') {
        const r = await auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: location.origin },
        })
        if (r.error)
          throw Error(
            'Cadastro indisponível. Confira os dados ou tente entrar.',
          )
        if (!r.data.session) {
          change('login')
          setInfo(
            'Consulte seu e-mail para confirmar o cadastro e depois entre.',
          )
          return
        }
        await load()
      } else if (mode === 'activate')
        await load('activate', { code: activationCode(code) })
      else if (mode === 'failure') await load()
      else if (mode === 'mfa') {
        const { data } = await auth.mfa.listFactors()
        await verify(data.totp[0].id, code)
        await load()
      } else if (mode === 'forgot') {
        const { error } = await auth.resetPasswordForEmail(email.trim(), {
          redirectTo: location.origin,
        })
        if (error)
          throw Error(
            'Não foi possível solicitar a recuperação. Tente mais tarde.',
          )
        change('login')
        setInfo('Se o e-mail estiver cadastrado, confira a caixa de entrada.')
      } else if (mode === 'reset') {
        const { error } = await auth.updateUser({ password })
        if (error)
          throw Error(
            'Não foi possível salvar a senha. Solicite outro link ou entre com o autenticador.',
          )
        await load()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const entry = ['login', 'signup', 'forgot'].includes(mode)
  return (
    <main className="access">
      <div className="poster" style={bannerStyle(banner)} />
      <section>
        <form
          inert={preview}
          key={mode}
          onSubmit={preview ? undefined : submit}
        >
          <img className="brand" src="/marca.webp" alt="Insurgência" />
          <h1>{titles[mode]}</h1>
          <p>
            {{
              signup:
                'Crie sua conta. A ativação exige o código privado da Amazon América.',
              forgot: 'Enviaremos um link para redefinir a senha.',
              activate:
                'Use o código de uso único do arquivo Insurgencia-ativacao.txt.',
              denied: 'Esta conta não é administradora da Amazon América.',
              mfa: 'Informe o código do aplicativo autenticador.',
              failure: error || initialError,
            }[mode] || 'Gestão de estoque e eventos da Amazon América.'}
          </p>
          {entry && (
            <label>
              E-mail
              <span className="field">
                <Mail />
                <input
                  disabled={preview}
                  type="email"
                  name="email"
                  placeholder="seu@email.com"
                  autoComplete="username"
                  required
                />
              </span>
            </label>
          )}
          {['login', 'signup', 'reset'].includes(mode) && (
            <label>
              Senha
              <span className="field">
                <Lock />
                <input
                  disabled={preview}
                  name="password"
                  required
                  type={visible ? 'text' : 'password'}
                  autoComplete={
                    mode === 'login' ? 'current-password' : 'new-password'
                  }
                  minLength={mode === 'login' ? 1 : 12}
                  placeholder={
                    mode === 'login'
                      ? 'Digite sua senha'
                      : 'Pelo menos 12 caracteres'
                  }
                />
                <button
                  type="button"
                  className="plain"
                  aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
                  onClick={() => toggle(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
          )}
          {['activate', 'mfa'].includes(mode) && (
            <label>
              Código
              <input
                name="code"
                required
                autoComplete="one-time-code"
                type={mode === 'activate' ? 'password' : 'text'}
              />
            </label>
          )}
          {mode === 'activate' && (
            <label>
              Ou selecione o arquivo de ativação
              <input
                type="file"
                accept=".txt"
                onChange={importCode}
                disabled={busy}
              />
            </label>
          )}
          {error && mode !== 'failure' && <div role="alert">{error}</div>}
          {info && <p>{info}</p>}
          {!['loading', 'denied'].includes(mode) && (
            <button className="primary" disabled={busy}>
              {busy
                ? 'Aguarde…'
                : {
                    login: 'Entrar',
                    signup: 'Criar conta',
                    forgot: 'Enviar link',
                    reset: 'Salvar senha',
                    mfa: 'Verificar',
                    activate: 'Ativar',
                    failure: 'Tentar novamente',
                  }[mode]}
              <ArrowRight />
            </button>
          )}
          <div className="links">
            {mode === 'login' ? (
              <>
                <button type="button" onClick={() => change('signup')}>
                  Primeiro acesso
                </button>
                <i />
                <button type="button" onClick={() => change('forgot')}>
                  Esqueci minha senha
                </button>
              </>
            ) : (
              mode !== 'loading' && (
                <button
                  type="button"
                  onClick={() => (entry ? change('login') : signOut())}
                >
                  Voltar ao login
                </button>
              )
            )}
          </div>
          {mode === 'login' && (
            <a className="demo-link" href="?demo=1">
              Explorar com dados fictícios <ArrowRight />
            </a>
          )}
        </form>
      </section>
    </main>
  )
}
