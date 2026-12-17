import { createClient } from '@supabase/supabase-js'
export const demoMode = new URLSearchParams(location.search).get('demo') === '1'
export const db = demoMode
  ? null
  : createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_KEY,
      { auth: { storage: sessionStorage, detectSessionInUrl: true } },
    )
export const auth = db?.auth
// Verify the current password without downgrading the administrator's MFA session.
async function verifyPassword(current) {
  const {
    data: { user },
    error,
  } = await auth.getUser()
  if (error || !user?.email)
    throw Error('Entre novamente para alterar a senha.')
  const checker = createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_KEY,
    {
      auth: {
        storageKey: 'insurgencia-password-check',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  ).auth
  const result = await checker.signInWithPassword({
    email: user.email,
    password: current,
  })
  if (result.error) {
    if (result.error.code === 'invalid_credentials')
      throw Error('Senha atual incorreta.')
    throw Error(
      'Não foi possível verificar a senha atual. Aguarde e tente novamente.',
    )
  }
  try {
    if (result.data.user.id !== user.id)
      throw Error('A sessão mudou. Entre novamente.')
  } finally {
    await checker.signOut({ scope: 'local' })
  }
}

export async function changePassword(current, password, nonce) {
  await verifyPassword(current)
  const { error } = await auth.updateUser({
    current_password: current,
    password,
    nonce: nonce?.trim(),
  })
  if (!error) return 'saved'
  if (error.code === 'reauthentication_needed' && !nonce) {
    const response = await auth.reauthenticate()
    if (!response.error) return 'verify'
    throw Error(
      'Não foi possível enviar o código. Entre novamente e tente outra vez.',
    )
  }
  const messages = {
    weak_password:
      'A nova senha é fraca. Escolha uma senha mais forte e exclusiva.',
    same_password: 'Escolha uma senha diferente da atual.',
    reauthentication_not_valid: 'O código expirou ou está incorreto.',
    invalid_credentials: 'Verifique sua senha atual.',
    insufficient_aal: 'Entre com o segundo fator antes de alterar a senha.',
  }
  throw Error(
    messages[error.code] ||
      'Não foi possível alterar a senha. Entre novamente e tente outra vez.',
  )
}
export async function inventory(
  action = 'read',
  payload = {},
  expected = null,
) {
  const { data, error, status } = await db.rpc('insurgencia_inventory', {
    action,
    payload,
    expected,
  })
  if (error) {
    if (
      error.code === '23505' &&
      ['product', 'restore_product'].includes(action)
    )
      throw Error('Já existe um produto com esse nome.')
    if (error.code === 'P0001') throw Error(error.message)
    if (status === 401)
      throw Error('Sua sessão expirou. Volte ao login e entre novamente.')
    if (!status)
      throw Error(
        'Não foi possível conectar ao inventário. Confira a conexão e tente novamente.',
      )
    const ref = /^[A-Z0-9]{5,12}$/.test(error.code) ? ' · ' + error.code : ''
    const message =
      status === 403
        ? 'Acesso negado pelo banco de dados.'
        : status >= 500
          ? 'O serviço de inventário está indisponível.'
          : action === 'read'
            ? 'Não foi possível carregar o inventário.'
            : action === 'activate'
              ? 'Não foi possível ativar a conta.'
              : 'Não foi possível salvar os dados.'
    throw Error(message + ' (HTTP ' + status + ref + ')')
  }
  if (data?.role === 'admin' && !data.stockCount) {
    // Keep the catalog searchable during a rolling upgrade of the inventory RPC.
    for (const product of [...data.products, ...(data.deletedProducts || [])]) {
      if (product.position != null)
        product.sku ??= 'INS-' + String(product.position).padStart(4, '0')
    }
  }
  return data
}
export async function verify(factorId, code) {
  const { error } = await auth.mfa.challengeAndVerify({ factorId, code })
  if (error) throw Error('Código inválido. Confira o aplicativo autenticador.')
}
export async function signOut() {
  await auth.signOut({ scope: 'local' })
  sessionStorage.removeItem('sb-ccchmiplbngjoahihpyk-auth-token')
  location.replace('/')
}
