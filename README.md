# Hata Kütüphanesi (M20)

QMS'in Hata Kütüphanesi modülünün sitedeki temayla yeniden yazılmış hâli ve eksik iki sayfası.

## Çalıştırma
```
npm install
npm run dev     # http://localhost:5199
npm run check   # tip kontrolü + mantık testi
```
API çağrıları canlı siteye gitmez. `snapshot.json` (canlı sitenin 22.10.2026 tarihli verisi) bellekte çalışır
(bkz. `vite.config.js`). Yapılan değişiklikler sunucu yeniden başlayınca sıfırlanır.

## Sayfalar
| Sayfa | Durum |
|---|---|
| Hata Kataloğu | Sitede vardı. Yeni hata kodu ekleme ve pasife alma burada. |
| Arama | Kaldırıldı: Hata Kataloğu'ndaki arama kutusu aynı işi yapıyor (şiddet ve makine filtresi dışında). |
| Tesis, Makine & Operasyon | Sitede vardı. Makine tablosuna hata türü sayısı ve "Hata profili →" bağlantısı eklendi. |
| **Makine Hata Profili** | **Yeni.** Her makinenin hata türleri: listeleme, ekleme, kaldırma; sahada görülüp tanımlanmamış hatalar. |
| **Olay Kayıtları** | **Yeni.** Backend'de `/incidents` vardı ama sayfası yoktu. Listeleme, filtreleme, yeni kayıt, durum değiştirme. Yeni kayıtta önce seçilen makinenin hata profili listelenir. |
| Versiyon Geçmişi | Kaldırıldı (sayfa ve menü). Değişiklikler yine de `versionLogs`'a yazılıyor, katalogda `vN` rozeti duruyor; ekranı yok. |
| Dashboard (eski adı Modül Özeti) | Sitede vardı, menünün en başına alındı ve açılış sayfası yapıldı. "En sık görülen hatalar" ve "hata profili olan makine" eklendi. |

Sitedeki küçük hatalar da burada düzeltildi:
- Tarihler `2026-06-10T00:00:00.000Z` yerine `10.06.2026` gösteriliyor.
- Grup paneli genişletildi.
- Gruplar tek seviye (alt grup yok).
- Aynı adla ikinci hata kodu ve aynı makine/operasyon için ikinci kart açılamıyor.

## Makine ↔ hata ilişkisi
Yeni tablo gerekmedi. İlişki backend'de zaten `processCards` tablosunda tutuluyor (`defectId`, `machineId`, `operationId`, `notes`).

## Olay kaydına eklenen alanlar (hepsi opsiyonel)
`heatNo`, `lotNo`, `certificateNo`, `originStage`, `detectedStage` (`supplier|process|final|customer`),
`whys[]`, `correctiveOwner`, `correctiveDue`, `effectivenessCheckDate`, `effectivenessResult` (`effective|ineffective`),
`dispositions[]` (`{id, type: quarantine|sort|rework|scrap|concession, quantity, reason, decidedBy, decidedAt}`).
Makine hata kartında: `processCards.detectionMethod`.
Kapatma kuralı `closeBlockers()` (`src/machineDefects.ts`): kök neden, faaliyet+sorumlu+termin, etkinlik "etkili", hatalı miktarın tamamına ürün kararı.

## Yeni hata kodu + makine bağlama
Katalogdaki "Yeni Hata Kodu" formunda makineler isteğe bağlı seçilir. Form iki adımda çalışıyor:
1. `POST /catalogue` → **yanıt gövdesinde `id` ve `code` dönmeli** (form bunu kullanıyor).
2. Seçilen her makine için `POST /catalogue/:id/process-cards` (`detectionMethod` dahil).

Form alanları canlı sitedeki "Yeni Hata Kodu" ile aynı (kod önizleme, hat durdurma eşiği `haltThreshold`, otomatik NCR `autoNcr`, etiketler `tags[]`, kart başına operasyon + not); ek olarak çoklu makine seçimi ve `detectionMethod` var. Kod önizleme `nextDefectCode`: en büyük numara + 1 — backend de aynı kuralı kullanmalı, yoksa önizlenen ile atanan kod ayrışır.

Adım 2 düşerse kod kaybolmaz, "Eşleştirilmemiş" kalır ve ekranda uyarı çıkar. Gerçek backend'de ikisini tek işlemde (transaction) yapan bir uç tercih edilir; yapılırsa `CataloguePage.tsx` içindeki `save` tek isteğe indirilebilir.

