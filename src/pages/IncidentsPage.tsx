// Olay Kayıtları — sahada görülen hatalar. Backend'de /incidents var ama sitede menüsü yoktu.
import { useEffect, useState } from 'react'
import { Select } from '../select'
import { post, reload } from '../api'
import { useAction } from '../useAction'
import { useEscape } from '../a11y'
import { ROOT_CAUSE_AND_DISPOSITION_ENABLED, isEscape, searchMatches, sourceLabels, stageLabels, todayTR, type DefectLibrary, type Incident } from '../machineDefects'
import { emptyIncidentForm, incidentChanges, incidentFieldLabel, incidentToForm, parseIncidentForm, shiftHalt, type IncidentForm, type IncidentValues } from '../management'
import { CloseButton, DispositionPanel, InProgressButton, ReopenForm, RootCausePanel, StatusHistory } from './IncidentActions'
import { HaltNotice, IncidentFields } from './IncidentFields'
import { Badge, Button, Card, ErrorNote, Field, PageHeader, SeverityBadge, Stat, Table, fmtDate, inputCls } from '../ui'

const statusMeta: Record<string, [string, string]> = {
  open: ['Açık', 'bg-orange-500/15 text-orange-600 dark:text-orange-400'],
  in_progress: ['İşlemde', 'bg-blue-500/15 text-blue-600 dark:text-blue-400'],
  closed: ['Kapalı', 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'],
}

// Adresten gelen süzgeçler (#/incidents?m=<makine>&q=<arama>&s=<durum>): Makine Hata Profili'ndeki olay sayısı buraya bağlanır
const filtersFromHash = (lib: DefectLibrary) => {
  const p = new URLSearchParams(location.hash.split('?')[1])
  const m = p.get('m')
  const s = p.get('s')
  return { m: m && lib.machines.some((x) => x.id === m) ? m : '', q: p.get('q') ?? '', s: s && statusMeta[s] ? s : '' }
}

export const IncidentsPage = ({ lib }: { lib: DefectLibrary }) => {
  const [status, setStatus] = useState(() => filtersFromHash(lib).s)
  const [machineId, setMachineId] = useState(() => filtersFromHash(lib).m)
  const [q, setQ] = useState(() => filtersFromHash(lib).q)
  // Sayfa açıkken adres süzgeçleri değişirse (başka sayfadan bağlantı, geri/ileri) ekrandakiler de güncellenir
  useEffect(() => {
    const sync = () => {
      if (!location.hash.includes('?')) return
      const f = filtersFromHash(lib)
      setMachineId(f.m)
      setQ(f.q)
      setStatus(f.s)
    }
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  }, [lib])
  const [showForm, setShowForm] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  useEscape(showForm, () => setShowForm(false))
  const filtersActive = !!(status || machineId || q.trim())

  const byId = <T extends { id: string }>(list: T[], id?: string | null) => list.find((x) => x.id === id)
  const rows = lib.incidents
    .filter((i) => (!status || i.status === status) && (!machineId || i.machineId === machineId))
    .filter((i) => {
      const d = byId(lib.defects, i.defectId)
      return searchMatches(`${i.cardNo ?? ''} ${d?.code ?? ''} ${d?.name ?? ''} ${byId(lib.machines, i.machineId)?.name ?? ''} ${i.description ?? ''} ${i.heatNo ?? ''} ${i.lotNo ?? ''} ${i.ncrNo ?? ''}`, q)
    })
    .sort((a, b) => b.shiftDate.localeCompare(a.shiftDate))

  return (
    <>
      <PageHeader
        title="Olay Kayıtları"
        sub="Sahada makine bazında görülen hatalar"
        actions={<Button onClick={() => setShowForm(!showForm)}>{showForm ? 'Vazgeç' : '+ Yeni Olay'}</Button>}
      />
      <div className="mb-5 responsive-grid-4">
        <Stat label="Toplam olay" value={lib.incidents.length} />
        <Stat label="Açık" value={lib.incidents.filter((i) => i.status === 'open').length} tone="orange" />
        <Stat label="İşlemde" value={lib.incidents.filter((i) => i.status === 'in_progress').length} tone="blue" />
        <Stat label="Kapalı" value={lib.incidents.filter((i) => i.status === 'closed').length} tone="green" />
      </div>

      {showForm && <NewIncidentForm lib={lib} onDone={() => setShowForm(false)} />}

      <div className="mb-4 flex flex-wrap gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kart no, hata kodu/adı, makine, parti no ara…" aria-label="Olay ara" className={`${inputCls} mt-0 min-w-44 flex-1`} />
        <Select value={machineId} onChange={(e) => setMachineId(e.target.value)} className={`${inputCls} mt-0 w-full sm:!w-64`} aria-label="Makine">
          <option value="">Tüm makineler</option>
          {lib.machines.map((m) => <option key={m.id} value={m.id}>{m.name}{m.isActive ? '' : ' (pasif)'}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} mt-0 w-full sm:!w-44`} aria-label="Durum">
          <option value="">Tüm durumlar</option>
          {Object.entries(statusMeta).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        {filtersActive && <button type="button" onClick={() => { setMachineId(''); setStatus(''); setQ('') }} className="self-center text-sm text-accent hover:underline">Filtreleri temizle</button>}
      </div>

      <Card>
        <Table head={['Kart No', 'Tarih', 'Vardiya', 'Makine', 'Hata', 'Şiddet', 'Miktar', 'Oran', 'Durum', '']} empty={rows.length === 0} emptyText={filtersActive ? 'Filtrelere uyan olay yok. "Filtreleri temizle" ile tüm olayları görebilirsiniz.' : 'Henüz olay kaydı yok. "+ Yeni Olay" ile ekleyebilirsiniz.'}>
          {rows.map((i) => {
            const d = byId(lib.defects, i.defectId)
            const [label, cls] = statusMeta[i.status] ?? [i.status, 'bg-raised text-muted']
            return [
              <tr key={i.id} className="cursor-pointer hover:bg-raised/50" onClick={() => setOpenId(openId === i.id ? null : i.id)}>
                <td className="whitespace-nowrap font-mono text-accent">
                  <button
                    type="button"
                    aria-expanded={openId === i.id}
                    aria-controls={`olay-${i.id}`}
                    aria-label={`${i.cardNo} ayrıntılarını ${openId === i.id ? 'kapat' : 'aç'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenId(openId === i.id ? null : i.id)
                    }}
                    className="rounded font-mono hover:underline"
                  >
                    {i.cardNo}
                  </button>
                </td>
                <td className="whitespace-nowrap text-muted">{fmtDate(i.shiftDate)}</td>
                <td>{i.shift ?? '—'}</td>
                <td>{byId(lib.machines, i.machineId)?.name ?? '—'}</td>
                <td><span className="font-mono text-xs text-muted">{d?.code}</span> {d?.name}</td>
                <td>{d && <SeverityBadge s={d.defaultSeverity} />}</td>
                <td className="whitespace-nowrap">{i.defectQuantity} {i.measurementUnit}</td>
                <td>{i.defectRate != null ? `%${i.defectRate}` : '—'}</td>
                <td className="whitespace-nowrap">
                  <Badge cls={cls}>{label}</Badge>
                  {shiftHalt(d, lib.incidents, i).exceeds && <Badge cls="ml-1 bg-amber-500/15 text-amber-700 dark:text-amber-400">Eşik aşıldı</Badge>}
                  {isEscape(i) && <Badge cls="ml-1 bg-red-500/15 text-red-600 dark:text-red-400">Sızıntı</Badge>}
                </td>
                <td className="text-base text-muted">{openId === i.id ? '▴' : '▾'}</td>
              </tr>,
              openId === i.id && (
                <tr key={`${i.id}-d`} id={`olay-${i.id}`} className="bg-raised/40">
                  <td colSpan={10}>
                    <IncidentDetail lib={lib} i={i} />
                  </td>
                </tr>
              ),
            ]
          })}
        </Table>
      </Card>
    </>
  )
}

