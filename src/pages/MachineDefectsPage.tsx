// Makine Hata Profili — her makinede görülebilecek kalite hata türleri.
// İlişki backend'de processCards'ta (defectId + machineId + operationId); burada makine gözünden yönetiliyor.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Select, Suggest } from '../select'
import { api, post, reload } from '../api'
import { useAction } from '../useAction'
import { useEscape } from '../a11y'
import { buildCardRows, cardEditError, type CardRow } from '../management'
import { buildMachineProfile, canAddDefect, controlMethods, defectCountByMachine, freeOperations, isDuplicateCard, machineOperations, type DefectLibrary, type Machine, type MachineDefectRow } from '../machineDefects'
import { Badge, Button, Card, ErrorNote, Field, IconButton, InlineConfirm, Modal, PageHeader, RowActions, SeverityBadge, Stat, Table, fmtDate, groupPath, inputCls } from '../ui'
import { machineTypes } from './FacilitiesPage'

const machineFromHash = () => new URLSearchParams(location.hash.split('?')[1]).get('m')

// Tüm makineler görünümünde satırın hangi makineye ait olduğu (tek makine görünümünde de aynı yapı kullanılır)
type ScopedCardRow = CardRow & { machine: Machine }
type ScopedProfileRow = MachineDefectRow & { machine: Machine }

