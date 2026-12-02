// <select> yerine geçen açılır liste: tarayıcının/işletim sisteminin yerel menüsü yerine tema renkleriyle açılır.
// Liste <label> içinde render edilir: ul üzerindeki click preventDefault, label'ın içindeki düğmeye sahte tıklama gönderip listeyi yeniden açmasını engeller.
// <option> ve <optgroup> çocuklarını aynen kabul eder, bu yüzden mevcut kullanım yerlerinde yalnız etiket adı değişti.
import { Children, Fragment, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Icon } from './icons'
import { searchFold } from './machineDefects'

const SEARCH_MIN = 8

type Item = { kind: 'option'; value: string; label: string; disabled?: boolean } | { kind: 'group'; label: string }

const textOf = (n: ReactNode): string =>
  Array.isArray(n) ? n.map(textOf).join('') : typeof n === 'string' || typeof n === 'number' ? String(n) : isValidElement(n) ? textOf((n.props as { children?: ReactNode }).children) : ''

// option / optgroup / Fragment / dizi (map çıktısı) → düz liste
const collect = (children: ReactNode, out: Item[] = []): Item[] => {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return
    const el = c as ReactElement<{ value?: string; label?: string; disabled?: boolean; children?: ReactNode }>
    if (el.type === 'option') {
      const label = textOf(el.props.children)
      out.push({ kind: 'option', value: el.props.value ?? label, label, disabled: el.props.disabled })
    } else if (el.type === 'optgroup') {
      out.push({ kind: 'group', label: el.props.label ?? '' })
      collect(el.props.children, out)
    } else if (el.type === Fragment) collect(el.props.children, out)
  })
  return out
}

// Genişlik/boşluk sınıfları dış kutuya, görünüm sınıfları düğmeye gider
const outerClass = /^([a-z]+:)*(!?w-|!?min-w-|!?max-w-|mt-|mb-|col-|flex-)/

type Props = {
  value: string
  onChange?: (e: { target: { value: string } }) => void
  className?: string
  required?: boolean
  disabled?: boolean
  children?: ReactNode
  'aria-label'?: string
  id?: string
}

