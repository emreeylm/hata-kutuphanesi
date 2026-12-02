import { buildCardRows, cardEditError, emptyIncidentForm, facilityDeactivateBlockers, groupDeactivateBlockers, groupEditError, sortedGroups, incidentChanges, incidentToForm, machineActivateBlockers, machineDeactivateBlockers, machineFacilityChangeError, operationDeactivateBlockers, parseIncidentForm, shiftHalt, shiftTotal } from './management.ts'
// Çalıştır: node machineDefects.test.ts
import { defectActivateBlockers, defectDeactivateBlockers, maxShiftOf } from './management.ts'
import { emptyDefectForm, isRealDate, remainingQuantity, searchMatches } from './machineDefects.ts'
import assert from 'node:assert/strict'
import { riskLevel, riskScore, cleanPhoto, defectPhotos, photosError, pickOperation, removeFirst, canAddDefect, freeOperations, incidentQuantityError, numberError, photoChangeText, photoDiff, todayTR, buildMachineProfile, defectCountByMachine, isDuplicateCard, isEscape, byNewest, nextDefectCode, closeBlockers, addPhotos, exceedsHalt, mergedCards, defectChanges, defectToForm, groupFormError, parseDefectForm, dispositionTotal, machineOperations, type DefectLibrary, type Incident } from './machineDefects.ts'

const lib: DefectLibrary = {
  groups: [], facilities: [], versionLogs: [],
  defects: [
    { id: 'def-1', code: 'FC-001', name: 'Çap', groupId: 'g', defaultSeverity: 'major', isActive: true },
    { id: 'def-3', code: 'FC-003', name: 'Çizik', groupId: 'g', defaultSeverity: 'minor', isActive: true },
    { id: 'def-4', code: 'FC-004', name: 'Porozite', groupId: 'g', defaultSeverity: 'critical', isActive: true },
  ],
  machines: [{ id: 'mac-1', code: 'MK-1', name: 'Hadde', facilityId: 'fac-a', isActive: true }],
  operations: [{ id: 'op-h', code: 'OPR-H', name: 'Haddeleme' }],
  processCards: [
    { id: 'pc-1', defectId: 'def-1', facilityId: 'fac-a', machineId: 'mac-1', operationId: 'op-h', notes: 'a' },
    { id: 'pc-2', defectId: 'def-1', facilityId: 'fac-a', machineId: 'mac-1', operationId: 'op-h', notes: null },
    { id: 'pc-3', defectId: 'def-4', facilityId: 'fac-a', machineId: 'mac-1', operationId: null, notes: null },
    { id: 'pc-9', defectId: 'def-3', facilityId: 'fac-a', machineId: 'mac-2', operationId: null, notes: null },
  ],
  incidents: [
    { id: 'i1', machineId: 'mac-1', defectId: 'def-1', defectQuantity: 1, shiftDate: '2026-06-17', status: 'closed' },
    { id: 'i2', machineId: 'mac-1', defectId: 'def-1', defectQuantity: 1, shiftDate: '2026-06-20', status: 'open' },
    { id: 'i3', machineId: 'mac-1', defectId: 'def-3', defectQuantity: 1, shiftDate: '2026-06-19', status: 'open' },
  ],
}

