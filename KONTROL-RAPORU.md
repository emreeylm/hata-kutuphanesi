> Bu tarihsel rapor sonraki kod değişikliklerinden önce hazırlanmıştır. Güncel durum için [GUNCEL-TEST-RAPORU.md](GUNCEL-TEST-RAPORU.md) dosyasını kullanın.

# Hata Kütüphanesi — kapsamlı kontrol

Tarih: 26.10.2026. Bu çalışma inceleme ve doğrulamadır; uygulama davranışını değiştiren düzeltme yapılmadı.

**Sonuç:** Tip kontrolü, mevcut testler, üretim derlemesi ve altı sayfanın ilk render kontrolleri başarılı. Buna rağmen aşağıdaki 25 bulgu açık. Başarılı derleme, iş kurallarının doğru uygulandığı anlamına gelmiyor.

**Yöntem ve sınırlar**

- `npm run check` ve `vite build` çalıştırıldı.
- Altı sayfa mevcut örnek veriyle ve tüm listeler boşken React sunucu render'ıyla kontrol edildi: 12/12 başarılı, bu çalıştırmada render uyarısı yok. Bu kontrol sayfaların etkileşimli akışlarını test etmez.
- Deneme API'sindeki 10 rota tanımının olumlu akışları ayrı bellek kopyasında çalıştırıldı; tesis, makine ve operasyon oluşturma ayrı ayrı denendi.
- 19 API senaryosu ile ek iş kuralı/tarih senaryolarının sonuçları `kontrol-sonuclari.json` içinde tutuldu. Sayısal yanıtlar HTTP üzerinden alınmadı; gerçek rota işleyicilerinin döndürdüğü durum kodlarıdır.
- Fotoğraf ve Select geri çağrıları, kontrollü React hook ve görsel çözümleme taklitleriyle çalıştırıldı. Gerçek tarayıcı veya dosya seçicisi kullanılmadı.
- Snapshot kimlikleri, yabancı anahtarlar, mükerrer proses kartları ve üç örnek görselin dosyaları kontrol edildi.
- Bağlı tarayıcı bulunmadı. Önceki denemede yerel port açılması ortam tarafından engellendi. Bu nedenle ekran görüntüsü, gerçek mobil cihaz, gerçek HEIC dönüşümü, ağ üzerinden uçtan uca test ve tarayıcı erişilebilirlik testi yapılmış sayılmaz.
- `snapshot.json` ve uygulama kaynakları bu incelemede değiştirilmedi; deneme istekleri yalnız izole bellekte çalıştı.

**Öncelik 1 — veri kaybı ve kayıt bütünlüğü**

1. **Fotoğraf hazırlanırken form alanları eski değerlerine dönebiliyor.** `src/pages/CataloguePage.tsx:319` ve `src/photos.tsx:53–71`. Fotoğraf seçildikten sonra hata adı değiştirildi; kontrollü çözümleme tamamlanınca eski ad geri geldi. Aynı sırada silinen eski fotoğraf da geri geliyor. Asenkron işlem, başladığı andaki `f` ve `photos` değerlerini kullanıyor. Çözüm: güncel durum üzerinden işlevsel güncelleme ve fotoğraf işlemlerinin sıraya alınması veya işlem sırasında ilgili düzenlemelerin kilitlenmesi.

2. **Fotoğraf hazırlanırken kayıt gönderilebiliyor.** Yeni ve düzenleme formunun Kaydet düğmeleri PhotoField içindeki `busy` durumunu bilmiyor (`CataloguePage.tsx:420,473`). Kontrollü senaryoda erken alınan kayıt gövdesinde yeni fotoğraf yoktu. Çözüm: hazırlık durumunu forma taşımak ve kayıt fonksiyonunda da bekleyen fotoğraf kontrolü yapmak.

3. **Olay kapatma kuralları API'de uygulanmıyor.** `vite.config.js:85–92`. Eksik kök neden/faaliyet/ürün kararı olan açık olaya `{status:'closed'}` gönderildi; işleyici `200` döndürdü. Çözüm: birleşmiş olay kaydı üzerinde kapatma kurallarını sunucuda uygulamak; izin verilen durum geçişlerini sınırlamak.

