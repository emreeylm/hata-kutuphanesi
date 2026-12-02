// Olay formu alanları: yeni kayıt ve temel bilgi düzeltmesi aynı alanları ve aynı doğrulamayı (parseIncidentForm) kullanır.
import { Select } from '../select'
import { MultiSelect } from '../multiselect'
import { TreeSelect } from '../treeselect'
import { machineOperations, pickOperation, chromeSteps, coldDrawSteps, peelingSteps, stepLabel, sourceLabels, stageLabels, stages, todayTR, type DefectLibrary, type Incident, type Source, type Stage } from '../machineDefects'
import { maxShiftOf, shiftHalt, type IncidentForm } from '../management'
import { Field, inputCls } from '../ui'

// multi: yeni kayıtta birden çok hata seçilebilir (her hata için ayrı olay kaydı açılır, hatalı miktar hata başına girilir)
export type MultiDefects = { ids: string[]; setIds: (ids: string[]) => void; qty: Record<string, string>; setQty: (q: Record<string, string>) => void }
type Props = { lib: DefectLibrary; f: IncidentForm; setF: (f: IncidentForm) => void; current?: Incident; multi?: MultiDefects }

export const IncidentFields = ({ lib, f, setF, current, multi }: Props) => {
  const set = (k: keyof IncidentForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const machine = lib.machines.find((m) => m.id === f.machineId)
  // Pasif makine/hata yeni seçilemez; düzeltilen olayın kendi (pasifleşmiş) değeri listede kalır
  const machines = lib.machines.filter((m) => m.isActive || m.id === current?.machineId)
  const activeDefects = lib.defects.filter((d) => d.isActive || d.id === current?.defectId)
  const profileIds = new Set(lib.processCards.filter((c) => c.machineId === f.machineId).map((c) => c.defectId))
  const inProfile = activeDefects.filter((d) => profileIds.has(d.id))
  const others = activeDefects.filter((d) => !profileIds.has(d.id))

  // Operasyon kullanıcıya seçtirilir; tek seçenek ya da hata makinede tek operasyona bağlıysa kendiliğinden gelir
  const ops = machine ? machineOperations(lib, machine) : []
  const linkedOps = lib.processCards.filter((c) => c.machineId === f.machineId && c.defectId === f.defectId && c.operationId).map((c) => c.operationId as string)
  const operationValue = pickOperation(ops, linkedOps, f.operationId)

  return (
    <>
      <Field label="Makine *" className="md:col-span-2">
        <Select required value={f.machineId} onChange={(e) => setF({ ...f, machineId: e.target.value, operationId: '' })} className={inputCls}>
          <option value="">— Seçiniz —</option>
          {machines.map((m) => <option key={m.id} value={m.id}>{m.name}{m.isActive ? '' : ' (pasif)'}</option>)}
        </Select>
      </Field>
      <Field label={multi ? 'Hata * (birden fazla seçilebilir)' : 'Hata *'} className="md:col-span-2">
        {multi ? (
          <MultiSelect
            aria-label="Hata"
            placeholder="Hata kodu seçiniz"
            options={[...inProfile.map((d) => ({ id: d.id, label: `${d.code} — ${d.name}`, group: 'Bu makinenin hata profili' })), ...others.map((d) => ({ id: d.id, label: `${d.code} — ${d.name}`, group: inProfile.length ? 'Diğer hata kodları' : 'Hata kodları' }))]}
            value={multi.ids}
            onChange={(ids) => { multi.setIds(ids); setF({ ...f, defectId: ids[0] ?? '' }) }}
          />
        ) : (
        <Select required value={f.defectId} onChange={set('defectId')} className={inputCls}>
          <option value="">— Seçiniz —</option>
          {inProfile.length > 0 && (
            <optgroup label="Bu makinenin hata profili">
              {inProfile.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
            </optgroup>
          )}
          <optgroup label={inProfile.length ? 'Diğer hata kodları' : 'Hata kodları'}>
            {others.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
          </optgroup>
        </Select>
        )}
      </Field>
      <Field label="Tarih"><input type="date" max={todayTR()} value={f.shiftDate} onChange={set('shiftDate')} className={inputCls} /></Field>
      <Field label="Vardiya">
        <Select value={f.shift} onChange={set('shift')} className={inputCls}>
          {Array.from({ length: maxShiftOf(lib, f.machineId, current) }, (_, n) => n + 1).map((s) => <option key={s}>{s}</option>)}
        </Select>
      </Field>
      {multi && multi.ids.length > 1 ? (
        multi.ids.map((id) => (
          <Field key={id} label={`Hatalı miktar — ${lib.defects.find((d) => d.id === id)?.code ?? id} *`}>
            <input required type="number" min="0" step="any" inputMode="decimal" value={multi.qty[id] ?? ''} onChange={(e) => multi.setQty({ ...multi.qty, [id]: e.target.value })} className={inputCls} />
          </Field>
        ))
      ) : (
        <Field label="Hatalı miktar *"><input required type="number" min="0" step="any" inputMode="decimal" value={f.defectQuantity} onChange={set('defectQuantity')} className={inputCls} /></Field>
      )}
      <Field label="Üretilen miktar"><input type="number" min="0" step="any" inputMode="decimal" value={f.totalProduced} onChange={set('totalProduced')} className={inputCls} /></Field>
      <Field label="Birim">
        <Select value={f.measurementUnit} onChange={set('measurementUnit')} className={inputCls}>
          {['adet', 'ton', 'kg', 'metre'].map((u) => <option key={u}>{u}</option>)}
        </Select>
      </Field>
      <Field label="Operatör"><input value={f.operatorName} onChange={set('operatorName')} className={inputCls} /></Field>
      <Field label="Açıklama" className="md:col-span-2"><input value={f.description} onChange={set('description')} className={inputCls} /></Field>
      <Field label="Döküm (heat) no"><input value={f.heatNo} onChange={set('heatNo')} className={inputCls} /></Field>
      <Field label="Parti no"><input value={f.lotNo} onChange={set('lotNo')} className={inputCls} /></Field>
      <Field label="Sertifika no"><input value={f.certificateNo} onChange={set('certificateNo')} className={inputCls} /></Field>
      <div />
      <Field label="Hata kaynağı" className="md:col-span-2">
        <TreeSelect
          aria-label="Hata kaynağı"
          emptyLabel="— Bilinmiyor —"
          value={f.originStage}
          onChange={(v) => setF({ ...f, originStage: v })}
          display={(id) => sourceLabels[id as Source] ?? id}
          options={[
            { id: 'soguk_cekme', label: 'Soğuk Çekme Hattı', children: coldDrawSteps.map((st) => ({ id: st, label: stepLabel(st) })) },
            { id: 'kabuk_soyma', label: 'Kabuk Soyma Hattı', children: peelingSteps.map((st) => ({ id: st, label: stepLabel(st) })) },
            { id: 'krom_kaplama', label: 'Krom Kaplama Hattı', children: chromeSteps.map((st) => ({ id: st, label: stepLabel(st) })) },
            { id: 'testere', label: 'Testere' },
            { id: 'induksiyon', label: 'İndüksiyon' },
            { id: 'tedarikci', label: 'Tedarikçi / Hammadde' },
            { id: 'sevkiyat', label: 'Sevkiyat' },
          ]}
        />
      </Field>
      <Field label="Yakalandığı aşama" className="md:col-span-2">
        <Select value={f.detectedStage} onChange={set('detectedStage')} className={inputCls}>
          <option value="">— Seçiniz —</option>
          {stages.map((s: Stage) => <option key={s} value={s}>{stageLabels[s]}</option>)}
        </Select>
      </Field>
      <Field label="Anlık aksiyon" className="md:col-span-4"><input value={f.immediateAction} onChange={set('immediateAction')} className={inputCls} /></Field>
    </>
  )
}

// Vardiya toplamına göre hat durdurma uyarısı (forma girilen değerlerle; düzeltmede kayıt kendini saymaz)
export const HaltNotice = ({ lib, f, current }: { lib: DefectLibrary; f: IncidentForm; current?: Incident }) => {
  const defect = lib.defects.find((d) => d.id === f.defectId)
  const q = Number(f.defectQuantity.replace(',', '.'))
  if (!defect || !f.machineId || !f.defectQuantity || !(q >= 0)) return null
  const h = shiftHalt(defect, lib.incidents, { id: current?.id, machineId: f.machineId, defectId: f.defectId, shiftDate: f.shiftDate, shift: f.shift, defectQuantity: q, measurementUnit: f.measurementUnit })
  if (!h.exceeds) return null
  return (
    <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400 md:col-span-4">
      Hat durdurma eşiği aşıldı: {defect.code} için vardiya toplamı {h.total} adet (bu vardiyada daha önce {h.existing}), eşik {h.threshold} adet. Hattı durdurun.
      {defect.autoNcr && ' Bu kod için otomatik NCR tanımlı (NCR modülü henüz bu projede yok, NCR no elle girilmeli).'}
    </div>
  )
}