const IncidentDetail = ({ lib, i }: { lib: DefectLibrary; i: Incident }) => (
  <div className="grid gap-4 text-sm md:grid-cols-3">
    {[
      ['Açıklama', i.description],
      ['Anlık aksiyon', i.immediateAction],
      ['Operatör / Tespit eden', [i.operatorName, i.detectedByName].filter(Boolean).join(' / ')],
      ['NCR', i.ncrNo],
      ['Döküm (heat) no', i.heatNo],
      ['Parti no', i.lotNo],
      ['Sertifika no', i.certificateNo],
      ['Hata kaynağı', i.originStage && sourceLabels[i.originStage]],
      ['Yakalandığı aşama', i.detectedStage && stageLabels[i.detectedStage]],
    ].map(([k, v]) => (
      <div key={k}>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</div>
        <div>{v || '—'}</div>
      </div>
    ))}
    {/* key: olay yeniden açılınca/kapanınca panel kendi durumunu güncel kayıttan kurar */}
    {ROOT_CAUSE_AND_DISPOSITION_ENABLED && (
      <>
        <RootCausePanel key={`${i.id}-${i.status}`} i={i} />
        <DispositionPanel i={i} />
      </>
    )}
    <StatusHistory i={i} />
    <EditHistory i={i} />
    {i.status !== 'closed' && <EditIncidentPanel key={`${i.id}-${i.editHistory?.length ?? 0}`} lib={lib} i={i} />}
    <div className="flex items-start gap-2 md:col-span-3">
      {i.status !== 'in_progress' && i.status !== 'closed' && <InProgressButton i={i} />}
      {i.status !== 'closed' && <CloseButton i={i} />}
      {i.status === 'closed' && <ReopenForm i={i} />}
    </div>
  </div>
)

