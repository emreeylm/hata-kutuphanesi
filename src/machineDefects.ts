// Makine bazlı hata profili — GET /api/defect-library yanıtından hesaplanır.
// Makine ↔ hata ilişkisi zaten processCards tablosunda tutuluyor (defectId + machineId + operationId),
// burada sadece makine gözünden gruplanıyor. Ek tablo gerekmez.

export type Severity = 'critical' | 'major' | 'minor'

export type PhotoKind = 'ok' | 'nok'
export const photoKindLabels: Record<PhotoKind, string> = { ok: 'Uygun örnek', nok: 'Uygunsuz örnek' }
export type Photo = { url: string; caption?: string; takenAt?: string; kind?: PhotoKind }

// Kayıttaki fotoğraflar: yeni biçim yoksa eski attachmentUrls açıklamasız fotoğraf sayılır
export const defectPhotos = (d: Pick<Defect, 'attachments' | 'attachmentUrls'>): Photo[] => d.attachments ?? (d.attachmentUrls ?? []).map((url) => ({ url }))

export type Defect = {
  id: string
  code: string
  name: string
  groupId: string
  description?: string
  defaultSeverity: Severity
  severityScore?: number | null // 5x5 risk: şiddet 1-5
  likelihood?: number | null // 5x5 risk: olasılık 1-5
  autoNcr?: boolean
  haltThreshold?: number | null
  referenceStandard?: string
  defaultAction?: string
  tags?: string[]
  // Fotoğraflar (en fazla MAX_PHOTOS): her biri açıklama, çekim tarihi ve uygun/uygunsuz örnek bilgisi taşır.
  // url bu projede küçültülmüş data URL; gerçek backend'de yükleme sonrası adres. attachmentUrls: yalnız eski kayıtlar için okunur.
  attachments?: Photo[]
  attachmentUrls?: string[]
  version?: number
  isActive: boolean
  createdBy?: string
  updatedAt?: string
}

export type Machine = {
  id: string
  code: string
  name: string
  facilityId: string
  machineType?: string
  manufacturer?: string
  capacityPerShift?: number | null
  capacityUnit?: string | null
  operationIds?: string[]
  isActive: boolean
}

export type Operation = {
  id: string
  code: string
  name: string
  category?: string
  standardDurationMin?: number | null
  isCriticalControl?: boolean
  qualityParams?: string
  machineIds?: string[]
  isActive?: boolean
}

export type ProcessCard = {
  id: string
  defectId: string
  facilityId: string
  machineId: string | null
  operationId: string | null
  notes: string | null
  // Hata bu makinede nasıl yakalanır (ölçüm, MPI, ultrasonik, sertlik...)
  detectionMethod?: string | null
}

// Sıra önemli: hata ne kadar geç yakalandıysa o kadar pahalı
// Seçilebilir "Yakalandığı aşama" değerleri (sırayla); legacyStages yalnız eski kayıtların etiketi için tutulur
export const stages = ['giris_kontrol', 'proses_oncesi', 'proses_asamasinda', 'proses_sonrasi', 'sevk_asamasinda', 'final_kontrol'] as const
export const legacyStages = ['supplier', 'process', 'final', 'customer'] as const
export type Stage = (typeof stages)[number] | (typeof legacyStages)[number]
export const stageLabels: Record<Stage, string> = {
  giris_kontrol: 'Giriş Kontrol Aşaması',
  proses_oncesi: 'Proses Öncesi',
  proses_asamasinda: 'Proses Aşamasında',
  proses_sonrasi: 'Proses Sonrası',
  sevk_asamasinda: 'Sevk Aşamasında',
  final_kontrol: 'Final Kontrol',
  supplier: 'Tedarikçi / hammadde',
  process: 'Kendi işlemimiz',
  final: 'Final kontrol',
  customer: 'Müşteri',
}

