import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { Select, Suggest } from '../select'
import { useAction } from '../useAction'
import { notify } from '../notify'
import { useEscape } from '../a11y'
import { Lightbox, PhotoField } from '../photos'
import { api, post, reload } from '../api'
import { Icon } from '../icons'
import { MultiSelect, type MultiOption } from '../multiselect'
import { RiskField } from '../riskpicker'
import {
  byNewest, riskLevel, riskScore, searchMatches, controlMethods, defectChanges, photoChangeText, defectToForm, emptyDefectForm, groupFormError, machineOperations, mergedCards, nextDefectCode, parseDefectForm,
  defectPhotos, fieldLabel, photoKindLabels, type Defect, type DefectForm, type DefectGroup, type DefectLibrary, type Photo, type Severity,
} from '../machineDefects'
import { defectActivateBlockers, defectDeactivateBlockers, groupDeactivateBlockers, groupEditError, sortedGroups } from '../management'
import { ActiveBadge, Badge, Button, Card, ErrorNote, Field, IconButton, InlineConfirm, LinkBadge, PageHeader, RowActions, SeverityBadge, Stat, Table, fmtDate, groupPath, inputCls, linkedDefectIds, severityMeta } from '../ui'

type Panel = { kind: 'new' } | { kind: 'edit'; defect: Defect } | { kind: 'group' } | { kind: 'groups' } | null