## Hata kodu düzenleme ve gruplar
- Düzenleme yalnız aktif kodda; gerekçe zorunlu. İstemci `defectChanges()` ile değişen alanları ve okunur önce/sonra metnini hesaplayıp `PUT /catalogue/:id` gövdesinde `{ patch, changedFields, changeSummary, reason }` gönderir; mock versiyonu artırıp `versionLogs`'a yazar. Gerçek backend farkı kendisi de hesaplamalı (istemciye güvenmemeli).
- Yeni grup: `{ name, code (GRP-XXX), defaultSeverity, description }` (renk alanı kaldırıldı; eski kayıtlardaki `colorLabel` yok sayılır). Kod ve ad benzersiz (`groupFormError`). Gruplar tek seviyedir; eski kayıtlardaki `parentId` kullanılmaz.

## Ortak yardımcılar
- `src/useAction.ts`: kaydet/sil/durum değiştir işlemlerinde çift tıklamayı engeller (ref kilidi) ve hatayı ekranda gösterir.
- `src/a11y.ts` (`useFocusTrap`): fotoğraf büyütme penceresi ve mobil menü için odak yönetimi (içeri girer, Tab içeride döner, Esc kapatır, odak açan öğeye döner).
- `reload()` (`src/api.ts`): yazma işleminden sonra liste yenilemesi düşerse **hata fırlatmaz** (kayıt zaten yapıldı, tekrar Kaydet çift kayıt açmasın); sayfanın üstünde "liste yenilenemedi" uyarısı + "Yeniden dene" çıkar. Aynı anda iki yenileme olursa geç gelen ESKİ yanıt güncel veriyi ezmez (istek sırası kontrolü). Backend'e bağlarken de bu davranış korunmalı.
- Boş seçimler (ör. etkinlik sonucu) sunucuya `null` olarak gider; `undefined` JSON'a girmez ve sunucudaki eski değer kalırdı.
- `todayTR()`: varsayılan tarihler Türkiye saatine göre (UTC değil).
- `numberError()` / `incidentQuantityError()`: sayısal alan doğrulaması (olay miktarı, kapasite, standart süre, vardiya sayısı).

## Fotoğraflar
Test için FC-003 (yüzey çiziği), FC-004 (kaynak porozitesi) ve FC-007 (kaynak çatlağı) kodlarına `public/demo-photos/` içindeki temsili görseller bağlandı. Görseller yapay olarak üretildi ve “TEMSILI TEST” etiketi taşır; gerçek muayene kaydı değildir. Üretim istemleri aynı klasördeki `generation-prompts.json` dosyasında. Bu başlangıç görselleri sunucu yeniden başlatıldığında da yüklenir.

Hata kodunda en fazla 5 fotoğraf (`MAX_PHOTOS`), yeni kod ve düzenleme formunda aynı alan (`src/photos.tsx`). Her fotoğraf `Photo = { url, caption?, takenAt?, kind?: 'ok' | 'nok' }` (açıklama ≤120 karakter, çekim tarihi gelecekte olamaz, uygun/uygunsuz örnek); alan adı `attachments[]`, eski `attachmentUrls[]` (yalnız URL) okunur (`defectPhotos()`). Detayda rozet, açıklama ve çekim tarihi görünür. Burada resimler tarayıcıda 1280 px'e küçültülüp JPEG data URL olarak gövdeye konuyor; gerçek backend'de dosyayı yükleme ucuna gönderip dönen URL'yi `attachmentUrls`'e yazmak gerekir (JSON içinde base64 taşımak istenmez). Sınır backend'de de doğrulanmalı.

**HEIC/HEIF (iPhone):** Chrome yerel olarak çözemediği için `heic-to` (1.6.6, wasm) kullanılıyor; yalnız HEIC seçilince dinamik yüklenir, sonra aynı küçültme hattından geçer. Paket **LGPL-3.0** (libheif); şirket içi kullanımda sorun olmaz, dışarıya dağıtılacaksa lisans koşullarına bakılmalı. Yükleme ucu sunucuda yapılacaksa dönüştürme orada da yapılabilir ve bu paket gerekmez.

## Olay kilidi
Kapalı olay (`status: 'closed'`) salt okunur: kök neden, faaliyet ve ürün kararı değişmez. Yeniden açma gerekçe ister. Her durum değişimi `statusHistory[]`'ye `{ status, at, by, reason? }` olarak eklenir. Mock, kapalı olaya durum dışı alan gelirse 409, gerekçesiz yeniden açmada 400 döner; backend aynı kuralı uygulamalı.