export const Select = ({ value, onChange, className = '', required, disabled, children, 'aria-label': ariaLabel, id }: Props) => {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState<{ left: number; width: number; top: number; maxHeight: number }>({ left: 0, width: 0, top: 0, maxHeight: 256 })
  const listRef = useRef<HTMLUListElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [q, setQ] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const allItems = collect(children)
  const allOptions = allItems.filter((i): i is Extract<Item, { kind: 'option' }> => i.kind === 'option')
  // Çok seçenekli listelerde (makine, hata kodu…) üstte arama kutusu çıkar; yazdıkça liste süzülür, grup başlıkları boş kalırsa gizlenir
  const showSearch = allOptions.length > SEARCH_MIN
  const items = showSearch && q.trim() ? allItems.reduce<Item[]>((out, it, i) => {
    if (it.kind === 'option' ? searchFold(it.label).includes(searchFold(q)) : false) {
      const head = [...allItems.slice(0, i)].reverse().find((x) => x.kind === 'group')
      if (head && !out.includes(head)) out.push(head)
      out.push(it)
    }
    return out
  }, []) : allItems
  const options = items.filter((i): i is Extract<Item, { kind: 'option' }> => i.kind === 'option')
  const current = allOptions.find((o) => o.value === value)
  const tokens = className.split(/\s+/).filter(Boolean)
  const outer = tokens.filter((t) => outerClass.test(t)).join(' ')
  const inner = tokens.filter((t) => !outerClass.test(t)).join(' ')

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    // Liste fixed konumlu (kaydırılabilir tablo kapsayıcısı kırpmasın); kaydırma/yeniden boyutlandırmada kapanır
    // Açılışta liste için yer açmak üzere sayfa kaydırılırsa (aşağıda) liste kapanmasın
    // Sayfa kaydırılınca/yeniden boyutlanınca liste düğmeyle birlikte yeniden konumlanır; listenin kendi içindeki kaydırma hiçbir şey yapmaz
    const follow = (e: Event) => {
      if (e.target instanceof Node && listRef.current?.contains(e.target)) return
      const r = root.current?.getBoundingClientRect()
      if (!r) return
      if (r.bottom < 0 || r.top > innerHeight) return setOpen(false) // düğme görünümden çıktıysa kapan
      setPos((p) => ({ ...p, left: r.left, width: r.width, top: r.bottom + 4, maxHeight: Math.min(256, Math.max(160, innerHeight - r.bottom - 12)) }))
    }
    addEventListener('mousedown', close)
    addEventListener('scroll', follow, true)
    addEventListener('resize', follow)
    return () => {
      removeEventListener('mousedown', close)
      removeEventListener('scroll', follow, true)
      removeEventListener('resize', follow)
    }
  }, [open])

  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0)

  const choose = (v: string) => {
    if (options.find((o) => o.value === v)?.disabled) return
    onChange?.({ target: { value: v } })
    setOpen(false)
    setQ('')
  }
  // Açılışta seçili öğe (devre dışı değilse), yoksa ilk seçilebilir öğe vurgulanır
  const openList = () => {
    setQ('')
    const sel = options.findIndex((o) => o.value === value && !o.disabled)
    setActive(sel >= 0 ? sel : (enabled[0] ?? -1))
    // Liste HER ZAMAN düğmenin altında açılır; altta yer azsa sayfa liste sığacak kadar kaydırılır
    if (root.current && innerHeight - root.current.getBoundingClientRect().bottom < 280) root.current.scrollIntoView({ block: 'center' })
    const r = root.current?.getBoundingClientRect()
    if (r) setPos({ left: r.left, width: r.width, top: r.bottom + 4, maxHeight: Math.min(256, Math.max(160, innerHeight - r.bottom - 12)) })
    setOpen(true)
  }
  const move = (d: number) => {
    if (!enabled.length) return
    const at = enabled.indexOf(active)
    setActive(enabled[(at + d + enabled.length) % enabled.length])
  }
  // Arama kutusu varsa açılışta odak ona geçer; yazı değişince ilk sonuç vurgulanır
  useEffect(() => {
    if (open && showSearch) searchRef.current?.focus()
  }, [open, showSearch])
  useEffect(() => {
    if (open && showSearch) setActive(enabled[0] ?? -1)
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  // Aktif satır liste kutusunun görünür alanında kalsın (uzun listede okla ilerlerken)
  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`[id="${listId}-${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, listId])

  const onKey = (e: React.KeyboardEvent) => {
    const inSearch = e.target === searchRef.current
    if (e.key === 'Tab') return setOpen(false) // odak çıkarken liste açık kalmasın
    if (e.key === 'Escape' && open) {
      e.preventDefault() // açık liste Escape'i tüketir; üstteki panel kapanmasın
      setOpen(false)
      if (inSearch) root.current?.querySelector('button')?.focus()
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      return open ? move(e.key === 'ArrowDown' ? 1 : -1) : openList()
    }
    if ((e.key === 'Enter' || (e.key === ' ' && !inSearch)) && open && options[active] && !options[active].disabled) {
      e.preventDefault()
      choose(options[active].value)
    }
  }

  let optionIndex = -1
  return (
    <div ref={root} className={`relative ${outer}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={`${inner} flex w-full items-center justify-between gap-2 text-left disabled:opacity-50`}
      >
        <span className={`truncate ${current ? '' : 'text-muted'}`}>{current?.label ?? '—'}</span>
        <span className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}><Icon name="chevron" size={14} /></span>
      </button>
      {/* required: yerel form doğrulaması çalışsın diye görünmez girdi; alan devre dışıysa doldurulamayacağı için konmaz (yoksa formu sessizce engellerdi) */}
      {required && !disabled && <input tabIndex={-1} required value={value} onChange={() => {}} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0" />}
      {open && (
        <ul ref={listRef} id={listId} role="listbox" tabIndex={-1} onClick={(e) => e.preventDefault()} style={{ left: pos.left, top: pos.top, minWidth: pos.width, maxHeight: pos.maxHeight }} className="fixed z-50 overflow-auto rounded-lg border border-strong bg-panel py-1 text-sm font-normal normal-case tracking-normal text-fg shadow-lg">
          {showSearch && (
            <li role="presentation" className="sticky top-0 z-10 bg-panel p-2">
              <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Ara…" aria-label="Listede ara" className="library-input block w-full px-3 py-1.5 text-sm outline-none" />
            </li>
          )}
          {options.length === 0 && <li className="px-3 py-2 text-muted">Sonuç yok</li>}
          {items.map((it, k) => {
            if (it.kind === 'group') return <li key={k} className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{it.label}</li>
            optionIndex++
            const idx = optionIndex
            const selected = it.value === value
            return (
              <li
                key={k}
                id={`${listId}-${idx}`}
                role="option"
                aria-selected={selected}
                aria-disabled={it.disabled}
                onMouseEnter={() => !it.disabled && setActive(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => !it.disabled && choose(it.value)}
                className={`flex cursor-pointer items-center justify-between gap-3 whitespace-nowrap px-3 py-2 ${
                  it.disabled ? 'cursor-not-allowed opacity-40' : active === idx ? 'bg-raised' : ''
                } ${selected ? 'font-medium text-accent' : ''}`}
              >
                <span>{it.label}</span>
                {selected && <Icon name="tick" size={14} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// Serbest metin + öneri listesi (datalist yerine): liste HER ZAMAN girdinin altında açılır, tema renklerinde görünür.
// Öneri dışında yazmaya izin verilir; yazdıkça öneriler süzülür.
export const Suggest = ({ value, onChange, options, className = '', placeholder, 'aria-label': ariaLabel }: {
  value: string
  onChange: (v: string) => void
  options: readonly string[]
  className?: string
  placeholder?: string
  'aria-label'?: string
}) => {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState({ left: 0, width: 0, top: 0, maxHeight: 256 })
  const root = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()
  const needle = value.trim().toLocaleLowerCase('tr')
  const shown = options.filter((o) => !needle || o.toLocaleLowerCase('tr').includes(needle))
  useEffect(() => setActive(-1), [value])
  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`[id="${listId}-${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, listId])
  const tokens = className.split(/\s+/).filter(Boolean)
  const outer = tokens.filter((t) => outerClass.test(t)).join(' ')
  const inner = tokens.filter((t) => !outerClass.test(t)).join(' ')

  useEffect(() => {
    if (!open) return
    const follow = (e: Event) => {
      if (e.target instanceof Node && listRef.current?.contains(e.target)) return
      const r = root.current?.getBoundingClientRect()
      if (!r) return
      if (r.bottom < 0 || r.top > innerHeight) return setOpen(false)
      setPos((p) => ({ ...p, left: r.left, width: r.width, top: r.bottom + 4, maxHeight: Math.min(256, Math.max(160, innerHeight - r.bottom - 12)) }))
    }
    addEventListener('scroll', follow, true)
    addEventListener('resize', follow)
    return () => {
      removeEventListener('scroll', follow, true)
      removeEventListener('resize', follow)
    }
  }, [open])

  const show = () => {
    if (root.current && innerHeight - root.current.getBoundingClientRect().bottom < 280) root.current.scrollIntoView({ block: 'center' })
    const r = root.current?.getBoundingClientRect()
    if (r) setPos({ left: r.left, width: r.width, top: r.bottom + 4, maxHeight: Math.min(256, Math.max(160, innerHeight - r.bottom - 12)) })
    setOpen(true)
  }

  return (
    <div ref={root} className={`relative ${outer}`}>
      <input
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onFocus={show}
        onChange={(e) => { onChange(e.target.value); if (!open) show() }}
        onBlur={() => setOpen(false)}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.preventDefault()
            return setOpen(false)
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (!open) show()
            if (!shown.length) return
            return setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length)
          }
          // Enter yalnız öneri vurgulanmışsa seçer; aksi halde form gönderimi eskisi gibi çalışır
          if (e.key === 'Enter' && open && active >= 0 && shown[active]) {
            e.preventDefault()
            onChange(shown[active])
            setOpen(false)
          }
        }}
        className={`${inner} w-full`}
      />
      {open && shown.length > 0 && (
        <ul ref={listRef} id={listId} role="listbox" tabIndex={-1} onClick={(e) => e.preventDefault()} style={{ left: pos.left, top: pos.top, minWidth: pos.width, maxHeight: pos.maxHeight }} className="fixed z-50 overflow-auto rounded-lg border border-strong bg-panel py-1 text-sm font-normal normal-case tracking-normal text-fg shadow-lg">
          {shown.map((o) => (
            <li
              key={o}
              id={`${listId}-${shown.indexOf(o)}`}
              role="option"
              aria-selected={o === value}
              onMouseDown={(e) => { e.preventDefault(); onChange(o); setOpen(false) }}
              className={`cursor-pointer whitespace-nowrap px-3 py-2 hover:bg-raised ${shown.indexOf(o) === active ? 'bg-raised' : ''} ${o === value ? 'font-medium text-accent' : ''}`}
            >
              {o}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