// Hata kaynağı: hatanın hangi işlemde oluştuğu (olay formundaki "Hata kaynağı"; alan adı eski kayıtlarla uyumlu için originStage)
export const coldDrawSteps = ['kumlama', 'cekme', 'makas', 'dogrultma', 'pah_kirma', 'catlak_kontrol'] as const
// 'soguk_cekme' = soğuk çekme seçildi ama alt işlem seçilmedi; tedarikçi ve sevkiyatın alt seçeneği yok
export const peelingSteps = ['ks_soyma', 'ks_dogrultma', 'ks_testere', 'ks_pah_kirma'] as const
// 'kabuk_soyma' da aynı şekilde: alt işlem seçilmeden kalan eski/genel değer
export const chromeSteps = ['kr_taslama', 'kr_kaplama', 'kr_bossi', 'kr_pasivasyon', 'kr_demanyetizasyon', 'kr_extruder', 'kr_karton_tup'] as const
export const sources = ['soguk_cekme', ...coldDrawSteps, 'kabuk_soyma', ...peelingSteps, 'krom_kaplama', ...chromeSteps, 'testere', 'induksiyon', 'tedarikci', 'sevkiyat'] as const
export type Source = (typeof sources)[number]
export const sourceLabels: Record<Source, string> = {
  soguk_cekme: 'Soğuk Çekme Hattı', kumlama: 'Soğuk Çekme Hattı › Kumlama', cekme: 'Soğuk Çekme Hattı › Çekme', makas: 'Soğuk Çekme Hattı › Makas',
  dogrultma: 'Soğuk Çekme Hattı › Doğrultma', pah_kirma: 'Soğuk Çekme Hattı › Pah Kırma', catlak_kontrol: 'Soğuk Çekme Hattı › Yüzey Çatlak Kontrol',
  kabuk_soyma: 'Kabuk Soyma Hattı', ks_soyma: 'Kabuk Soyma Hattı › Soyma Ünitesi', ks_dogrultma: 'Kabuk Soyma Hattı › Doğrultma Ünitesi',
  ks_testere: 'Kabuk Soyma Hattı › Testere', ks_pah_kirma: 'Kabuk Soyma Hattı › Pah Kırma',
  krom_kaplama: 'Krom Kaplama Hattı', kr_taslama: 'Krom Kaplama Hattı › Taşlama Hattı', kr_kaplama: 'Krom Kaplama Hattı › Kaplama Hattı',
  kr_bossi: 'Krom Kaplama Hattı › Bossi Taşlama Makinası', kr_pasivasyon: 'Krom Kaplama Hattı › Pasivasyon Makinası',
  kr_demanyetizasyon: 'Krom Kaplama Hattı › Demanyetizasyon Makinası', kr_extruder: 'Krom Kaplama Hattı › Extruder Paketleme Makinası',
  kr_karton_tup: 'Krom Kaplama Hattı › Karton Tüp Takma Operasyonu',
  testere: 'Testere', induksiyon: 'İndüksiyon',
  tedarikci: 'Tedarikçi / Hammadde', sevkiyat: 'Sevkiyat',
}
// Alt işlemin kendi adı (açılır listede, grup başlığı altında)
export const stepLabel = (s: Source) => sourceLabels[s].replace(/^.*› /, '')

// Sızıntı = hata müşteride bulundu ve hata kaynağı (fabrika içi işlem) belirtilmişse. Fabrika içinde yakalananlar sızıntı sayılmaz.
export const isEscape = (i: Pick<Incident, 'originStage' | 'detectedStage'>) =>
  i.detectedStage === 'customer' && !!i.originStage

// Ürün kararı: hatalı çıkan malın akıbeti
export const dispositionTypes = ['quarantine', 'sort', 'rework', 'scrap', 'concession'] as const
export type DispositionType = (typeof dispositionTypes)[number]
export const dispositionLabels: Record<DispositionType, string> = {
  quarantine: 'Karantina',
  sort: 'Ayıklama',
  rework: 'Yeniden işleme',
  scrap: 'Hurda',
  concession: 'Ödünle kabul (sapma)',
}

export type Disposition = {
  id: string
  type: DispositionType
  quantity: number
  reason: string
  decidedBy: string
  decidedAt: string
}

export type EffectivenessResult = 'effective' | 'ineffective'

export type IncidentEdit = { at: string; by: string; reason: string; changes: Record<string, { before: string; after: string }> }
export type StatusChange = { status: string; at: string; by: string; reason?: string }

export type IncidentStatus = 'open' | 'in_progress' | 'closed'

