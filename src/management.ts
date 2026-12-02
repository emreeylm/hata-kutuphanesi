// Yönetim kuralları (saf fonksiyonlar, test edilir): vardiya eşiği, olay düzeltme, grup yönetimi,
// tesis/makine/operasyon pasife alma engelleri, makine proses kartı satırları.
import {
  dispositionTotal, incidentQuantityError, isRealDate, machineOperations, pickOperation, sources, stages, todayTR,
  type Defect, type DefectGroup, type DefectLibrary, type Incident, type Machine, type Operation, type Source, type Stage,
} from './machineDefects.ts'

const r6 = (n: number) => Math.round(n * 1e6) / 1e6

/* ───────────── Hat durdurma eşiği: VARDİYA TOPLAMI ───────────── */

type ShiftKey = { machineId: string; defectId: string; shiftDate: string; shift?: number | string }
const sameShift = (a: ShiftKey, b: ShiftKey) =>
  a.machineId === b.machineId && a.defectId === b.defectId && a.shiftDate.slice(0, 10) === b.shiftDate.slice(0, 10) && String(a.shift ?? '') === String(b.shift ?? '')

// Aynı makine + hata + gün + vardiyadaki, "adet" birimli olayların toplamı (excludeId: düzenlenen kaydın kendisi sayılmasın)
export const shiftTotal = (incidents: Incident[], key: ShiftKey, excludeId?: string) =>
  r6(incidents.filter((i) => i.id !== excludeId && (i.measurementUnit ?? 'adet') === 'adet' && sameShift(i, key)).reduce((n, i) => n + i.defectQuantity, 0))

export const shiftHalt = (
  defect: Pick<Defect, 'haltThreshold'> | undefined,
  incidents: Incident[],
  cand: ShiftKey & { defectQuantity: number; measurementUnit?: string; id?: string },
) => {
  const threshold = defect?.haltThreshold ?? null
  if (threshold == null || (cand.measurementUnit ?? 'adet') !== 'adet') return { exceeds: false, threshold, existing: 0, total: cand.defectQuantity }
  const existing = shiftTotal(incidents, cand, cand.id)
  const total = r6(existing + cand.defectQuantity)
  return { exceeds: total >= threshold, threshold, existing, total }
}

/* ───────────── Olay temel bilgilerini düzeltme ───────────── */

// Vardiya üst sınırı: tesisin tanımlı vardiya sayısı (yoksa 3); kayıtlı olayın mevcut vardiyası düşürülmez
export const maxShiftOf = (lib: DefectLibrary, machineId: string, cur?: Pick<Incident, 'shift'>) => {
  const m = lib.machines.find((x) => x.id === machineId)
  const n = lib.facilities.find((f) => f.id === m?.facilityId)?.shiftCount
  return Math.max(Number.isInteger(n) && n! >= 1 ? n! : 3, Number(cur?.shift) || 0)
}

export type IncidentForm = {
  machineId: string; operationId: string; defectId: string; shiftDate: string; shift: string
  defectQuantity: string; totalProduced: string; measurementUnit: string
  operatorName: string; description: string; immediateAction: string
  heatNo: string; lotNo: string; certificateNo: string; originStage: string; detectedStage: string
}

export const emptyIncidentForm = (today = todayTR()): IncidentForm => ({
  machineId: '', operationId: '', defectId: '', shiftDate: today, shift: '1', defectQuantity: '', totalProduced: '', measurementUnit: 'adet',
  operatorName: '', description: '', immediateAction: '', heatNo: '', lotNo: '', certificateNo: '', originStage: '', detectedStage: '',
})

export const incidentToForm = (i: Incident): IncidentForm => ({
  machineId: i.machineId, operationId: i.operationId ?? '', defectId: i.defectId, shiftDate: i.shiftDate.slice(0, 10), shift: String(i.shift ?? 1),
  defectQuantity: String(i.defectQuantity), totalProduced: i.totalProduced != null ? String(i.totalProduced) : '', measurementUnit: i.measurementUnit ?? 'adet',
  operatorName: i.operatorName ?? '', description: i.description ?? '', immediateAction: i.immediateAction ?? '',
  heatNo: i.heatNo ?? '', lotNo: i.lotNo ?? '', certificateNo: i.certificateNo ?? '', originStage: i.originStage ?? '', detectedStage: i.detectedStage ?? '',
})

export type IncidentValues = {
  machineId: string; facilityId: string; operationId: string | null; defectId: string; shiftDate: string; shift: number
  defectQuantity: number; totalProduced: number | null; measurementUnit: string
  operatorName: string; description: string; immediateAction: string
  heatNo: string; lotNo: string; certificateNo: string; originStage: Source | null; detectedStage: Stage | null
}

