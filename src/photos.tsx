// Fotoğraf alanı: en fazla MAX_PHOTOS adet; seçilen resimler tarayıcıda küçültülüp JPEG'e çevrilir (kayıt boyutu küçük kalsın).
import { useEffect, useRef, useState } from 'react'
import { useFocusTrap } from './a11y'
import { MAX_PHOTOS, addPhotos, photoKindLabels, removeFirst, todayTR, type Photo, type PhotoKind } from './machineDefects'
import { Select } from './select'
import { Icon } from './icons'

const MAX_SIDE = 1280
const MAX_FILE_MB = 15

// HEIC/HEIF (iPhone fotoğrafları): Chrome yerel olarak çözemez, kütüphane ancak gerektiğinde yüklenir (wasm, ~1 MB+)
const looksHeic = (f: File) => /\.hei[cf]$/i.test(f.name) || /^image\/hei[cf]/i.test(f.type)

const decodable = async (file: File): Promise<Blob> => {
  if (!looksHeic(file)) return file
  const { heicTo } = await import('heic-to')
  return heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
}

const shrink = (file: File) =>
  new Promise<string>((resolve, reject) => {
    decodable(file).then((blob) => draw(blob, file.name, resolve, reject), (e) => reject(new Error(`${file.name} dönüştürülemedi: ${(e as Error)?.message ?? 'HEIC okunamadı'}`)))
  })

const draw = (file: Blob, name: string, resolve: (s: string) => void, reject: (e: Error) => void) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff' // şeffaf PNG siyaha dönmesin
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(img, 0, 0, c.width, c.height)
    URL.revokeObjectURL(url)
    resolve(c.toDataURL('image/jpeg', 0.82))
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    reject(new Error(`${name} okunamadı (desteklenmeyen biçim olabilir).`))
  }
  img.src = url
}

type PhotoUpdate = (prev: Photo[]) => Photo[]

const smallInput = 'library-input block w-full px-2 py-1 text-xs outline-none'

