# Değişiklik Raporu — Hisse Atama Akışı ve Müşteri Bazlı Gruplama

Tarih: 16 Aralık 2026
Dal: `main`
Önceki commit: `8df1682` (`feat: share sales, share assignment and record edit/delete in panel`)

## 1. Kısa Özet

Bu çalışmada hisse satışlarının kurbanlıklara atanması süreci görünür, erişilebilir ve anlaşılır hale getirildi. Aynı müşterinin aynı hisse tipindeki bekleyen satış kayıtları artık tek kartta gruplanıyor ve tek seferde uygun kurbanlığa atanabiliyor.

- Panelde atama bekleyen hisse sayısı Özet, menü ve ilgili ekranlarda gösteriliyor.
- Satışlar, Kurbanlıklar, Müşteriler ve Özet ekranlarından doğrudan Hisse Atama ekranına gidilebiliyor.
- Mobil menüde Hisse Atama kısayolu ve bekleyen hisse rozeti var.
- Müşteriler ekranında kayıtlar “Kurban / Hisse Kayıtları” olarak netleştirildi; atanmış ve bekleyen kayıtlar ayrı görsel dille gösteriliyor.
- Aynı müşterinin birden fazla hisse satışı Hisse Atama ekranında tek kartta toplanıyor; atama ve atamayı kaldırma toplu yapılabiliyor.
- Veritabanı şeması değişmedi; SQL migration eklenmedi.

## 2. Kullanıcı Açısından Yeni Davranış

### Özet (Dashboard)
- Atama bekleyen hisse varsa “Atama Bekleyen X Hisse” kartı ve “Hisse Ata” butonu görünür.
- Son satışlar listesinde atanmamış hisse satışında doğrudan “Ata” kısayolu bulunur.

### Satışlar
- Atanmamış hisse satışında “Hayvan ataması bekliyor · Hisse Ata” bağlantısı ve işlem sütununda “Hisse Ata” butonu bulunur.
- Satış oluşturulduktan sonra açılan başarı ekranında da “Hisse Ata” kısayolu gösterilir.

### Kurbanlıklar
- Hisseli ve boş hissesi olan kurbanlıkta “Hisse Ata” butonu doğrudan Hisse Atama ekranını açar.
- Tekil hayvanlarda “Müşteriye Ata” davranışı korunur.

### Müşteriler
- Sütun başlığı “Kurban / Hisse Kayıtları” oldu.
- Atanmış kayıt: “Küpe 38 · 2 Hisse” veya “Tam Kurban”.
- Atanmamış kayıt: “1 Hisse (42.000 ₺) · Atama bekliyor”; tıklanınca ilgili müşterinin bekleyen grubu Hisse Atama ekranında seçili açılır.
- Bekleyen hissesi olan müşteride “Hisse Ata” butonu; ayrıca yeni kayıt için “Yeni Satış” butonu bulunur.

### Hisse Atama
- URL parametreleri:
  - `?saleId=...` ilgili satışın müşterisini ve hisse tipini önceden seçer.
  - `?animalId=...` ilgili hisseli kurbanlığı vurgular.
- Aynı müşterinin seçili hisse tipindeki bekleyen satışları tek kartta gösterilir:
  - Örnek: “Celal Korucu · 4 Hisse” ve “2 ayrı satış kaydı tek seferde atanacak”.
- Müşteri seçilip “Buraya Ata (X hisse)” denince gruptaki tüm satışlar tek işlemde hayvana atanır.
- Hayvan kartında aynı müşterinin hisselleri tek satırda gösterilir; “Çıkar” o müşterinin o hayvandaki tüm hissellerini birlikte çıkarır.
- İşlem sonucu mesajı görünür alana kaydırılır; mobilde müşteri seçilince kurbanlık bölümüne otomatik kaydırılır.
- Sekme ve başlık sayaçları kayıt değil hisse adedini gösterir; örneğin “5 müşteri · 11 hisse”.
- Varsayılan hisse sekmesi, URL’de satış/hayvan yoksa bekleyen hissesi olan tipe göre seçilir.

### Mobil / Menü
- Üst menü başlığın altındaki ayrı ve yatay kaydırılabilir satıra alındı; dar ekranlarda sağ kontrollerle üst üste binme giderildi.
- Mobil alt menüde “Hisse Ata” bulunur; bekleyen hisse sayısı rozetle gösterilir.
- Üst menüde Hisse Atama sekmesinde bekleyen hisse rozeti gösterilir.
- “Telefona Kur” ve sağ üst işlem kontrolleri dar alanlarda daha kompakt hale getirildi.

## 3. Atama Kuralları

`assignShareSale` (tekil, geriye uyumlu) ve yeni `assignShareSales` (toplu) aynı temel kuralları uygular:

- Yalnızca iptal edilmemiş hisse satışları atanabilir.
- Hayvan hisseli (`sale_mode = hisseli`) olmalıdır.
- Hayvanın hisse tipi doluysa satışın hisse tipiyle aynı olmalıdır (42.000 / 36.000).
- Hayvanın hisse tipi boşsa ilk atamada satışın hisse tipi hayvana yazılır.
- Toplam hisse sayısı hayvanın boş hisse sayısına sığmalıdır.
- Toplu atamada gruptaki tüm kayıtlar aynı hisse tipinde ve atanmamış olmalıdır.
- Toplu atamada tüm satışlar tek veritabanı güncellemesiyle (`UPDATE ... WHERE id IN (...)`) aynı hayvana bağlanır.
- Atama kaldırma (`animal_id: null`) gruptaki kayıtları tekrar bekleyenler listesine döndürür.

## 4. Teknik / Dosya Bazlı Değişiklikler

### Yeni dosyalar
- `src/app/api/sales/assign-group/route.ts`
  - Yetkili panel API’si (`requireAdminApi`).
  - `POST { sale_ids: string[], animal_id: string | null }`
  - Başarıda `{ sales: SaleWithDetails[] }`, hatalı durumda `400 { error }` döner.
- `TODO.md`: 1., 2. ve 3. aşama takip listesi.
- `DEGISIKLIK_RAPORU.md`: bu rapor.

### Değişen dosyalar
- `src/lib/data-service.ts`
  - `assignShareSales(saleIds, animalId)` eklendi (toplu atama / toplu çıkarma, Supabase ve yerel JSON modu).
  - Mevcut `assignShareSale` tekil uç noktası korundu.
  - Yorumlar satış kaydı ve müşteri grubu ayrımına göre güncellendi.
- `src/app/panel/hisse-atama/page.tsx`
  - Müşteri bazlı gruplama (`pendingGroups`), toplu atama (`assignGroup`), toplu çıkarma.
  - URL ön seçimi, mobil kaydırma, görünür mesaj, hisse bazlı sayaçlar.
  - Hayvan kartında müşteri bazlı hissedar satırları.
- `src/app/panel/satislar/page.tsx`
  - Atanmamış hisse satışları için “Hisse Ata” bağlantıları.
- `src/app/panel/kurbanliklar/page.tsx`
  - Hisseli hayvan için “Hisse Ata”, tekil için “Müşteriye Ata”.
- `src/app/panel/musteriler/page.tsx`
  - “Kurban / Hisse Kayıtları” sütunu, durum rozetleri, “Hisse Ata” ve “Yeni Satış” butonları.
- `src/app/panel/page.tsx`
  - “Atama Bekleyen X Hisse” kartı, son satışlarda “Ata” kısayolu.
- `src/app/panel/layout.tsx`
  - Mobil menüde Hisse Ata, bekleyen hisse rozetleri, üst menünün ayrı satıra alınması, header kompakt düzeni.
- `src/components/pwa-install-modal.tsx`
  - Kurulum butonunun dar ekranlarda kompakt gösterimi.

## 5. Tek Kayıt / Kod, Fiyat Görünürlüğü ve Parantez Düzeltmesi

### Yeni davranış
- Aynı müşterinin aynı hisse tipindeki (aynı `share_unit_price`) bekleyen hisse satışı varsa yeni satış ayrı kod açmaz; hisse adedi, tutar, kapora ve tahsilat mevcut kayda eklenir.
- Aynı müşterinin aynı hisse tipindeki ve aynı atama durumundaki (aynı hayvan veya ikisi de bekleyen) iptal edilmemiş kayıtları tek kayda birleştirilebilir. En yeni kayıt/kod korunur; hisse adedi, tutarlar, ödemeler, notlar ve imzalar aktarılır.
- Farklı hisse tipleri (42.000 ₺ / 36.000 ₺) ayrı kayıt/kod olarak tutulur.
- Satışlar ekranında tekrarlayan hisse kaydı varsa uyarı ve “Tekrarlayan Kayıtları Birleştir” butonu görünür.
- Yeni satış mevcut bekleyen kayda eklendiğinde başarı ekranı “Hisse Mevcut Kayda Eklendi” mesajı gösterir.