const units = ['adet', 'ton', 'kg', 'metre']
const num = (v: string) => Number(v.replace(',', '.'))
const sourceOrNull = (v: string): Source | null => (sources as readonly string[]).includes(v) ? (v as Source) : null
const stageOrNull = (v: string): Stage | null => (stages as readonly string[]).includes(v) ? (v as Stage) : null

// Yeni kayıt ve düzeltme AYNI doğrulamayı kullanır. current verilirse (düzeltme) ürün kararı toplamı ve birim tutarlılığı da denetlenir.
export const parseIncidentForm = (f: IncidentForm, lib: DefectLibrary, opt: { today?: string; current?: Incident } = {}): { error: string } | { value: IncidentValues } => {
  const today = opt.today ?? todayTR()
  const cur = opt.current
  const machine = lib.machines.find((m) => m.id === f.machineId)
  if (!machine) return { error: 'Makine seçin.' }
  if (!machine.isActive && machine.id !== cur?.machineId) return { error: 'Pasif makineye olay girilemez.' }
  const defect = lib.defects.find((d) => d.id === f.defectId)
  if (!defect) return { error: 'Hata seçin.' }
  if (!defect.isActive && defect.id !== cur?.defectId) return { error: 'Pasif hata koduyla olay girilemez.' }
  if (!isRealDate(f.shiftDate)) return { error: 'Tarih geçersiz.' }
  if (f.shiftDate > today) return { error: 'Tarih gelecekte olamaz.' }
  const shift = Number(f.shift)
  const maxShift = maxShiftOf(lib, machine.id, cur)
  if (!Number.isInteger(shift) || shift < 1 || shift > maxShift) return { error: `Vardiya 1 ile ${maxShift} arasında olmalı.` }
  if (!units.includes(f.measurementUnit)) return { error: 'Birim geçersiz.' }
  const q = incidentQuantityError(f.defectQuantity, f.totalProduced)
  if (q) return { error: q }
  const defectQuantity = num(f.defectQuantity)
  // Adet birimi tam sayıdır (mevcut kaydın değişmeyen değeri hariç); ondalık için ton/kg/metre seçilir
  if (f.measurementUnit === 'adet') {
    if (!Number.isInteger(defectQuantity) && defectQuantity !== cur?.defectQuantity) return { error: 'Adet birimi tam sayı olmalı (ondalık için ton, kg ya da metre seçin).' }
    if (f.totalProduced.trim() && !Number.isInteger(num(f.totalProduced)) && num(f.totalProduced) !== cur?.totalProduced) return { error: 'Üretilen miktar adet biriminde tam sayı olmalı.' }
  }
  if (defectQuantity > 1e9 || num(f.totalProduced || '0') > 1e9) return { error: 'Miktar çok büyük (en fazla 1.000.000.000).' }
  if (cur) {
    const decided = dispositionTotal(cur)
    if (decided > 0 && defectQuantity < decided) return { error: `Ürün kararı toplamı ${decided}: hatalı miktar bunun altına düşürülemez (önce ürün kararlarını düzeltin).` }
    if (decided > 0 && f.measurementUnit !== (cur.measurementUnit ?? 'adet')) return { error: 'Ürün kararı girilmiş olayın birimi değiştirilemez.' }
  }
  // Operasyon yalnız makinenin gerçek operasyonlarından; makinede operasyon varsa seçilmesi şart
  const ops = machineOperations(lib, machine)
  const linked = lib.processCards.filter((c) => c.machineId === machine.id && c.defectId === defect.id && c.operationId).map((c) => c.operationId as string)
  // Kullanıcının dokunmadığı mevcut operasyon (pasifleşmiş olsa da) düzeltmede silinmez
  const unchangedOp = !!cur && !!f.operationId && f.operationId === (cur.operationId ?? '') && f.machineId === cur.machineId
  const operationId = unchangedOp ? f.operationId : ops.length > 0 ? pickOperation(ops, linked, f.operationId) : ''
  if (ops.length > 0 && !operationId) return { error: 'Operasyon seçin.' }
  return {
    value: {
      machineId: machine.id, facilityId: machine.facilityId, operationId: operationId || null, defectId: defect.id, shiftDate: f.shiftDate, shift,
      defectQuantity, totalProduced: f.totalProduced.trim() ? num(f.totalProduced) : null, measurementUnit: f.measurementUnit,
      operatorName: f.operatorName.trim(), description: f.description.trim(), immediateAction: f.immediateAction.trim(),
      heatNo: f.heatNo.trim(), lotNo: f.lotNo.trim(), certificateNo: f.certificateNo.trim(),
      originStage: sourceOrNull(f.originStage), detectedStage: stageOrNull(f.detectedStage),
    },
  }
}

