# Güncel proje test raporu

Tarih: 26.10.2026. Bu rapor, önceki `KONTROL-RAPORU.md` dosyasındaki bulguların yerine güncel durumu esas alır.

Veritabanı bağlantısının olmaması, sunucu yeniden başlayınca deneme kayıtlarının sıfırlanması, gerçek kullanıcı/oturum ve NCR entegrasyonunun bulunmaması hata sayılmadı. Deneme API'sinin üretim backend'i seviyesindeki eksikleri aşağıdaki hata sayısına dahil edilmedi. Uygulama kodunda düzeltme yapılmadı.

**Sonuç:** Altı davranış sorunu kontrollü senaryolarla yeniden üretildi. Ayrıca iki arayüz eksikliği kaynak incelemesinde devam ediyor. Önceki fotoğraf, tarih, sayısal doğrulama, işlem kilidi ve makine değiştirme bulgularının önemli bölümü düzelmiş.

## Yapılan testler

- `npm run check`: TypeScript kontrolü ve projedeki mantık testleri geçti.
- `npx vite build --outDir /tmp/hata-audit-current-build`: başarılı. HEIC parçası boyutu için uyarı var; derleme hatası değil.
- Altı sayfa hem snapshot hem boş veriyle React render kontrolünden geçti: 12/12.
- Yeni/düzenlenen hata, grup, olay, tesis, makine, operasyon ve olay detay panelleri kontrol edildi: 13/13 render başarılı.
- Ek bileşen ve model senaryolarında 12 kontrol geçti; 6 hata senaryosu yeniden üretildi. Ayrıntılar `guncel-test-sonuclari.json` içinde.
- İzole bellekte 13 çağrıyla 10/10 deneme API rota tanımının olumlu akışı çalıştırıldı. Fotoğraf ekleme, yeniden okuma ve versiyon geçmişindeki eklenen fotoğraf bilgisi doğrulandı. Bunlar HTTP istekleri değil, gerçek rota işleyicilerinin doğrudan çalıştırılmasıdır.
- Üç demo fotoğrafının kaynak dosyaları ve üretim kopyaları mevcut.
- Kontrol edilen snapshot ilişkilerinde kırık kimlik yok. İki mükerrer proses kartı grubu hâlâ bulunuyor.

## Yeniden üretilen hatalar

### 1. Etkinlik sonucu temizlenmiyor — yüksek öncelik

Konum: `src/pages/IncidentActions.tsx:30`.

Önceden Etkili olan olayda sonuç Henüz kontrol edilmedi seçildi ve form kaydedildi. Gönderilen JSON gövdesinde `effectivenessResult` alanı bulunmuyor. Çünkü boş değer `undefined` yapılıyor ve JSON serileştirmesinde atılıyor. Mevcut kayıt güncelleme davranışında eski Etkili değeri korunuyor; bu, kapatma kontrolünün eski olumlu sonucu kullanmasına neden olabilir.

Düzeltme: Sonucu temizlemeyi temsil eden açık bir değer gönderilmeli ve model/güncelleme sözleşmesi bunu desteklemeli. Test, gerçek form geri çağrısı ve JSON serileştirmesi üzerinden, tarayıcı dışındaki bileşen test düzeneğinde çalıştırıldı.

### 2. Başarılı kayıt sonrası yenileme hatası ikinci kayıt isteğine yol açıyor — yüksek öncelik

Konum: `src/pages/CataloguePage.tsx:385–402`. Benzer yazma-sonrası-yenileme yapısı diğer oluşturma formlarında da var; doğrudan yeniden üretilen senaryo yeni hata formudur.

POST başarılı, ardından `reload()` başarısız olacak şekilde denendi. Oluşturulan kimlik başarı durumu olarak saklanmadığı için aynı form yeniden gönderildiğinde ikinci POST yapıldı. Testte iki oluşturma isteği sayıldı. Bu sorun bir veritabanı bağlantısı gerektirmez; yazma ile yenileme durumlarının arayüzde birleştirilmesinden kaynaklanıyor.