export type Incident = {
  id: string
  cardNo?: string
  facilityId?: string
  machineId: string
  operationId?: string | null
  defectId: string
  shift?: number
  defectQuantity: number
  totalProduced?: number | null
  defectRate?: number | null
  measurementUnit?: string
  operatorName?: string
  detectedByName?: string
  immediateAction?: string
  rootCauseDescription?: string
  correctiveAction?: string
  ncrNo?: string
  description?: string
  // İzlenebilirlik: hata hangi partiden/dökümden geldi
  heatNo?: string
  lotNo?: string
  certificateNo?: string
  // Sızıntı noktası: hata nerede üretildi, nerede yakalandı
  originStage?: Source | null // hata kaynağı
  detectedStage?: Stage | null
  // 5-Neden zinciri (rootCauseDescription özet kök neden olarak kalır)
  whys?: string[]
  correctiveOwner?: string
  correctiveDue?: string
  // Faaliyetten sonra hata gerçekten bitti mi
  effectivenessCheckDate?: string
  effectivenessResult?: EffectivenessResult | null
  dispositions?: Disposition[]
  // Her durum değişimi; yeniden açmada gerekçe zorunlu
  statusHistory?: StatusChange[]
  // Temel bilgi düzeltmeleri: kim, ne zaman, neden, ne değişti
  editHistory?: IncidentEdit[]
  shiftDate: string
  status: IncidentStatus | string
}

export type DefectGroup = {
  id: string
  code: string
  name: string
  parentId?: string | null // eski kayıtlarda olabilir; gruplar tek seviye, kullanılmaz
  description?: string
  defaultSeverity: Severity
  colorLabel?: string // artık kullanılmıyor: eski kayıtlarda olabilir, yeni grupta girilmez
  sortOrder: number
  isActive: boolean
}

export type Facility = {
  id: string
  code: string
  name: string
  location?: string
  managerName?: string
  shiftCount?: number
  isActive: boolean
}

export type VersionLog = {
  id: string
  defectId: string
  version: number
  changedFields: Record<string, { before: string; after: string }>
  changeSummary: string
  changeReason: string
  changedBy: string
  changedAt: string
  // Fotoğraf değiştiyse hangi görsellerin eklendiği/çıkarıldığı (küçük resim olarak gösterilir)
  photoDiff?: { added: string[]; removed: string[] }
}

export type DefectLibrary = {
  groups: DefectGroup[]
  defects: Defect[]
  facilities: Facility[]
  machines: Machine[]
  operations: Operation[]
  processCards: ProcessCard[]
  incidents: Incident[]
  versionLogs: VersionLog[]
}

export type MachineDefectRow = {
  defect: Defect
  cardIds: string[]
  operations: Operation[]
  notes: string[]
  methods: string[]
  incidentCount: number
  openIncidentCount: number
  lastSeen: string | null
  // Kartı olmayan ama sahada bu makinede görülmüş hata — kataloğa bağlanmayı bekliyor
  unlinked: boolean
}

const severityRank: Record<Severity, number> = { critical: 0, major: 1, minor: 2 }

export const buildMachineProfile = (lib: DefectLibrary, machineId: string): MachineDefectRow[] => {
  const rows = new Map<string, MachineDefectRow>()
  const rowFor = (defectId: string, unlinked: boolean) => {
    const defect = lib.defects.find((d) => d.id === defectId)
    if (!defect) return null
    let row = rows.get(defectId)
    if (!row) {
      row = { defect, cardIds: [], operations: [], notes: [], methods: [], incidentCount: 0, openIncidentCount: 0, lastSeen: null, unlinked }
      rows.set(defectId, row)
    }
    return row
  }

  for (const card of lib.processCards.filter((c) => c.machineId === machineId)) {
    const row = rowFor(card.defectId, false)
    if (!row) continue
    row.cardIds.push(card.id)
    const op = lib.operations.find((o) => o.id === card.operationId)
    if (op && !row.operations.some((o) => o.id === op.id)) row.operations.push(op)
    if (card.notes) row.notes.push(card.notes)
    if (card.detectionMethod && !row.methods.includes(card.detectionMethod)) row.methods.push(card.detectionMethod)
  }

  for (const inc of lib.incidents.filter((i) => i.machineId === machineId)) {
    const row = rowFor(inc.defectId, true)
    if (!row) continue
    row.incidentCount++
    if (inc.status !== 'closed') row.openIncidentCount++
    if (!row.lastSeen || inc.shiftDate > row.lastSeen) row.lastSeen = inc.shiftDate
  }

  return [...rows.values()].sort(
    (a, b) =>
      severityRank[a.defect.defaultSeverity] - severityRank[b.defect.defaultSeverity] ||
      b.incidentCount - a.incidentCount ||
      a.defect.code.localeCompare(b.defect.code),
  )
}

