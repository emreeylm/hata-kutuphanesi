// Başarılı işlem sonrası kısa onay ("Kaydedildi" gibi): sağ altta 3 sn görünür, ekran okuyucuya okunur.
import { useEffect, useState } from 'react'
import { Icon } from './icons'

type Listener = (msg: string) => void
const listeners = new Set<Listener>()

export const notify = (msg: string) => listeners.forEach((fn) => fn(msg))

export const Toaster = () => {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const show: Listener = (m) => {
      setMsg(m)
      clearTimeout(timer)
      timer = setTimeout(() => setMsg(''), 3000)
    }
    listeners.add(show)
    return () => {
      listeners.delete(show)
      clearTimeout(timer)
    }
  }, [])
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60]">
      {msg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-panel px-4 py-2.5 text-sm text-fg shadow-lg">
          <span className="text-emerald-500"><Icon name="tick" size={16} /></span>
          {msg}
        </div>
      )}
    </div>
  )
}