Düzeltme: Yazma sonucunu hemen saklamak; yenileme hatasını ayrı göstermek; Yenile/Yeniden dene işleminin aynı kaydı tekrar oluşturmamasını sağlamak.

### 3. Geç gelen eski yanıt güncel veriyi eziyor — orta öncelik

Konum: `src/api.ts:17–20`.

İki `reload()` başlatıldı. Yeni veri taşıyan ikinci istek önce, eski veri taşıyan ilk istek sonra tamamlandı. Son cache eski veri oldu. Gerçek `reload()` fonksiyonu, kontrollü fetch Promise'leriyle çalıştırıldı.

Düzeltme: İstek sırası/sürümü kontrolü veya önceki isteği iptal etme; yalnız güncel yanıtı ortak cache'e uygulama.

### 4. Aynı fotoğrafın birini silmek bütün kopyalarını siliyor — orta öncelik

Konum: `src/photos.tsx:111`.

İki aynı fotoğraf URL'si/data URL'si varken Fotoğraf 1 kaldır düğmesi çalıştırıldı. Bir öğe kalması gerekirken liste boşaldı. Silme `prev.filter(p => p !== src)` ile bütün eşit içerikleri kaldırıyor. Aynı dosyanın iki kez seçilmesi aynı data URL'sini oluşturabilir.

Düzeltme: Fotoğraflara benzersiz öğe kimliği vermek veya yalnız hedeflenen tek öğeyi kaldırmak; alternatif olarak aynı görselin tekrar eklenmesini açıkça engellemek.

### 5. Açık makine profilinde URL parametresi değişikliği okunmuyor — orta öncelik

Konum: `src/pages/MachineDefectsPage.tsx:11–15`; `src/main.tsx` hash işleme.

Aynı bileşen açıkken `#/machine-defects?m=mac-1` adresi başka makinenin `?m=` parametresine değiştirildi. Seçim ilk makinede kaldı. Makine parametresi yalnız `useState` başlangıcında okunuyor; uygulamadaki sayfa yolu ise sorgu parametresini çıkardığı için aynı sayfada yeniden kurulum olmuyor.

Düzeltme: Hash sorgusunu da gezinme durumuna katmak veya parametre değişimini dinleyip geçerli makine seçimini eşitlemek. Testte aynı bileşen durumu korunarak URL değeri değiştirildi; gerçek tarayıcı geri/ileri akışı ayrıca test edilmeli.

### 6. Geçersiz eski operasyon otomatik seçimden gönderilebiliyor — koşullu, orta öncelik

Konum: `src/pages/IncidentsPage.tsx:153–164`.

Makinenin iki geçerli operasyonu varken proses kartı artık makineye ait olmayan bir operasyonu gösteren sentetik veriyle test edildi. Otomatik seçim eski kart kimliğini aldı ve form bu kimlikle POST yaptı. Kaydetme kontrolü seçimin dolu olmasına bakıyor; otomatik değer için makine operasyonları arasında üyelik doğrulanmıyor.

Düzeltme: `linkedOps` listesini geçerli `ops` ile kesiştirmek; kayıt öncesi seçilen operasyonun makineye ait olduğunu doğrulamak.

Not: Bu tutarsızlık mevcut snapshot'ta bulunmadı. Bu bulgu yalnız ilişki verisi değiştiğinde veya eski kart kaldığında tetiklenen dayanıklılık sorunudur; mevcut veride sürekli oluşan hata değildir.

## Kaynak incelemesinde kalan iki eksiklik

7. **Select klavye/ekran okuyucu desteği eksik.** `src/select.tsx`. Devre dışı seçenek sorunu giderilmiş; ancak etkin seçenek için `aria-activedescendant`, seçenek kimlikleri ve görünür alana kaydırma yok. Uzun listede klavyeyle ilerlenen satır ekran dışında kalabilir. Kaynak incelemesi; gerçek tarayıcı ve ekran okuyucuyla doğrulanmadı.