// Aynı hata + makine + operasyon için birden fazla kart açılmasın (sahada pc-1/pc-2 ve pc-4/pc-5 mükerrer)
export const isDuplicateCard = (lib: DefectLibrary, defectId: string, machineId: string, operationId: string | null) =>
  lib.processCards.some((c) => c.defectId === defectId && c.machineId === machineId && c.operationId === operationId)

export const defectCountByMachine = (lib: DefectLibrary) => {
  const sets = new Map<string, Set<string>>()
  for (const c of lib.processCards) {
    if (!c.machineId) continue
    if (!sets.has(c.machineId)) sets.set(c.machineId, new Set())
    sets.get(c.machineId)!.add(c.defectId)
  }
  return new Map([...sets].map(([id, s]) => [id, s.size]))
}

// 0.1 + 0.2 gibi ondalık hatalarını önlemek için 6 haneye yuvarlanır
const round6 = (n: number) => Math.round(n * 1e6) / 1e6
export const dispositionTotal = (i: Pick<Incident, 'dispositions'>) => round6((i.dispositions ?? []).reduce((n, d) => n + d.quantity, 0))

// Karara bağlanmamış kalan miktar (ondalık hatasız: 0.3 - 0.1 = 0.2)
export const remainingQuantity = (i: Pick<Incident, 'defectQuantity' | 'dispositions'>) => round6(i.defectQuantity - dispositionTotal(i))

// Geçici kapalı: olay detayındaki "Kök neden ve düzeltici faaliyet" ile "Ürün kararı" bölümleri.
// Kod duruyor; true yapınca paneller geri gelir ve Kapat yine closeBlockers ile engellenir.
export const ROOT_CAUSE_AND_DISPOSITION_ENABLED = false

// Olay kapatılmadan önce eksikler: kök neden, faaliyet (sorumlu+termin), etkinlik, hatalı malın tamamının kararı
export const closeBlockers = (i: Incident): string[] => {
  const out: string[] = []
  if (!i.rootCauseDescription?.trim()) out.push('Kök neden yazılmamış')
  if (!i.correctiveAction?.trim() || !i.correctiveOwner?.trim() || !i.correctiveDue) out.push('Düzeltici faaliyet, sorumlu ve termin girilmemiş')
  if (i.effectivenessResult !== 'effective') out.push('Etkinlik kontrolü "etkili" olarak işaretlenmemiş')
  const left = remainingQuantity(i)
  if (left > 0) out.push(`Ürün kararı verilmeyen miktar: ${left}`)
  if (left < 0) out.push(`Ürün kararı toplamı hatalı miktarı ${-left} aşıyor`)
  return out
}

// Kodlar eklenme sırasıyla arttığı için en yeni hata kodu başa gelir (katalog ve arama aynı sırayı kullanır)
export const byNewest = (a: Pick<Defect, 'code'>, b: Pick<Defect, 'code'>) => b.code.localeCompare(a.code, undefined, { numeric: true })

export const controlMethods = ['Görsel muayene', 'Çap ölçümü', 'Ultrasonik', 'Mıknatıslı çatlak (MPI)', 'Girdap akımı', 'Sertlik ölçümü', 'Spektrometre', 'Doğrusallık kontrolü']

export const machineOperations = (lib: DefectLibrary, machine: Machine) =>
  lib.operations.filter((o) => o.isActive !== false && (machine.operationIds?.includes(o.id) || o.machineIds?.includes(machine.id)))