4. **API'de alan, sınır, benzersizlik ve ilişki doğrulamaları eksik.** `vite.config.js:22–83`. Yeniden üretilen örnekler: aynı adlı hata `201`, altı fotoğraf `200`, olmayan gruba hata `201`, mükerrer kart `201`, olmayan makineye kart `201`, mükerrer tesis kodu `201`, negatif olay miktarı `201`, 10 üretimde 20 hatalı miktar `201` ve yüzde 200 oran. Geçersiz olay durumu da `200` alıyor. Gövdelerin doğrudan yayılması/atanması kimlik ve sistem alanlarını da değiştirebiliyor. Çözüm: her uçta izinli alan şeması; sonlu sayılar, miktar/birim, fotoğraf sayısı/türü, referanslar ve benzersizlik kontrolü. Bunlar mevcut deneme API'sinin eksikleridir; canlı bir backend'de aynı açıkların bulunduğu doğrulanmadı.

5. **Proses kartı silmede üst hata kodu doğrulanmıyor.** `vite.config.js:68–70`. `/catalogue/not-the-owner/process-cards/:gercekKartId` çağrısı kartı sildi ve `204` döndü. Çözüm: hem hata hem kart kimliğiyle aramak; ilişki uyuşmuyorsa silmemek.

6. **Denetim geçmişi istemciden değiştirilebiliyor.** `vite.config.js:37–40,87–91`. Kapalı olaya yalnız `statusHistory:[]` gönderildiğinde `200` alındı. Hata düzenlemede gerçek yama ile ilgisiz önce/sonra metni de versiyon kaydına kabul edildi. Çözüm: farkları, kullanıcıyı, zamanı ve geçmiş girdilerini sunucunun üretmesi; eski geçmişin istemci tarafından değiştirilmemesi.

7. **Eşzamanlı güncellemeler birbirini silebiliyor.** `IncidentActions.tsx:12,84–95`; API tarafında bütün diziler atanıyor. Aynı eski ürün kararları listesinden üretilen A ve B güncellemeleri sırayla işlendi; B kaydı A'yı kaybettirdi. Durum geçmişi için de aynı yapı var. Çözüm: karar ekleme/silme için ayrı işlemler ve sürüm/çakışma kontrolü.

**Öncelik 2 — hatalı işlem veya eksik kullanım**

8. **Bulunamayan kayıt ve bozuk JSON düzgün yanıtlanmıyor.** `vite.config.js:13–18,85–92,98–108`. Olmayan olay kimliği `Cannot read properties of undefined` hatası üretti. Bozuk JSON, gövde okuma olayından `SyntaxError` fırlattı; normal bir `400` dönüşü yok. Çözüm: kayıt bulunamadı kontrolü, reddedilebilen gövde okuma ve merkezi hata yanıtı.

9. **Ürün kararı toplamı miktarı aşsa da kapatma engellenmiyor.** `machineDefects.ts:258–265`. Beş hatalı birime karşı altı birim karar ve diğer gerekli alanlar verildiğinde engel listesi boş döndü. Çözüm: geçerli pozitif karar miktarlarını ve toplamın hatalı miktarla eşitliğini, kesirli birimler için uygun toleransla doğrulamak.

10. **Makine değişince eski operasyon seçimi taşınıyor.** `MachineDefectsPage.tsx:18,76–80,142`. Makine tıklamasında `newOperationId` temizlenmiyor. Yeni makinenin operasyon listesinde olmayan önceki kimlik gönderilebilir. Kaynak kod üzerinden doğrulandı; kullanıcı tıklamaları gerçek tarayıcıda çalıştırılmadı. Çözüm: makineye bağlı form durumunu sıfırlamak ve kayıtta operasyon üyeliğini doğrulamak.

11. **Aynı makinedeki hatayı ikinci operasyona bağlamak arayüzden engelleniyor.** `MachineDefectsPage.tsx:28–30`. Veri modeli hata+makine+operasyon ilişkisi tutmasına rağmen ekleme listesi, makineye bağlı hata kodunu operasyonundan bağımsız tamamen çıkarıyor. Çözüm: mevcut hata/operasyon çiftlerini dikkate almak veya operasyon bazlı kart düzenleme sunmak.

12. **Tesis filtresi seçili makineyi güncellemiyor.** `MachineDefectsPage.tsx:15,31,68`. Başka tesis seçilince soldaki makine listesi değişiyor, sağdaki profil eski tesisin makinesinde kalıyor. Çözüm: seçim filtre dışında kalırsa temizlemek veya görünen bir makineye geçirmek.