const rows = buildMachineProfile(lib, 'mac-1')
assert.deepEqual(rows.map((r) => r.defect.code), ['FC-004', 'FC-001', 'FC-003']) // şiddete göre
const fc1 = rows[1]
assert.deepEqual(fc1.cardIds, ['pc-1', 'pc-2'])
assert.equal(fc1.operations.length, 1) // mükerrer kartta operasyon tekrar etmez
assert.equal(fc1.incidentCount, 2)
assert.equal(fc1.openIncidentCount, 1)
assert.equal(fc1.lastSeen, '2026-06-20')
assert.equal(rows[2].unlinked, true) // olayı var, kartı yok
assert.equal(rows[0].unlinked, false)
assert.equal(isDuplicateCard(lib, 'def-1', 'mac-1', 'op-h'), true)
assert.equal(isDuplicateCard(lib, 'def-3', 'mac-1', 'op-h'), false)
assert.equal(defectCountByMachine(lib).get('mac-1'), 2)
assert.equal(isEscape({ originStage: 'cekme', detectedStage: 'customer' }), true)
assert.equal(isEscape({ originStage: 'cekme', detectedStage: 'final' }), false) // fabrika içinde yakalandı
assert.equal(isEscape({ detectedStage: 'customer' }), false) // üretim aşaması bilinmiyor
const inc = { id: 'x', machineId: 'm', defectId: 'd', defectQuantity: 5, shiftDate: '2026-06-01', status: 'open' }
assert.equal(closeBlockers(inc).length, 4)
const done = {
  ...inc, rootCauseDescription: 'bıçak aşınmış', correctiveAction: 'sayaç', correctiveOwner: 'Bakım', correctiveDue: '2026-07-01',
  effectivenessResult: 'effective' as const,
  dispositions: [{ id: 'a', type: 'rework' as const, quantity: 3, reason: '', decidedBy: 'k', decidedAt: '' }, { id: 'b', type: 'scrap' as const, quantity: 2, reason: '', decidedBy: 'k', decidedAt: '' }],
}
assert.equal(dispositionTotal(done), 5)
assert.deepEqual(closeBlockers(done), [])
assert.deepEqual(closeBlockers({ ...done, dispositions: [done.dispositions[0]] }), ['Ürün kararı verilmeyen miktar: 2'])
assert.deepEqual([{ code: 'FC-002' }, { code: 'FC-010' }, { code: 'FC-009' }].sort(byNewest).map((d) => d.code), ['FC-010', 'FC-009', 'FC-002']) // sayısal, metin sırası değil
assert.equal(nextDefectCode([{ code: 'FC-009' }, { code: 'FC-010' }, { code: 'FC-002' }]), 'FC-011')
assert.equal(nextDefectCode([]), 'FC-001')
// düzenleme: yalnız gerçekten değişen alan kaydedilir, boş ↔ undefined değişiklik sayılmaz
const d1 = lib.defects[0]
const parsed = parseDefectForm({ ...defectToForm(d1), defaultSeverity: 'critical', haltThreshold: '3' }, [])
assert.ok('value' in parsed)
const ch = defectChanges(d1, (parsed as { value: Parameters<typeof defectChanges>[1] }).value, (_k, v) => String(v ?? ''))
assert.deepEqual(Object.keys(ch.changedFields).sort(), ['defaultSeverity', 'haltThreshold'])
assert.deepEqual(ch.changedFields.defaultSeverity, { before: 'major', after: 'critical' })
assert.equal(riskScore(3, 2), 6); assert.equal(riskLevel(4).severity, 'minor'); assert.equal(riskLevel(6).severity, 'major'); assert.equal(riskLevel(12).severity, 'critical'); assert.equal(riskLevel(25).label, 'Çok Yüksek')
assert.deepEqual(parseDefectForm({ ...defectToForm(d1), likelihood: '3' }, []), { error: 'Risk değerlendirmesinde olasılık ve şiddet birlikte girilmeli.' })
const risked = parseDefectForm({ ...defectToForm(d1), likelihood: '4', severityScore: '4' }, []) as { value: { defaultSeverity: string; likelihood: number } }
assert.equal(risked.value.defaultSeverity, 'critical'); assert.equal(risked.value.likelihood, 4)
assert.deepEqual(parseDefectForm({ ...defectToForm(d1), autoNcr: true }, []), { error: 'Otomatik NCR için hat durdurma eşiği girilmeli.' })
assert.deepEqual(parseDefectForm({ ...defectToForm(d1), name: ' çap ' }, [{ name: 'Çap', code: 'FC-001' }]), { error: 'Aynı adla bir kod zaten var: FC-001' })
// grup
const groups = [{ id: 'g1', code: 'GRP-DIM', name: 'Boyutsal', parentId: null, defaultSeverity: 'major' as const, colorLabel: '#000', sortOrder: 1, isActive: true }]
assert.equal(groupFormError({ name: 'Yeni', code: 'GRP-DIM' }, groups), 'Bu kod zaten var: GRP-DIM')
assert.equal(groupFormError({ name: 'Yeni', code: 'grp-x' }, groups), 'Kod GRP-XXX biçiminde olmalı (büyük harf, rakam, tire).')
assert.equal(groupFormError({ name: ' boyutsal ', code: 'GRP-X' }, groups), 'Bu adla başka bir grup var.')
assert.equal(groupFormError({ name: 'Yüzey', code: 'GRP-SRF2' }, groups), '')
assert.equal(exceedsHalt({ haltThreshold: 3 }, { defectQuantity: 3, measurementUnit: 'adet' }), true)
assert.equal(exceedsHalt({ haltThreshold: 3 }, { defectQuantity: 2, measurementUnit: 'adet' }), false)
assert.equal(exceedsHalt({ haltThreshold: 3 }, { defectQuantity: 5, measurementUnit: 'ton' }), false) // birim farklı
assert.equal(exceedsHalt({ haltThreshold: null }, { defectQuantity: 99, measurementUnit: 'adet' }), false)
const merged = mergedCards([
  { id: '1', defectId: 'd', facilityId: 'f', machineId: 'm', operationId: 'o', notes: 'a' },
  { id: '2', defectId: 'd', facilityId: 'f', machineId: 'm', operationId: 'o', notes: 'b', detectionMethod: 'MPI' },
  { id: '3', defectId: 'd', facilityId: 'f', machineId: 'm', operationId: 'o2', notes: null },
])
assert.equal(merged.length, 2)
assert.deepEqual(merged[0].notes, ['a', 'b'])
assert.deepEqual(merged[0].methods, ['MPI'])
const ph = (...urls: string[]) => urls.map((url) => ({ url }))
assert.deepEqual(addPhotos(ph('a', 'b', 'c'), ph('d', 'e', 'f', 'g')), { next: ph('a', 'b', 'c', 'd', 'e'), rejected: 2, duplicates: 0 })
assert.deepEqual(addPhotos([], ph('a')), { next: ph('a'), rejected: 0, duplicates: 0 })
assert.deepEqual(addPhotos(ph('1', '2', '3', '4', '5'), ph('x')), { next: ph('1', '2', '3', '4', '5'), rejected: 1, duplicates: 0 })
assert.ok('error' in parseDefectForm({ ...defectToForm(d1), photos: ph('1', '2', '3', '4', '5', '6') }, []))
// #9 Türkiye günü: UTC 22:30 = TR 01:30 ertesi gün (toISOString önceki günü verirdi)
assert.equal(todayTR(new Date('2026-10-25T22:30:00Z')), '2026-10-26')
assert.equal(todayTR(new Date('2026-10-25T20:59:00Z')), '2026-10-25') // TR 23:59
assert.equal(todayTR(new Date('2026-10-25T21:00:00Z')), '2026-10-26') // TR 00:00