// --- 5x5 risk değerlendirmesi: risk = olasılık x şiddet; kritik/majör/minör kademesi risk düzeyinden türer ---
export const likelihoodLabels = ['Çok nadir — yılda bir ya da daha az', 'Nadir — birkaç ayda bir', 'Orta — ara sıra', 'Yüksek — sık, haftalık', 'Çok yüksek — hemen her vardiya']
export const impactLabels = ['Çok küçük — fark edilmez', 'Küçük — iç düzeltmeyle giderilir', 'Orta — yeniden işlem / ayıklama gerekir', 'Büyük — müşteri şikayeti, iade ya da hurda', 'Çok büyük — güvenlik, yasal ya da hat durdurma']
export const riskScore = (likelihood: number, impact: number) => likelihood * impact
export const riskLevel = (score: number) =>
  score >= 17 ? { label: 'Çok Yüksek', cls: 'bg-red-500/15 text-red-600 dark:text-red-400', cell: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30', severity: 'critical' as Severity, advice: 'Acil aksiyon gerekli; üretim ve sevkiyat kararı gözden geçirilmeli.' }
  : score >= 10 ? { label: 'Yüksek', cls: 'bg-orange-500/15 text-orange-600 dark:text-orange-400', cell: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30', severity: 'critical' as Severity, advice: 'Düzeltici aksiyon planlanmalı; kontrol sıklığı artırılmalı.' }
  : score >= 5 ? { label: 'Orta', cls: 'bg-amber-400/20 text-amber-700 dark:text-amber-400', cell: 'bg-amber-400/20 text-amber-700 dark:text-amber-400 border-amber-400/40', severity: 'major' as Severity, advice: 'Periyot gözden geçirilmeli; ara kontrol eklenmesi değerlendirilmeli.' }
  : { label: 'Düşük', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400', cell: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30', severity: 'minor' as Severity, advice: 'Mevcut kontroller yeterli; rutin izleme yeterli.' }

// Bir sonraki otomatik hata kodu (FC-011 gibi): mevcut en büyük numara + 1
export const nextDefectCode = (defects: Pick<Defect, 'code'>[]) =>
  `FC-${String(Math.max(0, ...defects.map((d) => Number(d.code.replace(/\D/g, '')) || 0)) + 1).padStart(3, '0')}`

// --- Hata kodu formu (yeni + düzenleme ortak) ---
export type DefectForm = {
  name: string
  groupId: string
  defaultSeverity: Severity
  severityScore: string
  likelihood: string
  description: string
  defaultAction: string
  referenceStandard: string
  haltThreshold: string
  autoNcr: boolean
  tags: string
  photos: Photo[]
}

export type DefectEdit = Pick<Defect, 'name' | 'groupId' | 'defaultSeverity' | 'severityScore' | 'likelihood' | 'description' | 'defaultAction' | 'referenceStandard' | 'haltThreshold' | 'autoNcr' | 'tags' | 'attachments'>

export const emptyDefectForm: DefectForm = {
  name: '', groupId: '', defaultSeverity: 'major', severityScore: '', likelihood: '', description: '', defaultAction: '', referenceStandard: '', haltThreshold: '', autoNcr: false, tags: '', photos: [],
}

export const defectToForm = (d: Defect): DefectForm => ({
  name: d.name, groupId: d.groupId, defaultSeverity: d.defaultSeverity, severityScore: d.severityScore != null ? String(d.severityScore) : '', likelihood: d.likelihood != null ? String(d.likelihood) : '', description: d.description ?? '', defaultAction: d.defaultAction ?? '',
  referenceStandard: d.referenceStandard ?? '', haltThreshold: d.haltThreshold != null ? String(d.haltThreshold) : '', autoNcr: !!d.autoNcr, tags: (d.tags ?? []).join(', '), photos: defectPhotos(d),
})

// Formu doğrular; hata varsa mesaj, yoksa kaydedilecek alanlar
export const parseDefectForm = (f: DefectForm, others: Pick<Defect, 'name' | 'code'>[]): { error: string } | { value: DefectEdit } => {
  const name = f.name.trim()
  if (!name) return { error: 'Tanım zorunlu.' }
  if (!f.groupId) return { error: 'Grup zorunlu.' }
  const dup = others.find((d) => d.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))
  if (dup) return { error: `Aynı adla bir kod zaten var: ${dup.code}` }
  // Risk değerlendirmesi ya hiç yok ya da olasılık ve şiddet birlikte; varsa kademe (kritik/majör/minör) risk düzeyinden gelir
  const sev = f.severityScore.trim() === '' ? null : Number(f.severityScore)
  const lik = f.likelihood.trim() === '' ? null : Number(f.likelihood)
  if ((sev == null) !== (lik == null)) return { error: 'Risk değerlendirmesinde olasılık ve şiddet birlikte girilmeli.' }
  if (sev != null && lik != null && ![sev, lik].every((n) => Number.isInteger(n) && n >= 1 && n <= 5)) return { error: 'Olasılık ve şiddet 1-5 arasında olmalı.' }
  const defaultSeverity = sev != null && lik != null ? riskLevel(riskScore(lik, sev)).severity : f.defaultSeverity
  const haltThreshold = f.haltThreshold.trim() === '' ? null : Number(f.haltThreshold)
  if (haltThreshold != null && !(haltThreshold > 0)) return { error: 'Hat durdurma eşiği sıfırdan büyük olmalı.' }
  if (haltThreshold != null && !Number.isInteger(haltThreshold)) return { error: 'Hat durdurma eşiği tam sayı olmalı (adet).' }
  if (f.autoNcr && haltThreshold == null) return { error: 'Otomatik NCR için hat durdurma eşiği girilmeli.' }
  const photoError = photosError(f.photos)
  if (photoError) return { error: photoError }
  return {
    value: {
      name, groupId: f.groupId, defaultSeverity, severityScore: sev, likelihood: lik, description: f.description.trim(), defaultAction: f.defaultAction.trim(),
      referenceStandard: f.referenceStandard.trim(), haltThreshold, autoNcr: f.autoNcr,
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean),
      attachments: f.photos.map(cleanPhoto),
    },
  }
}