13. **Yeni olayın operasyonu kullanıcı yerine ilk eşleşmeden atanıyor.** `IncidentsPage.tsx:149`. Yalnız `Operation.machineIds` tarafı okunuyor; ortak `machineOperations()` ise `Machine.operationIds` tarafını da destekliyor. Çok operasyonlu makinede olay yanlış operasyona yazılabilir veya yalnız ters ilişki tanımlıysa `null` kalabilir. Çözüm: ortak ilişki fonksiyonu ve açık operasyon seçimi.

14. **Sayısal form doğrulamaları tutarsız.** `IncidentsPage.tsx` hatalı miktarda `min=0` kullanıyor; sıfır miktarlı olay açılabiliyor. `FacilitiesPage.tsx:89–105` kapasite, süre ve vardiya alanları metin girdisi; negatif/geçersiz girişlere iş kuralı kontrolü yok. Sayıya çevrilemeyen değer JSON içinde `null` hâline gelebilir. Çözüm: sayısal girdiler ve istemci/sunucu ortak doğrulamaları.

15. **Bazı kayıtlarda bekleme ve hata yönetimi eksik.** `IncidentActions.tsx:95,136`, `IncidentsPage.tsx:113` durum değiştirme ve silme geri çağrılarında hata yakalama yok. Yeni olay, tesis/makine/operasyon ve ürün kararı formlarında istek sürerken tekrar gönderme engeli yok. Çözüm: işlem başına bekleme, görünür hata ve tekrar gönderme koruması.

16. **Yazma başarılı, yenileme başarısız olduğunda kayıt durumu belirsizleşiyor.** Örneğin `CataloguePage.tsx:342–369`, kayıt oluşturulduktan sonra `reload()` başarısızsa akış hata olarak sonlanıyor; oluşturulan kimlik/başarı durumu korunmuyor. Bazı oluşturma uçları mükerreri de reddetmediği için tekrar deneme ikinci kayıt üretebilir. Kod incelemesi bulgusu; ağ arızasıyla tarayıcı testi yapılmadı. Çözüm: yazma sonucunu saklamak, yenilemeyi ayrı hata olarak sunmak ve idempotent oluşturma.

17. **Yeni olayın varsayılan tarihi Türkiye'de gece yanlış gün oluyor.** `IncidentsPage.tsx:121`. `2026-10-26 01:30 +03:00` için `toISOString().slice(0,10)` sonucu `2026-10-25`. Çözüm: yerel takvim tarihini oluşturmak.

18. **Devre dışı Select seçeneği klavyeyle seçilebiliyor.** `select.tsx:63–81`. İlk seçenek disabled iken aşağı ok ve Enter geri çağrıları çalıştırıldı; disabled değer `onChange` ile gönderildi. Çözüm: açılışta ilk etkin seçeneği bulmak ve `choose`/Enter yolunda da disabled kontrol etmek.

19. **Disabled ve required Select'in gizli girdisi etkin kalıyor.** `select.tsx:103`. `disabled` yalnız düğmeye uygulanıyor, required doğrulama girdisine aktarılmıyor. Kontrollü render'da bu durum doğrulandı; tarayıcı form geçerliliği ayrıca test edilmeli. Boş ve devre dışı bir alan formu engelleyebilir. Çözüm: doğrulama girdisinin disabled durumunu eşitlemek.

20. **Dar ekranlarda bazı sayfa düzenleri hâlâ masaüstü ölçülerinde.** `MachineDefectsPage.tsx:64–65` makine listesi 288 px ve `shrink-0`; yanında kalan içerik daralıyor, dış flex mobilde sütuna dönmüyor. `IncidentsPage.tsx:42–51` filtreler sabit genişlikli ve satır kaydırmıyor. `theme.css:159` yatay taşmayı gizliyor. Kod üzerinden belirlenen yerleşim riski; piksel bazlı sonuç gerçek tarayıcıda doğrulanmadı. Çözüm: mobilde yığılma, tam genişlik ve uygun taşma alanları.

**Öncelik 3 — gezinme, görünüm ve izlenebilirlik**

21. **Daraltılmış masaüstü menüsü alt sayfalara erişim sunmuyor.** `theme.css:665–668` bütün nav öğesini gizliyor; kullanıcı sayfa değiştirmek için menüyü tekrar genişletmek zorunda. Mevcut davranış koddan kesin; dar modda ikonla gezinme isteniyorsa nav yerine yalnız etiketler gizlenmeli.