// #7 sayısal doğrulama
assert.equal(numberError('Kapasite', '', { optional: true }), '')
assert.equal(numberError('Kapasite', '0', { optional: true }), 'Kapasite sıfırdan büyük olmalı.')
assert.equal(numberError('Kapasite', '-3', { optional: true }), 'Kapasite sıfırdan büyük olmalı.')
assert.equal(numberError('Kapasite', 'abc', { optional: true }), 'Kapasite sayı olmalı.')
assert.equal(numberError('Vardiya sayısı', '2.5', { integer: true }), 'Vardiya sayısı tam sayı olmalı.')
assert.equal(numberError('Vardiya sayısı', '5', { integer: true, max: 4 }), 'Vardiya sayısı en fazla 4 olabilir.')
assert.equal(numberError('Süre', '12,5'), '') // virgüllü ondalık
assert.equal(incidentQuantityError('0', ''), 'Hatalı miktar sıfırdan büyük olmalı.')
assert.equal(incidentQuantityError('', ''), 'Hatalı miktar zorunlu.')
assert.equal(incidentQuantityError('5', '3'), 'Hatalı miktar üretim miktarından büyük olamaz.')
assert.equal(incidentQuantityError('5', '0'), 'Üretilen miktar sıfırdan büyük olmalı.')
assert.equal(incidentQuantityError('3', '60'), '')

// #8 ürün kararı hatalı miktarı aşarsa kapatılamaz; 0.1 + 0.2 yanlış alarm vermez
const over = { ...done, dispositions: [{ ...done.dispositions[0], quantity: 4 }, { ...done.dispositions[1], quantity: 3 }] }
assert.deepEqual(closeBlockers(over), ['Ürün kararı toplamı hatalı miktarı 2 aşıyor'])
const flt = { ...done, defectQuantity: 0.3, dispositions: [{ ...done.dispositions[0], quantity: 0.1 }, { ...done.dispositions[1], quantity: 0.2 }] }
assert.deepEqual(closeBlockers(flt), [])

// #5 aynı hata aynı makinenin başka operasyonuna eklenebilir
const lib2: DefectLibrary = {
  ...lib,
  machines: [{ id: 'mk', code: 'MK', name: 'M', facilityId: 'f', operationIds: ['o1', 'o2'], isActive: true }, { id: 'mk0', code: 'MK0', name: 'M0', facilityId: 'f', isActive: true }],
  operations: [{ id: 'o1', code: 'O1', name: 'Bir' }, { id: 'o2', code: 'O2', name: 'İki' }],
  processCards: [{ id: 'c1', defectId: 'def-1', facilityId: 'f', machineId: 'mk', operationId: 'o1', notes: null }, { id: 'c2', defectId: 'def-4', facilityId: 'f', machineId: 'mk0', operationId: null, notes: null }],
}
assert.deepEqual(freeOperations(lib2, lib2.machines[0], 'def-1').map((o) => o.id), ['o2'])
assert.equal(canAddDefect(lib2, lib2.machines[0], 'def-1'), true) // o2 boş
assert.equal(canAddDefect(lib2, lib2.machines[0], 'def-3'), true)
assert.equal(canAddDefect(lib2, lib2.machines[1], 'def-4'), false) // operasyonsuz makinede kart var
assert.equal(canAddDefect(lib2, lib2.machines[1], 'def-1'), true)
lib2.processCards.push({ id: 'c3', defectId: 'def-1', facilityId: 'f', machineId: 'mk', operationId: 'o2', notes: null })
assert.equal(canAddDefect(lib2, lib2.machines[0], 'def-1'), false) // iki operasyon da dolu

