# Mandıra & Kurban Yönetim Sistemi (Web + PWA)

iOS (iPhone Safari), Android (Chrome) ve PC üzerinden 3-4 aile üyesinin aynı anda kullanabileceği kurbanlık kayıt, hisse ve tekil satış, kapora/bakiye takibi, imzalı A4 PDF kesim belgesi, canlı kesim sırası ve otomatik WhatsApp bot uygulaması.

## Özellikler

- **Web + PWA (iOS & Android):** App Store veya APK gerektirmeden Safari ("Ana Ekrana Ekle") ve Chrome ("Uygulamayı Yükle") üzerinden tam ekran mobil uygulama olarak çalışır.
- **Kurbanlık ve Müşteri Yönetimi:** Kurbanlıkları (küpe no, telefon kamerasından sıkıştırılmış fotoğraf, canlı ağırlık, tekil veya 1-7 hisseli satış, kesim günü/sırası) ve müşterileri ayrı ayrı kaydedip sonradan eşleştirme veya satış anında hızlı müşteri ekleme.
- **Kapora ve Kalan Ödeme Takibi:** Her satışta kapora, ara ödeme ve kalan tahsilat geçmişi tutulur; kalan miktar otomatik hesaplanır.
- **Resmi A4 PDF Belge (`/belge/[saleId]`):** Müşteri bilgileri, kesim sırası, kurban küpe no ve fotoğrafı, verilen/kalan miktar, canlı takip QR kodu ve dijital/ıslak imza alanlarıyla tek tıkla PDF indirilebilir, yazdırılabilir ve WhatsApp'tan paylaşılabilir.
- **Görselli Ana Menü ve Müşteri Sorgulama (`/` ve `/sorgula`):** Ana ekranda arka plan görselli karşılama menüsü, yalnızca **Belge No** (`KRB-2026-...`) ile kurban sorgulama ve müşteri isimlerini gizleyen özet kesim listesi (gün, sıra no, küpe no, ırk, tahmini kesim saati) yer alır. Ana ekranda yönetim paneli bağlantısı bulunmaz.
- **Şifreli Yönetim Paneli (`/panel`):** Panele kullanıcı adı ve şifre ile giriş yapılır; oturum cihazda açık kalır. Satış ve tahsilat kayıtlarında işlemi yapan kullanıcının adı otomatik görünür. Varsayılan hesaplar:
  - `admin` / `admin2026` (yönetici)
  - `ahmet` / `ahmet2026`, `mehmet` / `mehmet2026`, `mustafa` / `mustafa2026`, `ali` / `ali2026`
  - Canlı ortamda şifreler `PANEL_ADMIN_PASSWORD`, `PANEL_AHMET_PASSWORD`, `PANEL_MEHMET_PASSWORD`, `PANEL_MUSTAFA_PASSWORD`, `PANEL_ALI_PASSWORD` ortam değişkenleriyle değiştirilmelidir.
- **Meta WhatsApp Cloud API Botu (`/api/whatsapp/webhook`):** Gelen mesajlardaki belge numarasını (`KRB-2026-...`) eşleştirip durum yanıtı döner. Paneldeki **WhatsApp Bot** sekmesinde canlı test simülatörü bulunur.

## Yerel Çalıştırma

```powershell
npm.cmd install
npm.cmd run dev
```

Varsayılan olarak hiçbir ortam değişkeni olmadan `data/local-db.json` ile yerel demo veritabanında çalışır.

## Supabase ve Vercel Canlı Kurulum

1. Ücretsiz bir Supabase projesi oluşturun.
2. `supabase/migrations/0001_mandira_schema.sql` ve ardından `supabase/migrations/0002_inquiry_by_sale_code.sql` dosyalarını Supabase SQL Editor içinde çalıştırın.
3. `.env.example` dosyasındaki `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ve `SUPABASE_SERVICE_ROLE_KEY` bilgilerini `.env.local` (veya Vercel Environment Variables) içine ekleyin.
4. Panel girişi için `PANEL_SESSION_SECRET` ve kullanıcı şifrelerini (`PANEL_ADMIN_PASSWORD` vb.) Vercel ortam değişkenlerine ekleyin.
5. Otomatik WhatsApp botu için Meta for Developers üzerinden Webhook URL'ini `https://<domain>/api/whatsapp/webhook` olarak tanımlayın ve `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` değişkenlerini ekleyin.
