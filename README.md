# Mandıra & Kurban Yönetim Sistemi (Web + PWA)

iOS (iPhone Safari), Android (Chrome) ve PC üzerinden 3-4 aile üyesinin aynı anda kullanabileceği kurbanlık kayıt, hisse ve tekil satış, kapora/bakiye takibi, imzalı A4 PDF kesim belgesi, canlı kesim sırası ve otomatik WhatsApp bot uygulaması.

## Özellikler

- **Web + PWA (iOS & Android):** App Store veya APK gerektirmeden Safari ("Ana Ekrana Ekle") ve Chrome ("Uygulamayı Yükle") üzerinden tam ekran mobil uygulama olarak çalışır.
- **Kurbanlık ve Müşteri Yönetimi:** Kurbanlıkları (küpe no, telefon kamerasından sıkıştırılmış fotoğraf, canlı ağırlık, tekil veya 1-7 hisseli satış, kesim günü/sırası) ve müşterileri ayrı ayrı kaydedip sonradan eşleştirme veya satış anında hızlı müşteri ekleme.
- **Kapora ve Kalan Ödeme Takibi:** Her satışta kapora, ara ödeme ve kalan tahsilat geçmişi tutulur; kalan miktar otomatik hesaplanır.
- **Resmi A4 PDF Belge (`/belge/[saleId]`):** Müşteri bilgileri, kesim sırası, kurban küpe no ve fotoğrafı, verilen/kalan miktar, canlı takip QR kodu ve dijital/ıslak imza alanlarıyla tek tıkla PDF indirilebilir, yazdırılabilir ve WhatsApp'tan paylaşılabilir.
- **Müşteri Canlı Sorgulama (`/` ve `/sorgula`):** Müşteriler TC Kimlik No, Telefon veya Belge Kodu (`KRB-2026-...`) ile canlı kesim sırasını ve kalan ödemesini görebilir.
- **Meta WhatsApp Cloud API Botu (`/api/whatsapp/webhook`):** Gelen mesajlardaki TC, Belge Kodu veya gönderen telefon numarasını otomatik eşleştirip durum yanıtı döner. Paneldeki **WhatsApp Bot** sekmesinde canlı test simülatörü bulunur.

## Yerel Çalıştırma

```powershell
npm.cmd install
npm.cmd run dev
```

Varsayılan olarak hiçbir ortam değişkeni olmadan `data/local-db.json` ile yerel demo veritabanında çalışır.

## Supabase ve Vercel Canlı Kurulum

1. Ücretsiz bir Supabase projesi oluşturun.
2. `supabase/migrations/0001_mandira_schema.sql` dosyasını Supabase SQL Editor içinde çalıştırın.
3. `.env.example` dosyasındaki `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ve `SUPABASE_SERVICE_ROLE_KEY` bilgilerini `.env.local` (veya Vercel Environment Variables) içine ekleyin.
4. Otomatik WhatsApp botu için Meta for Developers üzerinden Webhook URL'ini `https://<domain>/api/whatsapp/webhook` olarak tanımlayın ve `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` değişkenlerini ekleyin.