// #16 aynı adette fotoğraf değişirse neyin değiştiği anlaşılır
assert.deepEqual(photoDiff(['a', 'b', 'c'], ['a', 'b', 'x']), { added: ['x'], removed: ['c'] })
assert.equal(photoChangeText(ph('a', 'b', 'c'), ph('a', 'b', 'x')), '3 → 3 fotoğraf (1 eklendi, 1 çıkarıldı)')
assert.equal(photoChangeText(ph('a', 'b'), ph('b', 'a')), '2 fotoğraf (sıra değişti)')
assert.equal(photoChangeText(ph('a'), ph('a', 'b')), '1 → 2 fotoğraf (1 eklendi)')
// #4 aynı resim iki kez eklenmez; eski kayıttaki çift kopyadan yalnız biri silinir
assert.deepEqual(addPhotos(ph('a'), ph('a', 'b', 'b')), { next: ph('a', 'b'), rejected: 0, duplicates: 2 })
assert.deepEqual(removeFirst(ph('a', 'b', 'a'), 'a'), ph('b', 'a'))
assert.deepEqual(removeFirst(ph('a'), 'z'), ph('a'))

// #6 bozuk ilişki: makinenin sahip olmadığı operasyon asla seçilmez
const mops = [{ id: 'o1' }, { id: 'o2' }]
assert.equal(pickOperation(mops, ['ESKI'], ''), '') // iki operasyon + yalnız eski kart => seçtir
assert.equal(pickOperation(mops, ['ESKI', 'o2'], ''), 'o2')
assert.equal(pickOperation(mops, ['o1', 'o2'], ''), '') // belirsiz => seçtir
assert.equal(pickOperation(mops, [], 'ESKI'), '') // seçilen makineye ait değilse düşer
assert.equal(pickOperation(mops, [], 'o1'), 'o1')
assert.equal(pickOperation([{ id: 'o9' }], ['ESKI'], ''), 'o9') // tek operasyon
assert.equal(pickOperation([], ['ESKI'], ''), '') // operasyonsuz makine: eski kart operasyonu kullanılmaz

// #1 sonuç null olunca kapatma engellenir (eski "etkili" artık geçerli sayılmaz)
assert.ok(closeBlockers({ ...done, effectivenessResult: null }).includes('Etkinlik kontrolü "etkili" olarak işaretlenmemiş'))
// #8 açıklamalı fotoğraf: boş alanlar kayda girmez, açıklama/tarih/tür doğrulanır, eski attachmentUrls okunur
assert.deepEqual(cleanPhoto({ url: 'u', caption: '  ', takenAt: '', kind: undefined }), { url: 'u' })
assert.deepEqual(cleanPhoto({ url: 'u', caption: ' iç yüzey ', takenAt: '2026-10-01', kind: 'nok' }), { url: 'u', caption: 'iç yüzey', takenAt: '2026-10-01', kind: 'nok' })
assert.equal(photosError([{ url: 'u', caption: 'x'.repeat(121) }], '2026-10-26'), 'Fotoğraf 1: açıklama en fazla 120 karakter olabilir.')
assert.equal(photosError([{ url: 'u', takenAt: '2026-10-27' }], '2026-10-26'), 'Fotoğraf 1: çekim tarihi gelecekte olamaz.')
assert.equal(photosError([{ url: 'u', takenAt: '2026-13-45' }], '2026-10-26'), 'Fotoğraf 1: çekim tarihi geçersiz.')
assert.equal(photosError([{ url: 'u', takenAt: '2026-10-26', kind: 'ok' }], '2026-10-26'), '')
assert.deepEqual(defectPhotos({ attachmentUrls: ['a', 'b'] }), ph('a', 'b'))
assert.deepEqual(defectPhotos({ attachments: [{ url: 'z', kind: 'ok' }], attachmentUrls: ['a'] }), [{ url: 'z', kind: 'ok' }])
// düzenlemede yalnız açıklama değişirse de "değişti" sayılır (adet aynı, url aynı)
const withPhoto = { ...d1, attachments: [{ url: 'u1' }] }
const edited = parseDefectForm({ ...defectToForm(withPhoto), photos: [{ url: 'u1', caption: 'yeni açıklama' }] }, [])
assert.ok('value' in edited)
assert.deepEqual(Object.keys(defectChanges(withPhoto, (edited as { value: Parameters<typeof defectChanges>[1] }).value, (_k, v) => String(JSON.stringify(v))).changedFields), ['attachments'])
// eski attachmentUrls kaydı, aynen formda açılıp kaydedilince değişiklik sayılmaz
const legacy = { ...d1, attachmentUrls: ['u1'] }
const same = parseDefectForm(defectToForm(legacy), [])
assert.deepEqual(Object.keys(defectChanges(legacy, (same as { value: Parameters<typeof defectChanges>[1] }).value, (_k, v) => String(v)).changedFields), [])
// ───────── management.ts ─────────
// #6 hat durdurma eşiği vardiya TOPLAMINA bakar
const mkInc = (o: { id: string; q: number; date?: string; shift?: number; unit?: string; machine?: string }) =>
  ({ id: o.id, machineId: o.machine ?? 'mac-1', defectId: 'def-1', defectQuantity: o.q, shiftDate: o.date ?? '2026-06-20', shift: o.shift ?? 1, status: 'open', measurementUnit: o.unit ?? 'adet' }) as Incident