22. **Klavye/ekran okuyucu desteği tamamlanmamış.** Katalog ve olay satırları `onClick` ile açılıyor; klavye düğmesi yok. `select.tsx` etkin seçenek için `aria-activedescendant`/seçenek kimlikleri ve etkin satıra kaydırma uygulamıyor. `photos.tsx` Lightbox odak taşıma, odak hapsetme ve kapatınca geri odaklama yapmıyor; mobil menüde de odak/Escape yönetimi yok. Kaynak incelemesi bulgusu; ekran okuyucuyla test edilmedi.

23. **Bütün istatistik kartlarında varsayılan Aktif rozeti var.** `ui.tsx:57`. Pasif hata sayısı ve kapalı olay sayısı da Aktif etiketi alıyor. Çözüm: rozeti yalnız anlamlı olduğunda göstermek veya kart özelinde uygun etiket vermek.

24. **Fotoğraf değişiklik geçmişi yalnız adedi gösteriyor.** `CataloguePage.tsx:438`. Bir fotoğraf başka fotoğrafla değiştirilirse önce ve sonra ikisi de `1 fotoğraf` oluyor; hangi görselin değiştiği kayıttan anlaşılmıyor. Çözüm: görsel kimlikleri ve eklenen/kaldırılan görselleri kaydetmek.

25. **Örnek veride mükerrer proses kartları var.** `snapshot.json`: `(def-1, mac-1, op-hadde)` iki kez; `(def-4, mac-3, op-wld)` iki kez bulunuyor. Görüntüleme birleştirse de veri tekrarı sürüyor. Çözüm: veri temizliği ve sunucu/veritabanında birleşik benzersizlik kuralı.

**Doğru çalışan kontroller**

- Gerekçesiz hata düzenleme `400`, pasif hata düzenleme `409` döndürüyor.
- Kapalı olaya normal alan düzenlemesi `409`, gerekçesiz yeniden açma `400`; gerekçeli yeniden açma `200` döndürüyor.
- Hata oluşturma kod ve ilk versiyon kaydı üretiyor; aktif/pasif değişimi çalışıyor.
- Oluşturulan grup kodunun aynısı tekrar gönderilince `409` dönüyor.
- Üç örnek görsel mevcut, düzenleme formuna aktarılıyor ve üretim çıktısına kopyalanıyor.
- Örnek veride kontrol edilen ilişkilerde kırık kimlik veya yinelenen ana kimlik bulunmadı. Bu, mükerrer proses kartı ilişkisinden farklı bir kontroldür.

**Mevcut demo sınırları ve karar gerektiren noktalar**

- API yalnız Vite geliştirme sunucusuna bağlı. Statik üretim çıktısı kendi başına backend sağlamaz. Güncellemeler bellekte; yeniden başlatmada başlangıç verisine dönülmesi tasarlanmış davranış. Eklenen üç başlangıç görseli dosyalarda kalır.
- Oturum/yetkilendirme ve gerçek kullanıcı kimliği yok; kullanıcı adı sabit. Bu, üretim için tamamlanması gereken mimari kapsamdır.
- Tailwind stilleri harici CDN'den çalıştırılıyor; derleme bu betiği yerelleştirmiyor. Çevrimdışı/ağ hatalı kullanım doğrulanmadı.
- HEIC dönüştürücü dinamik parça yaklaşık 3,15 MB (gzip yaklaşık 776 KB). Derleme boyut uyarısı veriyor; JPEG/PNG akışı için bu parça baştan yüklenmiyor. Gerçek HEIC dosyasıyla dönüşüm testi yapılmadı.
- Etkinlik sonucu girilirken etkinlik kontrol tarihi zorunlu değil. Zorunlu olması isteniyorsa kapatma kuralına eklenmeli.
- Hat durdurma eşiği metinlerde vardiya başına tanımlı, hesap ise tek olay miktarına bakıyor. Aynı vardiyadaki olayların toplamına göre karar bekleniyorsa kural genişletilmeli.
- NCR alanı seçenek olarak mevcut; gerçek NCR oluşturma entegrasyonu yok.
- Mevcut kalıcı testler ağırlıklı olarak saf yardımcı fonksiyonları kapsıyor. API, asenkron fotoğraf, etkileşim ve mobil testleri projedeki test komutuna eklenmiş değil.

**Önerilen düzeltme sırası:** Önce 1–7 (veri kaybı ve bütünlük), sonra 8–19 (işlem/form davranışları), ardından mobil/erişilebilirlik ve gösterim konuları. Görsel ve gerçek cihaz doğrulaması, tarayıcı bağlantısı sağlandığında ayrıca yapılmalı.