### Fiyat görünürlüğü ve metin düzeltmeleri
- Satışlar tablosunda `Küpe 38 (2 Hisse (42.000 ₺))` gibi çift parantez oluşturan gösterim `Küpe 38 · 2 Hisse (42.000 ₺)` olarak düzeltildi.
- WhatsApp mesajındaki `Küpe No: 38 (2 Hisse (42.000 ₺))` gösterimi `Küpe No: 38 · 2 Hisse (42.000 ₺)` olarak düzeltildi.
- Müşteriler ekranında atanmış hisse rozeti de hisse fiyatını gösterir.
- Özet ekranındaki atama bekleyen kartta müşteri sayısı ve hisse tipi/fiyat dağılımı (örn. `42.000 ₺ · 10 hisse`) görünür; açık kurbanlık kartında atanmış hisse tipi fiyatı esas alınır.
- Hisse Atama ekranında grup kartı, müşteri hisse tipi/fiyatı ve hayvan kartı hisse tipi etiketi görünür.
- Kurbanlıklar kartında atanmış hisse tipi fiyatı (`share_tier_price`) öncelikli gösterilir.
- Kesim Sırası listesindeki hissedar satırları hisse adediyle birlikte hisse fiyatını gösterir.

### Değişen/eklenen dosyalar
- `src/lib/data-service.ts`: mevcut bekleyen hisse kaydına ekleme, `consolidateShareSales` birleştirme fonksiyonu.
- `src/app/api/sales/consolidate/route.ts`: yetkili birleştirme API’si.
- `src/app/panel/satislar/page.tsx`: tekrar kayıt uyarısı/butonu, “mevcut kayda eklendi” mesajı, çift parantez düzeltmesi.
- `src/lib/format.ts`: WhatsApp paylaşım metninde parantez düzeltmesi.
- `src/app/panel/page.tsx`, `src/app/panel/hisse-atama/page.tsx`, `src/app/panel/musteriler/page.tsx`, `src/app/panel/kurbanliklar/page.tsx`, `src/app/panel/kesim-sirasi/page.tsx`: hisse fiyatı/tipi görünürlüğü.

### Doğrulama
- `npx eslint .` hatasız.
- `npm run build` başarılı.
- Deneme kopyasında (`http://localhost:3100`, yerel JSON, canlı Supabase’e bağlı değil):
  - Mevcut 13 kayıt 9 kayda indi; 2 tahsilat korundu; hayvan 38 doluluğu 6/7 kaldı.
  - Aynı tipte ikinci satış aynı koda eklendi (3 hisse, 2 tahsilat).
  - Toplam 8 hisse 7 sınırı reddedildi.
  - Farklı tip (36.000 ₺) ayrı kayıt açtı.
  - Birleşmiş kayıt hayvana atandı (3/7).
  - Satışlar ekranındaki birleştirme butonu arayüzden çalıştı; panel sayfaları 200 döndü.
  - Deneme kopyası test öncesi kullanıcı durumuna geri yüklendi.
- Canlı Supabase verisine bu aşamada yazma yapılmadı; mevcut tekrarların canlıda birleştirilmesi kullanıcı onayına bağlı.

## 6. Müşteri Kaydı ve Hisse/Normal Müşteri Ayrımı

### Yeni davranış
- Müşteri kaydı yalnızca satış yapıldığı anda oluşur; kurban almayan biri önceden müşteri kaydına eklenmez. Müşteriler ekranındaki bağımsız "Yeni Müşteri Ekle" formu kaldırıldı; üst butonlar “Hisse Satışı Yap” ve “Tam Kurban Satışı Yap” satış akışına yönlendirir.
- Müşteriler ekranında sekmeler: **Tümü**, **Hisse Müşterileri**, **Normal Müşteriler**. Karma (hem hisse hem tam kurban satışı olan eski/istisnai kayıt) veya iptal dışı satışı olmayan kayıt varsa **Karma** ve **Satışsız Kayıtlar** sekmeleri de görünür.
- Müşteri türü satış kayıtlarından otomatik hesaplanır ve listede rozetle gösterilir. Hisse sekmesinde “X hisse müşterisi · Y bekleyen kayıt · Z hisse · W atanmış kayıt” özeti bulunur.
- Hisse ve tam kurban müşterileri satışta birbirine karıştırılmaz:
  - Satışlar ekranında “Kayıtlı Müşteri” listesi seçilen satış türüne uygun müşterileri gösterir; uygun değilse farklı adla yeni müşteri oluşturma uyarısı çıkar.
  - API tarafında hisse müşterisine tam kurban veya tam kurban müşterisine hisse satışı açık hata mesajıyla reddedilir.
- Yeni müşteri kaydı satış kaydedilirken (`new_customer`) otomatik oluşur; hisse satışlarında aynı tipteki kayda ekleme, 7 hisse sınırı ve ayrı tip için ayrı kayıt kuralları korunur.
- Müşteri düzenleme modalı korunur; yalnızca mevcut müşteri bilgileri güncellenir.