## Hat durdurma eşiği
Eşik **vardiya toplamına** göre (`shiftHalt()`, `src/management.ts`): aynı makine + hata + gün + vardiyadaki `adet` birimli olayların toplamı ≥ eşik ise olay formunda uyarı ve listede "Eşik aşıldı" rozeti. Düzeltilen olay kendini saymaz. Otomatik NCR tanımlıysa uyarıda belirtilir; NCR modülü bu projede yok. (`exceedsHalt()` tek olay kontrolü olarak duruyor, ekranlarda kullanılmıyor.)

## Yönetim özellikleri
- **Proses kartı (makine hata profili):** hata + operasyon bazında satır; satır içi düzenleme (operasyon, kontrol yöntemi, not); "Kaldır" yalnız o operasyonun kartını siler. Bozuk (makineye ait olmayan) operasyonlu kart rozetle işaretlenir. `PUT /catalogue/:id/process-cards/:cardId`.
- **Grup yönetimi (Katalog → Grupları Yönet):** liste görünümü, düzenleme (ad, şiddet, açıklama; kod değişmez), pasife alma/aktifleştirme. Aktif hata kodu olan grup pasife alınamaz. `PUT /groups/:id`.
- **Tesis / makine / operasyon:** Düzenle + Pasife al/Aktifleştir (`PUT /facilities|machines|operations/:id`, kod değişmez). Engeller: aktif makinesi olan tesis; açık olayı olan makine/operasyon; pasif tesisteki makine aktifleştirilemez; kartı/olayı olan makinenin tesisi değişmez. Pasifler seçicilerden (olay formu, yeni makine/operasyon) çıkar; geçmiş kayıtlar korunur.
- **İnceleme düzeltmeleri (30.10.2026):** Tesis/makine/operasyon kodu kırpılır ve büyük harfe çevrilir, mükerrer kontrolü harf/boşluktan bağımsızdır; tesis adı tekrarlanamaz, makine adı aynı tesiste tekrarlanamaz. Adet biriminde miktar ve hat durdurma eşiği tam sayıdır, miktar en fazla 1.000.000.000. Olay vardiyası 1 ile tesisin vardiya sayısı (tanımsızsa 3) arasındadır. Hata kodu açık olayı varken pasife alınamaz, grubu pasifken aktifleştirilemez. Pasifleşen operasyona bağlı kart/olay düzeltilirken bağlantı silinmez. "Eşleşmiş" yalnız aktif makinelere bağlı kartları sayar. Katalog araması aksan ve boşluk/tire farkından bağımsızdır (`yuzey`, `FC 003`). Açılır listeler `Tab`'da kapanır, okla gezilen satır görünür kalır; Kontrol yöntemi önerileri okla seçilir. Ağ/HTTP hataları Türkçe gösterilir; ilk yükleme hatasında "Yeniden dene" vardır. **Backend'de ayrıca doğrulanmalı:** mükerrer proses kartı, makineye ait olmayan operasyon, hatalı miktarı aşan ürün kararı, engeller varken kapatma, makine düzenlemede `operationIds`.
- **Kullanım kolaylığı (30.10.2026):** Doğrulama/işlem hatası mesajı artık Kaydet düğmesinin hemen üstünde. Zorunlu alanlar `*` ile işaretli (ürün kararı, hata türü ekle, operasyon). Başarılı işlemden sonra sağ altta 3 sn'lik onay çıkar (`src/notify.tsx`; `useAction().run(fn, mesaj)`). Katalog ve Olay Kayıtları'nda filtre varken "Filtreleri temizle" görünür, boş liste metinleri ne yapılacağını söyler. Pasife alma (grup, tesis/makine/operasyon) ve ürün kararı silme satırda iki adımlı onay (`InlineConfirm`) ister; aktifleştirme doğrudan. Hata kodu durumu yalnız Katalog'daki durum rozetinden değişir (onaysız, engeller yine denetlenir); satırda ayrı güç düğmesi yoktur. Olay kapatma engelleri tıklanınca ilgili alana gider. `Escape` açık paneli/formu kapatır (önce açık liste kapanır) ve odağı açan düğmeye geri verir; yeni hata kodu/grup formunda ilk alana odak gelir (`useEscape`, `src/a11y.ts`).
- **Olay arama ve bağlantılar:** Olay Kayıtları'nda arama kutusu (kart no, hata kodu/adı, makine, açıklama, döküm/parti/NCR no; aksan ve harf duyarsız) ve adresten süzgeç (`#/incidents?m=<makine>&q=<arama>&s=<durum>`). Makine Hata Profili'ndeki olay sayısı bu adrese bağlanır (o makine + o hata kodu). Katalog → Grupları Yönet → bir grubu aç → kodun yanındaki "Taşı": hedef grup + gerekçe (hazır metinle gelir), kalemle düzenlemedeki gibi yeni versiyon yazar.
- **Ekleme/düzenleme penceresi ve makine filtresi:** Tesis, Makine & Operasyon'da sağ üstteki "+ Yeni Tesis/Makine/Operasyon" düğmesi (sekmeye göre) açılır pencere (`Modal`, `src/ui.tsx`) açar; satırdaki kalem aynı pencerede düzenler. Escape ve X kapatır, arka plana tıklamak kapatmaz, odak açan düğmeye döner. Makine Hata Profili'nde makine seçimi Katalog'daki gibi filtre satırıdır: Tesis seçilince Makine listesi o tesisin makineleriyle daralır.
- **Makine profili tablosu:** sütun genişlikleri sabit (`Table cols`, `table-fixed`), satırlar aynı yükseklikte (uzun ad/grup/kontrol yöntemi 2 satırda kısalır, tamamı üzerine gelince görünür); bu yüzden her makinede kart ve satır boyutları aynı. Dar ekranda tablo yana kaydırılır.
- **Tüm makineler görünümü:** Makine Hata Profili "Tüm tesisler / Tüm makineler" ile açılır; tabloda her satırın makinesi "Makine" sütununda görünür, kartlar ve sayılar kapsamdaki makinelerin toplamıdır. Tesis seçilince yalnız o tesisin makineleri listelenir. Satır düzenleme/kaldırma, olay bağlantısı ve "Tanımla" bu görünümde de çalışır; "Hata türü ekle" formu için bir makine seçmek gerekir. Bir makine seçilince eski tek makine görünümü açılır.
- **Olay temel bilgi düzeltmesi:** kapalı olmayan olayda "Temel bilgileri düzelt" (makine, operasyon, hata, tarih, vardiya, miktar, birim, izlenebilirlik alanları…). Yeni kayıtla aynı doğrulama (`parseIncidentForm`); ürün kararı toplamının altına inilemez. Gerekçe zorunlu; `editHistory[] = { at, by, reason, changes: { alan: { before, after } } }` olarak yazılır, oran yeniden hesaplanır.