const incs = [mkInc({ id: 'a', q: 2 }), mkInc({ id: 'b', q: 2 }), mkInc({ id: 'c', q: 5, shift: 2 }), mkInc({ id: 'd', q: 9, unit: 'ton' }), mkInc({ id: 'e', q: 1, date: '2026-06-21' }), mkInc({ id: 'f', q: 7, machine: 'mac-2' })]
const key1 = { machineId: 'mac-1', defectId: 'def-1', shiftDate: '2026-06-20', shift: 1 }
assert.equal(shiftTotal(incs, key1), 4) // yalnız aynı makine+hata+gün+vardiya ve adet birimi
assert.deepEqual(shiftHalt({ haltThreshold: 5 }, incs, { ...key1, defectQuantity: 1 }), { exceeds: true, threshold: 5, existing: 4, total: 5 }) // 4 + 1 = 5 >= 5
assert.equal(shiftHalt({ haltThreshold: 5 }, incs, { ...key1, defectQuantity: 0.5 }).exceeds, false)
assert.deepEqual(shiftHalt({ haltThreshold: 5 }, incs, { ...key1, id: 'a', defectQuantity: 2 }), { exceeds: false, threshold: 5, existing: 2, total: 4 }) // düzenlenen kayıt kendini ikinci kez saymaz
assert.equal(shiftHalt({ haltThreshold: 5 }, incs, { ...key1, shift: 2, defectQuantity: 1 }).total, 6) // 2. vardiya ayrı
assert.equal(shiftHalt({ haltThreshold: 5 }, incs, { ...key1, defectQuantity: 9, measurementUnit: 'ton' }).exceeds, false) // eşik adet için
assert.equal(shiftHalt({ haltThreshold: null }, incs, { ...key1, defectQuantity: 99 }).exceeds, false)
assert.equal(shiftHalt({ haltThreshold: 5 }, incs, { ...key1, machineId: 'mac-9', defectQuantity: 4 }).exceeds, false) // başka makine toplanmaz

