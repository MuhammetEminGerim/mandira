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

## 5. Doğrulama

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

## 6. Bilinen Sınırlar / Sonraki Adımlar

- Kurbanlık ekleme/düzenleme formunda hisse tipi (42.000 / 36.000) seçimi henüz yok (2. aşama devamı).
- Mevcut tipsiz hayvanlar için toplu geri doldurma/öneri akışı henüz yok.
- Hisse tipi doğrulaması atama sırasında kesin uygulanıyor; ileride form ve veri tabanı seviyesinde de sıkılaştırılabilir.
- Canlı veride 13 hisse satış kaydı toplam 17 hisse ederken tek kurbanlık 7 hisse kapasitelidir; sığmayan gruplarda atama butonu doğru şekilde pasif kalır ve yeni hisseli kurbanlık eklenmesi gerekir.
- Görsel/metin cilası ve tutarlı sayaç düzenlemeleri 3. aşamada ele alınabilir.

## 7. Geri Alma

Bu değişiklikler tek commit halindedir. GitHub üzerinden veya yerelde geri almak için:

```bash
git revert <yeni-commit-hash>
git push
```

Önceki çalışan sürüm: `8df1682`.
