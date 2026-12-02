// Kaydet / sil / durum değiştir gibi işlemler için: aynı anda ikinci tıklamayı engeller (ref ile, render beklemeden)
// ve hatayı kullanıcıya gösterilecek metin olarak tutar. Hata fırlatan işlem false döner.
import { useRef, useState } from 'react'
import { notify } from './notify'

export const useAction = () => {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // okMessage verilirse işlem başarılı bitince kısa onay gösterilir
  const run = async (fn: () => Promise<unknown>, okMessage?: string) => {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await fn()
      if (okMessage) notify(okMessage)
      return true
    } catch (e) {
      setError((e as Error).message || 'İşlem tamamlanamadı.')
      return false
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}