export const CataloguePage = ({ lib }: { lib: DefectLibrary }) => {
  const [groupId, setGroupId] = useState('')
  const [severity, setSeverity] = useState('')
  const [proses, setProses] = useState<'' | 'linked' | 'unlinked'>('')
  const [machineId, setMachineId] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'active' | 'passive' | 'all'>('all')
  const [panel, setPanel] = useState<Panel>(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const statusAct = useAction()
  useEscape(panel !== null, () => setPanel(null))

  const linked = linkedDefectIds(lib)
  const active = lib.defects.filter((d) => d.isActive)
  const groups = sortedGroups(lib.groups)
  // Grup etiketlerindeki sayı, listede o an görünecek (durum süzgecine uyan) kod sayısıdır
  const statusOk = (d: Defect) => (status === 'all' ? true : status === 'active' ? d.isActive : !d.isActive)
  const countIn = (id: string) => lib.defects.filter((d) => d.groupId === id && statusOk(d)).length

  const onMachine = new Set(lib.processCards.filter((c) => c.machineId === machineId).map((c) => c.defectId))
  const rows = lib.defects
    .filter((d) => (status === 'all' ? true : status === 'active' ? d.isActive : !d.isActive))
    .filter((d) => !groupId || d.groupId === groupId)
    .filter((d) => !severity || d.defaultSeverity === severity)
    .filter((d) => !proses || (proses === 'linked') === linked.has(d.id))
    .filter((d) => !machineId || onMachine.has(d.id))
    .filter((d) => searchMatches(`${d.code} ${d.name} ${d.description ?? ''} ${(d.tags ?? []).join(' ')}`, q))
    .sort(byNewest)

  const filtersActive = !!(q.trim() || groupId || severity || proses || machineId || status !== 'all')
  const clearFilters = () => {
    setQ('')
    setGroupId('')
    setSeverity('')
    setProses('')
    setMachineId('')
    setStatus('all')
  }

  // Aktif <-> pasif: gerekçesiz, anında; değişiklik yine de versiyon geçmişine yazılır. Çift tıklama engellenir, hata gösterilir.
  const setActive = (d: Defect, isActive: boolean) => {
    if (d.isActive === isActive) return
    const blockers = isActive ? defectActivateBlockers(lib, d.id) : defectDeactivateBlockers(lib, d.id)
    if (blockers.length) return setError(`${d.code}: ${blockers.join(' ')}`)
    setError('')
    return statusAct.run(async () => {
      await post(`/defect-library/catalogue/${d.id}/status`, { isActive }, 'PUT')
      await reload()
    }, `${d.code} ${isActive ? 'aktifleştirildi' : 'pasife alındı'}.`)
  }

  const toggle = (p: Exclude<Panel, null>) => setPanel(panel?.kind === p.kind && (!('defect' in p) || ('defect' in panel && panel.defect.id === p.defect.id)) ? null : p)

  return (
    <>
      <PageHeader
        title="Hata Kataloğu"
        sub="Fabrikaya özel hata kodları ve hata grupları"
        actions={
          <>
            <Button variant="ghost" onClick={() => toggle({ kind: 'groups' })}>{panel?.kind === 'groups' ? 'Kapat' : 'Grupları Yönet'}</Button>
            <Button variant="ghost" onClick={() => toggle({ kind: 'group' })}>{panel?.kind === 'group' ? 'Vazgeç' : '+ Yeni Grup'}</Button>
            <Button onClick={() => toggle({ kind: 'new' })}>{panel?.kind === 'new' ? 'Vazgeç' : '+ Yeni Hata Kodu'}</Button>
          </>
        }
      />
      <ErrorNote msg={error || statusAct.error} />

      <div className="mb-5 responsive-grid-4">
        <Stat label="Aktif hata kodu" badge="Aktif" value={active.length} />
        <Stat label="Pasif" badge="Pasif" value={lib.defects.length - active.length} tone="slate" />
        <Stat label="Kritik" badge="Kritik" value={active.filter((d) => d.defaultSeverity === 'critical').length} tone="red" />
        <Stat
          label="Eşleştirilmemiş"
          badge="Bekliyor"
          value={active.filter((d) => !linked.has(d.id)).length}
          tone="orange"
          sub="Hiçbir makineye bağlı değil"
          hint={proses === 'unlinked' ? 'Süzgeci kaldır' : 'Listede yalnız eşleştirilmemiş aktif kodları göster'}
          selected={proses === 'unlinked'}
          onClick={() => {
            // Kart yalnız aktif kodları saydığı için liste de aktiflerle sınırlanır; tekrar tıklayınca süzgeç kalkar
            const on = proses !== 'unlinked'
            setProses(on ? 'unlinked' : '')
            setStatus(on ? 'active' : 'all')
          }}
        />
      </div>

      {panel?.kind === 'new' && <NewDefectForm lib={lib} onDone={() => setPanel(null)} />}
      {panel?.kind === 'edit' && <EditDefectForm key={panel.defect.id} lib={lib} defect={panel.defect} onDone={() => setPanel(null)} />}
      {panel?.kind === 'group' && <NewGroupForm lib={lib} onDone={() => setPanel(null)} />}
      {panel?.kind === 'groups' && <GroupManager lib={lib} />}

      <div className="mb-4 flex flex-wrap gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hata kodu, adı, açıklama veya etiket ara…" className={`${inputCls} mt-0 min-w-44 flex-1`} />
        <Select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={`${inputCls} mt-0 !w-48`} aria-label="Grup">
          <option value="">Tüm gruplar ({lib.defects.filter(statusOk).length})</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>{g.name}{g.isActive ? '' : ' (pasif)'} ({countIn(g.id)})</option>
          ))}
        </Select>
        <Select value={proses} onChange={(e) => setProses(e.target.value as typeof proses)} className={`${inputCls} mt-0 !w-44`} aria-label="Proses">
          <option value="">Tüm prosesler</option>
          <option value="linked">Eşleşmiş</option>
          <option value="unlinked">Eşleştirilmemiş</option>
        </Select>
        <Select value={severity} onChange={(e) => setSeverity(e.target.value)} className={`${inputCls} mt-0 !w-36`} aria-label="Şiddet">
          <option value="">Tüm şiddetler</option>
          <option value="critical">Kritik</option>
          <option value="major">Majör</option>
          <option value="minor">Minör</option>
        </Select>
        <Select value={machineId} onChange={(e) => setMachineId(e.target.value)} className={`${inputCls} mt-0 !w-48`} aria-label="Makine">
          <option value="">Tüm makineler</option>
          {lib.machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={`${inputCls} mt-0 !w-40`} aria-label="Durum">
          <option value="all">Tüm durumlar</option>
          <option value="active">Aktif</option>
          <option value="passive">Pasif</option>
        </Select>
        {filtersActive && <button type="button" onClick={clearFilters} className="self-center text-sm text-accent hover:underline">Filtreleri temizle</button>}
      </div>

      <div>
        <Card className="min-w-0">
          <Table head={['Hata Kodu', 'Tanım', 'Grup', 'Şiddet', 'Proses', 'Durum', 'Son Güncelleme', '']} empty={rows.length === 0} emptyText={filtersActive ? 'Filtrelere uyan hata kodu yok. "Filtreleri temizle" ile tüm kodları görebilirsiniz.' : 'Henüz hata kodu yok. "+ Yeni Hata Kodu" ile ekleyebilirsiniz.'}>
            {rows.map((d) => [
              <tr
                key={d.id}
                onClick={() => setOpenId(openId === d.id ? null : d.id)}
                className={`cursor-pointer hover:bg-raised/50 ${panel && 'defect' in panel && panel.defect.id === d.id ? 'bg-accent/5' : ''}`}
              >
                <td className="font-mono text-accent">
                  <button
                    type="button"
                    aria-expanded={openId === d.id}
                    aria-controls={`detay-${d.id}`}
                    aria-label={`${d.code} ayrıntılarını ${openId === d.id ? 'kapat' : 'aç'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setOpenId(openId === d.id ? null : d.id)
                    }}
                    className="rounded font-mono hover:underline"
                  >
                    {d.code}
                  </button>
                  {(d.version ?? 1) > 1 && <div className="text-[10px] text-muted">v{d.version}</div>}
                </td>
                <td>
                  <div className="font-medium">{d.name}</div>
                  {d.description && <div className="text-xs text-muted">{d.description}</div>}
                </td>
                <td className="text-muted">{groupPath(lib.groups, d.groupId)}</td>
                <td><SeverityBadge s={d.defaultSeverity} /></td>
                <td><LinkBadge linked={linked.has(d.id)} /></td>
                <td onClick={(e) => e.stopPropagation()}>
                  <StatusMenu defect={d} disabled={statusAct.busy} onPick={(isActive) => setActive(d, isActive)} />
                </td>
                <td className="whitespace-nowrap text-muted">{fmtDate(d.updatedAt)}</td>
                <td className="sticky right-0 whitespace-nowrap bg-panel text-right" onClick={(e) => e.stopPropagation()}>
                  <RowActions>
                    {d.isActive && <IconButton icon="pencil" label={`${d.code} düzenle`} active={panel?.kind === 'edit' && panel.defect.id === d.id} onClick={() => toggle({ kind: 'edit', defect: d })} />}
                  </RowActions>
                </td>
              </tr>,
              openId === d.id && (
                <tr key={`${d.id}-detay`} id={`detay-${d.id}`} className="bg-raised/40">
                  <td colSpan={8}><DefectDetail lib={lib} d={d} /></td>
                </tr>
              ),
            ])}
          </Table>
        </Card>
      </div>
    </>
  )
}

const DetailPhotos = ({ photos }: { photos: Photo[] }) => {
  const [big, setBig] = useState<Photo | null>(null)
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Fotoğraflar ({photos.length})</div>
      <div className="mt-1 flex flex-wrap gap-3">
        {photos.map((p, n) => (
          <div key={p.url.slice(-48) + n} className="w-32">
            <button type="button" onClick={() => setBig(p)} aria-label={`Fotoğraf ${n + 1} büyüt`} className="block h-24 w-32 overflow-hidden rounded-lg border border-strong">
              <img src={p.url} alt={p.caption || `Hata fotoğrafı ${n + 1}`} className="h-full w-full object-cover" />
            </button>
            {p.kind && <div className="mt-1"><Badge cls={p.kind === 'ok' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'}>{photoKindLabels[p.kind]}</Badge></div>}
            {p.caption && <div className="mt-1 text-xs">{p.caption}</div>}
            {p.takenAt && <div className="text-[11px] text-muted">Çekim: {fmtDate(p.takenAt)}</div>}
          </div>
        ))}
      </div>
      {big && <Lightbox photo={big} onClose={() => setBig(null)} />}
    </div>
  )
}

// Satıra tıklayınca altında açılan bilgi alanı: listede görünmeyen tüm alanlar + bağlı makineler + olay sayısı
const DefectDetail = ({ lib, d }: { lib: DefectLibrary; d: Defect }) => {
  const cards = mergedCards(lib.processCards.filter((c) => c.defectId === d.id))
  const incidents = lib.incidents.filter((i) => i.defectId === d.id)
  const open = incidents.filter((i) => i.status !== 'closed').length
  const tags = d.tags ?? []
  const items: [string, ReactNode][] = [
    ['Açıklama', d.description],
    ['Varsayılan aksiyon', d.defaultAction],
    ['Referans standart', d.referenceStandard],
    ['Şiddet', <RiskField readOnly compact title={`${d.code} — ${d.name}`} value={{ severityScore: d.severityScore != null ? String(d.severityScore) : '', likelihood: d.likelihood != null ? String(d.likelihood) : '', defaultSeverity: d.defaultSeverity }} />],
    ['Hat durdurma eşiği', d.haltThreshold != null ? `${d.haltThreshold} adet / vardiya` : null],
    ['Otomatik NCR', d.autoNcr ? 'Evet — eşik aşılınca' : 'Hayır'],
    ['Etiketler', tags.length ? <span className="flex flex-wrap gap-1">{tags.map((t) => <Badge key={t} cls="bg-slate-500/10 text-muted">#{t}</Badge>)}</span> : null],
    ['Versiyon', `v${d.version ?? 1}`],
    ['Oluşturan / son güncelleme', `${d.createdBy ?? '—'} · ${fmtDate(d.updatedAt)}`],
    ['Olay kayıtları', incidents.length ? `${incidents.length} olay (${open} açık)` : 'Olay yok'],
  ]
  return (
    <div className="space-y-4 py-1 text-sm">
      <div className="grid gap-4 md:grid-cols-3">
        {items.map(([k, v]) => (
          <div key={k} className={k === 'Açıklama' || k === 'Varsayılan aksiyon' ? 'md:col-span-3' : ''}>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{k}</div>
            <div>{v || '—'}</div>
          </div>
        ))}
      </div>
      {defectPhotos(d).length > 0 && <DetailPhotos photos={defectPhotos(d)} />}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Görüldüğü makineler</div>
        {cards.length === 0 ? (
          <div className="text-muted">Hiçbir makineye bağlı değil.</div>
        ) : (
          <ul className="mt-1 space-y-0.5">
            {cards.map((c) => {
              const m = lib.machines.find((x) => x.id === c.machineId)
              const op = lib.operations.find((x) => x.id === c.operationId)
              return (
                <li key={`${c.machineId}|${c.operationId}`}>
                  <b>{m?.name ?? '—'}</b>
                  {op && <span className="text-muted"> · {op.name}</span>}
                  {c.methods.length > 0 && <span className="text-muted"> · {c.methods.join(', ')}</span>}
                  {c.notes.length > 0 && <span className="text-muted"> — {c.notes.join(' / ')}</span>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

// Durum rozetine tıklayınca altında Aktif / Pasif seçenekleri açılır. Tablo yatay kaydırıldığı için
// liste fixed konumlanır (aksi halde tablonun kenarında kırpılır); kaydırınca ya da dışarı tıklayınca kapanır.
const StatusMenu = ({ defect, onPick, disabled }: { defect: Defect; onPick: (isActive: boolean) => void; disabled?: boolean }) => {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)

  const close = (refocus = false) => {
    setPos(null)
    if (refocus) trigger.current?.focus()
  }

  useEffect(() => {
    if (!pos) return
    // Klavye: açılınca odak mevcut durumdaki seçeneğe gelir
    list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus()
    const outside = (e: MouseEvent) => !(e.target as Element).closest('[data-status-menu]') && setPos(null)
    const away = () => setPos(null)
    addEventListener('mousedown', outside)
    addEventListener('scroll', away, true)
    return () => {
      removeEventListener('mousedown', outside)
      removeEventListener('scroll', away, true)
    }
  }, [pos])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      return close(true)
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  return (
    <span data-status-menu onKeyDown={onKey}>
      <button
        ref={trigger}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={!!pos}
        aria-label={`${defect.code} durumu: ${defect.isActive ? 'aktif' : 'pasif'}, değiştirmek için tıklayın`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setPos(pos ? null : { top: r.bottom + 4, left: r.left })
        }}
        className="inline-flex items-center gap-1 rounded-full transition hover:ring-2 hover:ring-accent/40"
      >
        <ActiveBadge active={defect.isActive} />
        <span className={`-ml-0.5 text-muted transition-transform ${pos ? 'rotate-180' : ''}`}><Icon name="chevron" size={12} /></span>
      </button>
      {pos && (
        <ul ref={list} role="listbox" aria-label="Durum" style={{ position: 'fixed', top: pos.top, left: pos.left }} className="z-30 min-w-32 overflow-hidden rounded-lg border border-strong bg-panel py-1 shadow-lg">
          {[true, false].map((v) => (
            <li key={String(v)} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={v === defect.isActive}
                onClick={() => {
                  close(true)
                  onPick(v)
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left hover:bg-raised focus:bg-raised"
              >
                <ActiveBadge active={v} />
                {v === defect.isActive && <span className="text-accent"><Icon name="tick" size={14} /></span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}

// Yeni ve düzenleme formunun ortak alanları (canlı sitedeki "Yeni Hata Kodu" ile aynı)
// setF: useState güncelleyicisi (işlevsel biçim) — fotoğraf hazırlanırken (async) yazılan diğer alanlar eski kopyayla ezilmesin
const DefectFields = ({ lib, f, setF, onPhotoBusy, isNew = false }: { lib: DefectLibrary; f: DefectForm; setF: Dispatch<SetStateAction<DefectForm>>; onPhotoBusy: (busy: boolean) => void; isNew?: boolean }) => {
  const set = (k: keyof DefectForm) => (e: { target: { value: string } }) => setF((cur) => ({ ...cur, [k]: e.target.value }))
  // Grup seçilince varsayılan şiddeti gruptan al
  const pickGroup = (id: string) => setF((cur) => ({ ...cur, groupId: id, defaultSeverity: cur.likelihood ? cur.defaultSeverity : lib.groups.find((g) => g.id === id)?.defaultSeverity ?? cur.defaultSeverity }))
  return (
    <>
      <Field label="Tanım *"><input required autoFocus value={f.name} onChange={set('name')} className={inputCls} /></Field>
      <Field label="Grup *">
        <Select required value={f.groupId} onChange={(e) => pickGroup(e.target.value)} className={inputCls}>
          <option value="">— Seçiniz —</option>
          {sortedGroups(lib.groups).filter((g) => g.isActive || g.id === f.groupId).map((g) => (
            <option key={g.id} value={g.id}>{groupPath(lib.groups, g.id)}{g.isActive ? '' : ' (pasif)'}</option>
          ))}
        </Select>
      </Field>
      <Field label="Açıklama" className="md:col-span-3"><textarea rows={3} value={f.description} onChange={set('description')} className={inputCls} /></Field>
      <Field label="Şiddet">
        <RiskField showSeverity={!isNew} value={f} title={f.name.trim() || 'Yeni hata kodu'} onApply={(v) => setF((cur) => ({ ...cur, ...v, defaultSeverity: riskLevel(riskScore(Number(v.likelihood), Number(v.severityScore))).severity }))} />
      </Field>
      <Field label="Hat durdurma eşiği (vardiya/adet)"><input type="number" min="1" step="1" value={f.haltThreshold} onChange={set('haltThreshold')} placeholder="Örn. 3" className={inputCls} /></Field>
      <Field label="Referans standart"><input value={f.referenceStandard} onChange={set('referenceStandard')} placeholder="IATF 16949 Md. …" className={inputCls} /></Field>
      <Field label="Varsayılan aksiyon" className="md:col-span-3"><textarea rows={3} value={f.defaultAction} onChange={set('defaultAction')} className={inputCls} /></Field>
      <Field label="Etiketler (virgülle ayırın)" className="md:col-span-3"><input value={f.tags} onChange={set('tags')} placeholder="boyut, kaynak, yüzey" className={inputCls} /></Field>
      <PhotoField photos={f.photos} onChange={(update) => setF((cur) => ({ ...cur, photos: update(cur.photos) }))} onBusyChange={onPhotoBusy} />
    </>
  )
}

type MachineCard = { operationId: string; notes: string }

// "Görüldüğü makineler" seçenekleri: aktif makineler, tesise göre gruplu
const machineOptions = (lib: DefectLibrary): MultiOption[] =>
  lib.machines.filter((m) => m.isActive).map((m) => ({ id: m.id, label: m.name, hint: m.code, group: lib.facilities.find((f) => f.id === m.facilityId)?.name }))

const NewDefectForm = ({ lib, onDone }: { lib: DefectLibrary; onDone: () => void }) => {
  const [f, setF] = useState<DefectForm>(emptyDefectForm)
  // Seçilen her makine için bir proses kartı (makine → operasyon + not)
  const [cards, setCards] = useState<Record<string, MachineCard>>({})
  const [method, setMethod] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const act = useAction()

  const patchCard = (id: string, patch: Partial<MachineCard>) => setCards({ ...cards, [id]: { ...cards[id], ...patch } })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (photoBusy) return setError('Fotoğraflar hazırlanıyor, bitmesini bekleyin.')
    if (!f.likelihood) return setError('Şiddet için risk değerlendirmesi yapın.')
    const parsed = parseDefectForm(f, lib.defects)
    if ('error' in parsed) return setError(parsed.error)
    await act.run(async () => {
      const created = await post<Defect>('/defect-library/catalogue', parsed.value)
      // Makine bağlantısı ayrı istek: biri düşerse kod kaybolmaz, "Eşleştirilmemiş" olarak kalır
      const failed: string[] = []
      for (const m of lib.machines.filter((x) => cards[x.id])) {
        try {
          await post(`/defect-library/catalogue/${created.id}/process-cards`, {
            facilityId: m.facilityId, machineId: m.id, operationId: cards[m.id].operationId || null,
            notes: cards[m.id].notes.trim() || null, detectionMethod: method.trim() || null,
          })
        } catch {
          failed.push(m.name)
        }
      }
      await reload()
      if (!failed.length) {
        notify(`${created.code} kaydedildi.`)
        return onDone()
      }
      setSaved(true)
      setError(`${created.code} kaydedildi ama şu makinelere bağlanamadı: ${failed.join(', ')}. Makine Hata Profili'nden ekleyebilirsiniz.`)
    })
  }

  const selected = lib.machines.filter((m) => cards[m.id])

  return (
    <Card title="Yeni Hata Kodu" className="mb-5">
      <form onSubmit={save} className="grid gap-4 p-4 md:grid-cols-3">
        <Field label="Hata kodu">
          <input readOnly disabled value={nextDefectCode(lib.defects)} className={`${inputCls} font-mono`} />
          <span className="mt-1 block text-[11px] normal-case tracking-normal text-muted">Kayıt sırasında otomatik atanır</span>
        </Field>
        <DefectFields lib={lib} f={f} setF={setF} onPhotoBusy={setPhotoBusy} isNew />

        <div className="md:col-span-3">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Görüldüğü makineler (isteğe bağlı)</div>
          <MultiSelect
            aria-label="Görüldüğü makineler"
            placeholder="Makine seçiniz (birden fazla seçilebilir)"
            options={machineOptions(lib)}
            value={Object.keys(cards)}
            onChange={(ids) => setCards(Object.fromEntries(ids.map((id) => [id, cards[id] ?? { operationId: machineOperations(lib, lib.machines.find((x) => x.id === id)!)[0]?.id ?? '', notes: '' }])))}
          />
        </div>
        {selected.map((m) => {
          const ops = machineOperations(lib, m)
          const fac = lib.facilities.find((x) => x.id === m.facilityId)
          return (
            <div key={m.id} className="grid gap-3 rounded-lg border border-line p-3 md:col-span-3 md:grid-cols-3">
              <div className="text-sm font-medium md:col-span-3">{fac?.name} → {m.name}</div>
              <Field label="Not" className="md:col-span-3"><input value={cards[m.id].notes} onChange={(e) => patchCard(m.id, { notes: e.target.value })} placeholder="Opsiyonel açıklama" className={inputCls} /></Field>
            </div>
          )
        })}
        {selected.length > 0 && (
          <Field label="Kontrol yöntemi (seçilen makinelerin hepsine)" className="md:col-span-2">
            <Suggest options={controlMethods} value={method} onChange={setMethod} placeholder="nasıl yakalanır" className={inputCls} />
          </Field>
        )}
        <div className="md:col-span-3"><ErrorNote msg={error || act.error} /></div>
        <div className="md:col-span-3"><Button disabled={act.busy || saved || photoBusy}>{act.busy ? 'Kaydediliyor…' : photoBusy ? 'Fotoğraflar hazırlanıyor…' : 'Kaydet'}</Button></div>
      </form>
    </Card>
  )
}

// Düzenleme: yalnız değişen alanlar kaydedilir, gerekçe zorunlu, versiyon geçmişine önce/sonra düşer
const EditDefectForm = ({ lib, defect, onDone }: { lib: DefectLibrary; defect: Defect; onDone: () => void }) => {
  const [f, setF] = useState<DefectForm>(() => defectToForm(defect))
  const initialMachines = [...new Set(lib.processCards.filter((c) => c.defectId === defect.id && c.machineId).map((c) => c.machineId as string))]
  const [machineIds, setMachineIds] = useState<string[]>(initialMachines)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const act = useAction()

  const show = (k: string, v: unknown): string => {
    if (v == null || v === '') return ''
    if (k === 'groupId') return groupPath(lib.groups, String(v))
    if (k === 'defaultSeverity') return severityMeta[v as Severity]?.label ?? String(v)
    if (k === 'autoNcr') return v ? 'Evet' : 'Hayır'
    if (k === 'attachments') return `${(v as Photo[]).length} fotoğraf`
    return Array.isArray(v) ? v.join(', ') : String(v)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (photoBusy) return setError('Fotoğraflar hazırlanıyor, bitmesini bekleyin.')
    const parsed = parseDefectForm(f, lib.defects.filter((d) => d.id !== defect.id))
    if ('error' in parsed) return setError(parsed.error)
    const { patch, changedFields, photoDiff } = defectChanges(defect, parsed.value, show)
    const fields = Object.keys(changedFields)
    const added = machineIds.filter((id) => !initialMachines.includes(id))
    const removed = initialMachines.filter((id) => !machineIds.includes(id))
    const machinesChanged = added.length + removed.length > 0
    if (!fields.length && !machinesChanged) return setError('Değişiklik yok.')
    if (fields.length && !reason.trim()) return setError('Değişiklik gerekçesi zorunlu.')
    await act.run(async () => {
      // Makine bağlantıları kod versiyonundan bağımsız: eklenene kart açılır, çıkarılanın kartları silinir
      for (const id of removed) {
        for (const c of lib.processCards.filter((x) => x.defectId === defect.id && x.machineId === id)) await api(`/defect-library/catalogue/${defect.id}/process-cards/${c.id}`, { method: 'DELETE' })
      }
      for (const id of added) {
        const m = lib.machines.find((x) => x.id === id)!
        await post(`/defect-library/catalogue/${defect.id}/process-cards`, { facilityId: m.facilityId, machineId: id, operationId: machineOperations(lib, m)[0]?.id ?? null, notes: null, detectionMethod: null })
      }
      if (!fields.length) {
        await reload()
        return onDone()
      }
      // Fotoğrafta yalnız adet değil, neyin eklenip çıkarıldığı da yazılır (aynı adette değişiklik anlaşılsın)
      const text = (k: string) => (k === 'attachments' ? photoChangeText(defectPhotos(defect), parsed.value.attachments ?? []) : `${changedFields[k].before} → ${changedFields[k].after}`)
      const summary = fields.map((k) => `${fieldLabel[k] ?? k}: ${text(k)}`).join('; ')
      await post(`/defect-library/catalogue/${defect.id}`, { patch, changedFields, changeSummary: summary, reason: reason.trim(), photoDiff }, 'PUT')
      await reload()
      onDone()
    }, fields.length ? `${defect.code} güncellendi (yeni versiyon).` : `${defect.code} makineleri güncellendi.`)
  }

  return (
    <Card title={`${defect.code} düzenle — v${defect.version ?? 1}`} className="mb-5">
      <form onSubmit={save} className="grid gap-4 p-4 md:grid-cols-3">
        <Field label="Hata kodu"><input readOnly disabled value={defect.code} className={`${inputCls} font-mono`} /></Field>
        <DefectFields lib={lib} f={f} setF={setF} onPhotoBusy={setPhotoBusy} />
        <div className="md:col-span-3">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Görüldüğü makineler</div>
          <MultiSelect aria-label="Görüldüğü makineler" placeholder="Makine seçiniz (birden fazla seçilebilir)" options={machineOptions(lib)} value={machineIds} onChange={setMachineIds} />
        </div>
        <Field label="Değişiklik gerekçesi *" className="md:col-span-3">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="ör. Müşteri şikayeti ŞKY-2026-0118 sonrası şiddet yükseltildi" className={inputCls} />
        </Field>
        <div className="md:col-span-3"><ErrorNote msg={error || act.error} /></div>
        <div className="flex gap-2 md:col-span-3">
          <Button disabled={act.busy || photoBusy}>{act.busy ? 'Kaydediliyor…' : photoBusy ? 'Fotoğraflar hazırlanıyor…' : 'Kaydet (yeni versiyon)'}</Button>
          <Button type="button" variant="ghost" onClick={onDone}>Vazgeç</Button>
        </div>
      </form>
    </Card>
  )
}


const NewGroupForm = ({ lib, onDone }: { lib: DefectLibrary; onDone: () => void }) => {
  const [g, setG] = useState({ name: '', code: 'GRP-', defaultSeverity: 'major' as Severity, description: '' })
  const [error, setError] = useState('')
  const act = useAction()
  const set = (k: keyof typeof g) => (e: { target: { value: string } }) => setG((cur) => ({ ...cur, [k]: e.target.value }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const body = { ...g, name: g.name.trim(), code: g.code.trim().toUpperCase(), description: g.description.trim() }
    const err = groupFormError(body, lib.groups)
    if (err) return setError(err)
    await act.run(async () => {
      await post('/defect-library/groups', body)
      await reload()
      onDone()
    }, 'Grup kaydedildi.')
  }

  return (
    <Card title="Yeni Hata Grubu" className="mb-5">
      <form onSubmit={save} className="grid gap-4 p-4 md:grid-cols-3">
        <Field label="Grup adı *"><input required autoFocus value={g.name} onChange={set('name')} placeholder="ör. Isıl İşlem Hataları" className={inputCls} /></Field>
        <Field label="Kod *"><input required value={g.code} onChange={(e) => setG({ ...g, code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono`} /></Field>
        <Field label="Varsayılan şiddet">
          <Select value={g.defaultSeverity} onChange={set('defaultSeverity')} className={inputCls}>
            <option value="critical">Kritik</option>
            <option value="major">Majör</option>
            <option value="minor">Minör</option>
          </Select>
        </Field>
        <Field label="Açıklama"><input value={g.description} onChange={set('description')} className={inputCls} /></Field>
        <div className="md:col-span-3"><ErrorNote msg={error || act.error} /></div>
        <div className="md:col-span-3"><Button disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : 'Grubu kaydet'}</Button></div>
      </form>
    </Card>
  )
}

// Grup yönetimi: ağaç görünümü, düzenleme (kod değişmez), sıralama, pasife alma. Kuralları management.ts denetler; sunucu da aynılarını uygular.
const GroupManager = ({ lib }: { lib: DefectLibrary }) => {
  const [editId, setEditId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string[]>([])
  const act = useAction()
  const countOf = (id: string) => {
    const all = lib.defects.filter((d) => d.groupId === id)
    const act = all.filter((d) => d.isActive).length
    return `${act} aktif hata kodu${all.length > act ? ` · ${all.length - act} pasif` : ''}`
  }

  const [confirmGroup, setConfirmGroup] = useState<string | null>(null)
  // Pasife alma: önce engeller, sonra satırda iki adımlı onay; aktifleştirme doğrudan
  const toggleActive = (g: DefectGroup) => {
    const blockers = g.isActive ? groupDeactivateBlockers(lib, g.id) : []
    setMsg(blockers.map((b) => `${g.name}: ${b}`))
    if (blockers.length) return
    if (g.isActive && confirmGroup !== g.id) return setConfirmGroup(g.id)
    setConfirmGroup(null)
    return act.run(async () => { await post(`/defect-library/groups/${g.id}`, { isActive: !g.isActive }, 'PUT'); await reload() }, `${g.name} ${g.isActive ? 'pasife alındı' : 'aktifleştirildi'}.`)
  }

  return (
    <Card title="Hata Grupları" className="mb-5">
      <div className="space-y-2 p-4">
        <ErrorNote msg={act.error} />
        {msg.length > 0 && <div role="alert" className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">{msg.map((m) => <div key={m}>{m}</div>)}</div>}
        <ul className="divide-y divide-line rounded-lg border border-line">
          {sortedGroups(lib.groups).map((g) => {
            return (
              <li key={g.id}>
                {editId === g.id ? (
                  <GroupEditForm lib={lib} g={g} onDone={() => setEditId(null)} />
                ) : (
                  <div className="flex cursor-pointer flex-wrap items-center gap-3 px-3 py-2 text-sm hover:bg-raised/50" onClick={() => setOpenId(openId === g.id ? null : g.id)}>
                    <button
                      type="button"
                      aria-expanded={openId === g.id}
                      aria-controls={`grup-${g.id}`}
                      aria-label={`${g.name} hata kodlarını ${openId === g.id ? 'gizle' : 'göster'}`}
                      onClick={(e) => { e.stopPropagation(); setOpenId(openId === g.id ? null : g.id) }}
                      className={`text-muted transition-transform ${openId === g.id ? 'rotate-180' : ''}`}
                    >
                      <Icon name="chevron" size={14} />
                    </button>
                    <span className="font-mono text-xs text-muted">{g.code}</span>
                    <span className={`font-medium ${g.isActive ? '' : 'text-muted line-through'}`}>{g.name}</span>
                    <SeverityBadge s={g.defaultSeverity} />
                    <ActiveBadge active={g.isActive} />
                    <span className="text-xs text-muted">{countOf(g.id)}</span>
                    <span className="ml-auto" onClick={(e) => e.stopPropagation()}>
                      {confirmGroup === g.id ? (
                        <InlineConfirm question={`${g.name} pasife alınsın mı?`} busy={act.busy} onYes={() => toggleActive(g)} onNo={() => setConfirmGroup(null)} />
                      ) : (
                      <RowActions>
                        <IconButton icon="pencil" label={`${g.name} düzenle`} onClick={() => { setMsg([]); setEditId(g.id) }} />
                        <IconButton icon="power" label={`${g.name} ${g.isActive ? 'pasife al' : 'aktifleştir'}`} tone={g.isActive ? 'danger' : 'success'} disabled={act.busy} onClick={() => toggleActive(g)} />
                      </RowActions>
                      )}
                    </span>
                  </div>
                )}
                {openId === g.id && editId !== g.id && (
                  <div id={`grup-${g.id}`} className="border-t border-line bg-raised/40 px-4 py-3">
                    {lib.defects.filter((d) => d.groupId === g.id).length === 0 ? (
                      <div className="text-sm text-muted">Bu grupta hata kodu yok.</div>
                    ) : (
                      <ul className="space-y-1.5">
                        {lib.defects.filter((d) => d.groupId === g.id).sort(byNewest).map((d) => (
                          <li key={d.id} className="flex flex-wrap items-center gap-3 text-sm">
                            <span className="font-mono text-xs text-accent">{d.code}</span>
                            <span className={d.isActive ? '' : 'text-muted line-through'}>{d.name}</span>
                            <SeverityBadge s={d.defaultSeverity} />
                            <ActiveBadge active={d.isActive} />
                            <MoveDefect lib={lib} d={d} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </Card>
  )
}

const GroupEditForm = ({ lib, g, onDone }: { lib: DefectLibrary; g: DefectGroup; onDone: () => void }) => {
  const [e, setE] = useState({ name: g.name, defaultSeverity: g.defaultSeverity, description: g.description ?? '' })
  const [error, setError] = useState('')
  const act = useAction()
  const set = (k: keyof typeof e) => (ev: { target: { value: string } }) => setE((cur) => ({ ...cur, [k]: ev.target.value }))

  const save = (ev: React.FormEvent) => {
    ev.preventDefault()
    setError('')
    const bad = groupEditError({ name: e.name }, g, lib.groups)
    if (bad) return setError(bad)
    return act.run(async () => {
      await post(`/defect-library/groups/${g.id}`, { name: e.name.trim(), defaultSeverity: e.defaultSeverity, description: e.description.trim() }, 'PUT')
      await reload()
      onDone()
    }, 'Grup güncellendi.')
  }

  return (
    <form onSubmit={save} className="grid gap-3 bg-raised/40 p-3 md:grid-cols-3">
      <Field label="Grup adı *"><input required autoFocus value={e.name} onChange={set('name')} className={inputCls} /></Field>
      <Field label="Varsayılan şiddet">
        <Select value={e.defaultSeverity} onChange={set('defaultSeverity')} className={inputCls}>
          <option value="critical">Kritik</option>
          <option value="major">Majör</option>
          <option value="minor">Minör</option>
        </Select>
      </Field>
      <Field label="Açıklama"><input value={e.description} onChange={set('description')} className={inputCls} /></Field>
      <div className="md:col-span-3"><ErrorNote msg={error || act.error} /></div>
      <div className="flex gap-2 md:col-span-3">
        <Button disabled={act.busy}>{act.busy ? 'Kaydediliyor…' : 'Kaydet'}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>Vazgeç</Button>
        <span className="self-center text-xs text-muted">Kod ({g.code}) değiştirilemez.</span>
      </div>
    </form>
  )
}

// Hata kodunu başka (aktif) gruba taşır: kalem formuyla aynı kural, gerekçe zorunlu (hazır metinle gelir) ve versiyon geçmişine yazılır
const MoveDefect = ({ lib, d }: { lib: DefectLibrary; d: Defect }) => {
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState('')
  const [reason, setReason] = useState('Gruplar arası taşıma')
  const [error, setError] = useState('')
  const act = useAction()
  const targets = sortedGroups(lib.groups).filter((g) => g.isActive && g.id !== d.groupId)
  if (!d.isActive || targets.length === 0) return null
  if (!open) return <span className="ml-auto"><Button type="button" variant="ghost" className="!px-3 !py-1 text-xs" onClick={() => setOpen(true)} aria-label={`${d.code} başka gruba taşı`}>Taşı</Button></span>

  const go = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const target = targets.find((g) => g.id === to)
    if (!target) return setError('Hedef grubu seçin.')
    if (!reason.trim()) return setError('Taşıma gerekçesi zorunlu.')
    const from = lib.groups.find((g) => g.id === d.groupId)?.name ?? '—'
    return act.run(async () => {
      await post(`/defect-library/catalogue/${d.id}`, { patch: { groupId: to }, changedFields: { groupId: { before: from, after: target.name } }, changeSummary: `Grup: ${from} → ${target.name}`, reason: reason.trim() }, 'PUT')
      await reload()
    }, `${d.code} "${target.name}" grubuna taşındı.`)
  }

  return (
    <form onSubmit={go} className="flex basis-full flex-wrap items-end gap-2 rounded-lg border border-line bg-panel p-2">
      <Field label="Hedef grup" className="w-56">
        <Select value={to} onChange={(e) => setTo(e.target.value)} className={inputCls}>
          <option value="">— Seçiniz —</option>
          {targets.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
      </Field>
      <Field label="Gerekçe *" className="min-w-48 flex-1"><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
      <Button disabled={act.busy}>{act.busy ? 'Taşınıyor…' : 'Taşı'}</Button>
      <Button type="button" variant="ghost" onClick={() => { setOpen(false); setError('') }}>Vazgeç</Button>
      <div className="w-full"><ErrorNote msg={error || act.error} /></div>
    </form>
  )
}
