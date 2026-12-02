import { isEscape, type DefectLibrary, type Severity } from '../machineDefects'
import { Card, PageHeader, Stat, linkedDefectIds, severityMeta } from '../ui'

const refMap = [
  ['M11', 'NCR / Uygunsuzluk', 'NCR açılırken hata kodu zorunlu seçimi', 'M20 → M11 (salt okunur)'],
  ['M10', 'Şikayet & Aksiyon', 'Şikayet kaydında hata türü sınıflandırması', 'M20 → M10 (salt okunur)'],
  ['M14', 'Tedarikçi Kalite', 'Tedarikçi kaynaklı NCR hata kodu', 'M20 → M14 (salt okunur)'],
  ['M4', 'Process FMEA', 'FMEA hata modu ile katalog kodu eşleştirmesi', 'M20 ↔ M4 (çift yönlü)'],
  ['M5', 'Kontrol Planları', 'Kritik hata kodlarının kontrol noktası tanımı', 'M20 → M5 (aktar)'],
  ['M16', 'SPC ve MSA', 'Kontrol dışı noktada hata kodu önerisi', 'M16 → M20 → M11'],
  ['M19', 'Problem Çözme', 'Pareto analizinde hata kodu frekansı', 'M20 → M19'],
  ['M3', 'Sapma Onay', 'Saha hata bildirimleri', 'M20 → M3'],
]

export const SummaryPage = ({ lib }: { lib: DefectLibrary }) => {
  const active = lib.defects.filter((d) => d.isActive)
  const linked = linkedDefectIds(lib)
  const linkedActive = active.filter((d) => linked.has(d.id)).length
  const pct = active.length ? Math.round((linkedActive / active.length) * 100) : 0
  const activeMachines = lib.machines.filter((m) => m.isActive)
  const machinesWithDefects = new Set(lib.processCards.map((c) => c.machineId).filter((id) => activeMachines.some((m) => m.id === id))).size
  const bySeverity = (['critical', 'major', 'minor'] as Severity[]).map((s) => [s, active.filter((d) => d.defaultSeverity === s).length] as const)

  const escapes = lib.incidents.filter(isEscape).length

  // En sık görülen hata kodları (olay kayıtlarından) — Pareto'nun ilk adımı
  const freq = new Map<string, number>()
  lib.incidents.forEach((i) => freq.set(i.defectId, (freq.get(i.defectId) ?? 0) + 1))
  const top = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const maxFreq = top[0]?.[1] ?? 1

  return (
    <>
      <PageHeader title="Gösterge Paneli" sub="Fabrika hata kataloğu genel durumu ve modül referans haritası" />
      <div className="mb-5 responsive-grid-5">
        <Stat label="Aktif hata kodu" badge="Aktif" value={active.length} />
        <Stat label="Proses eşleşmesi" badge="Eşleşme" value={`%${pct}`} sub={`${linkedActive} / ${active.length} eşleşmiş`} tone="green" />
        <Stat label="Hata profili olan makine" badge="Makine" value={`${machinesWithDefects} / ${activeMachines.length}`} tone="blue" />
        <Stat label="Açık olay" badge="Açık" value={lib.incidents.filter((i) => i.status !== 'closed').length} sub="İşlemdekiler dahil" tone="orange" />
        <Stat label="Müşteriye kaçan hata" badge="Sızıntı" value={escapes} sub={`${lib.incidents.length} olaydan`} tone="red" />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card title="Şiddet Dağılımı" className="p-0">
          <div className="space-y-3 p-4">
            {bySeverity.map(([s, n]) => (
              <div key={s}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{severityMeta[s].label}</span>
                  <span className="text-muted">{n} · %{active.length ? Math.round((n / active.length) * 100) : 0}</span>
                </div>
                <div className="h-2 rounded-full bg-raised">
                  <div className={`h-2 rounded-full ${severityMeta[s].cls.split(' ')[0].replace('/15', '')}`} style={{ width: `${active.length ? (n / active.length) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="En Sık Görülen Hatalar (olay kayıtları)">
          <div className="space-y-3 p-4">
            {top.length === 0 && <div className="text-sm text-muted">Olay kaydı yok.</div>}
            {top.map(([id, n]) => {
              const d = lib.defects.find((x) => x.id === id)
              return (
                <div key={id}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span><span className="font-mono text-accent">{d?.code}</span> {d?.name}</span>
                    <span className="text-muted">{n}</span>
                  </div>
                  <div className="h-2 rounded-full bg-raised">
                    <div className="h-2 rounded-full bg-accent" style={{ width: `${(n / maxFreq) * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      <Card title="Modül Referans Haritası">
        <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
          {refMap.map(([code, name, desc, flow]) => (
            <div key={code} className="rounded-lg border border-line bg-raised p-3">
              <div className="font-mono text-xs text-accent">{code}</div>
              <div className="font-medium">{name}</div>
              <div className="mt-1 text-xs text-muted">{desc}</div>
              <div className="mt-2 font-mono text-[11px] text-muted">{flow}</div>
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}