// onChange güncelleme FONKSİYONU alır (prev => next): resim hazırlanırken (async) formda başka şey değişmiş/silinmiş olabilir,
// eski kopyayla ezmek yerine o anki en güncel listeye uygulanır. onBusyChange: hazırlanırken form Kaydet'i kilitler.
export const PhotoField = ({ photos, onChange, onBusyChange }: { photos: Photo[]; onChange: (update: PhotoUpdate) => void; onBusyChange?: (busy: boolean) => void }) => {
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef(photos)
  latest.current = photos
  const working = useRef(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [big, setBig] = useState<Photo | null>(null)
  const full = photos.length >= MAX_PHOTOS
  const today = todayTR()

  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange])
  useEffect(() => () => onBusyChange?.(false), [onBusyChange])

  const add = async (files: FileList | File[]) => {
    const list = Array.from(files)
    if (!list.length || working.current) return
    working.current = true
    setNote('')
    setBusy(true)
    const ok: Photo[] = []
    const problems: string[] = []
    try {
      for (const f of list) {
        if (!f.type.startsWith('image/') && !looksHeic(f)) problems.push(`${f.name}: resim değil`)
        else if (f.size > MAX_FILE_MB * 1024 * 1024) problems.push(`${f.name}: ${MAX_FILE_MB} MB'dan büyük`)
        else
          try {
            // Çekim tarihi önerisi: dosyanın son değişiklik günü (bugünden ileri olamaz); kullanıcı değiştirebilir
            const taken = f.lastModified ? todayTR(new Date(f.lastModified)) : today
            ok.push({ url: await shrink(f), takenAt: taken > today ? today : taken })
          } catch (e) {
            problems.push((e as Error).message)
          }
      }
      // Sınır ve tekrar, hazırlık bittiği andaki güncel listeye göre (bu sırada fotoğraf silinmiş olabilir)
      const { rejected, duplicates } = addPhotos(latest.current, ok)
      onChange((prev) => addPhotos(prev, ok).next)
      if (duplicates) problems.push(`${duplicates} fotoğraf zaten ekli, tekrar eklenmedi`)
      if (rejected) problems.push(`${rejected} fotoğraf eklenmedi: en fazla ${MAX_PHOTOS} fotoğraf`)
      setNote(problems.join(' · '))
    } finally {
      working.current = false
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const patch = (url: string, change: Partial<Photo>) => onChange((prev) => prev.map((p) => (p.url === url ? { ...p, ...change } : p)))

  return (
    <div className="md:col-span-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
        Fotoğraflar <span className="normal-case tracking-normal">({photos.length} / {MAX_PHOTOS})</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-3">
        {photos.map((p, n) => (
          <div key={p.url.slice(-48) + n} className="w-60 rounded-lg border border-strong p-2">
            <div className="group relative h-28 overflow-hidden rounded-md">
              <button type="button" onClick={() => setBig(p)} className="h-full w-full" aria-label={`Fotoğraf ${n + 1} büyüt`}>
                <img src={p.url} alt={p.caption || `Hata fotoğrafı ${n + 1}`} className="h-full w-full object-cover" />
              </button>
              <button
                type="button"
                aria-label={`Fotoğraf ${n + 1} kaldır`}
                title="Kaldır"
                onClick={() => onChange((prev) => removeFirst(prev, p.url))}
                className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <Icon name="x" size={12} />
              </button>
            </div>
            <div className="mt-2 space-y-1.5">
              <input aria-label={`Fotoğraf ${n + 1} açıklama`} value={p.caption ?? ''} maxLength={120} placeholder="Açıklama (ör. çatlak iç yüzeyde)" onChange={(e) => patch(p.url, { caption: e.target.value })} className={smallInput} />
              <div className="space-y-1.5">
                <input aria-label={`Fotoğraf ${n + 1} çekim tarihi`} type="date" max={today} value={p.takenAt ?? ''} onChange={(e) => patch(p.url, { takenAt: e.target.value || undefined })} className={smallInput} />
                <Select aria-label={`Fotoğraf ${n + 1} türü`} value={p.kind ?? ''} onChange={(e) => patch(p.url, { kind: (e.target.value || undefined) as PhotoKind | undefined })} className={smallInput}>
                  <option value="">Tür —</option>
                  <option value="ok">{photoKindLabels.ok}</option>
                  <option value="nok">{photoKindLabels.nok}</option>
                </Select>
              </div>
            </div>
          </div>
        ))}
        {!full && (
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              add(e.dataTransfer.files)
            }}
            className={`grid h-28 w-40 place-items-center rounded-lg border-2 border-dashed text-center text-xs transition ${
              drag ? 'border-accent bg-accent/10 text-accent' : 'border-strong text-muted hover:border-accent hover:text-accent'
            } disabled:opacity-50`}
          >
            <span className="flex flex-col items-center gap-1">
              <Icon name="plus" size={18} />
              {busy ? 'Hazırlanıyor…' : 'Fotoğraf ekle'}
            </span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => e.target.files && add(e.target.files)} />
      {note && <div role="status" className="mt-2 text-xs text-amber-600 dark:text-amber-400">{note}</div>}
      {big && <Lightbox photo={big} onClose={() => setBig(null)} />}
    </div>
  )
}

// Büyük görünüm: odak kapat düğmesine gelir, Tab pencere içinde kalır, Esc/dışarı tıklama kapatır, kapanınca odak küçük resme döner
export const Lightbox = ({ photo, onClose }: { photo: Photo; onClose: () => void }) => {
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(true, box, onClose)
  const meta = [photo.kind && photoKindLabels[photo.kind], photo.takenAt && `Çekim: ${photo.takenAt.split('-').reverse().join('.')}`].filter(Boolean).join(' · ')
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label="Fotoğraf büyük görünüm" tabIndex={-1} onClick={onClose} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/70 p-6">
      <img src={photo.url} alt={photo.caption || 'Büyütülmüş fotoğraf'} className="max-h-[80vh] max-w-full rounded-lg shadow-2xl" onClick={(e) => e.stopPropagation()} />
      {(photo.caption || meta) && (
        <div className="max-w-xl rounded-lg bg-black/60 px-4 py-2 text-center text-sm text-white" onClick={(e) => e.stopPropagation()}>
          {photo.caption && <div className="font-medium">{photo.caption}</div>}
          {meta && <div className="text-xs text-white/80">{meta}</div>}
        </div>
      )}
      <button type="button" aria-label="Kapat" className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white" onClick={onClose}>
        <Icon name="x" size={18} />
      </button>
    </div>
  )
}
