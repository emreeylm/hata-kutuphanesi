// Tek seçimli açılır liste, grupları aynı listede açılıp kapanır: "Soğuk çekme" satırına tıklayınca altında alt öğeler açılır.
// Alt öğesi olmayan satırlar doğrudan seçilir. Dışarı tıklayınca ya da Escape ile kapanır.
import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import { inputCls } from './ui'

export type TreeOption = { id: string; label: string; children?: { id: string; label: string }[] }

export const TreeSelect = ({ options, value, onChange, display, emptyLabel = '— Seçiniz —', 'aria-label': ariaLabel }: {
  options: TreeOption[]
  value: string
  onChange: (id: string) => void
  display: (id: string) => string
  emptyLabel?: string
  'aria-label'?: string
}) => {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const parentOf = (id: string) => options.find((o) => o.id === id || o.children?.some((c) => c.id === id))?.id ?? null

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), setOpen(false))
    addEventListener('mousedown', close)
    addEventListener('keydown', esc, true)
    return () => { removeEventListener('mousedown', close); removeEventListener('keydown', esc, true) }
  }, [open])

  const pick = (id: string) => { onChange(id); setOpen(false) }
  const row = 'flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-raised'

  return (
    <div ref={root} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => { setExpanded(parentOf(value)); setOpen(!open) }} className={`${inputCls} flex items-center justify-between gap-2 text-left`}>
        <span className={`truncate ${value ? '' : 'text-muted'}`}>{value ? display(value) : emptyLabel}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <ul role="listbox" className="absolute z-30 mt-1 max-h-72 w-full min-w-56 overflow-y-auto rounded-lg border border-strong bg-panel py-1 shadow-lg">
          <li role="presentation"><button type="button" role="option" aria-selected={!value} onClick={() => pick('')} className={`${row} text-muted`}>{emptyLabel}</button></li>
          {options.map((o) => (
            <li key={o.id} role="presentation">
              {o.children ? (
                <>
                  <button type="button" aria-expanded={expanded === o.id} onClick={() => setExpanded(expanded === o.id ? null : o.id)} className={row}>
                    <span>{o.label}</span>
                    <span className={`transition-transform ${expanded === o.id ? 'rotate-180' : ''}`}><Icon name="chevron" size={14} /></span>
                  </button>
                  {expanded === o.id && (
                    <ul role="group" className="border-l-2 border-line bg-raised/40">
                      {o.children.map((c) => (
                        <li key={c.id} role="presentation">
                          <button type="button" role="option" aria-selected={value === c.id} onClick={() => pick(c.id)} className={`${row} pl-8`}>
                            <span>{c.label}</span>
                            {value === c.id && <span className="text-accent"><Icon name="tick" size={14} /></span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <button type="button" role="option" aria-selected={value === o.id} onClick={() => pick(o.id)} className={row}>
                  <span>{o.label}</span>
                  {value === o.id && <span className="text-accent"><Icon name="tick" size={14} /></span>}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
