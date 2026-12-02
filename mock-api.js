// Mock API: /api/defect-library çağrılarını bellekteki snapshot'a yönlendirir (veritabanı yok).
// Hem `vite dev` (vite.config.js) hem de üretim sunucusu (server.mjs) aynı işleyiciyi kullanır.
// Süreç yeniden başlayınca değişiklikler sıfırlanır.
import { readFileSync } from 'node:fs'

const db = JSON.parse(readFileSync(new URL('./snapshot.json', import.meta.url)))
let seq = 100
const now = () => new Date().toISOString()
// En büyük numara + 1 (silinen/atlanan numaralarda kayıt sayısına göre değil); arayüzdeki nextDefectCode ile aynı kural
const nextCode = (list, prefix) => `${prefix}${String(Math.max(0, ...list.map((x) => Number(x.code.replace(/\D/g, '')) || 0)) + 1).padStart(3, '0')}`

const round6 = (n) => Math.round(n * 1e6) / 1e6
const openIncidents = (pick) => db.incidents.filter((i) => i.status !== 'closed' && pick(i)).length
// Alanları listeden seç (id, code, createdAt gibi değişmez alanlar gövdeden alınmaz)
const pick = (b, keys) => Object.fromEntries(keys.filter((k) => k in b).map((k) => [k, b[k]]))

const readBody = (req) =>
  new Promise((resolve) => {
    let s = ''
    req.on('data', (c) => (s += c))
    req.on('end', () => resolve(s ? JSON.parse(s) : {}))
  })

