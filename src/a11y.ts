// Odak yönetimi: pencere/menü açılınca odak içeri girer, Tab içeride döner, Esc kapatır, kapanınca odak açan öğeye döner.
import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export const useFocusTrap = (active: boolean, container: RefObject<HTMLElement | null>, onEscape: () => void, returnTo?: RefObject<HTMLElement | null>) => {
  const escape = useRef(onEscape)
  escape.current = onEscape

  useEffect(() => {
    const node = container.current
    if (!active || !node) return
    const opener = document.activeElement as HTMLElement | null
    const items = () => Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0)
    ;(items()[0] ?? node).focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return // açık bir liste (Select/Suggest) Escape'i kendisi tükettiyse pencere kapanmaz
        e.stopPropagation()
        return escape.current()
      }
      if (e.key !== 'Tab') return
      const list = items()
      if (!list.length) return e.preventDefault()
      const first = list[0]
      const last = list[list.length - 1]
      if (e.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      // Bir sonraki döngüde: arka sayfa 'inert' kalktıktan sonra odak geri verilebilir
      const target = returnTo?.current ?? opener
      setTimeout(() => target?.focus?.(), 0)
    }
  }, [active, container])
}

// Escape ile panel/formu kapatır, kapanınca odağı açan düğmeye geri verir. Açık bir liste (Select/Suggest) Escape'i
// kendisi tükettiyse (defaultPrevented) panel kapanmaz.
export const useEscape = (active: boolean, onEscape: () => void) => {
  const escape = useRef(onEscape)
  escape.current = onEscape
  // Panel açılmadan önceki son odak (açan düğme): açılışta ilk alana otomatik odak geçse bile doğru yere dönülür
  const opener = useRef<HTMLElement | null>(null)
  const wasActive = useRef(false)
  // Açıldığı render'da (içerik henüz yerleşmeden) odakta olan öğe açan düğmedir
  if (active && !wasActive.current) opener.current = document.activeElement as HTMLElement | null
  wasActive.current = active
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) escape.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const target = opener.current
      setTimeout(() => target?.isConnected && target !== document.body && target.focus?.(), 0)
    }
  }, [active])
}