### Değişen/eklenen dosyalar
- `src/lib/customer-segments.ts`: yeni müşteri türü yardımcıları (`getCustomerKind`, `isCustomerEligibleForSaleType`, etiketler).
- `src/app/panel/musteriler/page.tsx`: sekmeler, tür rozetleri, hisse özeti, satış yönlendirmeli butonlar, bağımsız ekleme formunun kaldırılması.
- `src/app/api/customers/route.ts`: `POST` bağımsız müşteri oluşturmayı 400 ve açıklamayla reddeder; `GET` korunur.
- `src/lib/data-service.ts`: `createSale` müşteri varlığını ve tür uygunluğunu doğrular; satış dışı müşteri oluşturma yolu kapatıldı.
- `src/app/panel/satislar/page.tsx`: satış türüne göre filtrelenmiş mevcut müşteri listesi, tür etiketleri, yeni müşteri kaydının satışla oluştuğu bilgisi.
- `src/app/panel/hisse-atama/page.tsx`: boş durum bağlantısı “Hisse Satışı Yap” olarak güncellendi.

### Doğrulama
- `npx eslint .` hatasız.
- `npm run build` başarılı.
- Deneme kopyasında (`http://localhost:3100`, yerel JSON, canlı Supabase’e bağlı değil) API testleri:
  - Bağımsız `POST /api/customers` 400 ile reddedildi.
  - Mevcut 5 müşteri hisse müşterisi olarak sınıflandı.
  - Satış içindeki `new_customer` ile hisse ve tam kurban müşterisi otomatik oluştu.
  - Hisse müşterisine tam kurban ve tam kurban müşterisine hisse satışı reddedildi.
  - Aynı hisse tipindeki ikinci satış aynı koda eklendi; farklı hisse tipi ayrı kayıt açtı.
  - Panel sayfaları 200 döndü; deneme kopyası test öncesi 13 satış / 5 müşteri / 2 tahsilat haline geri yüklendi.
- Tarayıcı doğrulaması:
  - Müşteriler ekranında sekmeler, rozetler ve hisse özeti göründü; konsol hatası yok.
  - Hisse sekmesi özeti: 5 hisse müşterisi · 8 bekleyen kayıt (11 hisse) · 5 atanmış kayıt.
  - Tam kurban satış modalında uygun kayıtlı müşteri yok uyarısı; hisse modalında kayıtlı müşteri listesinde yalnızca 5 hisse müşterisi göründü.
- Canlı Supabase verisine bu aşamada da yazma yapılmadı.

## 7. Önceki Aşama Doğrulaması

Çalıştırılan komutlar:

```bash
npx eslint .
npm run build
```

Sonuç: ESLint hatasız, production build başarılı.

Deneme kopyası (`http://localhost:3100`, yerel JSON modu, canlı Supabase’e bağlı değil) üzerinde uçtan uca API testleri:

- Giriş ve aktör seçimi.
- İlk atamada hayvan hisse tipinin otomatik yazılması.
- Yanlış hisse tipine atamanın reddi.
- Kapasite aşımının reddi (2 boş hisseye 3 hisse atanamaması).
- Aynı müşterinin 2 ayrı kaydının (2+3 hisse) tek seferde atanması (`5/7` dolu).
- Zaten atanmış kaydın tekrar atanamaması.
- Farklı hisse tiplerinin aynı grupta reddedilmesi.
- Toplu atama kaldırma (`0/7` dolu).
- Eski tekil atama uç noktasının çalışmaya devam etmesi.
- Panel sayfalarının `200` dönmesi.
- Test sonrası deneme kopyasının kullanıcı durumuna birebir geri yüklenmesi.

Canlı Supabase veritabanına bu süreçte yazma yapılmadı.

## 8. Bilinen Sınırlar / Sonraki Adımlar

- Kurbanlık ekleme/düzenleme formunda hisse tipi (42.000 / 36.000) seçimi henüz yok (2. aşama devamı).
- Mevcut tipsiz hayvanlar için toplu geri doldurma/öneri akışı henüz yok.
- Hisse tipi doğrulaması atama sırasında kesin uygulanıyor; ileride form ve veri tabanı seviyesinde de sıkılaştırılabilir.
- Canlı veride 13 hisse satış kaydı toplam 17 hisse ederken tek kurbanlık 7 hisse kapasitelidir; sığmayan gruplarda atama butonu doğru şekilde pasif kalır ve yeni hisseli kurbanlık eklenmesi gerekir.
- Mevcut tekrarlayan canlı kayıtların birleştirilmesi kullanıcı onayı bekliyor.
- Görsel/metin cilası ve tutarlı sayaç düzenlemeleri 3. aşamada ele alınabilir.

## 9. Geri Alma

Bu değişiklikler commit edildiğinde GitHub üzerinden veya yerelde geri almak için:

```bash
git revert <yeni-commit-hash>
git push
```

Bir önceki çalışan sürüm: `03e6c70` (`fix: consolidate duplicate share sales and clarify tier pricing`).