const editableFields = ['name', 'groupId', 'defaultSeverity', 'severityScore', 'likelihood', 'description', 'defaultAction', 'referenceStandard', 'haltThreshold', 'autoNcr', 'tags', 'attachments'] as const
type EditableField = (typeof editableFields)[number]

// Boş metin / null / false / boş liste aynı sayılır; yoksa açıklaması olmayan eski kayıt her düzenlemede "değişti" görünür
const normalize = (v: unknown) =>
  Array.isArray(v) ? (v.some((x) => typeof x === 'object') ? JSON.stringify(v) : v.join(', ')) : v == null || v === false ? '' : String(v)

// Versiyon geçmişi için değişen alanlar: patch (kaydedilecek) + okunur önce/sonra
export const defectChanges = (before: Defect, after: DefectEdit, show: (field: EditableField, value: unknown) => string) => {
  const patch: Partial<DefectEdit> = {}
  const changedFields: Record<string, { before: string; after: string }> = {}
  const was = { ...before, attachments: defectPhotos(before).map(cleanPhoto) } // eski attachmentUrls kaydı da aynı biçimle karşılaştırılır
  for (const k of editableFields) {
    if (normalize(was[k]) === normalize(after[k])) continue
    Object.assign(patch, { [k]: after[k] })
    changedFields[k] = { before: show(k, was[k]) || '—', after: show(k, after[k]) || '—' }
  }
  const photos = 'attachments' in changedFields ? photoDiff(defectPhotos(before).map((p) => p.url), (after.attachments ?? []).map((p) => p.url)) : undefined
  return { patch, changedFields, photoDiff: photos }
}

// Yeni grup: kod ve ad benzersiz (gruplar tek seviye)
export const groupFormError = (g: { name: string; code: string }, groups: DefectGroup[]) => {
  if (!g.name.trim()) return 'Grup adı zorunlu.'
  if (!/^GRP-[A-Z0-9-]+$/.test(g.code)) return 'Kod GRP-XXX biçiminde olmalı (büyük harf, rakam, tire).'
  if (groups.some((x) => x.code === g.code)) return `Bu kod zaten var: ${g.code}`
  if (groups.some((x) => x.name.toLocaleLowerCase('tr') === g.name.trim().toLocaleLowerCase('tr'))) return 'Bu adla başka bir grup var.'
  return ''
}

// Versiyon geçmişi ve düzenleme özetinde alan adları
export const fieldLabel: Record<string, string> = {
  name: 'Hata tanımı', defaultSeverity: 'Varsayılan şiddet', severityScore: 'Şiddet puanı', likelihood: 'Olasılık', haltThreshold: 'Hat durdurma eşiği', isActive: 'Durum', groupId: 'Grup',
  description: 'Açıklama', defaultAction: 'Varsayılan aksiyon', referenceStandard: 'Referans standart', autoNcr: 'Otomatik NCR', tags: 'Etiketler', attachments: 'Fotoğraflar',
}

// Kapalı olay kalite kaydıdır: kök neden, faaliyet ve ürün kararı değişmez; değiştirmek için gerekçeyle yeniden açılır
export const isLocked = (i: Pick<Incident, 'status'>) => i.status === 'closed'

