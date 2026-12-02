import { useState, type ReactNode } from 'react'
import { Select } from '../select'
import { post, reload } from '../api'
import { useAction } from '../useAction'
import { notify } from '../notify'
import { defectCountByMachine, numberError, type DefectLibrary, type Machine } from '../machineDefects'
import { facilityDeactivateBlockers, machineActivateBlockers, machineDeactivateBlockers, machineFacilityChangeError } from '../management'
import { ActiveBadge, Badge, Button, Card, ErrorNote, Field, IconButton, Modal, PageHeader, InlineConfirm, RowActions, Table, inputCls } from '../ui'

type Tab = 'facilities' | 'machines'

export const machineTypes: Record<string, string> = {
  rolling: 'Hadde', cutting: 'Kesme', welding: 'Kaynak', heat: 'Isıl İşlem', paint: 'Boya', assembly: 'Montaj', other: 'Diğer',
}

export const FacilitiesPage = ({ lib }: { lib: DefectLibrary }) => {
  const [tab, setTab] = useState<Tab>('machines')
  // Ekleme/düzenleme açılır pencerede: id null = yeni kayıt, dolu = o kaydı düzenle
  const [dlg, setDlg] = useState<{ id: string | null } | null>(null)
  const [msg, setMsg] = useState<string[]>([])
  const toggleAct = useAction()
  const counts = defectCountByMachine(lib)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const switchTab = (t: Tab) => { setTab(t); setDlg(null); setConfirmId(null); setMsg([]) }

  // Pasife alma/aktifleştirme: engeller önce istemcide gösterilir (sunucu aynı kuralları uygular); kayıt silinmez, geçmiş olaylar korunur
  const toggleActive = (kind: Tab, id: string, label: string) => {
    const rec = (lib[kind] as { id: string; isActive: boolean }[]).find((x) => x.id === id)
    if (!rec) return
    const blockers = rec.isActive
      ? kind === 'facilities' ? facilityDeactivateBlockers(lib, id) : machineDeactivateBlockers(lib, id)
      : kind === 'machines' ? machineActivateBlockers(lib, lib.machines.find((m) => m.id === id)!) : []
    setMsg(blockers.map((b) => `${label}: ${b}`))
    if (blockers.length) return
    // Pasife alma satırda iki adımlı onay ister; aktifleştirme doğrudan yapılır
    if (rec.isActive && confirmId !== id) return setConfirmId(id)
    setConfirmId(null)
    return toggleAct.run(async () => {
      await post(`/defect-library/${kind}/${id}`, { isActive: !rec.isActive }, 'PUT')
      await reload()
    }, `${label} ${rec.isActive ? 'pasife alındı' : 'aktifleştirildi'}.`)
  }
  const rowActions = (kind: Tab, rec: { id: string; code: string; isActive: boolean }, extra?: ReactNode) => (
    <td className="text-right">
      {confirmId === rec.id ? (
        <InlineConfirm question={`${rec.code} pasife alınsın mı?`} busy={toggleAct.busy} onYes={() => toggleActive(kind, rec.id, rec.code)} onNo={() => setConfirmId(null)} />
      ) : (
      <RowActions>
        {extra}
        <IconButton icon="pencil" label={`${rec.code} düzenle`} onClick={() => { setMsg([]); setDlg({ id: rec.id }) }} />
        <IconButton icon="power" label={`${rec.code} ${rec.isActive ? 'pasife al' : 'aktifleştir'}`} tone={rec.isActive ? 'danger' : 'success'} disabled={toggleAct.busy} onClick={() => toggleActive(kind, rec.id, rec.code)} />
      </RowActions>
      )}
    </td>
  )
  const name = (list: { id: string; code: string }[], id?: string | null) => list.find((x) => x.id === id)?.code ?? '—'

  return (
    <>
      <PageHeader
        title="Tesis & Makine"
        sub="Üretim tesisleri ve makine parkı"
        actions={<Button onClick={() => { setMsg([]); setDlg({ id: null }) }}>{{ facilities: '+ Yeni Tesis', machines: '+ Yeni Makine' }[tab]}</Button>}
      />
      <div className="mb-4 inline-flex rounded-lg border border-line bg-panel p-1">
        {(['facilities', 'machines'] as Tab[]).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => switchTab(t)} className={`rounded-md px-4 py-1.5 text-sm ${tab === t ? 'bg-accent text-white' : 'text-muted hover:text-fg'}`}>
            {{ facilities: 'Tesisler', machines: 'Makineler' }[t]}
          </button>
        ))}
      </div>

      <ErrorNote msg={toggleAct.error} />
      {msg.length > 0 && <div role="alert" className="mb-4 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">{msg.map((m) => <div key={m}>{m}</div>)}</div>}
      <div>
        <Card className="min-w-0">
          {tab === 'facilities' && (
            <Table head={['Kod', 'Ad', 'Konum', 'Sorumlu', 'Vardiya', 'Makine', 'Durum', '']} empty={lib.facilities.length === 0} emptyText="Henüz tesis yok. Sağdaki formdan ekleyebilirsiniz.">
              {lib.facilities.map((f) => (
                <tr key={f.id}>
                  <td className="font-mono text-accent">{f.code}</td>
                  <td>{f.name}</td>
                  <td className="text-muted">{f.location ?? '—'}</td>
                  <td className="text-muted">{f.managerName ?? '—'}</td>
                  <td>{f.shiftCount ?? '—'}</td>
                  <td>{lib.machines.filter((m) => m.facilityId === f.id).length}</td>
                  <td><ActiveBadge active={f.isActive} /></td>
                  {rowActions('facilities', f)}
                </tr>
              ))}
            </Table>
          )}
          {tab === 'machines' && (
            <Table head={['Kod', 'Ad', 'Tesis', 'Tip', 'Hata Türü', 'Durum', '']} empty={lib.machines.length === 0} emptyText="Henüz makine yok. Sağdaki formdan ekleyebilirsiniz.">
              {lib.machines.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap font-mono text-accent">{m.code}</td>
                  <td>{m.name}</td>
                  <td className="text-muted">{name(lib.facilities, m.facilityId)}</td>
                  <td>{machineTypes[m.machineType ?? ''] ?? '—'}</td>
                  <td>{counts.get(m.id) ?? 0}</td>
                  <td><ActiveBadge active={m.isActive} /></td>
                  {rowActions('machines', m, <IconButton icon="activity" label={`${m.code} hata profili`} href={`#/machine-defects?m=${m.id}`} />)}
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
      {dlg && <NewForm key={`${tab}-${dlg.id ?? 'yeni'}`} tab={tab} lib={lib} editId={dlg.id} onDone={() => setDlg(null)} />}
    </>
  )
}

// Kayıttan form değerleri (düzenleme): sayılar metne, kritik kontrol 'on'a çevrilir
const toFormValues = (tab: Tab, rec: Record<string, unknown>): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(rec)) if (typeof v === 'string' || typeof v === 'number') out[k] = String(v)
  return out
}