// #5 olay düzeltme: yeni kayıtla aynı doğrulama
const f0 = { ...emptyIncidentForm('2026-06-20'), machineId: 'mac-1', defectId: 'def-1', defectQuantity: '3' }
assert.equal((parseIncidentForm({ ...f0, machineId: '' }, lib, { today: '2026-06-20' }) as { error: string }).error, 'Makine seçin.')
assert.equal((parseIncidentForm({ ...f0, shiftDate: '2026-06-21' }, lib, { today: '2026-06-20' }) as { error: string }).error, 'Tarih gelecekte olamaz.')
assert.equal((parseIncidentForm({ ...f0, shift: '4' }, lib, { today: '2026-06-20' }) as { error: string }).error, 'Vardiya 1 ile 3 arasında olmalı.')
assert.equal((parseIncidentForm({ ...f0, defectQuantity: '0' }, lib, { today: '2026-06-20' }) as { error: string }).error, 'Hatalı miktar sıfırdan büyük olmalı.')
const okForm = parseIncidentForm(f0, lib, { today: '2026-06-20' })
assert.ok('value' in okForm)
assert.equal((okForm as { value: { operationId: string | null; facilityId: string; defectQuantity: number } }).value.operationId, null) // makinede operasyon tanımı yok
// operasyonlu makine: seçilmeden kaydedilemez
const fMk = { ...f0, machineId: 'mk' }
assert.equal((parseIncidentForm(fMk, lib2, { today: '2026-06-20' }) as { error: string }).error, 'Operasyon seçin.')
assert.equal((parseIncidentForm({ ...fMk, operationId: 'ESKI' }, lib2, { today: '2026-06-20' }) as { error: string }).error, 'Operasyon seçin.') // makineye ait olmayan operasyon
assert.equal((parseIncidentForm({ ...fMk, operationId: 'o2' }, lib2, { today: '2026-06-20' }) as { value: { operationId: string } }).value.operationId, 'o2')
// düzeltmede ürün kararı toplamının altına inilemez, birim değişmez
const withDisp = { ...mkInc({ id: 'z', q: 5 }), dispositions: [{ id: 'x', type: 'scrap' as const, quantity: 4, reason: 'r', decidedBy: 'k', decidedAt: '' }] }
assert.equal((parseIncidentForm({ ...incidentToForm(withDisp), defectQuantity: '3' }, lib, { today: '2026-06-20', current: withDisp }) as { error: string }).error, 'Ürün kararı toplamı 4: hatalı miktar bunun altına düşürülemez (önce ürün kararlarını düzeltin).')
assert.equal((parseIncidentForm({ ...incidentToForm(withDisp), measurementUnit: 'ton' }, lib, { today: '2026-06-20', current: withDisp }) as { error: string }).error, 'Ürün kararı girilmiş olayın birimi değiştirilemez.')
assert.ok('value' in parseIncidentForm({ ...incidentToForm(withDisp), defectQuantity: '6' }, lib, { today: '2026-06-20', current: withDisp }))
// değişiklik özeti: yalnız değişenler; aynı kaydı değiştirmeden kaydetmek değişiklik sayılmaz
const sameEdit = parseIncidentForm(incidentToForm(withDisp), lib, { today: '2026-06-20', current: withDisp }) as { value: Parameters<typeof incidentChanges>[1] }
assert.deepEqual(incidentChanges(withDisp, sameEdit.value, (_k, v) => String(v)).changes, {})
const chg = parseIncidentForm({ ...incidentToForm(withDisp), defectQuantity: '6', operatorName: 'Ali' }, lib, { today: '2026-06-20', current: withDisp }) as { value: Parameters<typeof incidentChanges>[1] }
assert.deepEqual(incidentChanges(withDisp, chg.value, (_k, v) => String(v)).changes, { defectQuantity: { before: '5', after: '6' }, operatorName: { before: '—', after: 'Ali' } })

// #3 grup yönetimi (tek seviye)
const G = (id: string, name: string, sortOrder: number, isActive = true) => ({ id, code: 'GRP-' + id.toUpperCase(), name, parentId: null, sortOrder, isActive, defaultSeverity: 'major' as const })
const gs = [G('a', 'Boyutsal', 1), G('b', 'Malzeme', 2), G('c', 'Kaynak', 3), G('p', 'Pasif', 4, false)]
assert.deepEqual(sortedGroups([gs[2], gs[0], gs[3], gs[1]]).map((g) => g.id), ['a', 'b', 'c', 'p'])
assert.equal(groupEditError({ name: '' }, gs[0], gs), 'Grup adı zorunlu.')
assert.equal(groupEditError({ name: ' malzeme ' }, gs[0], gs), 'Bu adla başka bir grup var.')
assert.equal(groupEditError({ name: 'Boyutsal' }, gs[0], gs), '') // kendi adı çakışma sayılmaz
const glib = { ...lib2, groups: gs, defects: [{ id: 'd1', code: 'FC-1', name: 'x', groupId: 'a', defaultSeverity: 'major' as const, isActive: true }, { id: 'd2', code: 'FC-2', name: 'y', groupId: 'b', defaultSeverity: 'major' as const, isActive: false }] }
assert.deepEqual(groupDeactivateBlockers(glib, 'a'), ['Bu grupta 1 aktif hata kodu var (önce başka gruba taşıyın ya da pasife alın).'])
assert.deepEqual(groupDeactivateBlockers(glib, 'b'), []) // yalnız pasif kod var

