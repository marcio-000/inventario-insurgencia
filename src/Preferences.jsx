import React, { useRef, useState } from 'react'
import {
  Camera,
  Images,
  Monitor,
  Smartphone,
  ChevronRight,
  ShieldCheck,
  LockKeyhole,
  Eye,
  EyeOff,
  Tag,
  Coins,
  Wallet,
} from 'lucide-react'
import { Panel } from './UI'
import { money, balance } from './domain'
import { changePassword } from './api'

export const defaultProfile = {
  displayName: 'Amazon América',
  avatar: null,
  version: 0,
}
export function Avatar({ profile }) {
  const initials = profile.displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toLocaleUpperCase('pt-BR')
  return (
    <span className="avatar" aria-hidden="true">
      {profile.avatar ? <img src={profile.avatar} alt="" /> : initials || 'AA'}
    </span>
  )
}
const preferenceKey = 'insurgencia.display.v1'
export function useDisplay(temporary = false) {
  const [options, set] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem(preferenceKey))
      return { phone: value?.phone === true, large: value?.large === true }
    } catch {
      return { phone: false, large: false }
    }
  })
  const [warning, warn] = useState('')
  function update(key, value) {
    const next = { ...options, [key]: value }
    set(next)
    if (temporary) return
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next))
      warn('')
    } catch {
      warn(
        'O navegador bloqueou o armazenamento. A preferência vale só para esta sessão.',
      )
    }
  }
  return { ...options, update, warning, temporary }
}
async function profileImage(file) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 5000000
  )
    throw Error()
  const img = await createImageBitmap(file)
  try {
    const size = Math.min(img.width, img.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.min(size, 256)
    const context = canvas.getContext('2d')
    context.fillStyle = '#161619'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(
      img,
      (img.width - size) / 2,
      (img.height - size) / 2,
      size,
      size,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const result = canvas.toDataURL('image/jpeg', 0.87)
    if (result.length > 120000 || !result.startsWith('data:image/jpeg;base64,'))
      throw Error()
    return result
  } finally {
    img.close()
  }
}
function Profile({ profile, save }) {
  const [name, setName] = useState(profile.displayName),
    [avatar, setAvatar] = useState(profile.avatar)
  const [working, setWorking] = useState(false),
    [error, setError] = useState('')
  const picker = useRef()
  const dirty = name.trim() !== profile.displayName || avatar !== profile.avatar
  async function upload(e) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    setWorking(true)
    setError('')
    try {
      setAvatar(await profileImage(file))
    } catch {
      setError('Use uma imagem JPG, PNG ou WebP válida de até 5 MB.')
    } finally {
      setWorking(false)
    }
  }
  async function submit(e) {
    e.preventDefault()
    if (working || !dirty) return
    if (!name.trim()) {
      setError('Informe o nome que deve aparecer no menu.')
      return
    }
    setWorking(true)
    setError('')
    try {
      await save('profile', {
        displayName: name.trim(),
        avatar,
        version: profile.version,
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setWorking(false)
    }
  }
  return (
    <Panel title="Meu perfil">
      <form className="profile-form" onSubmit={submit}>
        <div className="photo-edit">
          <Avatar profile={{ displayName: name, avatar }} />
          <div>
            <div className="actions">
              <button
                disabled={working}
                type="button"
                className="secondary"
                onClick={() => picker.current.click()}
              >
                <Camera />
                Alterar foto
              </button>
              {avatar && (
                <button
                  type="button"
                  className="plain"
                  disabled={working}
                  onClick={() => {
                    setAvatar(null)
                    setError('')
                  }}
                >
                  Remover foto
                </button>
              )}
            </div>
            <input
              hidden
              ref={picker}
              type="file"
              aria-label="Foto de perfil"
              onChange={upload}
              accept="image/png,image/jpeg,image/webp"
            />
            <small>JPG, PNG ou WebP de até 5 MB</small>
          </div>
        </div>
        <label>
          Nome de exibição
          <input
            disabled={working}
            value={name}
            required
            maxLength={60}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={working || !dirty}>
          {working ? 'Aguarde…' : 'Salvar perfil'}
        </button>
      </form>
    </Panel>
  )
}
function Display({ display }) {
  return (
    <Panel title="Visualização">
      <div
        className="display-options"
        role="radiogroup"
        aria-label="Modo de visualização"
      >
        {[
          [Monitor, 'Automático'],
          [Smartphone, 'Celular'],
        ].map(([Icon, label], i) => (
          <label key={label}>
            <Icon />
            <span>{label}</span>
            <input
              type="radio"
              name="view"
              checked={display.phone === !!i}
              onChange={() => display.update('phone', !!i)}
            />
          </label>
        ))}
      </div>
      <p>
        {display.phone
          ? 'Tela estreita e atalhos na parte inferior para usar com uma mão.'
          : 'A tela se adapta ao espaço disponível neste aparelho.'}
      </p>
      <label className="larger">
        <input
          type="checkbox"
          checked={display.large}
          onChange={(e) => display.update('large', e.target.checked)}
        />
        Texto maior
      </label>
      <small>
        {display.temporary
          ? 'Preferências temporárias da demonstração.'
          : display.warning || 'Preferências salvas neste navegador.'}
      </small>
    </Panel>
  )
}
export default function Preferences({ state, display, open, save, go, demo }) {
  const profile = state.profile || defaultProfile
  return (
    <div className="preferences">
      {!demo && <Profile key={profile.version} profile={profile} save={save} />}
      <Display display={display} />
      {demo ? (
        <Panel title="Dados fictícios">
          <p>
            Experimente vendas, contagens e retiradas. Para editar perfil,
            banners e segurança, saia da demonstração e acesse a conta
            administrativa.
          </p>
        </Panel>
      ) : (
        <>
          <Panel title="Aparência">
            <div className="security-list">
              <button onClick={() => open('banners')}>
                <Images />
                Banners do site
                <ChevronRight />
              </button>
            </div>
          </Panel>
          <Panel title="Segurança">
            <div className="security-list">
              <button onClick={() => open('password')}>
                <LockKeyhole />
                Alterar senha
                <ChevronRight />
              </button>
              <button onClick={() => open('mfa')}>
                <ShieldCheck />
                Verificação em duas etapas
                <ChevronRight />
              </button>
            </div>
          </Panel>
        </>
      )}
      <Panel title="Preços e caixa">
        <div className="pricing-prefs">
          <div>
            <Tag />
            <div>
              <small>Acréscimo inicial</small>
              <strong>300% sobre o custo</strong>
            </div>
            <button className="secondary" onClick={() => go(1)}>
              Estoque
            </button>
          </div>
          <div>
            <Coins />
            <div>
              <small>Reserva por evento</small>
              <strong>20% do faturamento</strong>
            </div>
          </div>
          <div>
            <Wallet />
            <div>
              <small>Caixa atual</small>
              <strong>{money(balance(state))}</strong>
            </div>
            <button className="secondary" onClick={() => go(3)}>
              Ver caixa
            </button>
          </div>
        </div>
      </Panel>
    </div>
  )
}
function PasswordField({ name, label }) {
  const [show, toggle] = useState(false)
  return (
    <div className="password-field">
      <label htmlFor={name}>{label}</label>
      <div className="field">
        <input
          required
          id={name}
          name={name}
          type={show ? 'text' : 'password'}
          minLength={name === 'current' ? 1 : 12}
          autoComplete={
            name === 'current' ? 'current-password' : 'new-password'
          }
        />
        <button
          type="button"
          className="plain"
          aria-label={(show ? 'Ocultar ' : 'Mostrar ') + label.toLowerCase()}
          onClick={() => toggle(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  )
}
export function PasswordForm({ busy, setBusy, close }) {
  const [error, setError] = useState(''),
    [nonce, ask] = useState(false),
    [success, finish] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const { current, password, confirm, verification } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    if (password !== confirm) {
      setError('As novas senhas não coincidem.')
      return
    }
    if (password === current) {
      setError('Escolha uma senha diferente da atual.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await changePassword(current, password, verification)
      if (result === 'verify') ask(true)
      else finish(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  if (success)
    return (
      <>
        <p aria-live="polite">
          Senha alterada. Use a nova senha no próximo acesso.
        </p>
        <button className="primary" onClick={close}>
          Concluir
        </button>
      </>
    )
  return (
    <form onSubmit={submit}>
      <PasswordField label="Senha atual" name="current" />
      <PasswordField label="Nova senha" name="password" />
      <small>Use pelo menos 12 caracteres.</small>
      <PasswordField label="Confirmar nova senha" name="confirm" />
      {nonce && (
        <label>
          Código enviado ao seu e-mail
          <input
            name="verification"
            required
            autoComplete="one-time-code"
            inputMode="numeric"
          />
        </label>
      )}
      {error && <div role="alert">{error}</div>}
      <button className="primary" disabled={busy}>
        {busy ? 'Aguarde…' : 'Salvar senha'}
      </button>
    </form>
  )
}