const todayIso = () => new Date().toISOString()

// Temel bilgi düzeltmesi: yalnız kapalı olmayan olay, gerekçe zorunlu, kim/ne zaman/neden/ne değişti geçmişe yazılır
const EditIncidentPanel = ({ lib, i }: { lib: DefectLibrary; i: Incident }) => {
  const [open, setOpen] = useState(false)
  useEscape(open, () => { setOpen(false); setF(incidentToForm(i)); setReason(''); setError('') })
  const [f, setF] = useState<IncidentForm>(() => incidentToForm(i))
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const act = useAction()

  const show = (k: string, v: unknown) => {
    const t = String(v)
    if (k === 'machineId') return lib.machines.find((m) => m.id === t)?.name ?? t
    if (k === 'defectId') { const d = lib.defects.find((x) => x.id === t); return d ? `${d.code} — ${d.name}` : t }
    if (k === 'operationId') return lib.operations.find((o) => o.id === t)?.name ?? t
    if (k === 'originStage') return sourceLabels[t as keyof typeof sourceLabels] ?? t
    if (k === 'detectedStage') return stageLabels[t as keyof typeof stageLabels] ?? t
    if (k === 'shiftDate') return fmtDate(t)
    return t
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const r = parseIncidentForm(f, lib, { current: i })
    if ('error' in r) return setError(r.error)
    const { patch, changes } = incidentChanges(i, r.value, show)
    if (Object.keys(changes).length === 0) return setError('Hiçbir alan değişmedi.')
    if (!reason.trim()) return setError('Düzeltme gerekçesi zorunlu.')
    const defectRate = r.value.totalProduced ? +((r.value.defectQuantity / r.value.totalProduced) * 100).toFixed(2) : null
    return act.run(async () => {
      await post(`/defect-library/incidents/${i.id}`, { ...patch, defectRate, editHistory: [...(i.editHistory ?? []), { at: todayIso(), by: 'Kalite Müdürü', reason: reason.trim(), changes }] }, 'PUT')
      await reload()
    }, `${i.cardNo} düzeltildi.`)
  }

  if (!open) return <div className="md:col-span-3"><Button type="button" variant="ghost" onClick={() => setOpen(true)}>Temel bilgileri düzelt</Button></div>
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-line p-4 md:col-span-3">
      <h3 className="text-sm font-semibold">Temel bilgileri düzelt <span className="font-normal text-muted">— her düzeltme gerekçesiyle geçmişe yazılır</span></h3>
      <div className="grid gap-4 md:grid-cols-4">
        <IncidentFields lib={lib} f={f} setF={setF} current={i} />
        <HaltNotice lib={lib} f={f} current={i} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Düzeltme gerekçesi *" className="min-w-64 flex-1">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ör. Miktar yanlış girilmişti" className={inputCls} />
        </Field>
        <Button disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : 'Düzeltmeyi kaydet'}</Button>
        <Button type="button" variant="ghost" onClick={() => { setOpen(false); setF(incidentToForm(i)); setReason(''); setError('') }}>Vazgeç</Button>
        <div className="w-full" role="alert"><ErrorNote msg={error || act.error} /></div>
      </div>
    </form>
  )
}