// Hat durdurma eşiği "vardiya başına adet": yalnız adet biriminde karşılaştırılır (ton/kg için eşik tanımı yok)
export const exceedsHalt = (d: Pick<Defect, 'haltThreshold'> | undefined, i: Pick<Incident, 'defectQuantity' | 'measurementUnit'>) =>
  d?.haltThreshold != null && (i.measurementUnit ?? 'adet') === 'adet' && i.defectQuantity >= d.haltThreshold

// Aynı makine + operasyon için çift kart (kaynak veride var) tek satırda birleşir; not ve kontrol yöntemi birleştirilir
export const mergedCards = (cards: ProcessCard[]) => {
  const byKey = new Map<string, { machineId: string | null; operationId: string | null; notes: string[]; methods: string[] }>()
  for (const c of cards) {
    const key = `${c.machineId}|${c.operationId}`
    const row = byKey.get(key) ?? { machineId: c.machineId, operationId: c.operationId, notes: [], methods: [] }
    if (c.notes && !row.notes.includes(c.notes)) row.notes.push(c.notes)
    if (c.detectionMethod && !row.methods.includes(c.detectionMethod)) row.methods.push(c.detectionMethod)
    byKey.set(key, row)
  }
  return [...byKey.values()]
}

export const MAX_PHOTOS = 5

// Mevcut fotoğraflara yenilerini ekler: aynı resim (url) zaten ekliyse ya da aynı seçimde tekrarlanıyorsa eklenmez; sınırı aşanlar eklenmez
export const addPhotos = (current: Photo[], incoming: Photo[]) => {
  const have = new Set(current.map((p) => p.url))
  const fresh = incoming.filter((p, i) => !have.has(p.url) && incoming.findIndex((x) => x.url === p.url) === i)
  const room = Math.max(0, MAX_PHOTOS - current.length)
  return {
    next: [...current, ...fresh.slice(0, room)],
    rejected: Math.max(0, fresh.length - room),
    duplicates: incoming.length - fresh.length,
  }
}

// Yalnız ilk eşleşen kopyayı çıkarır (eski kayıtta aynı resim iki kez varsa ikisi birden silinmesin)
export const removeFirst = (list: Photo[], url: string) => {
  const k = list.findIndex((p) => p.url === url)
  return k < 0 ? list : list.filter((_, i) => i !== k)
}

// Boş açıklama/tarih/tür alanları kayda hiç girmez (karşılaştırmada "değişti" sayılmasın)
export const cleanPhoto = (p: Photo): Photo => {
  const out: Photo = { url: p.url }
  if (p.caption?.trim()) out.caption = p.caption.trim()
  if (p.takenAt) out.takenAt = p.takenAt
  if (p.kind) out.kind = p.kind
  return out
}

// Fotoğraf alanları: en fazla MAX_PHOTOS, açıklama 120 karakter, çekim tarihi geçerli ve gelecekte olmayan gün
export const photosError = (photos: Photo[], today = todayTR()) => {
  if (photos.length > MAX_PHOTOS) return `En fazla ${MAX_PHOTOS} fotoğraf eklenebilir.`
  for (const [n, p] of photos.entries()) {
    if ((p.caption ?? '').trim().length > 120) return `Fotoğraf ${n + 1}: açıklama en fazla 120 karakter olabilir.`
    if (p.takenAt && !isRealDate(p.takenAt)) return `Fotoğraf ${n + 1}: çekim tarihi geçersiz.`
    if (p.takenAt && p.takenAt > today) return `Fotoğraf ${n + 1}: çekim tarihi gelecekte olamaz.`
    if (p.kind && p.kind !== 'ok' && p.kind !== 'nok') return `Fotoğraf ${n + 1}: tür geçersiz.`
  }
  return ''
}

// Arama için metin sadeleştirme: Türkçe küçük harf, aksansız (ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u), tekrarlı boşluk tek
export const searchFold = (s: string) =>
  s.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]!).replace(/\s+/g, ' ').trim()
// Bulma: sadeleşmiş metinde geçmesi ya da boşluk/tire farkından bağımsız geçmesi (FC 003 = FC-003)
export const searchMatches = (haystack: string, query: string) => {
  const h = searchFold(haystack)
  const q = searchFold(query)
  return !q || h.includes(q) || h.replace(/[\s-]/g, '').includes(q.replace(/[\s-]/g, ''))
}

