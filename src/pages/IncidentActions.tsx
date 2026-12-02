// Olay detayında: kök neden / düzeltici faaliyet ve ürün kararı. Kapatma, eksik varsa engellenir (closeBlockers).
import { useState } from 'react'
import { Select } from '../select'
import { post, reload } from '../api'
import { useAction } from '../useAction'
import { IconButton, InlineConfirm } from '../ui'
import { ROOT_CAUSE_AND_DISPOSITION_ENABLED, closeBlockers, isLocked, dispositionLabels, dispositionTotal, dispositionTypes, remainingQuantity, type Disposition, type DispositionType, type Incident } from '../machineDefects'
import { Button, ErrorNote, Field, fmtDate, inputCls } from '../ui'

const save = (id: string, body: Partial<Incident>) => post(`/defect-library/incidents/${id}`, body, 'PUT').then(reload)

// Durum değişimi geçmişe yazılır (kim, ne zaman, neden)
export const changeStatus = (i: Incident, status: string, reason?: string) =>
  save(i.id, { status, statusHistory: [...(i.statusHistory ?? []), { status, at: new Date().toISOString(), by: 'Kalite Müdürü', reason }] })

export const RootCausePanel = ({ i }: { i: Incident }) => {
  const [whys, setWhys] = useState<string[]>([...(i.whys ?? []), '', '', '', '', ''].slice(0, 5))
  const [f, setF] = useState({
    rootCauseDescription: i.rootCauseDescription ?? '',
    correctiveAction: i.correctiveAction ?? '',
    correctiveOwner: i.correctiveOwner ?? '',
    correctiveDue: i.correctiveDue ?? '',
    effectivenessCheckDate: i.effectivenessCheckDate ?? '',
    effectivenessResult: i.effectivenessResult ?? '',
  })
  const act = useAction()
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((cur) => ({ ...cur, [k]: e.target.value }))

  // Boş seçim null olarak gönderilir (undefined JSON'da düşer ve sunucudaki eski "etkili" sonucu kalırdı)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    return act.run(() => save(i.id, { ...f, effectivenessResult: f.effectivenessResult || null, whys: whys.filter((w) => w.trim()) } as Partial<Incident>), 'Kök neden ve faaliyet kaydedildi.')
  }

  const locked = isLocked(i)
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-line p-4 md:col-span-3">
      <h3 className="text-sm font-semibold">Kök neden ve düzeltici faaliyet {locked && <span className="font-normal text-muted">— olay kapalı, salt okunur</span>}</h3>
      <ErrorNote msg={act.error} />
      <fieldset disabled={locked} className="space-y-3">
      <div className="grid gap-2 md:grid-cols-2">
        {whys.map((w, n) => (
          <Field key={n} label={`${n + 1}. Neden`}>
            <input value={w} onChange={(e) => setWhys(whys.map((x, k) => (k === n ? e.target.value : x)))} className={inputCls} />
          </Field>
        ))}
      </div>
      <Field label="Kök neden (özet)"><input id={`rc-${i.id}-root`} value={f.rootCauseDescription} onChange={set('rootCauseDescription')} className={inputCls} /></Field>
      <div className="grid gap-3 md:grid-cols-4">
        <Field label="Düzeltici faaliyet" className="md:col-span-2"><input id={`rc-${i.id}-action`} value={f.correctiveAction} onChange={set('correctiveAction')} className={inputCls} /></Field>
        <Field label="Sorumlu"><input value={f.correctiveOwner} onChange={set('correctiveOwner')} className={inputCls} /></Field>
        <Field label="Termin"><input type="date" value={f.correctiveDue} onChange={set('correctiveDue')} className={inputCls} /></Field>
        <Field label="Etkinlik kontrol tarihi"><input type="date" value={f.effectivenessCheckDate} onChange={set('effectivenessCheckDate')} className={inputCls} /></Field>
        <Field label="Etkinlik sonucu">
          <Select id={`rc-${i.id}-effect`} value={f.effectivenessResult} onChange={set('effectivenessResult')} className={inputCls}>
            <option value="">— Henüz kontrol edilmedi —</option>
            <option value="effective">Etkili (hata tekrarlamadı)</option>
            <option value="ineffective">Etkisiz (tekrarladı)</option>
          </Select>
        </Field>
      </div>
      </fieldset>
      {!locked && <Button variant="ghost" disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : 'Kaydet'}</Button>}
    </form>
  )
}