## Kullanılan endpoint'ler (hepsi `/api/defect-library` altında)
- `GET /`: tüm modül verisi
- `POST /catalogue`, `PUT /catalogue/:id` (düzenleme), `PUT /catalogue/:id/status` (`{ isActive, reason? }`, aktif↔pasif, gerekçe isteğe bağlı; değişiklik yine versiyon geçmişine yazılır)
- `POST /groups` (yeni hata grubu), `PUT /groups/:id`
- `POST /catalogue/:id/process-cards`, `PUT /catalogue/:id/process-cards/:cardId`, `DELETE /catalogue/:id/process-cards/:cardId`
- `POST /facilities | /machines | /operations`, `PUT /facilities|machines|operations/:id`
- `POST /incidents`, `PUT /incidents/:id`

Bu uçların hepsi canlı sitenin kodunda var. Ancak POST ve PUT gövdelerinin alan adları mock'ta tahmin edildi; asıl backend'de kontrol edilmeli.

## Asıl projeye taşırken
1. `src/api.ts` içindeki `api` fonksiyonunu silip projedeki `W()` fonksiyonunu kullan.
2. Hash ile sayfa seçimini (`main.tsx`) projenin react-router yapısına çevir (`/defect-library/...`).
3. `index.html` içindeki renk değişkenlerini projenin kendi temasıyla eşleştir.

## Dosyalar
- `src/machineDefects.ts`: Tipler ve makine profili mantığı.
- `src/management.ts`: Vardiya eşiği, olay düzeltme, grup/varlık engelleri, kart satırları (saf, testli).
- `src/machineDefects.test.ts`: Mantık testi.
- `src/ui.tsx`: Ortak bileşenler (kart, tablo, rozet, form alanı).
- `src/pages/*`: Sayfalar.
- `src/main.tsx`: Menü, tema ve sayfa seçimi.