const routes = [
  ['GET', /^\/?$/, () => [200, db]],
  ['POST', /^\/catalogue$/, (b) => {
    const d = { id: `def-${++seq}`, code: nextCode(db.defects, 'FC-'), isActive: true, version: 1, tags: [], attachmentUrls: [],
      autoNcr: false, haltThreshold: null, createdBy: 'Kalite Müdürü', createdAt: now(), updatedAt: now(), ...b }
    db.defects.push(d)
    db.versionLogs.unshift({ id: `dv-${seq}`, defectId: d.id, version: 1, changedFields: { name: { before: '—', after: d.name } },
      changeSummary: 'İlk versiyon oluşturuldu.', changeReason: 'İlk versiyon oluşturuldu', changedBy: 'Kalite Müdürü', changedAt: now() })
    return [201, d]
  }],
  // Düzenleme: değişen alanlar + okunur önce/sonra istemciden gelir (defectChanges); gerekçe zorunlu
  ['PUT', /^\/catalogue\/([^/]+)$/, (b, [id]) => {
    const d = db.defects.find((x) => x.id === id)
    if (!d) return [404, { message: 'Hata kodu bulunamadı.' }]
    if (!d.isActive) return [409, { message: 'Pasif kod düzenlenemez.' }]
    if (!b.reason?.trim()) return [400, { message: 'Değişiklik gerekçesi zorunlu.' }]
    if (!Object.keys(b.changedFields ?? {}).length) return [400, { message: 'Değişiklik yok.' }]
    Object.assign(d, b.patch, { version: (d.version ?? 1) + 1, updatedAt: now() })
    db.versionLogs.unshift({ id: `dv-${++seq}`, defectId: id, version: d.version, changedFields: b.changedFields,
      changeSummary: b.changeSummary, changeReason: b.reason.trim(), changedBy: 'Kalite Müdürü', changedAt: now(), photoDiff: b.photoDiff })
    return [200, d]
  }],
  ['POST', /^\/groups$/, (b) => {
    if (db.groups.some((g) => g.code === b.code)) return [409, { message: `Bu kod zaten var: ${b.code}` }]
    const sortOrder = Math.max(0, ...db.groups.map((g) => g.sortOrder)) + 1
    const g = { id: `grp-${++seq}`, isActive: true, createdAt: now(), sortOrder, ...b, parentId: null }
    db.groups.push(g)
    return [201, g]
  }],
  // Aktif <-> pasif: gerekçe isteğe bağlı, versiyon geçmişine yazılır
  ['PUT', /^\/catalogue\/([^/]+)\/status$/, (b, [id]) => {
    const d = db.defects.find((x) => x.id === id)
    if (!d) return [404, { message: 'Hata kodu bulunamadı.' }]
    if (typeof b.isActive !== 'boolean') return [400, { message: 'isActive gerekli.' }]
    if (d.isActive === b.isActive) return [409, { message: 'Kod zaten bu durumda.' }]
    if (b.isActive && db.groups.find((g) => g.id === d.groupId)?.isActive === false) return [409, { message: 'Önce grubu aktifleştirin.' }]
    if (!b.isActive && openIncidents((i) => i.defectId === id)) return [409, { message: 'Hata kodunun açık olayı var.' }]
    d.isActive = b.isActive
    d.version = (d.version ?? 1) + 1
    d.updatedAt = now()
    db.versionLogs.unshift({ id: `dv-${++seq}`, defectId: id, version: d.version,
      changedFields: { isActive: { before: b.isActive ? 'Pasif' : 'Aktif', after: b.isActive ? 'Aktif' : 'Pasif' } },
      changeSummary: b.isActive ? 'Kod yeniden aktifleştirildi.' : 'Kod pasife alındı.', changeReason: b.reason?.trim() || '—', changedBy: 'Kalite Müdürü', changedAt: now() })
    return [200, d]
  }],
  ['POST', /^\/catalogue\/([^/]+)\/process-cards$/, (b, [defectId]) => {
    const c = { id: `pc-${++seq}`, defectId, createdAt: now(), ...b }
    db.processCards.push(c)
    return [201, c]
  }],
  ['DELETE', /^\/catalogue\/[^/]+\/process-cards\/([^/]+)$/, (_, [id]) => {
    db.processCards = db.processCards.filter((c) => c.id !== id)
    return [204]
  }],
  // Proses kartı düzenleme: operasyon / kontrol yöntemi / not. Aynı hata+makine+operasyon başka kartta varsa 409.
  ['PUT', /^\/catalogue\/([^/]+)\/process-cards\/([^/]+)$/, (b, [defectId, cardId]) => {
    const c = db.processCards.find((x) => x.id === cardId && x.defectId === defectId)
    if (!c) return [404, { message: 'Kart bulunamadı.' }]
    if ('operationId' in b && db.processCards.some((x) => x.id !== cardId && x.defectId === defectId && x.machineId === c.machineId && (x.operationId ?? null) === (b.operationId ?? null)))
      return [409, { message: 'Bu hata bu makine/operasyon için zaten tanımlı.' }]
    Object.assign(c, pick(b, ['operationId', 'notes', 'detectionMethod']), { updatedAt: now() })
    return [200, c]
  }],
  // Grup düzenleme / pasife alma / aktifleştirme
  ['PUT', /^\/groups\/([^/]+)$/, (b, [id]) => {
    const g = db.groups.find((x) => x.id === id)
    if (!g) return [404, { message: 'Grup bulunamadı.' }]
    const name = (b.name ?? g.name).trim()
    if (!name) return [400, { message: 'Grup adı zorunlu.' }]
    if (db.groups.some((x) => x.id !== id && x.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'))) return [409, { message: 'Bu adla başka bir grup var.' }]
    if (b.isActive === false && g.isActive !== false && db.defects.some((d) => d.isActive && d.groupId === id)) return [409, { message: 'Grupta aktif hata kodu var.' }]
    Object.assign(g, pick(b, ['description', 'defaultSeverity', 'isActive']), { name, updatedAt: now() })
    return [200, g]
  }],
  // Tesis / makine / operasyon düzenleme ve pasife alma (kod değişmez)
  ['PUT', /^\/(facilities|machines|operations)\/([^/]+)$/, (b, [kind, id]) => {
    const x = db[kind].find((e) => e.id === id)
    if (!x) return [404, { message: 'Kayıt bulunamadı.' }]
    if (kind === 'facilities' && b.isActive === false && x.isActive !== false && db.machines.some((m) => m.facilityId === id && m.isActive))
      return [409, { message: 'Tesiste aktif makine var.' }]
    if (kind === 'machines') {
      if (b.isActive === false && x.isActive !== false && openIncidents((i) => i.machineId === id)) return [409, { message: 'Makinede açık olay var.' }]
      if (b.isActive === true && db.facilities.find((f) => f.id === (b.facilityId ?? x.facilityId))?.isActive === false) return [409, { message: 'Önce tesisi aktifleştirin.' }]
      if (b.facilityId && b.facilityId !== x.facilityId && (db.processCards.some((c) => c.machineId === id) || db.incidents.some((i) => i.machineId === id)))
        return [409, { message: 'Hata kartı ya da olayı olan makinenin tesisi değiştirilemez.' }]
    }
    if (kind === 'operations' && b.isActive === false && x.isActive !== false && openIncidents((i) => i.operationId === id)) return [409, { message: 'Operasyonda açık olay var.' }]
    const keys = { facilities: ['name', 'location', 'managerName', 'shiftCount', 'notes', 'isActive'], machines: ['name', 'facilityId', 'machineType', 'manufacturer', 'capacityPerShift', 'capacityUnit', 'isActive'], operations: ['name', 'category', 'standardDurationMin', 'qualityParams', 'isCriticalControl', 'machineIds', 'isActive'] }[kind]
    Object.assign(x, pick(b, keys), { updatedAt: now() })
    // Operasyon başka makineye taşındıysa eski makinelerin operasyon listesinden de çıkar (yoksa eski bağ görünmeye devam eder)
    if (kind === 'operations' && 'machineIds' in b) for (const m of db.machines) m.operationIds = (m.operationIds ?? []).filter((o) => o !== id || b.machineIds.includes(m.id))
    return [200, x]
  }],
  ['POST', /^\/(facilities|machines|operations)$/, (b, [kind]) => {
    const x = { id: `${kind.slice(0, 3)}-${++seq}`, isActive: true, createdAt: now(), ...b }
    db[kind].push(x)
    return [201, x]
  }],
  ['POST', /^\/incidents$/, (b) => {
    const year = new Date().getFullYear()
    const x = { id: `inc-${++seq}`, cardNo: `OLY-${year}-${String(seq).padStart(4, '0')}`, status: 'open', version: 1,
      createdByName: 'Kalite Müdürü', createdAt: now(), updatedAt: now(),
      defectRate: b.totalProduced ? +((b.defectQuantity / b.totalProduced) * 100).toFixed(2) : null, ...b }
    db.incidents.unshift(x)
    return [201, x]
  }],
  ['PUT', /^\/incidents\/([^/]+)$/, (b, [id]) => {
    const x = db.incidents.find((i) => i.id === id)
    const onlyStatus = Object.keys(b).every((k) => k === 'status' || k === 'statusHistory')
    if (x.status === 'closed' && !onlyStatus) return [409, { message: 'Kapalı olay düzenlenemez; önce gerekçeyle yeniden açın.' }]
    if (x.status === 'closed' && b.status && b.status !== 'closed' && !b.statusHistory?.at(-1)?.reason?.trim())
      return [400, { message: 'Yeniden açma gerekçesi zorunlu.' }]
    if ('defectQuantity' in b || 'totalProduced' in b) {
      const q = b.defectQuantity ?? x.defectQuantity
      const t = 'totalProduced' in b ? b.totalProduced : x.totalProduced
      const decided = round6((x.dispositions ?? []).reduce((n, d) => n + d.quantity, 0))
      if (decided > 0 && q < decided) return [409, { message: 'Ürün kararı toplamının altına inilemez.' }]
      b.defectRate = t ? +((q / t) * 100).toFixed(2) : null // oran sunucuda yeniden hesaplanır
    }
    Object.assign(x, b, { updatedAt: now() })
    return [200, x]
  }],
]

// Connect/Express uyumlu ara katman: /api/defect-library önekiyle bağlanır (req.url öneksiz gelir)
export const handleApi = async (req, res, next) => {
  const path = req.url.split('?')[0]
  for (const [method, re, handler] of routes) {
    const m = req.method === method && path.match(re)
    if (!m) continue
    const [code, out] = handler(method === 'GET' || method === 'DELETE' ? {} : await readBody(req), m.slice(1))
    res.statusCode = code
    res.setHeader('Content-Type', 'application/json')
    return res.end(out ? JSON.stringify(out) : '')
  }
  next()
}
