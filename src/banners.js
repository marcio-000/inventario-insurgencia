import { useState, useEffect, useCallback, useRef } from 'react'
import { db } from './api'

export const emptyArt = {
  image: null,
  desktop_x: 50,
  desktop_y: 50,
  mobile_x: 50,
  mobile_y: 50,
  shade: 0,
}
export function bannerStyle(art) {
  if (!art?.image) return undefined
  const dim = 'rgb(0 0 0 / ' + art.shade + '%)'
  return {
    backgroundImage:
      'linear-gradient(' + dim + ',' + dim + '),url("' + art.image + '")',
    backgroundPosition: 'var(--banner-position)',
    '--desktop-crop': art.desktop_x + '% ' + art.desktop_y + '%',
    '--mobile-crop': art.mobile_x + '% ' + art.mobile_y + '%',
  }
}
export function useBanner(slot) {
  const [result, setResult] = useState()
  const cache = useRef(new Map())
  const [serial, setSerial] = useState(0)
  const reload = useCallback(() => {
    cache.current.clear()
    setSerial((n) => n + 1)
  }, [])
  useEffect(() => {
    if (!slot) {
      cache.current.clear()
      setResult(undefined)
      return
    }
    const controller = new AbortController()
    async function read() {
      const internal = slot !== 'login' && slot !== 'default'
      const needed = (internal ? [slot, 'default'] : [slot]).filter(
        (k) => !cache.current.has(k),
      )
      if (needed.length) {
        const { data } = await db
          .from('insurgencia_banners')
          .select('*')
          .in('slot', needed)
          .abortSignal(controller.signal)
        if (controller.signal.aborted) return
        for (const value of data || []) cache.current.set(value.slot, value)
      }
      const row = cache.current.get(slot)
      const fallback = internal ? cache.current.get('default') : null
      setResult({ slot, row, fallback, error: !row || (internal && !fallback) })
    }
    read()
    return () => controller.abort()
  }, [slot, serial])
  const active = result?.slot === slot ? result : null
  const accept = (row) => {
    cache.current.set(row.slot, row)
    setResult((prev) => ({ ...prev, row }))
  }
  return {
    ...active,
    loading: !active,
    current: active?.row?.image ? active.row : active?.fallback,
    reload,
    accept,
  }
}

export async function saveBanner(row, draft) {
  const { data, error } = await db
    .from('insurgencia_banners')
    .update(draft)
    .eq('slot', row.slot)
    .eq('version', row.version)
    .select('version')
    .maybeSingle()
  if (error)
    throw Error(
      'O banner não foi salvo. Confira sua conexão e o acesso de administrador.',
    )
  if (!data)
    throw Error(
      'A imagem mudou em outra sessão. Feche o editor e abra de novo para ver a versão atual.',
    )
  return { ...draft, slot: row.slot, version: data.version }
}

export async function prepareBanner(file) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 10000000
  ) {
    throw Error('Escolha uma imagem JPG, PNG ou WebP de até 10 MB.')
  }
  let original
  try {
    original = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2400 / Math.max(original.width, original.height))
    canvas.width = Math.max(1, Math.round(original.width * scale))
    canvas.height = Math.max(1, Math.round(original.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#060507'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(original, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.92, 0.83, 0.73, 0.6, 0.45]) {
      let url = canvas.toDataURL('image/webp', quality)
      if (!url.startsWith('data:image/webp;'))
        url = canvas.toDataURL('image/jpeg', quality)
      if (url.length <= 1500000) return url
    }
  } catch {
    throw Error('Não foi possível abrir a imagem. Escolha outro arquivo.')
  } finally {
    original?.close()
  }
  throw Error(
    'A imagem ficou muito grande após a compressão. Escolha uma versão menor.',
  )
}
