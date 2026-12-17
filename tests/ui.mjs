import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { demo, change } from '../src/demo.js'
import fs from 'node:fs'
const previewUrl = process.env.TEST_PREVIEW_URL || 'http://localhost:3000'
fs.mkdirSync('output/playwright', { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
})
try {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 1024 },
  })
  page.setDefaultTimeout(4500)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text())
  })
  let state = demo()
  const art = {}
  let bannerWrites = 0
  state.profile = { displayName: 'Amazon América', avatar: null, version: 0 }
  let passwordWrites = 0
  let firstRead = true
  let activated = false
  let attempts = 0
  const user = {
    id: crypto.randomUUID(),
    email: 'teste@example.invalid',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
  }
  await page.route('https://*.supabase.co/**', async (route) => {
    const url = route.request().url()
    let json = {}
    if (url.includes('/rest/v1/insurgencia_banners')) {
      const args = new URL(url).searchParams
      if (route.request().method() === 'PATCH') {
        const target = args.get('slot').slice(3)
        const version = art[target]?.version || 0
        assert.equal(args.get('version'), 'eq.' + version)
        art[target] = {
          slot: target,
          ...route.request().postDataJSON(),
          version: version + 1,
        }
        bannerWrites++
        json = { version: version + 1 }
      } else {
        json = args
          .get('slot')
          .slice(4, -1)
          .split(',')
          .map((slot) => art[slot] || { slot, image: null, version: 0 })
      }
    } else if (url.includes('/token?')) {
      if (route.request().postDataJSON().password !== 'fixture-only') {
        return route.fulfill({
          status: 400,
          json: {
            code: 'invalid_credentials',
            error_code: 'invalid_credentials',
            message: 'bad password',
          },
        })
      }
      json = {
        access_token: 'test-token',
        token_type: 'bearer',
        refresh_token: 'test',
        expires_in: 3600,
        user,
      }
    } else if (url.includes('/user')) {
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON()
        assert.equal(body.password, 'new-fixture-only')
        assert.equal(body.current_password, 'fixture-only')
        passwordWrites++
      }
      json = user
    } else if (url.includes('/rpc/')) {
      const { action, payload } = route.request().postDataJSON()
      if (firstRead) {
        firstRead = false
        return route.fulfill({
          status: 400,
          json: { code: '22023', message: 'test' },
        })
      }
      if (action === 'activate') {
        attempts++
        activated = payload.code === 'a'.repeat(40)
        if (!activated)
          return route.fulfill({
            status: 400,
            json: {
              code: 'P0001',
              message: 'Código inválido ou já utilizado.',
            },
          })
      } else if (action === 'profile') {
        assert.equal(payload.version, state.profile.version)
        state.profile = { ...payload, version: payload.version + 1 }
      } else if (
        action === 'restore_product' &&
        state.products.some((p) => p.name === payload.name)
      ) {
        return route.fulfill({ status: 409, json: { code: '23505' } })
      } else if (action !== 'read') state = change(state, action, payload)
      json = activated ? state : { role: 'pending', first: true }
    }
    await route.fulfill({ json })
  })
  const btn = (name) => page.getByRole('button', { name, exact: true }).first()
  const click = (name) => btn(name).click()
  const fill = (name, value) =>
    page.getByLabel(name, { exact: true }).fill(String(value))
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({
      path: 'output/playwright/' + name + '.png',
      fullPage: true,
    })
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  const resize = (width, height) => page.setViewportSize({ width, height })
  await page.goto(previewUrl)
  await btn('Entrar').waitFor()
  await shot('login')
  const metrics = async () =>
    (await page.locator('.metrics b').allTextContents()).map((t) =>
      t.replace(/\s/g, ''),
    )
  assert.equal(await page.locator('a[href*="demo"]').count(), 0)
  await page.goto(previewUrl + '/?demo=1')
  await btn('Entrar').waitFor()
  assert.equal(
    await page.locator('.workspace,.demo-bar,.demo-switch').count(),
    0,
  )
  await resize(390, 844)
  await shot('login-mobile')
  await resize(1536, 1024)
  await page.locator('[name=email]').fill(user.email)
  await page.locator('[name=password]').fill('fixture-only')
  await click('Entrar')
  await page.getByText(/HTTP 400 · 22023/).waitFor()
  await click('Tentar novamente')
  await fill('Código', '123456')
  await click('Ativar')
  await page.getByText(/tem 40 caracteres/).waitFor()
  assert.equal(attempts, 0)
  await fill('Código', 'b'.repeat(40))
  await click('Ativar')
  await page.getByText('Código inválido ou já utilizado.').waitFor()
  await page.locator('input[type=file]').setInputFiles({
    name: 'Insurgencia-ativacao.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('A'.repeat(40) + '\r\n'),
  })
  await page.getByText(/Código carregado/).waitFor()
  await click('Ativar')
  await btn('Novo evento').waitFor()
  assert.equal(attempts, 2)
  await shot('painel')
  const adminMetrics = await metrics()
  const adminSnapshot = structuredClone(state)
  const modeSwitch = page.getByRole('switch', { name: 'Modo demonstração' })
  const demoRequests = []
  const trackDemo = (request) => {
    if (new URL(request.url()).hostname.endsWith('.supabase.co'))
      demoRequests.push(request.url())
  }
  await page.waitForLoadState('networkidle')
  page.on('request', trackDemo)
  await modeSwitch.click()
  await btn('Sair da demonstração').waitFor()
  assert.deepEqual(await metrics(), [
    '1.284',
    'R$15.920,00',
    'R$11.940,00',
    'R$2.709,00',
  ])
  await page.screenshot({ path: 'output/playwright/demo.png' })
  await click('Novo evento')
  await fill('Nome do evento', 'Venda fictícia')
  await fill('HQ 1', 1)
  await click('Revisar vendas')
  await click('Confirmar fechamento')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.deepEqual(await metrics(), [
    '1.283',
    'R$15.960,00',
    'R$11.970,00',
    'R$2.717,00',
  ])
  await click('Orçamentos')
  assert.equal(await page.locator('tbody tr').count(), 3)
  await click('Configurações')
  assert.equal(await btn('Alterar senha').count(), 0)
  await click('Reiniciar')
  await btn('Novo evento').waitFor()
  assert.equal((await metrics())[0], '1.284')
  await resize(320, 640)
  await page.screenshot({ path: 'output/playwright/demo-mobile.png' })
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(demoRequests, [])
  page.off('request', trackDemo)
  await click('Sair da demonstração')
  await resize(1536, 1024)
  await btn('Novo evento').waitFor()
  await modeSwitch.click()
  await btn('Sair da demonstração').waitFor()
  assert(await modeSwitch.isChecked())
  assert.equal((await metrics())[1], 'R$15.920,00')
  await click('Financeiro')
  await click('Retirada de caixa')
  await fill('Motivo', 'Simulação')
  await fill('Valor (R$)', 9)
  await click('Confirmar retirada')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal((await metrics())[3], 'R$2.700,00')
  await click('Reiniciar')
  await btn('Novo evento').waitFor()
  assert.equal((await metrics())[3], 'R$2.709,00')
  await modeSwitch.click()
  assert.equal(await modeSwitch.isChecked(), false)
  assert.deepEqual(await metrics(), adminMetrics)
  await resize(390, 844)
  await click('Abrir meu perfil')
  await modeSwitch.click()
  await btn('Sair da demonstração').waitFor()
  assert(await modeSwitch.isChecked())
  await click('Sair da demonstração')
  await btn('Novo evento').waitFor()
  assert.deepEqual(await metrics(), adminMetrics)
  assert.deepEqual(state, adminSnapshot)
  await resize(1536, 1024)
  await click('Recolher menu')
  await click('Estoque')
  assert.equal(await btn('Estoque').getAttribute('aria-current'), 'page')
  await click('Visão geral')
  await click('Expandir menu')
  for (const width of [1440, 1024, 820, 768, 390, 320]) {
    await resize(width, 900)
    if (width <= 980) {
      await click('Menu')
      await btn('Fechar menu').waitFor()
      if (width === 390) {
        await page.waitForTimeout(250)
        await page.screenshot({ path: 'output/playwright/drawer.png' })
      }
      await page.keyboard.press('Escape')
      await btn('Fechar menu').waitFor({ state: 'hidden' })
      assert(await btn('Menu').evaluate((el) => document.activeElement === el))
    }
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await resize(1366, 768)
  await shot('laptop')
  await resize(390, 844)
  await shot('mobile')
  await resize(1536, 1024)
  await click('Estoque')
  await click('Novo produto')
  await fill('Nome do produto', 'Teste de tiragem')
  await fill('Custo unitário (R$)', 10)
  await fill('Estoque inicial', 25)
  await page.locator('input[type=file]').setInputFiles('public/perfil.jpg')
  await page.getByRole('button', { name: 'Remover' }).waitFor()
  await click('Salvar produto')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(state.products.at(-1).factor, 400)
  assert(state.products.at(-1).image.startsWith('data:image/webp'))
  await click('Eventos')
  await click('Novo evento')
  await fill('Nome do evento', 'Feira')
  await click('Contagem final')
  await fill('Teste de tiragem', 20)
  await click('Revisar vendas')
  await shot('revisao')
  await click('Confirmar fechamento')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(state.events[0].cash, 4000)
  assert.equal(state.events[0].profit, 15000)
  assert.equal(state.products.at(-1).stock, 20)
  await click('Orçamentos')
  await click('Novo orçamento')
  await page
    .locator('dialog select')
    .first()
    .selectOption({ label: 'Teste de tiragem' })
  await fill('Gráfica', 'Oficina')
  await fill('Quantidade', 50)
  await fill('Preço total (R$)', 400)
  await click('Salvar orçamento')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(state.quotes[0].profit, 120000)
  await click('Financeiro')
  await click('Retirada de caixa')
  await fill('Motivo', 'Impressão')
  await fill('Valor (R$)', 20)
  await click('Confirmar retirada')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(state.withdrawals[0].amount, 2000)
  await click('Estoque')
  await click('Movimentar estoque')
  await fill('Quantidade', 10)
  await fill('Motivo', 'Reposição')
  await click('Confirmar movimentação')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(state.products[0].stock, 384)
  const history = () => [state.events, state.quotes, state.withdrawals]
  const saved = structuredClone(history())
  const closed = () => page.getByRole('dialog').waitFor({ state: 'detached' })
  await shot('estoque')
  await click('Editar Teste de tiragem')
  await fill('Nome do produto', 'Tiragem especial')
  await fill('Estoque atual', 0)
  await fill('Motivo do ajuste', 'Conferência')
  await click('Salvar produto')
  await closed()
  assert.equal(state.products.at(-1).stock, 0)
  assert.equal(state.moves[0].qty, -20)
  assert.equal(state.moves[0].reason, 'Conferência')
  await resize(390, 844)
  await fill('Buscar produto', 'Tiragem especial')
  await shot('stock-filtered')
  await click('Ajustar Tiragem especial')
  await fill('Saldo contado', 12)
  await click('Confirmar movimentação')
  await closed()
  assert.equal(state.products.at(-1).stock, 12)
  await click('Excluir Tiragem especial')
  await click('Cancelar')
  await closed()
  assert.equal(state.deletedProducts.length, 0)
  await click('Excluir Tiragem especial')
  await click('Confirmar exclusão')
  await closed()
  assert.equal(state.deletedProducts[0].stock, 12)
  assert.equal(state.moves[0].qty, -12)
  assert.equal(state.products.length, 8)
  await click('Lixeira (1)')
  await click('Restaurar Tiragem especial')
  await fill('Nome do produto', 'HQ 1')
  await click('Restaurar produto')
  await page.getByText('Já existe um produto com esse nome.').waitFor()
  assert.equal(state.deletedProducts.length, 1)
  await fill('Nome do produto', 'Tiragem restaurada')
  await click('Restaurar produto')
  await closed()
  assert.equal(state.deletedProducts.length, 0)
  assert.equal(state.products.at(-1).stock, 12)
  assert.equal(state.products.at(-1).name, 'Tiragem restaurada')
  assert.deepEqual(history(), saved)
  await click('Voltar aos produtos')
  await resize(1536, 1024)
  await click('Configurações')
  await page.getByRole('status').waitFor({ state: 'hidden' })
  await shot('settings')
  await click('Banners do site')
  const preview = page.frameLocator('.preview-window iframe')
  const picker = page.getByLabel('Imagem do banner')
  const target = page.locator('.banner-tools select')
  const bannerShot = async (name) => {
    await preview.locator('body').evaluate(async (b) => {
      await b.ownerDocument.fonts.ready
    })
    await page.screenshot({ path: 'output/playwright/' + name + '.png' })
  }
  const uploaded = async (locator) =>
    locator.evaluate((el) =>
      getComputedStyle(el).backgroundImage.includes('data:image/'),
    )
  await preview.locator('.poster').waitFor({ state: 'attached' })
  await picker.setInputFiles({
    name: 'bad.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('x'),
  })
  await page.getByRole('alert').waitFor()
  await picker.setInputFiles('public/arte1.webp')
  await btn('Descartar').waitFor()
  assert(await uploaded(preview.locator('.poster')))
  await bannerShot('banner-login')
  await click('Celular')
  await page.locator('.banner-slider input').nth(1).press('End')
  await bannerShot('banner-mobile')
  assert.equal(bannerWrites, 0)
  await click('Descartar')
  assert(!(await uploaded(preview.locator('.poster'))))
  await picker.setInputFiles('public/arte1.webp')
  await btn('Descartar').waitFor()
  await page.locator('.banner-slider input').nth(1).press('End')
  await click('Salvar banner')
  await page.getByText('Banner salvo.').waitFor()
  assert.equal(art.login.mobile_y, 100)
  assert.equal(art.login.desktop_y, 50)
  const reader = await browser.newPage()
  reader.setDefaultTimeout(4500)
  await reader.route('https://*.supabase.co/**', (route) =>
    route.fulfill({ json: [art.login] }),
  )
  await reader.goto(previewUrl)
  await reader.waitForSelector('.poster[style]')
  assert(await uploaded(reader.locator('.poster')))
  assert.equal(
    await reader
      .locator('.poster')
      .evaluate((el) => getComputedStyle(el).backgroundPositionY.split(',')[0]),
    '50%',
  )
  await reader.setViewportSize({ width: 390, height: 844 })
  assert.equal(
    await reader
      .locator('.poster')
      .evaluate((el) => getComputedStyle(el).backgroundPositionY.split(',')[0]),
    '100%',
  )
  await reader.close()
  await target.selectOption('default')
  await click('Computador')
  await picker.setInputFiles('public/faixa.webp')
  await btn('Descartar').waitFor()
  await preview.locator('.banner').waitFor({ state: 'attached' })
  await bannerShot('banner-internal')
  await click('Salvar banner')
  await page.getByText('Banner salvo.').waitFor()
  await target.selectOption('settings')
  await picker.setInputFiles('public/arte3.webp')
  await btn('Descartar').waitFor()
  await click('Salvar banner')
  await page.getByText('Banner salvo.').waitFor()
  await click('Usar padrão das páginas')
  await click('Salvar banner')
  await page.getByText('Banner salvo.').waitFor()
  assert.equal(art.settings.image, null)
  await click('Fechar editor')
  assert(await uploaded(page.locator('.workspace .banner')))
  await fill('Nome de exibição', 'Lia Costa')
  await page.getByLabel('Foto de perfil').setInputFiles('public/perfil.jpg')
  await btn('Remover foto').waitFor()
  await click('Salvar perfil')
  await page.locator('.account-profile strong').getByText('Lia Costa').waitFor()
  assert(state.profile.avatar.startsWith('data:image/jpeg;base64,'))
  await page.reload()
  await click('Configurações')
  assert.equal(
    await page.getByLabel('Nome de exibição').inputValue(),
    'Lia Costa',
  )
  await click('Remover foto')
  await click('Salvar perfil')
  await page.locator('.account-profile .avatar').getByText('LC').waitFor()
  assert.equal(state.profile.avatar, null)
  await click('Alterar senha')
  await fill('Senha atual', 'wrong-fixture')
  await fill('Nova senha', 'new-fixture-only')
  await fill('Confirmar nova senha', 'other-fixture-only')
  await click('Salvar senha')
  await page.getByText('As novas senhas não coincidem.').waitFor()
  await fill('Confirmar nova senha', 'new-fixture-only')
  await click('Salvar senha')
  await page.getByText('Senha atual incorreta.').waitFor()
  assert.equal(passwordWrites, 0)
  await fill('Senha atual', 'fixture-only')
  await click('Salvar senha')
  await click('Concluir')
  assert.equal(passwordWrites, 1)
  await page.getByLabel('Celular', { exact: true }).check()
  await page.getByLabel('Texto maior').check()
  await page.reload()
  await click('Abrir meu perfil')
  assert(await page.getByLabel('Texto maior').isChecked())
  assert(await page.getByLabel('Celular', { exact: true }).isChecked())
  await resize(390, 844)
  await shot('settings-mobile')
  await click('Menu')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Configurações', exact: true })
    .click()
  await click('Banners do site')
  await click('Celular')
  await preview.locator('.poster').waitFor({ state: 'attached' })
  await bannerShot('banner-phone-editor')
  await page.locator('.banner-slider input').last().scrollIntoViewIfNeeded()
  await bannerShot('banner-phone-controls')
  await click('Restaurar imagem original')
  await click('Salvar banner')
  await page.getByText('Banner salvo.').waitFor()
  assert.equal(art.login.image, null)
  await click('Fechar editor')
  await click('Estoque')
  await shot('stock-mobile')
  await click('Eventos')
  await click('Novo evento')
  await shot('event-mobile')
  await click('Fechar')
  await click('Abrir meu perfil')
  await resize(320, 640)
  await shot('settings-small')
  await page.getByLabel('Automático').check()
  await resize(1366, 768)
  await btn('Configurações').waitFor()
  assert.equal(await page.locator('.dock').count(), 0)
  await click('Visão geral')
  await page
    .locator('.stock-links button')
    .filter({ hasText: 'A repor' })
    .click()
  assert.equal(await page.locator('.stock-actions').count(), 1)
  await page.locator('.stock-links button').filter({ hasText: 'Todos' }).click()
  await fill('Buscar produto', 'poster')
  assert.equal(await page.locator('.stock-actions').count(), 2)
  await fill('Buscar produto', 'INS-0002')
  assert.equal(await page.locator('.stock-actions').count(), 1)
  await resize(320, 640)
  await shot('catalog-small')
  await click('Conferir saldos')
  await fill('Contagem de HQ 1', 0)
  await fill('Contagem de HQ 2', 305)
  await click('Revisar contagem')
  await shot('count-review')
  await click('Confirmar contagem')
  await closed()
  assert.equal(state.products[0].stock, 0)
  assert.equal(state.products[1].stock, 305)
  assert.equal(state.moves[0].count_id, state.moves[1].count_id)
  assert.deepEqual(history(), saved)
  await resize(1366, 768)
  state.products = [{ ...state.products[0], cost: 0, stock: 0 }]
  await page.reload()
  await click('Estoque')
  await click('Editar HQ 1')
  await fill('Estoque atual', 2)
  await click('Salvar produto')
  await closed()
  assert.equal(state.products[0].stock, 2)
  await click('Excluir HQ 1')
  await click('Confirmar exclusão')
  await closed()
  await click('Movimentar estoque')
  await page.getByText(/Cadastre um produto ou restaure/).waitFor()
  await click('Fechar')
  await click('Lixeira (1)')
  await click('Restaurar HQ 1')
  await click('Restaurar produto')
  await closed()
  assert.equal(state.products[0].stock, 2)
  state.stockCount = false
  delete state.products[0].sku
  state.products[0].position = 17
  await page.reload()
  await click('Estoque')
  await fill('Buscar produto', 'INS-0017')
  await btn('Ajustar HQ 1').waitFor()
  assert.equal(await btn('Conferir saldos').count(), 0)
  assert.deepEqual(errors, [])
  console.log('Fluxos verificados')
} finally {
  await browser.close()
}