// #4 tesis/makine/operasyon pasife alma engelleri
const flib = {
  ...lib2,
  facilities: [{ id: 'f', code: 'F', name: 'F', isActive: true }, { id: 'f0', code: 'F0', name: 'F0', isActive: false }],
  machines: [{ id: 'm1', code: 'M1', name: 'M1', facilityId: 'f', isActive: true }, { id: 'm2', code: 'M2', name: 'M2', facilityId: 'f', isActive: false }, { id: 'm3', code: 'M3', name: 'M3', facilityId: 'f0', isActive: false }],
  incidents: [{ ...mkInc({ id: 'i1', q: 1, machine: 'm1' }), operationId: 'o1' }, { ...mkInc({ id: 'i2', q: 1, machine: 'm1' }), status: 'closed', operationId: 'o2' }],
  processCards: [{ id: 'k', defectId: 'def-1', facilityId: 'f', machineId: 'm2', operationId: null, notes: null }],
}
assert.deepEqual(facilityDeactivateBlockers(flib, 'f'), ['Tesiste 1 aktif makine var (önce makineleri pasife alın).'])
assert.deepEqual(facilityDeactivateBlockers(flib, 'f0'), [])
assert.deepEqual(machineDeactivateBlockers(flib, 'm1'), ['Makinede 1 açık olay var (önce olayları kapatın).']) // kapalı olay engel değil
assert.deepEqual(machineDeactivateBlockers(flib, 'm2'), [])
assert.deepEqual(operationDeactivateBlockers(flib, 'o1'), ['Operasyonda 1 açık olay var (önce olayları kapatın).'])
assert.deepEqual(operationDeactivateBlockers(flib, 'o2'), [])
assert.deepEqual(machineActivateBlockers(flib, flib.machines[2]), ['Önce makinenin tesisini aktifleştirin.'])
assert.deepEqual(machineActivateBlockers(flib, flib.machines[1]), [])
assert.equal(machineFacilityChangeError(flib, flib.machines[0], 'f0'), 'Hata kartı ya da olayı olan makinenin tesisi değiştirilemez.')
assert.equal(machineFacilityChangeError(flib, flib.machines[2], 'f'), '') // kayıtsız makine taşınabilir
assert.equal(machineFacilityChangeError(flib, flib.machines[0], 'f'), '') // tesis aynıysa sorun yok
// pasif operasyon makinenin seçeneklerinde görünmez
assert.deepEqual(machineOperations({ ...lib2, operations: [{ id: 'o1', code: 'O1', name: 'Bir' }, { id: 'o2', code: 'O2', name: 'İki', isActive: false }] }, lib2.machines[0]).map((o) => o.id), ['o1'])

// #1/#2 proses kartı satırları (operasyon bazında) ve düzenleme kuralı
const clib: DefectLibrary = { ...lib2, processCards: [
  { id: 'c1', defectId: 'def-1', facilityId: 'f', machineId: 'mk', operationId: 'o1', notes: 'a', detectionMethod: 'MPI' },
  { id: 'c1b', defectId: 'def-1', facilityId: 'f', machineId: 'mk', operationId: 'o1', notes: 'b' }, // çift kart: tek satıra birleşir
  { id: 'c2', defectId: 'def-1', facilityId: 'f', machineId: 'mk', operationId: 'o2', notes: null },
  { id: 'c3', defectId: 'def-3', facilityId: 'f', machineId: 'mk', operationId: 'ESKI', notes: null }, // bozuk ilişki
] }
const crow = buildCardRows(clib, 'mk')
assert.deepEqual(crow.map((r) => [r.defect.code, r.operationId, r.cardIds.length, r.stale]), [['FC-001', 'o1', 2, false], ['FC-001', 'o2', 1, false], ['FC-003', 'ESKI', 1, true]])
assert.deepEqual(crow[0].notes, ['a', 'b'])
assert.deepEqual(crow[0].methods, ['MPI'])
const mkM = clib.machines.find((m) => m.id === 'mk')!
assert.equal(cardEditError(clib, mkM, crow[0], 'o2'), 'Bu hata bu makine/operasyon için zaten tanımlı.')
assert.equal(cardEditError(clib, mkM, crow[0], 'o1'), '') // değişmeyen operasyon (yalnız not/yöntem düzenleniyor)
assert.equal(cardEditError(clib, mkM, crow[0], null), 'Operasyon seçin.')
assert.equal(cardEditError(clib, mkM, crow[0], 'ESKI'), 'Seçilen operasyon bu makineye ait değil.')
assert.equal(cardEditError(clib, mkM, crow[2], 'o1'), '') // bozuk operasyonlu FC-003 kartı geçerli bir operasyona taşınabilir (FC-003/o1 yok)

console.log('ok')