export const DispositionPanel = ({ i }: { i: Incident }) => {
  const list = i.dispositions ?? []
  const left = remainingQuantity(i)
  const [type, setType] = useState<DispositionType>('quarantine')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const act = useAction()

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const q = Number(quantity)
    if (!(q > 0)) return setError('Miktar sıfırdan büyük olmalı.')
    if (q > left) return setError(`Karar verilmemiş miktar en fazla ${left}.`)
    if (!reason.trim()) return setError('Gerekçe zorunlu.')
    const d: Disposition = { id: `dsp-${Date.now()}`, type, quantity: q, reason: reason.trim(), decidedBy: 'Kalite Müdürü', decidedAt: new Date().toISOString() }
    return act.run(async () => {
      await save(i.id, { dispositions: [...list, d] })
      setQuantity('')
      setReason('')
    }, 'Ürün kararı eklendi.')
  }

  const [delId, setDelId] = useState<string | null>(null)
  const remove = (id: string) => {
    setDelId(null)
    return act.run(() => save(i.id, { dispositions: list.filter((d) => d.id !== id) }), 'Ürün kararı silindi.')
  }

  return (
    <div id={`rc-${i.id}-disp`} tabIndex={-1} className="space-y-3 rounded-lg border border-line p-4 outline-none md:col-span-3">
      <h3 className="text-sm font-semibold">
        Ürün kararı <span className="font-normal text-muted">— {dispositionTotal(i)} / {i.defectQuantity} {i.measurementUnit} karara bağlandı</span>
      </h3>
      {list.length > 0 && (
        <ul className="divide-y divide-line text-sm">
          {list.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <b>{dispositionLabels[d.type]}</b> · {d.quantity} {i.measurementUnit} · {d.reason}
                <span className="text-muted"> — {d.decidedBy}, {fmtDate(d.decidedAt)}</span>
              </span>
              {!isLocked(i) && (delId === d.id
                ? <InlineConfirm question="Karar silinsin mi?" busy={act.busy} onYes={() => remove(d.id)} onNo={() => setDelId(null)} />
                : <IconButton icon="trash" tone="danger" label="Kararı sil" disabled={act.busy} onClick={() => setDelId(d.id)} />)}
            </li>
          ))}
        </ul>
      )}
      {left > 0 && !isLocked(i) && (
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <Field label="Karar *" className="w-52">
            <Select value={type} onChange={(e) => setType(e.target.value as DispositionType)} className={inputCls}>
              {dispositionTypes.map((t) => <option key={t} value={t}>{dispositionLabels[t]}</option>)}
            </Select>
          </Field>
          <Field label={`Miktar * (kalan ${left})`} className="w-36"><input id={`rc-${i.id}-dispqty`} type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputCls} /></Field>
          <Field label="Gerekçe *" className="min-w-48 flex-1"><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
          <Button variant="ghost" disabled={act.busy}>{act.busy ? 'Ekleniyor…' : '+ Karar ekle'}</Button>
        </form>
      )}
      <ErrorNote msg={error || act.error} />
    </div>
  )
}

// Kapatma engelinin hangi alanla çözüleceği: metnin başına göre ilgili girdi/panel
const blockerTarget = (text: string, id: string) =>
  text.startsWith('Kök neden') ? `rc-${id}-root`
    : text.startsWith('Düzeltici') ? `rc-${id}-action`
    : text.startsWith('Etkinlik') ? `rc-${id}-effect`
    : document.getElementById(`rc-${id}-dispqty`) ? `rc-${id}-dispqty` : `rc-${id}-disp`
const goTo = (elId: string) => {
  const el = document.getElementById(elId)
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.focus({ preventScroll: true })
}

export const CloseButton = ({ i }: { i: Incident }) => {
  const blockers = ROOT_CAUSE_AND_DISPOSITION_ENABLED ? closeBlockers(i) : []
  const act = useAction()
  return (
    <div>
      <Button variant="ghost" disabled={blockers.length > 0 || act.busy} onClick={() => act.run(() => changeStatus(i, 'closed'), `${i.cardNo} kapatıldı.`)}>{act.busy ? 'Kapatılıyor…' : 'Kapat'}</Button>
      {blockers.length > 0 && (
        <>
          <ul className="mt-2 list-inside list-disc text-xs text-amber-600 dark:text-amber-400">
            {blockers.map((b) => (
              <li key={b}>
                <button type="button" onClick={() => goTo(blockerTarget(b, i.id))} title="İlgili alana git" className="text-left underline decoration-dotted underline-offset-2 hover:no-underline">{b}</button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">Doldurduğunuz alanlar "Kaydet" ile kaydedilene kadar bu koşullara sayılmaz.</p>
        </>
      )}
      <ErrorNote msg={act.error} />
    </div>
  )
}

// "İşleme al": çift tıklama engellenir, hata gösterilir
export const InProgressButton = ({ i }: { i: Incident }) => {
  const act = useAction()
  return (
    <div>
      <Button variant="ghost" disabled={act.busy} onClick={() => act.run(() => changeStatus(i, 'in_progress'), `${i.cardNo} işleme alındı.`)}>{act.busy ? 'İşleniyor…' : 'İşleme al'}</Button>
      <ErrorNote msg={act.error} />
    </div>
  )
}

// Kapalı olayı yeniden açma: gerekçe zorunlu, geçmişe yazılır
export const ReopenForm = ({ i }: { i: Incident }) => {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const act = useAction()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!reason.trim()) return setError('Yeniden açma gerekçesi zorunlu.')
    return act.run(() => changeStatus(i, 'open', reason.trim()), `${i.cardNo} yeniden açıldı.`)
  }
  return (
    <form onSubmit={submit} className="flex flex-1 flex-wrap items-end gap-3">
      <Field label="Yeniden açma gerekçesi *" className="min-w-64 flex-1">
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ör. Aynı hata 2. vardiyada tekrarladı" className={inputCls} />
      </Field>
      <Button variant="ghost" disabled={act.busy}>{act.busy ? 'Açılıyor…' : 'Yeniden aç'}</Button>
      <div className="w-full"><ErrorNote msg={error || act.error} /></div>
    </form>
  )
}

const statusLabels: Record<string, string> = { open: 'Açık', in_progress: 'İşlemde', closed: 'Kapalı' }

export const StatusHistory = ({ i }: { i: Incident }) =>
  i.statusHistory?.length ? (
    <div className="md:col-span-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Durum geçmişi</div>
      <ul className="mt-1 space-y-0.5 text-xs">
        {i.statusHistory.map((h, n) => (
          <li key={n}>
            {fmtDate(h.at)} · <b>{statusLabels[h.status] ?? h.status}</b> · {h.by}
            {h.reason && <span className="text-muted"> — {h.reason}</span>}
          </li>
        ))}
      </ul>
    </div>
  ) : null