// Takvimde gerçekten var olan gün mü (2026-02-30 gibi değerleri Date.parse kabul eder)
export const isRealDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

// Varsayılan tarih Türkiye saatine göre (toISOString UTC verir: 00:00–03:00 arası önceki günü gösterirdi)
export const todayTR = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

// --- Sayısal alan doğrulama (boş + isteğe bağlı = geçerli) ---
export const numberError = (label: string, raw: string, opt: { optional?: boolean; integer?: boolean; max?: number } = {}) => {
  const t = raw.trim()
  if (t === '') return opt.optional ? '' : `${label} zorunlu.`
  const n = Number(t.replace(',', '.'))
  if (!Number.isFinite(n)) return `${label} sayı olmalı.`
  if (n <= 0) return `${label} sıfırdan büyük olmalı.`
  if (opt.integer && !Number.isInteger(n)) return `${label} tam sayı olmalı.`
  if (opt.max != null && n > opt.max) return `${label} en fazla ${opt.max} olabilir.`
  return ''
}

// Olay: hatalı miktar > 0; üretilen verilmişse > 0 ve hatalıdan küçük olamaz
export const incidentQuantityError = (defectQuantity: string, totalProduced: string) => {
  const e = numberError('Hatalı miktar', defectQuantity) || numberError('Üretilen miktar', totalProduced, { optional: true })
  if (e) return e
  if (totalProduced.trim() !== '' && Number(defectQuantity.replace(',', '.')) > Number(totalProduced.replace(',', '.'))) return 'Hatalı miktar üretim miktarından büyük olamaz.'
  return ''
}

// Aynı makinede, bu hata için henüz kullanılmamış operasyonlar (aynı hata farklı operasyona eklenebilsin)
export const freeOperations = (lib: DefectLibrary, machine: Machine, defectId: string) => {
  const used = new Set(lib.processCards.filter((c) => c.defectId === defectId && c.machineId === machine.id).map((c) => c.operationId))
  return machineOperations(lib, machine).filter((o) => !used.has(o.id))
}

// Makinede eklenebilecek hata kodu var mı: operasyonu olan makinede boşta operasyon, olmayanda hiç kart yok
export const canAddDefect = (lib: DefectLibrary, machine: Machine, defectId: string) =>
  machineOperations(lib, machine).length > 0
    ? freeOperations(lib, machine, defectId).length > 0
    : !lib.processCards.some((c) => c.defectId === defectId && c.machineId === machine.id)

// Fotoğraf farkı: neyin eklendiği/çıkarıldığı (adet aynı kalsa bile değişiklik anlaşılsın)
export const photoDiff = (before: string[], after: string[]) => ({
  added: after.filter((p) => !before.includes(p)),
  removed: before.filter((p) => !after.includes(p)),
})

export const photoChangeText = (before: Photo[], after: Photo[]) => {
  const { added, removed } = photoDiff(before.map((p) => p.url), after.map((p) => p.url))
  const edited = after.some((p) => {
    const o = before.find((x) => x.url === p.url)
    return o && JSON.stringify(cleanPhoto(o)) !== JSON.stringify(cleanPhoto(p))
  })
  const parts = [added.length && `${added.length} eklendi`, removed.length && `${removed.length} çıkarıldı`, edited && 'açıklama/tarih/tür değişti'].filter(Boolean)
  if (!parts.length) return `${after.length} fotoğraf (sıra değişti)`
  return `${before.length} → ${after.length} fotoğraf (${parts.join(', ')})`
}

// Olayda operasyon: seçilen (makineye ait ise) > tek operasyon > hatanın bu makinede bağlı olduğu tek operasyon.
// Makinenin artık sahip olmadığı eski kart operasyonları (bozuk ilişki) hiçbir koşulda dönmez.
export const pickOperation = (machineOps: { id: string }[], linkedOpIds: string[], chosen: string) => {
  const valid = new Set(machineOps.map((o) => o.id))
  if (chosen && valid.has(chosen)) return chosen
  if (machineOps.length === 1) return machineOps[0].id
  const linked = [...new Set(linkedOpIds.filter((id) => valid.has(id)))]
  return linked.length === 1 ? linked[0] : ''
}