export const MachineDefectsPage = ({ lib }: { lib: DefectLibrary }) => {
  const machines = lib.machines.filter((m) => m.isActive)
  const [machineId, setMachineId] = useState(() => {
    const fromUrl = machineFromHash()
    // Başlangıçta "Tüm tesisler / Tüm makineler"; adreste geçerli bir makine varsa o makine açılır
    return fromUrl && lib.machines.some((m) => m.id === fromUrl) ? fromUrl : ''
  })
  const [facilityId, setFacilityId] = useState('')
  const [error, setError] = useState('')
  const [newDefectId, setNewDefectId] = useState('')
  const [newOperationId, setNewOperationId] = useState('')
  const [newNotes, setNewNotes] = useState('')
  const [newMethod, setNewMethod] = useState('')
  const act = useAction()
  // Kart düzenleme / kaldırma (operasyon bazında satır): hangi satır açık, düzenleme alanları, kaldırma onayı
  const [editKey, setEditKey] = useState<string | null>(null)
  const [edit, setEdit] = useState({ operationId: '', method: '', notes: '' })
  const [removeKey, setRemoveKey] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false) // sağ üstteki "Hata türü ekle" penceresi
  const [openKey, setOpenKey] = useState<string | null>(null) // satıra dokununca altında açılan detay

  useEscape(editKey !== null || removeKey !== null, () => {
    setEditKey(null)
    setRemoveKey(null)
  })

  const counts = useMemo(() => defectCountByMachine(lib), [lib])

  const machine = lib.machines.find((m) => m.id === machineId)
  const machineOps = machine ? machineOperations(lib, machine) : []
  const shownMachines = machines.filter((m) => !facilityId || m.facilityId === facilityId)
  // Kapsam: makine seçiliyse o makine, değilse süzülen tesisin (ya da tüm tesislerin) aktif makineleri
  const scope = machine ? [machine] : shownMachines
  const scopeKey = scope.map((m) => m.id).join('|')
  const cardRows: ScopedCardRow[] = useMemo(
    () => scope.flatMap((m) => buildCardRows(lib, m.id).map((r) => ({ ...r, key: `${m.id}|${r.key}`, machine: m }))),
    [lib, scopeKey], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const unlinkedRows: ScopedProfileRow[] = useMemo(
    () => scope.flatMap((m) => buildMachineProfile(lib, m.id).filter((r) => r.unlinked).map((r) => ({ ...r, machine: m }))),
    [lib, scopeKey], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // Aynı hata, makinenin henüz kullanılmamış başka operasyonuna da eklenebilir (yalnız "hiç bağlı değil" olanlar değil)
  const addable = lib.defects.filter((d) => d.isActive && machine && canAddDefect(lib, machine, d.id))

  // Seçilen hata için bu makinede boş operasyonlar; tek boş operasyon varsa kendiliğinden seçilir
  const freeOps = machine && newDefectId ? freeOperations(lib, machine, newDefectId) : []
  const operationValue = freeOps.some((o) => o.id === newOperationId) ? newOperationId : freeOps.length === 1 ? freeOps[0].id : ''

  // Makine değişince ona bağlı seçimler (hata, operasyon) sıfırlanır: önceki makinenin operasyonu yeni makineye gitmesin.
  // writeUrl=false: değişiklik zaten adresten geldi (geri/ileri, dışarıdan bağlantı), adresi yeniden yazma.
  const applyMachine = (id: string, writeUrl = true) => {
    setMachineId(id)
    setNewDefectId('')
    setNewOperationId('')
    setError('')
    setEditKey(null)
    setRemoveKey(null)
    if (writeUrl) history.replaceState(null, '', id ? `#/machine-defects?m=${id}` : '#/machine-defects')
  }
  // Makine dışarıdan (tıklama / adres) seçilince tesis süzgeci yeni makineyi gizlemesin
  const selectMachine = (id: string, writeUrl = true) => {
    const target = machines.find((m) => m.id === id)
    if (facilityId && target && target.facilityId !== facilityId) setFacilityId('')
    applyMachine(id, writeUrl)
  }
  const pickMachine = (id: string) => selectMachine(id)

  // Sayfa açıkken adresteki ?m= değişirse (geri/ileri, başka yerden bağlantı) ekrandaki seçim de güncellenir
  const current = useRef(machineId)
  current.current = machineId
  useEffect(() => {
    const sync = () => {
      const m = machineFromHash()
      if (m && m !== current.current && machines.some((x) => x.id === m)) selectMachine(m, false)
    }
    addEventListener('hashchange', sync)
    return () => removeEventListener('hashchange', sync)
  })

  // Tesis değişince seçili makine o tesisin değilse "Tüm makineler"e dönülür (profil eski tesisi göstermesin)
  const pickFacility = (id: string) => {
    setFacilityId(id)
    if (machine && id && machine.facilityId !== id) applyMachine('')
  }

  const addDefect = (m: Machine, defectId: string, operationId: string | null, notes: string | null, detectionMethod: string | null = null) => {
    if (isDuplicateCard(lib, defectId, m.id, operationId)) return setError('Bu hata bu makine için zaten tanımlı.')
    setError('')
    return act.run(async () => {
      await post(`/defect-library/catalogue/${defectId}/process-cards`, { facilityId: m.facilityId, machineId: m.id, operationId, notes, detectionMethod })
      setNewDefectId('')
      setNewOperationId('')
      setNewMethod('')
      setNewNotes('')
      await reload()
      setAddOpen(false)
    }, 'Hata türü makineye eklendi.')
  }

  // "Sahada görüldü, tanımsız" hatayı profile al: operasyon olaylardan tek anlamlıysa onunla, değilse formdan seçtirilir
  const defineUnlinked = (r: ScopedProfileRow) => {
    const m = r.machine
    const defectId = r.defect.id
    const ops = machineOperations(lib, m)
    const free = freeOperations(lib, m, defectId)
    const seen = new Set(lib.incidents.filter((i) => i.machineId === m.id && i.defectId === defectId && i.operationId).map((i) => i.operationId as string))
    const fromIncidents = free.filter((o) => seen.has(o.id))
    if (ops.length === 0) return addDefect(m, defectId, null, null)
    if (fromIncidents.length === 1) return addDefect(m, defectId, fromIncidents[0].id, null)
    if (free.length === 1) return addDefect(m, defectId, free[0].id, null)
    // Operasyon seçtirmek için o makinenin profiline geçilir ve hata forma yerleştirilir
    selectMachine(m.id)
    setNewDefectId(defectId)
    setAddOpen(true)
    setError('Bu makinede birden fazla operasyon var: aşağıdan operasyonu seçip Ekle\'ye basın.')
  }

  const startEdit = (r: ScopedCardRow) => {
    setRemoveKey(null)
    setError('')
    setEditKey(r.key)
    // Bozuk ilişki (operasyon artık makineye ait değil): boş başlar, kullanıcı geçerli bir operasyon seçer
    setEdit({ operationId: r.stale ? '' : r.operationId ?? '', method: r.methods.join(', '), notes: r.notes.join(' · ') })
  }

  // Düzenleme: ilk kart güncellenir, aynı satırdaki çift kartlar (eski veri) silinir. Yalnız o operasyonun kartı etkilenir.
  const saveCard = (r: ScopedCardRow) => {
    const rowOps = machineOperations(lib, r.machine)
    const newOp = rowOps.length > 0 ? edit.operationId || null : r.operationId // aktif operasyon yoksa mevcut bağlantı korunur
    const bad = cardEditError(lib, r.machine, r, newOp)
    if (bad) return setError(bad)
    setError('')
    const [first, ...extra] = r.cardIds
    return act.run(async () => {
      await post(`/defect-library/catalogue/${r.defect.id}/process-cards/${first}`, { operationId: newOp, detectionMethod: edit.method.trim() || null, notes: edit.notes.trim() || null }, 'PUT')
      for (const id of extra) await api(`/defect-library/catalogue/${r.defect.id}/process-cards/${id}`, { method: 'DELETE' })
      setEditKey(null)
      await reload()
    }, 'Kart güncellendi.')
  }

  // Kaldırma: YALNIZ bu operasyonun kartı (aynı hatanın başka operasyonlardaki bağlantıları kalır); iki adımlı onay
  const removeCard = (r: ScopedCardRow) =>
    act.run(async () => {
      for (const id of r.cardIds) await api(`/defect-library/catalogue/${r.defect.id}/process-cards/${id}`, { method: 'DELETE' })
      setRemoveKey(null)
      await reload()
    }, 'Bağlantı kaldırıldı.')

  return (
    <>
      <PageHeader title="Makine Hata Profili" sub="Tesisteki her makinede görülebilecek kalite hata türleri" actions={<Button onClick={() => { setError(''); setAddOpen(true) }}>+ Hata türü ekle</Button>} />
      <div className="space-y-4">
          <div className="responsive-grid-4">
            <Stat label="Tanımlı hata türü" badge="Tanımlı" value={new Set(cardRows.map((r) => r.defect.id)).size} sub={machine ? `${machine.code} · ${machineTypes[machine.machineType ?? ''] ?? '—'}` : `${scope.length} makine`} />
            <Stat label="Kritik" badge="Kritik" value={new Set(cardRows.filter((r) => r.defect.defaultSeverity === 'critical').map((r) => r.defect.id)).size} tone="red" />
            <Stat label="Açık olay" badge="Açık" value={lib.incidents.filter((i) => scope.some((m) => m.id === i.machineId) && i.status !== 'closed').length} tone="orange" />
            <Stat label="Tanımsız saha hatası" badge="Tanımsız" value={unlinkedRows.length} tone="slate" sub="Olayı var, profilde yok" />
          </div>

        {/* Filtre mantığı: tesis seçince makine listesi o tesisin makineleriyle daralır, makine seçince profil güncellenir */}
        <div className="flex flex-wrap gap-3">
          <Select value={facilityId} onChange={(e) => pickFacility(e.target.value)} className={`${inputCls} mt-0 w-full sm:!w-64`} aria-label="Tesis">
            <option value="">Tüm tesisler</option>
            {lib.facilities.map((f) => <option key={f.id} value={f.id}>{f.code} — {f.name}</option>)}
          </Select>
          <Select value={machineId} onChange={(e) => pickMachine(e.target.value)} className={`${inputCls} mt-0 w-full sm:!w-80`} aria-label="Makine">
            <option value="">Tüm makineler</option>
            {shownMachines.map((m) => <option key={m.id} value={m.id}>{m.name} ({counts.get(m.id) ?? 0} hata türü)</option>)}
          </Select>
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <Card title={machine ? `${machine.name} — hata türleri` : (facilityId ? `${lib.facilities.find((f) => f.id === facilityId)?.name ?? 'Tesis'} — tüm makineler` : 'Tüm makineler') + ' — hata türleri'}>
            <Table head={machine ? ['Hata Kodu', 'Tanım', 'Grup', 'Şiddet', 'Olay', 'Son Görülme', 'Kontrol Yöntemi', 'Not', ''] : ['Hata Kodu', 'Makine', 'Tanım', 'Grup', 'Şiddet', 'Olay', 'Son Görülme', 'Kontrol Yöntemi', 'Not', '']} empty={cardRows.length === 0 && unlinkedRows.length === 0} cols={machine ? ['8%', '18%', '13%', '8%', '7%', '11%', '15%', '12%', '88px'] : ['7%', '12%', '16%', '11%', '8%', '6%', '10%', '14%', '10%', '88px']} emptyText={machine ? 'Bu makinede tanımlı hata türü yok. Aşağıdaki formdan ekleyebilirsiniz.' : 'Bu kapsamda tanımlı hata türü yok. Bir makine seçip hata türü ekleyebilirsiniz.'}>
              {cardRows.map((r) => {
                const editing = editKey === r.key
                const isOpen = openKey === r.key
                const d = r.defect
                const tags = d.tags ?? []
                // Bu hatanın tanımlı olduğu tüm makineler (kartlardan, tekrarsız)
                const onMachines = [...new Set(lib.processCards.filter((c) => c.defectId === d.id && c.machineId).map((c) => c.machineId as string))]
                  .map((id) => lib.machines.find((m) => m.id === id))
                  .filter((m): m is Machine => !!m)
                  .map((m) => `${m.name} (${m.code})`)
                const details: [string, React.ReactNode][] = [
                  ['Hata tanımı', d.name],
                  ['Açıklama', d.description],
                  ['Grup', groupPath(lib.groups, d.groupId)],
                  [`Tanımlı makineler (${onMachines.length})`, onMachines.join(', ')],
                  ['Kontrol yöntemi', r.methods.join(', ')],
                  ['Not', r.notes.join(' · ')],
                  ['Hat durdurma eşiği', d.haltThreshold != null ? `${d.haltThreshold} adet / vardiya` : null],
                  ['Otomatik NCR', d.autoNcr ? 'Evet — eşik aşılınca' : 'Hayır'],
                  ['Olaylar', r.incidentCount ? `${r.incidentCount} olay (${r.openIncidentCount} açık) · son: ${fmtDate(r.lastSeen)}` : 'Olay yok'],
                  ['Etiketler', tags.length ? tags.map((t) => `#${t}`).join(' ') : null],
                ]
                return (
                  <Fragment key={r.key}>
                  <tr
                    aria-expanded={isOpen}
                    className={`h-16 cursor-pointer hover:bg-accent/5 ${editing || isOpen ? 'bg-accent/5' : ''}`}
                    onClick={(e) => { if (!(e.target as HTMLElement).closest('a,button,input,select,textarea,[role=listbox]')) setOpenKey(isOpen ? null : r.key) }}
                  >
                    <td className="whitespace-nowrap font-mono text-accent">{r.defect.code}</td>
                    {!machine && <td><div className="line-clamp-2" title={r.machine.name}>{r.machine.name}</div></td>}
                    <td><div className="line-clamp-2" title={r.defect.name}>{r.defect.name}</div></td>
                    <td className="text-muted"><div className="line-clamp-2" title={groupPath(lib.groups, r.defect.groupId)}>{groupPath(lib.groups, r.defect.groupId)}</div></td>
                    <td><SeverityBadge s={r.defect.defaultSeverity} /></td>
                    <td className="whitespace-nowrap">
                      {r.incidentCount > 0 ? (
                        <a href={`#/incidents?m=${r.machine.id}&q=${r.defect.code}`} title="Bu makinedeki bu hatanın olaylarını göster" aria-label={`${r.defect.code}: ${r.incidentCount} olayı göster`} className="text-accent hover:underline">{r.incidentCount}</a>
                      ) : r.incidentCount}
                      {r.openIncidentCount > 0 && <span className="text-xs text-orange-500"> ({r.openIncidentCount} açık)</span>}
                    </td>
                    <td className="whitespace-nowrap text-muted">{fmtDate(r.lastSeen)}</td>
                    <td>
                      {editing ? (
                        <>
                          <Suggest options={controlMethods} value={edit.method} onChange={(v) => setEdit((cur) => ({ ...cur, method: v }))} aria-label={`${r.defect.code} kontrol yöntemi`} className={`${inputCls} mt-0 !py-1 text-xs`} />
                        </>
                      ) : (
                        <div className="line-clamp-2" title={r.methods.join(', ')}>{r.methods.join(', ') || '—'}</div>
                      )}
                    </td>
                    <td className={editing ? '' : 'truncate text-muted'} title={r.notes.join(' · ')}>
                      {editing ? <input value={edit.notes} onChange={(e) => setEdit((cur) => ({ ...cur, notes: e.target.value }))} aria-label={`${r.defect.code} not`} className={`${inputCls} mt-0 !py-1 text-xs`} /> : r.notes.join(' · ') || '—'}
                    </td>
                    <td className="sticky right-0 whitespace-nowrap bg-panel text-right">
                      {editing ? (
                        <RowActions>
                          <IconButton icon="tick" tone="success" label={act.busy ? 'Kaydediliyor…' : `${r.defect.code} kaydet`} disabled={act.busy} onClick={() => saveCard(r)} />
                          <IconButton icon="x" label="Vazgeç" disabled={act.busy} onClick={() => setEditKey(null)} />
                        </RowActions>
                      ) : removeKey === r.key ? (
                        <InlineConfirm question={`${r.operation ? `${r.operation.name} bağlantısı` : 'Bağlantı'} kaldırılsın mı?`} busy={act.busy} onYes={() => removeCard(r)} onNo={() => setRemoveKey(null)} />
                      ) : (
                        <RowActions>
                          <IconButton icon="pencil" label={`${r.defect.code}${r.operation ? ' · ' + r.operation.name : ''} düzenle`} disabled={act.busy} onClick={() => startEdit(r)} />
                          <IconButton icon="trash" tone="danger" label={`${r.defect.code}${r.operation ? ' · ' + r.operation.name : ''} kaldır`} disabled={act.busy} onClick={() => { setEditKey(null); setError(''); setRemoveKey(r.key) }} />
                        </RowActions>
                      )}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="bg-accent/5">
                      <td colSpan={machine ? 9 : 10} className="!py-4">
                        <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-3">
                          {details.map(([k, v]) => (
                            <div key={k} className="min-w-0">
                              <dt className="text-[11px] uppercase tracking-wider text-muted">{k}</dt>
                              <dd className="break-words">{v || '—'}</dd>
                            </div>
                          ))}
                        </dl>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                )
              })}
              {unlinkedRows.map((r) => (
                <tr key={`u-${r.machine.id}-${r.defect.id}`} className="h-16">
                  <td className="whitespace-nowrap font-mono text-accent">{r.defect.code}</td>
                  {!machine && <td><div className="line-clamp-2" title={r.machine.name}>{r.machine.name}</div></td>}
                  <td>
                    {r.defect.name}
                    <div className="mt-1"><Badge cls="bg-amber-500/15 text-amber-600 dark:text-amber-400">Sahada görüldü, tanımsız</Badge></div>
                  </td>
                  <td className="text-muted">{groupPath(lib.groups, r.defect.groupId)}</td>
                  <td><SeverityBadge s={r.defect.defaultSeverity} /></td>
                  <td className="whitespace-nowrap">
                    {r.incidentCount > 0 ? (
                      <a href={`#/incidents?m=${r.machine.id}&q=${r.defect.code}`} title="Bu makinedeki bu hatanın olaylarını göster" aria-label={`${r.defect.code}: ${r.incidentCount} olayı göster`} className="text-accent hover:underline">{r.incidentCount}</a>
                    ) : r.incidentCount}
                    {r.openIncidentCount > 0 && <span className="text-xs text-orange-500"> ({r.openIncidentCount} açık)</span>}
                  </td>
                  <td className="whitespace-nowrap text-muted">{fmtDate(r.lastSeen)}</td>
                  <td>—</td>
                  <td className="text-muted">—</td>
                  <td className="sticky right-0 whitespace-nowrap bg-panel text-right">
                    <Button variant="ghost" className="!px-3 !py-1.5 text-xs" disabled={act.busy} onClick={() => defineUnlinked(r)}>Tanımla</Button>
                  </td>
                </tr>
              ))}
            </Table>

            {!addOpen && (error || act.error) && <div className="border-t border-line p-4"><ErrorNote msg={error || act.error} /></div>}
          </Card>
        </div>
      </div>
      {addOpen && (
        <Modal title="Hata türü ekle" onClose={() => { setAddOpen(false); setError('') }}>
              <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!machine) return setError('Önce makine seçin.')
                      if (!newDefectId) return
                      addDefect(machine, newDefectId, null, newNotes.trim() || null, newMethod.trim() || null)
                    }}
                  >
                    <Field label="Makine *" className="w-full">
                      <Select required value={machineId} onChange={(e) => pickMachine(e.target.value)} className={inputCls}>
                        <option value="">— Makine seçiniz —</option>
                        {shownMachines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </Select>
                    </Field>
                    <Field label="Hata türü *" className="w-full">
                      <Select
                        required
                        disabled={!machine}
                        value={newDefectId}
                        onChange={(e) => {
                          setNewDefectId(e.target.value)
                          setNewOperationId('')
                        }}
                        className={inputCls}
                      >
                        <option value="">— Katalogdan seçiniz —</option>
                        {addable.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
                      </Select>
                    </Field>
                    <Field label="Kontrol yöntemi" className="w-full">
                      <Suggest options={controlMethods} value={newMethod} onChange={setNewMethod} placeholder="nasıl yakalanır" className={inputCls} />
                    </Field>
                    <Field label="Not" className="w-full">
                      <input value={newNotes} onChange={(e) => setNewNotes(e.target.value)} placeholder="ör. 2. vardiyada daha sık" className={inputCls} />
                    </Field>
                    <Button disabled={act.busy}>{act.busy ? 'Ekleniyor…' : '+ Ekle'}</Button>
                    <div className="w-full"><ErrorNote msg={error || act.error} /></div>
                  </form>
        </Modal>
      )}
    </>
  )
}