export const incidentFieldLabel: Record<string, string> = {
  machineId: 'Makine', operationId: 'Operasyon', defectId: 'Hata', shiftDate: 'Tarih', shift: 'Vardiya', defectQuantity: 'Hatalı miktar',
  totalProduced: 'Üretilen miktar', measurementUnit: 'Birim', operatorName: 'Operatör', description: 'Açıklama', immediateAction: 'Anlık aksiyon',
  heatNo: 'Döküm (heat) no', lotNo: 'Parti no', certificateNo: 'Sertifika no', originStage: 'Hata kaynağı', detectedStage: 'Yakalandığı aşama',
}
const editable = Object.keys(incidentFieldLabel) as (keyof typeof incidentFieldLabel)[]

// Boş metin / null / undefined aynı sayılır (yoksa hiç doldurulmamış eski kayıt her düzeltmede "değişti" görünür)
const norm = (v: unknown) => (v == null ? '' : String(v))

export const incidentChanges = (before: Incident, after: IncidentValues, show: (field: string, value: unknown) => string) => {
  const patch: Record<string, unknown> = {}
  const changes: Record<string, { before: string; after: string }> = {}
  const b = before as unknown as Record<string, unknown>
  const a = after as unknown as Record<string, unknown>
  for (const k of editable) {
    if (norm(b[k]) === norm(a[k])) continue
    patch[k] = a[k]
    const text = (v: unknown) => (v == null || v === '' ? '—' : show(k, v) || '—') // boş değer "—" görünür
    changes[k] = { before: text(b[k]), after: text(a[k]) }
  }
  // facilityId makineyle birlikte değişir
  if ('machineId' in patch) patch.facilityId = after.facilityId
  return { patch, changes }
}

/* ───────────── Hata grubu yönetimi ───────────── */

const bySort = (a: DefectGroup, b: DefectGroup) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'tr')

// Gruplar tek seviye: sıra numarasına göre düz liste
export const sortedGroups = (groups: DefectGroup[]) => [...groups].sort(bySort)

