// Çoklu seçimli açılır liste: düğmeye tıklayınca açılır, birden fazla öğe işaretlenir, arama kutusu vardır.
// Dışarı tıklayınca ya da Escape ile kapanır. Seçenekler group alanına göre başlık altında toplanır.
import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import { inputCls } from './ui'

export type MultiOption = { id: string; label: string; hint?: string; group?: string }

export const MultiSelect = ({ options, value, onChange, placeholder = 'Seçiniz', 'aria-label': ariaLabel }: {
  options: MultiOption[]
  value: string[]
  onChange: (ids: string[]) => void
  placeholder?: string
  'aria-label'?: string
}) => {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), setOpen(false))
    addEventListener('mousedown', close)
    addEventListener('keydown', esc, true)
    return () => { removeEventListener('mousedown', close); removeEventListener('keydown', esc, true) }
  }, [open])

  const norm = (s: string) => s.toLocaleLowerCase('tr')
  const shown = options.filter((o) => !q || norm(`${o.label} ${o.hint ?? ''}`).includes(norm(q)))
  const groups = [...new Set(shown.map((o) => o.group ?? ''))]
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  const names = options.filter((o) => value.includes(o.id)).map((o) => o.label)

  return (
    <div ref={root} className="relative">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => setOpen(!open)} className={`${inputCls} flex items-center justify-between gap-2 text-left`}>
        <span className={`truncate ${value.length ? '' : 'text-muted'}`}>{value.length ? `${value.length} seçili: ${names.join(', ')}` : placeholder}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-64 rounded-lg border border-strong bg-panel shadow-lg">
          <div className="flex items-center gap-2 border-b border-line p-2">
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ara…" className={`${inputCls} !mt-0 !py-1`} />
            {value.length > 0 && <button type="button" onClick={() => onChange([])} className="whitespace-nowrap text-xs text-accent hover:underline">Temizle</button>}
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-y-auto py-1">
            {shown.length === 0 && <li className="px-3 py-2 text-sm text-muted">Sonuç yok</li>}
            {groups.map((g) => (
              <li key={g} role="presentation">
                {g && <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{g}</div>}
                <ul role="presentation">
                  {shown.filter((o) => (o.group ?? '') === g).map((o) => (
                    <li key={o.id} role="presentation">
                      <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-raised">
                        <input type="checkbox" role="option" aria-selected={value.includes(o.id)} checked={value.includes(o.id)} onChange={() => toggle(o.id)} className="accent-blue-500" />
                        <span className="min-w-0 flex-1 truncate">{o.label}</span>
                        {o.hint && <span className="font-mono text-[10px] text-muted">{o.hint}</span>}
                      </label>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