const NewForm = ({ tab, lib, editId, onDone }: { tab: Tab; lib: DefectLibrary; editId: string | null; onDone: () => void }) => {
  const record = editId ? (lib[tab] as { id: string }[]).find((x) => x.id === editId) : undefined
  const [f, setF] = useState<Record<string, string>>(() => (record ? toFormValues(tab, record as unknown as Record<string, unknown>) : {}))
  const [error, setError] = useState('')
  const act = useAction()
  const set = (k: string) => (e: { target: { value: string } }) => setF((cur) => ({ ...cur, [k]: e.target.value }))
  const text = (k: string, label: string, required = false, numeric = false) => (
    <Field label={label + (required ? ' *' : '')}>
      <input
        required={required}
        {...(numeric ? { type: 'number', min: '0', step: 'any', inputMode: 'decimal' as const } : {})}
        value={f[k] ?? ''}
        onChange={set(k)}
        className={inputCls}
      />
    </Field>
  )

  // Sayısal alanlar: sıfır/eksi/harf kabul edilmez; vardiya sayısı tam sayı (en fazla 4)
  const validate = () => {
    if (tab === 'facilities') return numberError('Vardiya sayısı', f.shiftCount ?? '', { optional: true, integer: true, max: 4 })
    return ''
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const list = lib[tab] as { id: string; code: string; name: string; facilityId?: string }[]
    // Kod ve ad kırpılır, kod büyük harfe çevrilir; mükerrer kontrolü büyük/küçük harf ve boşluktan bağımsız
    const code = (f.code ?? '').trim().toUpperCase()
    const name = (f.name ?? '').trim()
    if (!record && !code) return setError('Kod zorunlu.')
    if (!record && list.some((x) => x.code.trim().toUpperCase() === code)) return setError('Bu kod zaten kullanılıyor.')
    if (!name) return setError('Ad zorunlu.')
    // Aynı ad: tesiste genel, makinede aynı tesis içinde
    const sameName = (x: { name: string }) => x.name.trim().toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr')
    if (tab === 'facilities' && list.some((x) => x.id !== record?.id && sameName(x))) return setError('Bu adla başka bir tesis var.')
    if (tab === 'machines' && list.some((x) => x.id !== record?.id && x.facilityId === f.facilityId && sameName(x))) return setError('Bu tesiste aynı adla başka bir makine var.')
    if (record && tab === 'machines') {
      const bad = machineFacilityChangeError(lib, record as Machine, f.facilityId ?? '')
      if (bad) return setError(bad)
    }
    const bad = validate()
    if (bad) return setError(bad)
    const num = (k: string) => Number(f[k].replace(',', '.'))
    const body =
      tab === 'facilities'
        ? { ...f, code, name, shiftCount: f.shiftCount?.trim() ? num('shiftCount') : 1, status: 'active' }
        : (({ manufacturer: _m, capacityPerShift: _c, capacityUnit: _u, ...rest }) => ({ ...rest, code, name, ...(record ? {} : { operationIds: [] }) }))(f) // üretici/kapasite/birim formdan kalktı; kayıttaki eski değerlere dokunulmaz
    return act.run(async () => {
      if (record) {
        // Kod/kimlik/zaman damgaları değişmez; yalnız düzenlenebilir alanlar gider
        const { id: _id, code: _code, createdAt: _c, updatedAt: _u, status: _s, ...patch } = body as Record<string, unknown>
        await post(`/defect-library/${tab}/${record.id}`, patch, 'PUT')
      }
      else await post(`/defect-library/${tab}`, body)
      await reload()
      onDone()
    }, `${name} ${record ? 'güncellendi' : 'kaydedildi'}.`)
  }

  return (
    <Modal title={record ? `${(record as unknown as { code: string }).code} düzenle` : { facilities: 'Yeni Tesis', machines: 'Yeni Makine', operations: 'Yeni Operasyon' }[tab]} onClose={onDone}>
      <form onSubmit={save} className="space-y-3">
        {record ? <Field label="Kod"><input readOnly disabled value={f.code ?? ''} className={`${inputCls} font-mono`} /></Field> : text('code', 'Kod', true)}
        {text('name', 'Ad', true)}
        {tab === 'facilities' && (<>{text('location', 'Konum')}{text('managerName', 'Sorumlu')}{text('shiftCount', 'Vardiya sayısı', false, true)}</>)}
        {tab === 'machines' && (
          <>
            <Field label="Tesis *">
              <Select required value={f.facilityId ?? ''} onChange={set('facilityId')} className={inputCls}>
                <option value="">— Seçiniz —</option>
                {lib.facilities.filter((x) => x.isActive || x.id === f.facilityId).map((x) => <option key={x.id} value={x.id}>{x.code} — {x.name}{x.isActive ? '' : ' (pasif)'}</option>)}
              </Select>
            </Field>
            <Field label="Makine tipi">
              <Select value={f.machineType ?? ''} onChange={set('machineType')} className={inputCls}>
                <option value="">—</option>
                {Object.entries(machineTypes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
          </>
        )}
        <ErrorNote msg={error || act.error} />
        <div className="flex gap-2">
          <Button disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : record ? 'Değişiklikleri kaydet' : 'Kaydet'}</Button>
          <Button type="button" variant="ghost" onClick={onDone}>Vazgeç</Button>
        </div>
      </form>
    </Modal>
  )
}
