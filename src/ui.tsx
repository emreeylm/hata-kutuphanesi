import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useFocusTrap } from './a11y'
import { Select } from './select'
import { Icon, type IconName } from './icons'
import type { DefectGroup, DefectLibrary, Severity } from './machineDefects'

export const severityMeta: Record<Severity, { label: string; cls: string }> = {
  critical: { label: 'Kritik', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-400' },
  major: { label: 'Majör', cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-400' },
  minor: { label: 'Minör', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' },
}

// Sitedeki "2026-06-10T00:00:00.000Z" yerine 10.06.2026
export const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '—')

// Hata kodunun grup adı (gruplar tek seviye)
export const groupPath = (groups: DefectGroup[], id: string) => groups.find((x) => x.id === id)?.name ?? '—'

// Eşleşmiş sayılan kodlar: yalnız aktif makinelere bağlı kartlar sayılır (pasif makine bağlantısı eşleşme değildir)
export const linkedDefectIds = (lib: DefectLibrary) => {
  const activeMachines = new Set(lib.machines.filter((m) => m.isActive).map((m) => m.id))
  return new Set(lib.processCards.filter((c) => !c.machineId || activeMachines.has(c.machineId)).map((c) => c.defectId))
}

// BakımOS StatusBadge: hap şekli + ince kenarlık (kenarlık rengi metin renginden türer)
export const Badge = ({ cls, children }: { cls: string; children: ReactNode }) => (
  <span
    style={{ borderColor: 'var(--badge-border)' }}
    className={`library-badge inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[11px] font-semibold ${cls}`}
  >
    {children}
  </span>
)

export const SeverityBadge = ({ s }: { s: Severity }) => <Badge cls={severityMeta[s].cls}>{severityMeta[s].label}</Badge>

export const ActiveBadge = ({ active }: { active: boolean }) =>
  active ? <Badge cls="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">Aktif</Badge> : <Badge cls="bg-slate-500/15 text-muted">Pasif</Badge>

export const LinkBadge = ({ linked }: { linked: boolean }) =>
  linked ? <Badge cls="bg-blue-500/15 text-blue-700 dark:text-blue-400">Eşleşmiş</Badge> : <Badge cls="bg-amber-500/15 text-amber-700 dark:text-amber-400">Eşleştirilmemiş</Badge>

// BakımOS StatCard: renkli değer, ikon kutusu, köşe parıltısı, sağ üst rozet (kartın anlamına uygun metin verilir; varsayılanı yok)
const statColor = { blue: '#3b82f6', slate: '#64748b', red: '#f43f5e', orange: '#f59e0b', green: '#10b981', purple: '#8b5cf6', indigo: '#6366f1', teal: '#14b8a6', cyan: '#06b6d4' }
const statIcon: Record<keyof typeof statColor, IconName> = { blue: 'activity', slate: 'archive', red: 'alert', orange: 'alert', green: 'check', purple: 'activity', indigo: 'activity', teal: 'activity', cyan: 'activity' }

type StatProps = { label: string; value: ReactNode; sub?: string; tone?: keyof typeof statColor; badge?: string; onClick?: () => void; selected?: boolean; hint?: string }

// onClick verilirse kart bir düğme olur (klavyeyle de çalışır); selected: kartın uyguladığı süzgeç şu an açık
export const Stat = ({ label, value, sub, tone = 'blue', badge, onClick, selected, hint }: StatProps) => {
  const c = statColor[tone]
  const Root = onClick ? 'button' : 'div'
  return (
    <Root
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': !!selected, title: hint } : {})}
      style={{ border: `${selected ? 2 : 1}px solid ${selected ? c : `${c}25`}` }}
      className={`relative flex flex-col gap-2.5 overflow-hidden rounded-[14px] bg-panel px-5 py-[18px] text-left ${onClick ? 'w-full cursor-pointer transition hover:-translate-y-px hover:shadow-md' : ''}`}
    >
      <div style={{ background: `radial-gradient(circle at top right, ${c}12, transparent)` }} className="absolute right-0 top-0 h-20 w-20" />
      <div className="flex items-center justify-between">
        <div style={{ background: `${c}15`, border: `1.5px solid ${c}35`, color: c }} className="grid h-[38px] w-[38px] place-items-center rounded-[10px]">
          <Icon name={statIcon[tone]} />
        </div>
        {badge && <div style={{ color: c, background: `${c}12` }} className="rounded-full px-2 py-[3px] text-[10px] font-semibold">{badge}</div>}
      </div>
      <div>
        <div style={{ color: c }} className="text-[28px] font-extrabold">{value}</div>
        <div className="mt-0.5 text-xs font-semibold">{label}</div>
        {sub && <div className="mt-[3px] text-[10px] text-muted">{sub}</div>}
      </div>
    </Root>
  )
}

export const Card = ({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`card rounded-xl border border-line bg-panel ${className}`}>
    {title && (
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {actions}
      </header>
    )}
    {children}
  </section>
)

// cols verilirse sütun genişlikleri sabittir (her kayıt kümesinde aynı boyut; uzun metin hücrede kısalır)
export const Table = ({ head, children, empty, emptyText = 'Kayıt yok.', cols }: { head: string[]; children: ReactNode; empty?: boolean; emptyText?: string; cols?: string[] }) => (
  <div className="overflow-x-auto">
    <table className={`library-table w-full text-sm ${cols ? 'table-fixed min-w-[1000px]' : ''}`}>
      {cols && <colgroup>{cols.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>}
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wider text-muted">
          {head.map((h, i) => (
            <th key={i} className="whitespace-nowrap px-4 py-3 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="[&>tr]:border-t [&>tr]:border-line [&_td]:px-4 [&_td]:py-3">
        {empty ? (
          <tr>
            <td colSpan={head.length} className="text-center text-muted">
              {emptyText}
            </td>
          </tr>
        ) : (
          children
        )}
      </tbody>
    </table>
  </div>
)

export const inputCls = 'library-input mt-1 block w-full px-3 py-2 text-sm outline-none'

export const Field = ({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) => (
  <label className={`block text-[11px] font-semibold uppercase tracking-wider text-muted ${className}`}>
    {label}
    {children}
  </label>
)

export const Button = ({ variant = 'primary', className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) => (
  <button
    {...p}
    className={`rounded-lg px-4 py-2 text-sm transition-colors disabled:opacity-50 ${
      variant === 'primary' ? 'btn-primary' : variant === 'danger' ? 'border border-red-500/50 text-red-500 hover:bg-red-500/10' : 'btn-ghost'
    } ${className}`}
  />
)

// Satır eylemleri için tek tip kare ikon düğme (düzenle, kaldır, pasife al, sırala, bağlantı). Tüm tablo/listelerde aynı boyut ve davranış.
const iconTone = {
  default: 'hover:border-accent hover:text-accent',
  danger: 'hover:border-red-500 hover:text-red-500',
  success: 'hover:border-emerald-500 hover:text-emerald-600',
} as const
type IconButtonProps = { icon: IconName; label: string; tone?: keyof typeof iconTone; active?: boolean; rotate?: boolean; href?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'>
export const IconButton = ({ icon, label, tone = 'default', active, rotate, href, className = '', ...p }: IconButtonProps) => {
  const cls = `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
    active ? 'border-accent bg-accent/10 text-accent' : `border-line text-muted ${iconTone[tone]}`
  } ${className}`
  const glyph = <span className={rotate ? 'rotate-180' : ''}><Icon name={icon} size={15} /></span>
  return href ? (
    <a href={href} title={label} aria-label={label} className={cls}>{glyph}</a>
  ) : (
    <button type="button" title={label} aria-label={label} className={cls} {...p}>{glyph}</button>
  )
}
// Geri alınması zahmetli işlemlerde (pasife alma, silme) tek tip iki adımlı onay: soru + Evet (✓) / Vazgeç (✕)
export const InlineConfirm = ({ question, busy, onYes, onNo }: { question: string; busy?: boolean; onYes: () => void; onNo: () => void }) => (
  <span className="inline-flex items-center justify-end gap-2">
    <span className="whitespace-nowrap text-xs text-muted">{question}</span>
    <RowActions>
      <IconButton icon="tick" tone="danger" active label="Evet" disabled={busy} onClick={onYes} />
      <IconButton icon="x" label="Vazgeç" disabled={busy} onClick={onNo} />
    </RowActions>
  </span>
)

export const RowActions = ({ children }: { children: ReactNode }) => <span className="inline-flex items-center justify-end gap-1.5">{children}</span>

export const PageHeader = ({ title, sub, actions }: { title: string; sub: string; actions?: ReactNode }) => (
  <div className="library-page-header flex flex-wrap items-start justify-between gap-3 md:items-end">
    <div>
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-muted">{sub}</p>
    </div>
    {actions && <div className="flex gap-2">{actions}</div>}
  </div>
)

export const ErrorNote = ({ msg }: { msg: string }) =>
  msg ? <div role="alert" className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500">{msg}</div> : null

// Açılır pencere (ekleme/düzenleme formları): odak içeride döner, Escape ve X kapatır, kapanınca odak açan düğmeye döner.
// Arka plana tıklamak kapatmaz (doldurulmuş form yanlışlıkla kaybolmasın). Açılır listeler (z-50) pencerenin üstünde görünür.
export const Modal = ({ title, subtitle, wide, onClose, children }: { title: string; subtitle?: string; wide?: boolean; onClose: () => void; children: ReactNode }) => {
  const box = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusTrap(true, box, onClose)
  // İlk form alanına odak (trap önce ilk öğeyi, yani kapat düğmesini odaklar)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('form input:not([disabled]):not([type=checkbox]), form button[role=combobox]:not([disabled])')?.focus()
  }, [])
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`w-full rounded-xl border border-strong bg-panel shadow-xl outline-none ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 id={titleId} className="text-sm font-semibold">{title}</h2>
            {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
          </div>
          <IconButton icon="x" label="Kapat" onClick={onClose} />
        </header>
        <div className="p-4">{children}</div>
      </div>
    </div>
  )
}
