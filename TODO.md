# Mandıra Panel TODO

## 1. Aşama — Hisse Atama Akışı (tamamlandı)

- [x] `TODO.md` takip dosyasını oluştur
- [x] Satışlar sayfasında atanmamış hisse satışına "Hisse Ata" butonu ekle
- [x] Kurbanlıklar sayfasında uygun hisseli hayvana "Hisse Ata" kısayolu ekle
- [x] Dashboard'a "Atama Bekleyen X Hisse" kartı/butonu ekle
- [x] Mobil menüde Hisse Atama erişimini görünür yap
- [x] Hisse Atama sayfasında URL ile satış/hayvan ön seçimi ekle
- [x] Hisse Atama sayfasında mobil akış ve görünür geri bildirimi iyileştir
- [x] Lint ve production build çalıştır
- [x] Kontrollü test kaydıyla atama / atamayı kaldırma / filtre uçtan uca test et
- [x] Test kayıtlarını temizle
- [x] Müşteriler ekranında "Kurban / Hisse Kayıtları" ayrımını ve "Hisse Ata / Yeni Satış" butonlarını netleştir
- [x] Mantık kontrolü: atama, tip uyuşmazlığı, kapasite, iptal, atama kaldırma ve sayaç tutarlılığını deneme kopyasında doğrula
- [x] Deneme kopyasını canlıdan bağımsız çalıştır (tarayıcı: http://localhost:3100)
- [x] Commit ve push (main)

## 2. Aşama — Hisse Kuralları (devam ediyor)

- [x] Aynı müşterinin birden fazla hisse satışını gruplayıp birlikte ata
- [x] Hayvan kartında aynı müşterinin hissellerini tek satırda göster ve topluca çıkar
- [x] Grup atamasını deneme kopyasında test et (kapasite, farklı tip, toplu çıkar)
- [x] Aynı müşterinin aynı hisse tipindeki yeni satışını ayrı kod açmadan mevcut bekleyen kayda ekle (tek kayıt/kod)
- [x] Mevcut tekrarlayan hisse satış kayıtlarını tek kayda birleştirme API'si ve Satışlar ekranı butonu ekle
- [x] Hisse tipi/fiyatını tüm ekranlarda görünür kıl; çift parantez gösterimini düzelt
- [x] Tek kayıt/kod akışını ve birleştirmeyi deneme kopyasında test et
- [ ] Canlıdaki mevcut tekrarlayan kayıtları birleştir (kullanıcı onayı bekliyor)
- [ ] Farklı hisse tipleri kuralını kesinleştir (varsayılan: aynı tip tek kayıt, farklı tip ayrı kayıt)
- [ ] Kurbanlık ekleme/düzenlemede hisse tipi (42.000 / 36.000) seçimi
- [ ] Hisse tipi uyuşmazlığını atamada kesin engelle
- [ ] Mevcut tipsiz hayvanlar için güvenli geri doldurma/öneri

## 3. Aşama — Müşteri Kaydı ve Hisse/Normal Müşteri Ayrımı (tamamlandı)

- [x] Müşteri kaydı yalnızca satış yapıldığı anda oluşur; bağımsız "Yeni Müşteri Ekle" formu kaldırıldı
- [x] `POST /api/customers` bağımsız müşteri oluşturmayı reddeder; yeni müşteri satış içindeki `new_customer` ile açılır
- [x] Müşteriler ekranına Tümü / Hisse Müşterileri / Normal Müşteriler sekmeleri eklendi (Karma ve Satışsız Kayıtlar varsa ayrıca görünür)
- [x] Müşteri türü satış kayıtlarından otomatik hesaplanır; rozetler ve hisse özeti (bekleyen/atanmış) gösterilir
- [x] Hisse ve tam kurban müşterilerinin satışta karışması hem API hem müşteri seçimi tarafında engellendi
- [x] Müşteriler ekranındaki üst butonlar "Hisse Satışı Yap" ve "Tam Kurban Satışı Yap" satış akışına yönlendirir
- [x] Deneme kopyasında API ve arayüz doğrulaması yapıldı
- [x] `npx eslint .` ve `npm run build` başarılı

## 4. Aşama — Görsel ve Metin Düzenlemeleri (sonra)

- [ ] Hisse sayaçlarını her yerde tutarlı göster
- [ ] Hisse Atama kartlarını sadeleştir
- [ ] Toast/bildirimlerin mobil görünürlüğü
- [ ] Genel arayüz iyileştirmeleri