const EditHistory = ({ i }: { i: Incident }) =>
  i.editHistory?.length ? (
    <div className="md:col-span-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Düzeltme geçmişi</div>
      <ul className="mt-1 space-y-1 text-xs">
        {i.editHistory.map((h, n) => (
          <li key={n}>
            {fmtDate(h.at)} · {h.by} <span className="text-muted">— {h.reason}</span>
            <ul className="ml-4 list-disc text-muted">
              {Object.entries(h.changes).map(([k, c]) => <li key={k}>{incidentFieldLabel[k] ?? k}: {c.before} → <span className="text-fg">{c.after}</span></li>)}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  ) : null

const NewIncidentForm = ({ lib, onDone }: { lib: DefectLibrary; onDone: () => void }) => {
  const [f, setF] = useState<IncidentForm>(() => emptyIncidentForm())
  // Birden çok hata seçilirse her hata için ayrı olay kaydı açılır; hatalı miktar hata başına girilir
  const [ids, setIds] = useState<string[]>([])
  const [qty, setQty] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const act = useAction()
  const formFor = (id: string): IncidentForm => ({ ...f, defectId: id, defectQuantity: ids.length > 1 ? qty[id] ?? '' : f.defectQuantity })

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (ids.length === 0) return setError('Hata seçin.')
    const values: IncidentValues[] = []
    for (const id of ids) {
      const r = parseIncidentForm(formFor(id), lib)
      if ('error' in r) return setError(ids.length > 1 ? `${lib.defects.find((d) => d.id === id)?.code}: ${r.error}` : r.error)
      values.push(r.value)
    }
    return act.run(async () => {
      let saved = 0
      try {
        for (const v of values) {
          await post('/defect-library/incidents', { ...v, originStage: v.originStage ?? undefined, detectedStage: v.detectedStage ?? undefined })
          saved++
        }
      } catch (err) {
        await reload()
        throw new Error(`${saved} olay kaydedildi, ${values.length - saved} kaydedilemedi: ${err instanceof Error ? err.message : err}`)
      }
      await reload()
      onDone()
    }, values.length > 1 ? `${values.length} olay kaydedildi.` : 'Olay kaydedildi.')
  }

  return (
    <Card title="Yeni Olay Kaydı" className="mb-5">
      <form onSubmit={save} className="grid gap-4 p-4 md:grid-cols-4">
        <IncidentFields lib={lib} f={f} setF={setF} multi={{ ids, setIds, qty, setQty }} />
        {ids.map((id) => <HaltNotice key={id} lib={lib} f={formFor(id)} />)}
        <div className="md:col-span-4"><ErrorNote msg={error || act.error} /></div>
        <div className="md:col-span-4"><Button disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : 'Kaydet'}</Button></div>
      </form>
    </Card>
  )
}