8. **İlk veri yükleme hatasında uygulama içinden tekrar deneme yok.** `src/api.ts:23–31`, `src/main.tsx`. İlk istek hatası ekrana yazılıyor; görünür yeniden deneme eylemi bulunmuyor. `useLibrary` hata durumunu sonraki başarılı yenilemede temizlemiyor. Bu bir ağ hatasından toparlanma eksikliğidir; veritabanının olmamasıyla ilgili değildir. Kaynak incelemesi; uçtan uca ağ testi yapılmadı.

## Düzeldiği doğrulanan önceki sorunlar

- Fotoğraf hazırlanırken başka form alanının eski hâline dönmesi: kontrollü asenkron test geçti.
- Hazırlık sırasında silinen eski fotoğrafın geri eklenmesi: test geçti.
- Yeni ve düzenleme formunda fotoğraf hazırlığı sürerken kayıt fonksiyonunun engellenmesi: iki form testi geçti. Bu test parent forma verilen hazırlık durumu üzerinden yapıldı; gerçek dosya seçiciden tüm effect zinciri çalıştırılmadı.
- Devre dışı Select seçeneğinin klavyeyle seçilmesi: artık etkin seçenek seçiliyor.
- Devre dışı required Select'in gizli girdisi: artık üretilmiyor.
- Tekrarlanan işlem çağrılarını kilitleme ve hatayı duruma yazma: `useAction` testi geçti.
- Türkiye gece yarısı tarihi, sıfır/negatif/aşırı olay miktarı ve fazla ürün kararı kontrolü: testler geçti.
- Aynı adette fotoğraf değiştirmede eklenen/çıkarılan farkı: model testi ve deneme API kayıt döngüsü geçti.
- Makine tıklamasıyla önceki hata/operasyon seçimini temizleme: bileşen geri çağrısı testi geçti.
- Farklı operasyona eşleştirme, tesis seçimi, mobil flex düzeni, kart rozetleri ve daraltılmış menü için kodda düzeltmeler mevcut. Bunların tüm ekran/cihaz kombinasyonlarında çalıştığı iddia edilmemeli; görsel doğrulama yapılmadı.

## Veri ve test kapsamı notları

- Örnek veride `(def-1, mac-1, op-hadde)` ve `(def-4, mac-3, op-wld)` ilişkileri ikişer kez var. Bu, veritabanı eksikliği değil, örnek veri temizliği konusudur; yukarıdaki altı davranış hatasına dahil edilmedi.
- Mevcut test komutu yardımcı fonksiyon testlerini kapsıyor. Bu incelemedeki kontrollü bileşen testleri geçici test düzeneğinde çalıştırıldı; projenin kalıcı test komutuna eklenmedi.
- Bağlı tarayıcı bulunmadı. Gerçek dosya seçimi, gerçek HEIC/HEIF çözümleme, piksel seviyesinde açık/koyu tema, mobil cihaz ve ekran okuyucu testleri yapılamadı. Render testi bunların yerine geçmez.
- HEIC dönüştürücü dinamik parçası yaklaşık 3,15 MB; gzip yaklaşık 776 KB. Performans uyarısıdır, derleme hatası değildir. Gerçek dosya/donanım üzerinde süre ölçülmedi.
- İnceleme yalnız mevcut çalışma klasörünü kapsar; zip içindeki bütün BakımOS uygulamasının yeniden denetlenmesi değildir.

Önerilen sıra: Önce etkinlik sonucunun temizlenmesi ve başarılı yazma/başarısız yenileme akışı; sonra istek sıralaması, fotoğraf silme ve URL eşitleme; ardından operasyon dayanıklılığı, erişilebilirlik ve hata sonrası tekrar deneme.