// ───────── inceleme düzeltmeleri ─────────
// ürün kararı kalanı ondalık hatasız
assert.equal(remainingQuantity({ defectQuantity: 0.3, dispositions: [{ id: 'a', type: 'scrap', quantity: 0.1, reason: 'x', decidedBy: 'x', decidedAt: '' }] }), 0.2)
// takvimde olmayan gün
assert.equal(isRealDate('2026-02-30'), false)
assert.equal(isRealDate('2026-02-28'), true)
assert.equal(isRealDate('2026-6-1'), false)
// adet birimi tam sayı; ondalık için ton/kg; mevcut kaydın değişmeyen ondalığı korunur; çok büyük değer reddedilir
const pf = (o: object) => parseIncidentForm({ ...f0, ...o }, lib, { today: '2026-06-20' }) as { error?: string; value?: { defectQuantity: number } }
assert.equal(pf({ defectQuantity: '2.5' }).error, 'Adet birimi tam sayı olmalı (ondalık için ton, kg ya da metre seçin).')
assert.equal(pf({ defectQuantity: '2.5', measurementUnit: 'kg' }).value?.defectQuantity, 2.5)
assert.equal(pf({ defectQuantity: '5', totalProduced: '10.5' }).error, 'Üretilen miktar adet biriminde tam sayı olmalı.')
assert.equal(pf({ defectQuantity: '1e12', measurementUnit: 'ton' }).error, 'Miktar çok büyük (en fazla 1.000.000.000).')
assert.equal(pf({ shiftDate: '2026-02-30' }).error, 'Tarih geçersiz.')
// eşik tam sayı
assert.equal((parseDefectForm({ ...emptyDefectForm, name: 'Z', groupId: 'g', haltThreshold: '2.5' }, []) as { error: string }).error, 'Hat durdurma eşiği tam sayı olmalı (adet).')
// vardiya üst sınırı tesisin vardiya sayısından
const slib = { ...lib, facilities: [{ id: 'f4', code: 'F4', name: 'F4', isActive: true, shiftCount: 4 }], machines: [{ id: 'm4', code: 'M4', name: 'M4', facilityId: 'f4', isActive: true }] } as unknown as DefectLibrary
assert.equal(maxShiftOf(slib, 'm4'), 4)
assert.equal(maxShiftOf(lib, 'mac-1'), 3) // tesis tanımı yoksa 3
assert.equal(maxShiftOf({ ...slib, facilities: [{ ...slib.facilities[0], shiftCount: 2 }] } as DefectLibrary, 'm4'), 2)
assert.equal((parseIncidentForm({ ...f0, machineId: 'm4', shift: '4' }, slib, { today: '2026-06-20' }) as { error?: string }).error, undefined)
// hata kodu pasife alma/aktifleştirme engelleri
const dlib = { ...lib, groups: [{ id: 'gp', code: 'GRP-P', name: 'Pasif Grup', parentId: null, sortOrder: 1, isActive: false, defaultSeverity: 'major' }], defects: [{ id: 'dx', code: 'FC-X', name: 'x', groupId: 'gp', defaultSeverity: 'major', isActive: false }, ...lib.defects], incidents: [{ id: 'i9', defectId: 'def-1', machineId: 'mac-1', status: 'open', defectQuantity: 1, shiftDate: '2026-06-20' }] } as unknown as DefectLibrary
assert.deepEqual(defectActivateBlockers(dlib, 'dx'), ['Önce "Pasif Grup" grubunu aktifleştirin.'])
assert.deepEqual(defectActivateBlockers(dlib, 'def-1'), [])
assert.deepEqual(defectDeactivateBlockers(dlib, 'def-1'), ['Bu hata kodunun 1 açık olayı var (önce olayları kapatın).'])
assert.deepEqual(defectDeactivateBlockers(dlib, 'def-3'), [])
// pasif (artık makinenin listesinde olmayan) operasyon: dokunulmayan operasyon düzeltmede korunur
const plib = { ...lib, machines: [{ id: 'mp', code: 'MP', name: 'MP', facilityId: 'f', isActive: true, operationIds: ['op1'] }], operations: [{ id: 'op1', code: 'O1', name: 'Eski', isActive: false, machineIds: ['mp'] }], facilities: [] } as unknown as DefectLibrary
const pinc = { id: 'ip', machineId: 'mp', facilityId: 'f', operationId: 'op1', defectId: 'def-1', defectQuantity: 5, shiftDate: '2026-06-20', shift: 1, status: 'open', measurementUnit: 'adet' } as unknown as Incident
const pres = parseIncidentForm({ ...incidentToForm(pinc), operatorName: 'Ali' }, plib, { today: '2026-06-26', current: pinc }) as { value: Parameters<typeof incidentChanges>[1] }
assert.deepEqual(Object.keys(incidentChanges(pinc, pres.value, (_k, v) => String(v)).changes), ['operatorName']) // operasyon silinmez
assert.equal(cardEditError(plib, plib.machines[0], { defect: plib.defects[0], operationId: 'op1', cardIds: ['c1'] }, 'op1'), '') // değişmeyen pasif operasyonla not düzeltilebilir
// arama: aksansız, büyük/küçük harf, çift boşluk, kod ayracı
for (const q of ['yüzey', 'YÜZEY', 'yuzey', 'YUZEY', 'cap', 'CAP', '  yüzey  ', 'kaynak  çatlak', 'fc 003', 'FC003', 'fc-003', 'ısıl', 'ISIL']) {
  const hay = q.toLowerCase().includes('fc') ? 'FC-003 Yüzey' : q.toLowerCase().includes('kaynak') ? 'Kaynak Çatlak' : q.toLowerCase().includes('sıl') || q.toLowerCase().includes('isil') ? 'Isıl işlem' : 'Çap toleransı Yüzey çizigi'
  assert.equal(searchMatches(hay, q), true, q)
}
assert.equal(searchMatches('Yüzey çizigi', 'kaynak'), false)
assert.equal(searchMatches('Yüzey çizigi', ''), true)
console.log('inceleme düzeltmeleri ok')
