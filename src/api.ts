import { useEffect, useState } from 'react'
import type { DefectLibrary } from './machineDefects'

// ponytail: projedeki W() ile aynı imza; asıl projeye taşırken bunu silip W'yi kullan (X-User-* başlıklarını o ekliyor)
// Sunucu mesajı yoksa kullanıcıya Türkçe ve anlaşılır bir cümle (ham "Failed to fetch" / "Bad Gateway" gösterilmez)
const statusMessage = (status: number, text: string) =>
  status === 502 || status === 503 || status === 504 ? 'Sunucuya ulaşılamıyor, lütfen biraz sonra tekrar deneyin.'
    : status >= 500 ? 'Sunucuda bir hata oluştu, lütfen tekrar deneyin.'
    : status === 401 || status === 403 ? 'Bu işlem için yetkiniz yok.'
    : status === 404 ? 'Kayıt bulunamadı.'
    : text || 'İşlem tamamlanamadı.'

export const api = async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } })
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.')
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? statusMessage(res.status, res.statusText))
  return res.status === 204 ? (undefined as T) : res.json()
}

export const post = <T,>(path: string, body: unknown, method = 'POST') => api<T>(path, { method, body: JSON.stringify(body) })

// Bütün sayfalar tek GET /defect-library yanıtıyla çalışıyor; değişiklikten sonra reload() çağrılır
let cache: DefectLibrary | null = null
const listeners = new Set<(l: DefectLibrary) => void>()
const staleListeners = new Set<(stale: boolean) => void>()
let stale = false
let issued = 0 // verilen istek sırası
let applied = 0 // uygulanan en yeni istek sırası

const setStale = (v: boolean) => {
  stale = v
  staleListeners.forEach((fn) => fn(v))
}

// Listeyi sunucudan okur (hata fırlatır). İki istek iç içe geçerse geç gelen ESKİ yanıt güncel veriyi ezmez:
// yalnız o ana kadar uygulanmış en yeni istekten daha yeni olan yanıt kabul edilir.
export const loadLibrary = async () => {
  const mine = ++issued
  const data = await api<DefectLibrary>('/defect-library')
  if (mine < applied) return cache!
  applied = mine
  cache = data
  setStale(false)
  listeners.forEach((fn) => fn(data))
  return data
}

// Yazma işleminden SONRA yenileme: kayıt zaten yapılmıştır, yenileme düşerse hata fırlatılmaz (yoksa kullanıcı
// tekrar Kaydet'e basıp aynı kaydı ikinci kez oluştururdu); bunun yerine "liste yenilenemedi" uyarısı gösterilir.
export const reload = async () => {
  try {
    return await loadLibrary()
  } catch {
    setStale(true)
    return cache
  }
}

export const useLibrary = () => {
  const [lib, setLib] = useState(cache)
  const [error, setError] = useState('')
  const [isStale, setIsStale] = useState(stale)
  // İlk yükleme başarısız olduysa ekrandaki "Yeniden dene" bunu çağırır
  const retry = () => {
    setError('')
    loadLibrary().catch((e) => setError(e.message))
  }
  useEffect(() => {
    listeners.add(setLib)
    staleListeners.add(setIsStale)
    if (!cache) loadLibrary().catch((e) => setError(e.message))
    return () => {
      listeners.delete(setLib)
      staleListeners.delete(setIsStale)
    }
  }, [])
  return { lib, error, stale: isStale, retry }
}
