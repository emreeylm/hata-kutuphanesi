// Şiddet alanı: tıklayınca "Risk Değerlendirmesi" penceresi açılır (5x5 tablo + olasılık/şiddet listeleri + risk skoru).
// Uygula'ya basınca olasılık ve şiddet forma yazılır; kritik/majör/minör kademesi risk düzeyinden türer.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Select } from './select'
import { Icon } from './icons'
import { Badge, Button, Field, Modal, SeverityBadge, inputCls } from './ui'
import { impactLabels, likelihoodLabels, riskLevel, riskScore, type Severity } from './machineDefects'

type Value = { severityScore: string; likelihood: string; defaultSeverity: Severity }

// readOnly: katalog satırının detayında yalnız görüntüleme (tablo ve değerler değişmez, Uygula yok); compact: kutu yerine satır içi düğme
export const RiskField = ({ value, title, showSeverity = true, readOnly = false, compact = false, onApply }: { value: Value; title: string; showSeverity?: boolean; readOnly?: boolean; compact?: boolean; onApply?: (v: { severityScore: string; likelihood: string }) => void }) => {
  const [open, setOpen] = useState(false)
  const [lik, setLik] = useState(value.likelihood)
  const [imp, setImp] = useState(value.severityScore)
  const done = !!value.likelihood && !!value.severityScore
  const score = lik && imp ? riskScore(Number(lik), Number(imp)) : null
  const level = score != null ? riskLevel(score) : null
  const openIt = () => { setLik(value.likelihood); setImp(value.severityScore); setOpen(true) }

  return (
    <>
      {compact && !done ? (
        <span className="text-muted">Risk değerlendirmesi yapılmadı</span>
      ) : compact ? (
        <button type="button" onClick={openIt} aria-haspopup="dialog" className="text-sm text-accent underline decoration-dotted underline-offset-2 hover:no-underline">Şiddet tablosunu gör</button>
      ) : (
        <button type="button" onClick={openIt} aria-haspopup="dialog" className={`${inputCls} !h-[38px] !py-0 flex items-center justify-between gap-2 text-left`}>
        <span className="flex min-w-0 items-center gap-2">
          {(done || showSeverity) && <SeverityBadge s={value.defaultSeverity} />}
          <span className={`truncate ${done ? 'text-xs' : 'text-muted'}`}>
            {done ? `Olasılık ${value.likelihood} × Şiddet ${value.severityScore} = ${riskScore(Number(value.likelihood), Number(value.severityScore))}` : showSeverity ? 'Risk değerlendirmesi yapılmadı' : '— Seçiniz —'}
          </span>
        </span>
        <Icon name="chevron" size={14} />
        </button>
      )}
      {open && createPortal(
        <Modal wide title="Risk Değerlendirmesi" subtitle={title} onClose={() => setOpen(false)}>
          <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
            <div>
              <div className="flex">
                <div className="flex w-5 items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-muted">Olasılık →</span></div>
                <div className="grid grid-cols-[1rem_repeat(5,3rem)] gap-1.5">
                  {[5, 4, 3, 2, 1].map((l) => (
                    <div key={l} className="contents">
                      <div className="flex items-center justify-center text-xs text-muted">{l}</div>
                      {[1, 2, 3, 4, 5].map((s) => {
                        const on = Number(lik) === l && Number(imp) === s
                        return (
                          <button key={s} type="button" disabled={readOnly} onClick={() => { setLik(String(l)); setImp(String(s)) }} aria-label={`Olasılık ${l}, şiddet ${s}: ${l * s}`} aria-pressed={on}
                            className={`h-12 rounded-lg border text-sm font-bold ${riskLevel(l * s).cell} ${on ? 'ring-2 ring-accent' : 'hover:brightness-110'} disabled:cursor-default disabled:hover:brightness-100`}>
                            {l * s}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                  <div />
                  {[1, 2, 3, 4, 5].map((s) => <div key={s} className="text-center text-xs text-muted">{s}</div>)}
                </div>
              </div>
              <div className="ml-5 mt-1 pl-4 text-[10px] font-semibold uppercase tracking-wider text-muted">Şiddet →</div>
            </div>
            <div className="min-w-0 space-y-3">
              <Field label="Olasılık *">
                <Select disabled={readOnly} value={lik} onChange={(e) => setLik(e.target.value)} className={inputCls}>
                  <option value="">— Seçiniz —</option>
                  {likelihoodLabels.map((t, i) => <option key={i} value={String(i + 1)}>{i + 1} — {t}</option>)}
                </Select>
              </Field>
              <Field label="Şiddet *">
                <Select disabled={readOnly} value={imp} onChange={(e) => setImp(e.target.value)} className={inputCls}>
                  <option value="">— Seçiniz —</option>
                  {impactLabels.map((t, i) => <option key={i} value={String(i + 1)}>{i + 1} — {t}</option>)}
                </Select>
              </Field>
              {level && score != null ? (
                <>
                  <div className="text-sm">Risk skoru: <Badge cls={level.cls}>{score} · {level.label}</Badge> <SeverityBadge s={level.severity} /></div>
                  <p className="text-sm text-muted">{level.advice}</p>
                </>
              ) : <p className="text-sm text-muted">Olasılık ve şiddeti seçin ya da tablodan bir kutuya tıklayın.</p>}
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            {!readOnly && <Button type="button" disabled={!level} onClick={() => { onApply?.({ likelihood: lik, severityScore: imp }); setOpen(false) }}>Uygula</Button>}
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{readOnly ? 'Kapat' : 'Vazgeç'}</Button>
          </div>
        </Modal>,
        document.body,
      )}
    </>
  )
}