export const groupEditError = (edit: { name: string }, self: DefectGroup, groups: DefectGroup[]) => {
  const name = edit.name.trim()
  if (!name) return 'Grup adı zorunlu.'
  if (groups.some((g) => g.id !== self.id && g.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) return 'Bu adla başka bir grup var.'
  return ''
}

// Pasife almayı engelleyen: grupta aktif hata kodu
export const groupDeactivateBlockers = (lib: DefectLibrary, id: string) => {
  const n = lib.defects.filter((d) => d.isActive && d.groupId === id).length
  return n ? [`Bu grupta ${n} aktif hata kodu var (önce başka gruba taşıyın ya da pasife alın).`] : []
}

// Hata kodu pasife alma: açık olayı varsa engel (makine ve operasyondaki kuralla aynı)
export const defectDeactivateBlockers = (lib: DefectLibrary, id: string) => {
  const n = lib.incidents.filter((i) => i.defectId === id && i.status !== 'closed').length
  return n ? [`Bu hata kodunun ${n} açık olayı var (önce olayları kapatın).`] : []
}

// Hata kodu aktifleştirme: grubu pasifse engel (pasif grupta aktif kod kalmasın)
export const defectActivateBlockers = (lib: DefectLibrary, id: string) => {
  const d = lib.defects.find((x) => x.id === id)
  const g = d && lib.groups.find((x) => x.id === d.groupId)
  return g && !g.isActive ? [`Önce "${g.name}" grubunu aktifleştirin.`] : []
}

/* ───────────── Tesis / makine / operasyon pasife alma ───────────── */

const openIncidents = (lib: DefectLibrary, pick: (i: Incident) => boolean) => lib.incidents.filter((i) => i.status !== 'closed' && pick(i)).length

export const facilityDeactivateBlockers = (lib: DefectLibrary, id: string) => {
  const n = lib.machines.filter((m) => m.facilityId === id && m.isActive).length
  return n ? [`Tesiste ${n} aktif makine var (önce makineleri pasife alın).`] : []
}
export const machineDeactivateBlockers = (lib: DefectLibrary, id: string) => {
  const n = openIncidents(lib, (i) => i.machineId === id)
  return n ? [`Makinede ${n} açık olay var (önce olayları kapatın).`] : []
}
export const operationDeactivateBlockers = (lib: DefectLibrary, id: string) => {
  const n = openIncidents(lib, (i) => i.operationId === id)
  return n ? [`Operasyonda ${n} açık olay var (önce olayları kapatın).`] : []
}
export const machineActivateBlockers = (lib: DefectLibrary, m: Machine) =>
  lib.facilities.find((f) => f.id === m.facilityId)?.isActive === false ? ['Önce makinenin tesisini aktifleştirin.'] : []

// Kartı ya da olayı olan makinenin tesisi değiştirilemez (kayıtlardaki tesis bilgisi tutarsız kalır)
export const machineFacilityChangeError = (lib: DefectLibrary, machine: Machine, newFacilityId: string) =>
  newFacilityId !== machine.facilityId && (lib.processCards.some((c) => c.machineId === machine.id) || lib.incidents.some((i) => i.machineId === machine.id))
    ? 'Hata kartı ya da olayı olan makinenin tesisi değiştirilemez.'
    : ''

/* ───────────── Makine proses kartları (operasyon bazında) ───────────── */

export type CardRow = {
  key: string
  defect: Defect
  operationId: string | null
  operation?: Operation
  cardIds: string[]
  notes: string[]
  methods: string[]
  incidentCount: number
  openIncidentCount: number
  lastSeen: string | null
  stale: boolean // operasyon artık bu makineye ait değil (bozuk ilişki)
}

const sevRank = { critical: 0, major: 1, minor: 2 } as const

// Aynı hata + aynı operasyondaki (çift) kartlar tek satır; farklı operasyonlar ayrı satır
export const buildCardRows = (lib: DefectLibrary, machineId: string): CardRow[] => {
  const machine = lib.machines.find((m) => m.id === machineId)
  const valid = new Set((machine ? machineOperations(lib, machine) : []).map((o) => o.id))
  const rows = new Map<string, CardRow>()
  for (const c of lib.processCards.filter((x) => x.machineId === machineId)) {
    const defect = lib.defects.find((d) => d.id === c.defectId)
    if (!defect) continue
    const key = `${c.defectId}|${c.operationId ?? ''}`
    let r = rows.get(key)
    if (!r) {
      const inc = lib.incidents.filter((i) => i.machineId === machineId && i.defectId === c.defectId && (i.operationId ?? null) === (c.operationId ?? null))
      r = {
        key, defect, operationId: c.operationId ?? null, operation: lib.operations.find((o) => o.id === c.operationId), cardIds: [], notes: [], methods: [],
        incidentCount: inc.length, openIncidentCount: inc.filter((i) => i.status !== 'closed').length,
        lastSeen: inc.reduce<string | null>((m, i) => (!m || i.shiftDate > m ? i.shiftDate : m), null),
        stale: !!c.operationId && !valid.has(c.operationId),
      }
      rows.set(key, r)
    }
    r.cardIds.push(c.id)
    if (c.notes && !r.notes.includes(c.notes)) r.notes.push(c.notes)
    if (c.detectionMethod && !r.methods.includes(c.detectionMethod)) r.methods.push(c.detectionMethod)
  }
  return [...rows.values()].sort((a, b) => sevRank[a.defect.defaultSeverity] - sevRank[b.defect.defaultSeverity] || a.defect.code.localeCompare(b.defect.code, undefined, { numeric: true }) || (a.operation?.name ?? '').localeCompare(b.operation?.name ?? '', 'tr'))
}

// Kartın operasyonunu değiştirirken: makineye ait olmalı, aynı hata+makine+operasyon başka kartta olmamalı
export const cardEditError = (lib: DefectLibrary, machine: Machine, row: Pick<CardRow, 'defect' | 'operationId' | 'cardIds'>, newOperationId: string | null) => {
  const ops = machineOperations(lib, machine)
  if (ops.length > 0 && !newOperationId) return 'Operasyon seçin.'
  // Değiştirilmeyen operasyon (pasifleşmiş olsa da) yeniden doğrulanmaz: yalnız not/kontrol yöntemi düzeltilebilsin
  if (newOperationId && newOperationId !== row.operationId && !ops.some((o) => o.id === newOperationId)) return 'Seçilen operasyon bu makineye ait değil.'
  if (newOperationId !== row.operationId && lib.processCards.some((c) => c.defectId === row.defect.id && c.machineId === machine.id && (c.operationId ?? null) === newOperationId && !row.cardIds.includes(c.id))) {
    return 'Bu hata bu makine/operasyon için zaten tanımlı.'
  }
  return ''
}
