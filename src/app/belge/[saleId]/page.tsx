"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Download,
  MessageCircle,
  PenLine,
  Printer,
  Share2,
  X,
} from "lucide-react";
import { SignaturePad } from "@/components/signature-pad";
import {
  buildCustomerWhatsAppLink,
  formatCurrency,
  formatDateTR,
  formatPhoneTR,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  SPECIES_LABELS,
  getSaleShareLabel,
} from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { MandiraSettings, SaleWithDetails } from "@/types/mandira";

export default function BelgePage() {
  const params = useParams<{ saleId: string }>();
  const saleId = params?.saleId;

  const receiptRef = useRef<HTMLDivElement | null>(null);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const [sale, setSale] = useState<SaleWithDetails | null>(null);
  const [settings, setSettings] = useState<MandiraSettings | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const [signModalOpen, setSignModalOpen] = useState(false);
  const [draftCustomerSig, setDraftCustomerSig] = useState<string | null>(null);
  const [savingSig, setSavingSig] = useState(false);

  const reloadData = useCallback(async () => {
    if (!saleId) return;
    try {
      const res = await fetch(
        `/api/public/document/${encodeURIComponent(saleId)}`,
        {
          cache: "no-store",
        }
      );
      const json = (await res.json()) as {
        sale?: SaleWithDetails;
        settings?: MandiraSettings;
        error?: string;
      };
      if (!res.ok || !json.sale || !json.settings) {
        throw new Error(json.error || "Satış belgesi bulunamadı.");
      }
      setSale(json.sale);
      setSettings(json.settings);
      setDraftCustomerSig(json.sale.customer_signature);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Belge yüklenemedi.");
    }
  }, [saleId]);

  useEffect(() => {
    if (!saleId) return;
    let active = true;
    fetch(`/api/public/document/${encodeURIComponent(saleId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as {
          sale?: SaleWithDetails;
          settings?: MandiraSettings;
          error?: string;
        };
        if (!res.ok || !json.sale || !json.settings) {
          throw new Error(json.error || "Satış belgesi bulunamadı.");
        }
        return { sale: json.sale, settings: json.settings };
      })
      .then(async ({ sale: loadedSale, settings: loadedSettings }) => {
        const trackingUrl = `${window.location.origin}/sorgula?kod=${encodeURIComponent(loadedSale.sale_code)}`;
        const qr = await QRCode.toDataURL(trackingUrl, {
          width: 180,
          margin: 1,
          color: { dark: "#111915", light: "#FFFFFF" },
        });
        if (!active) return;
        setSale(loadedSale);
        setSettings(loadedSettings);
        setDraftCustomerSig(loadedSale.customer_signature);
        setQrDataUrl(qr);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Belge yüklenemedi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [saleId]);

  async function generatePdfBlob(): Promise<{ blob: Blob; filename: string }> {
    const node = receiptRef.current;
    if (!node || !sale) {
      throw new Error("Belge alanı hazır değil.");
    }
    const [{ toJpeg }, { jsPDF }] = await Promise.all([
      import("html-to-image"),
      import("jspdf"),
    ]);

    const dataUrl = await toJpeg(node, {
      quality: 0.95,
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      cacheBust: true,
    });

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const maxW = pageWidth - margin * 2;
    const maxH = pageHeight - margin * 2;

    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Belge görüntüsü oluşturulamadı."));
      img.src = dataUrl;
    });

    const ratio = Math.min(maxW / img.width, maxH / img.height);
    const renderW = img.width * ratio;
    const renderH = img.height * ratio;
    const offsetX = (pageWidth - renderW) / 2;

    pdf.addImage(dataUrl, "JPEG", offsetX, margin, renderW, renderH);
    const filename = `Kurban-Belgesi-${sale.sale_code}.pdf`;
    const blob = pdf.output("blob");
    return { blob, filename };
  }

  async function handleDownloadPdf() {
    setPdfBusy(true);
    try {
      const { blob, filename } = await generatePdfBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "PDF indirilirken hata oluştu. Yazdır butonundan PDF Kaydet seçeneğini kullanabilirsiniz."
      );
    } finally {
      setPdfBusy(false);
    }
  }

  async function handleNativeShare() {
    if (!sale || !settings) return;
    setPdfBusy(true);
    try {
      const { blob, filename } = await generatePdfBlob();
      const file = new File([blob], filename, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `${settings.business_name} - ${sale.sale_code}`,
          text: `${sale.customer.full_name} adına kurban satış ve kesim sırası belgesi (${sale.sale_code}).`,
          files: [file],
        });
        return;
      }
      const shareLabel = getSaleShareLabel(sale);
      const wa = buildCustomerWhatsAppLink({
        phone: sale.customer.phone,
        businessName: settings.business_name,
        customerName: sale.customer.full_name,
        saleCode: sale.sale_code,
        earTagNo: sale.animal?.ear_tag_no ?? null,
        shareLabel,
        deliveryType: sale.delivery_type,
        slaughterDay: sale.animal?.slaughter_day ?? null,
        slaughterOrderNo: sale.animal?.slaughter_order_no ?? null,
        computedSlaughterTime: sale.computed_slaughter_time,
        agreedPrice: sale.agreed_price,
        paidAmount: sale.paid_amount,
        remainingAmount: sale.remaining_amount,
        baseUrl: origin,
      });
      window.open(wa, "_blank", "noopener,noreferrer");
    } finally {
      setPdfBusy(false);
    }
  }

  async function handleSaveSignature(e: React.FormEvent) {
    e.preventDefault();
    if (!sale) return;
    setSavingSig(true);
    try {
      const res = await fetch(`/api/sales/${sale.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_signature: draftCustomerSig,
        }),
      });
      if (res.ok) {
        await reloadData();
        setSignModalOpen(false);
      }
    } finally {
      setSavingSig(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] p-8 text-center text-sm text-[#4E5D55]">
        Kurban belgesi hazırlanıyor...
      </div>
    );
  }

  if (error || !sale || !settings) {
    return (
      <div className="min-h-screen bg-[#F6F8F7] p-8">
        <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-center">
          <div className="text-base font-bold text-red-700">
            {error || "Belge bulunamadı."}
          </div>
          <Link
            href="/panel/satislar"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#14532D] px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Satışlara Dön
          </Link>
        </div>
      </div>
    );
  }

  const logoSrc = settings.logo_url || "/farm-logo-default.svg";
  const shareText =
    sale.animal && sale.animal.sale_mode === "tekil"
      ? "Tam Kurban (Tekil)"
      : getSaleShareLabel(sale);

  const waUrl = buildCustomerWhatsAppLink({
    phone: sale.customer.phone,
    businessName: settings.business_name,
    customerName: sale.customer.full_name,
    saleCode: sale.sale_code,
    earTagNo: sale.animal?.ear_tag_no ?? null,
    shareLabel: shareText,
    deliveryType: sale.delivery_type,
    slaughterDay: sale.animal?.slaughter_day ?? null,
    slaughterOrderNo: sale.animal?.slaughter_order_no ?? null,
    computedSlaughterTime: sale.computed_slaughter_time,
    agreedPrice: sale.agreed_price,
    paidAmount: sale.paid_amount,
    remainingAmount: sale.remaining_amount,
    baseUrl: origin,
  });

  return (
    <div className="print-wrapper min-h-screen bg-[#EDF2EF] px-3 py-6 sm:px-6">
      {/* İşlem çubuğu (Yazdırırken ve PDF alırken gizlenir) */}
      <div className="no-print mx-auto mb-5 flex max-w-[820px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3DF] bg-white p-3.5 shadow-xs">
        <Link
          href="/panel/satislar"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-[#4E5D55] transition-colors duration-150 hover:bg-[#EDF2EF] hover:text-[#111915]"
        >
          <ArrowLeft className="h-4 w-4" />
          Panele Dön
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSignModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2 text-sm font-semibold text-[#111915] hover:bg-[#EDF2EF]"
          >
            <PenLine className="h-4 w-4 text-[#14532D]" />
            Müşteri İmzası Al
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2 text-sm font-semibold text-[#111915] hover:bg-[#EDF2EF]"
          >
            <Printer className="h-4 w-4 text-[#14532D]" />
            Yazdır
          </button>

          <button
            type="button"
            disabled={pdfBusy}
            onClick={handleNativeShare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] px-3.5 py-2 text-sm font-semibold text-[#14532D] hover:bg-[#DCFCE7] disabled:opacity-60"
          >
            <Share2 className="h-4 w-4" />
            Paylaş
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-sm font-semibold text-[#14532D] hover:bg-[#ECFDF3]"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>

          <button
            type="button"
            disabled={pdfBusy}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#14532D] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {pdfBusy ? "PDF Hazırlanıyor..." : "PDF İndir"}
          </button>
        </div>
      </div>

      {/* Resmi A4 Belge Sayfası */}
      <div className="mx-auto max-w-[820px] overflow-x-auto print:max-w-none print:overflow-visible">
        <div
          id="receipt-sheet"
          ref={receiptRef}
          className="print-sheet mx-auto w-[794px] rounded-xl border border-[#C6D2CB] bg-[#FFFFFF] p-4 text-[#111915] shadow-sm"
          style={{ backgroundColor: "#FFFFFF", color: "#111915" }}
        >
          {/* Üst Başlık: Çiftlik Logosu ve Dijital Belge QR */}
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#14532D] pb-2.5">
            <div className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoSrc}
                alt={settings.business_name}
                className="h-12 w-12 shrink-0 rounded-xl border border-[#DCE3DF] bg-[#FFFFFF] object-contain"
              />
              <div>
                <h1 className="text-lg font-extrabold leading-tight tracking-tight text-[#111915]">
                  {settings.business_name}
                </h1>
                <div className="text-[11px] text-[#4E5D55]">
                  {settings.business_address} · Tel: {settings.business_phone}
                </div>
                <div className="mt-1 text-xs font-extrabold tracking-wide text-[#14532D]">
                  KURBAN SATIŞ, HİSSE VE KESİM SIRASI KAYIT BELGESİ
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3 text-right">
              <div className="space-y-0.5 whitespace-nowrap text-xs tabular-nums">
                <div>
                  <span className="text-[#4E5D55]">Belge No: </span>
                  <strong className="text-sm font-extrabold text-[#111915]">
                    {sale.sale_code}
                  </strong>
                </div>
                <div>
                  <span className="text-[#4E5D55]">Kayıt Tarihi: </span>
                  <strong className="font-semibold text-[#111915]">
                    {formatDateTR(sale.created_at)}
                  </strong>
                </div>
                <div>
                  <span className="text-[#4E5D55]">Kaydeden: </span>
                  <strong className="font-semibold text-[#111915]">
                    {sale.created_by_name || "Mandıra Yetkilisi"}
                  </strong>
                </div>
              </div>
              {qrDataUrl ? (
                <div className="rounded-lg border border-[#DCE3DF] p-0.5 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrDataUrl}
                    alt="Dijital Belge QR Kodu"
                    className="h-14 w-14"
                  />
                  <div className="text-[8px] font-semibold leading-none text-[#4E5D55]">
                    DİJİTAL BELGE QR
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Müşteri Bilgileri & Kesim Sırası / Tahmini Kesim Zamanı */}
          <div className="mt-2.5 grid grid-cols-12 gap-3.5">
            <div className="col-span-7 rounded-xl border border-[#DCE3DF] p-2.5">
              <div className="border-b border-[#EDF2EF] pb-1 text-[11px] font-bold uppercase tracking-wide text-[#14532D]">
                Müşteri / Hissedar Bilgileri
              </div>
              <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">Ad Soyad</dt>
                  <dd className="text-sm font-bold leading-tight text-[#111915]">
                    {sale.customer.full_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">Telefon</dt>
                  <dd className="text-sm font-semibold leading-tight text-[#111915] tabular-nums">
                    {formatPhoneTR(sale.customer.phone)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">TC Kimlik No</dt>
                  <dd className="text-sm font-semibold leading-tight text-[#111915] tabular-nums">
                    {sale.customer.tc_no || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">
                    Hizmet / Teslim Şekli
                  </dt>
                  <dd className="text-sm font-bold leading-tight text-[#14532D]">
                    {DELIVERY_TYPE_LABELS[sale.delivery_type]}
                  </dd>
                </div>
                {sale.delivery_type === "canli_teslim" && sale.customer.address ? (
                  <div className="col-span-2">
                    <dt className="text-[10px] text-[#4E5D55]">Teslimat Adresi</dt>
                    <dd className="text-xs font-medium leading-tight text-[#111915]">
                      {sale.customer.address}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>

            <div
              className="col-span-5 rounded-xl border border-[#14532D] p-2.5"
              style={{ backgroundColor: "#F3F8F5" }}
            >
              <div className="border-b border-[#C6D2CB] pb-1 text-[11px] font-bold uppercase tracking-wide text-[#14532D]">
                {sale.delivery_type === "canli_teslim"
                  ? "Teslim Şekli"
                  : "Kesim Sırası ve Tahmini Zaman"}
              </div>

              {!sale.animal ? (
                <div className="mt-2 space-y-1">
                  <div className="text-base font-extrabold text-[#14532D]">
                    Hayvan ataması yapılınca bildirilecek
                  </div>
                  <p className="text-xs leading-snug text-[#4E5D55]">
                    Hisse dağıtımı hayvanların kilosuna göre bayrama yakın
                    yapılır; kesim günü, sıra no ve tahmini saat o zaman
                    belgeye eklenir.
                  </p>
                </div>
              ) : sale.delivery_type === "canli_teslim" ? (
                <div className="mt-2 space-y-1">
                  <div className="text-base font-extrabold text-[#14532D]">
                    Canlı Teslim (Kesimsiz)
                  </div>
                  <p className="text-xs leading-snug text-[#4E5D55]">
                    Kurbanlık çiftlik kesim sırasına dahil değildir; müşteri
                    tarafından canlı olarak teslim alınacaktır.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-1.5 flex items-baseline justify-between">
                    <div>
                      <div className="text-[10px] text-[#4E5D55]">Kesim Günü</div>
                      <div className="text-base font-extrabold text-[#111915] tabular-nums">
                        Bayram {sale.animal.slaughter_day}. Gün
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#4E5D55]">
                        Kesim Sıra No
                      </div>
                      <div className="text-2xl font-extrabold leading-none text-[#14532D] tabular-nums">
                        #{sale.animal.slaughter_order_no ?? "-"}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 border-t border-[#C6D2CB] pt-1.5">
                    <div className="text-[10px] font-medium text-[#4E5D55]">
                      Tahmini Kesim Zamanı (Sıraya Göre)
                    </div>
                    <div className="mt-0.5 text-xs font-extrabold text-[#111915] tabular-nums">
                      {sale.computed_slaughter_time}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Kurbanlık Bilgileri & Fotoğrafı */}
          <div className="mt-2.5 rounded-xl border border-[#DCE3DF] p-2.5">
            <div className="border-b border-[#EDF2EF] pb-1 text-[11px] font-bold uppercase tracking-wide text-[#14532D]">
              Kurbanlık Bilgileri, Küpe No ve Fotoğrafı
            </div>
            <div className="mt-2 grid grid-cols-12 items-center gap-3.5">
              <div className="col-span-4">
                <div className="overflow-hidden rounded-lg border border-[#C6D2CB] bg-[#EDF2EF]">
                  {sale.animal?.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sale.animal.photo_url}
                      alt={`Küpe No ${sale.animal.ear_tag_no}`}
                      className="h-[118px] w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-[118px] items-center justify-center text-xs text-[#4E5D55]">
                      Fotoğraf yok
                    </div>
                  )}
                </div>
              </div>

              <dl className="col-span-8 grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="col-span-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-2.5 py-1">
                  <dt className="text-[10px] text-[#4E5D55]">Küpe Numarası</dt>
                  <dd className="text-base font-extrabold leading-tight text-[#111915]">
                    {sale.animal?.ear_tag_no ?? "Atama bekleniyor"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">Tür / Irk</dt>
                  <dd className="text-sm font-bold leading-tight text-[#111915]">
                    {sale.animal
                      ? `${SPECIES_LABELS[sale.animal.species]} · ${sale.animal.breed}`
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">
                    Hisse / Satış Payı
                  </dt>
                  <dd className="text-sm font-bold leading-tight text-[#14532D]">
                    {shareText}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">Canlı Ağırlık</dt>
                  <dd className="text-sm font-semibold leading-tight text-[#111915]">
                    {sale.animal?.live_weight_kg
                      ? `${sale.animal.live_weight_kg} kg`
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#4E5D55]">
                    Tahmini Karkas / Padok
                  </dt>
                  <dd className="text-sm font-semibold leading-tight text-[#111915]">
                    {sale.animal?.estimated_meat_kg
                      ? `${sale.animal.estimated_meat_kg} kg`
                      : "-"}
                    {sale.animal?.pen_no ? ` · ${sale.animal.pen_no}` : ""}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Ödeme ve Bakiye Tablosu */}
          <div className="mt-2.5 rounded-xl border border-[#DCE3DF] p-2.5">
            <div className="border-b border-[#EDF2EF] pb-1 text-[11px] font-bold uppercase tracking-wide text-[#14532D]">
              Ödeme, Kapora ve Kalan Miktar Özeti
            </div>

            <div className="mt-2 grid grid-cols-3 gap-3 rounded-lg bg-[#F6F8F7] p-2 text-center tabular-nums">
              <div>
                <div className="text-[10px] text-[#4E5D55]">
                  Anlaşılan Toplam
                </div>
                <div className="text-base font-extrabold text-[#111915]">
                  {formatCurrency(sale.agreed_price)}
                </div>
              </div>
              <div className="border-x border-[#DCE3DF]">
                <div className="text-[10px] text-[#4E5D55]">
                  Verilen Miktar (Kapora / Ödenen)
                </div>
                <div className="text-base font-extrabold text-[#15803D]">
                  {formatCurrency(sale.paid_amount)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#4E5D55]">Kalan Miktar</div>
                <div
                  className="text-base font-extrabold"
                  style={{
                    color: sale.remaining_amount > 0 ? "#B91C1C" : "#15803D",
                  }}
                >
                  {formatCurrency(sale.remaining_amount)}
                </div>
              </div>
            </div>

            {sale.payments.length > 0 ? (
              <table className="mt-1.5 w-full text-left text-[11px] tabular-nums">
                <thead className="border-b border-[#DCE3DF] text-[#4E5D55]">
                  <tr>
                    <th className="py-0.5 font-semibold">Tarih</th>
                    <th className="py-0.5 font-semibold">Tür</th>
                    <th className="py-0.5 font-semibold">Yöntem</th>
                    <th className="py-0.5 font-semibold">Not</th>
                    <th className="py-0.5 text-right font-semibold">Tutar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF]">
                  {sale.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-0.5">{formatDateTR(p.paid_at)}</td>
                      <td className="py-0.5">
                        {PAYMENT_TYPE_LABELS[p.payment_type]}
                      </td>
                      <td className="py-0.5">
                        {PAYMENT_METHOD_LABELS[p.payment_method]}
                      </td>
                      <td className="py-0.5 text-[#4E5D55]">{p.note || "-"}</td>
                      <td className="py-0.5 text-right font-bold text-[#111915]">
                        {formatCurrency(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}

            {settings.iban_info ? (
              <div className="mt-1.5 border-t border-[#EDF2EF] pt-1 text-[11px] text-[#4E5D55]">
                <strong className="text-[#111915]">IBAN:</strong>{" "}
                {settings.iban_info}
              </div>
            ) : null}
          </div>

          {/* Alt Not ve Çiftlik Logolu Dijital Onay Mührü + Müşteri Onayı */}
          <div className="print-avoid-break mt-2.5">
            <p className="text-[10.5px] leading-snug text-[#4E5D55]">
              {settings.receipt_footer_note}
              {sale.notes ? ` Özel Not: ${sale.notes}` : ""}
            </p>

            <div className="mt-2 grid grid-cols-2 gap-3.5">
              <div
                className="rounded-xl border border-[#14532D] p-2.5"
                style={{ backgroundColor: "#F6F9F7" }}
              >
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#14532D]">
                  İŞLETME DİJİTAL ONAY VE KAYIT MÜHRÜ
                </div>
                <div className="mt-1.5 flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logoSrc}
                    alt="Çiftlik Logosu"
                    className="h-11 w-11 shrink-0 rounded-lg border border-[#C6D2CB] bg-[#FFFFFF] object-contain p-0.5"
                  />
                  <div className="space-y-0.5 text-[11px] leading-tight">
                    <div className="font-extrabold text-[#111915]">
                      {settings.business_name}
                    </div>
                    <div className="font-semibold text-[#14532D]">
                      Dijital Onaylı Resmi Kayıt Belgesi
                    </div>
                    <div className="text-[#4E5D55] tabular-nums">
                      Yetkili: {sale.created_by_name || "Mandıra Yetkilisi"} ·{" "}
                      {formatDateTR(sale.created_at)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#C6D2CB] p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#4E5D55]">
                  MÜŞTERİ / HİSSEDAR KAYIT TEYİDİ
                </div>
                {sale.customer_signature ? (
                  <div className="mt-1 flex h-12 items-center justify-center rounded-lg border border-[#DCE3DF] bg-[#FFFFFF]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sale.customer_signature}
                      alt="Müşteri İmzası"
                      className="max-h-11 object-contain"
                    />
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-0.5 text-[11px] leading-tight text-[#4E5D55]">
                    <div className="font-bold text-[#111915]">
                      {sale.customer.full_name}
                    </div>
                    <div className="tabular-nums">
                      Tel: {formatPhoneTR(sale.customer.phone)}
                    </div>
                    <div>
                      Dijital belge olarak düzenlenmiş ve müşteri kaydına
                      işlenmiştir.
                    </div>
                  </div>
                )}
                <div className="mt-1.5 flex justify-between border-t border-[#EDF2EF] pt-1 text-[10px] text-[#4E5D55] tabular-nums">
                  <span>Belge: {sale.sale_code}</span>
                  <span>TC: {sale.customer.tc_no || "-"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Ekranda Müşteri Dijital İmzası Modalı (İsteğe Bağlı Yüz Yüze Satışlar İçin) */}
      {signModalOpen ? (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-3">
              <h2 className="text-lg font-extrabold text-[#111915]">
                Müşteri Dijital İmzası Ekle
              </h2>
              <button
                type="button"
                onClick={() => setSignModalOpen(false)}
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSignature} className="mt-4 space-y-4">
              <p className="text-xs text-[#4E5D55]">
                İşletme onay alanında çiftlik logonuz otomatik görünür. Yüz yüze
                satışlarda isterseniz aşağıdan müşteri imzasını da alabilirsiniz.
              </p>
              <SignaturePad
                label={`Müşteri İmzası (${sale.customer.full_name})`}
                value={draftCustomerSig}
                onChange={setDraftCustomerSig}
              />

              <div className="flex justify-end gap-2 border-t border-[#DCE3DF] pt-4">
                <button
                  type="button"
                  onClick={() => setSignModalOpen(false)}
                  className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={savingSig}
                  className="rounded-xl bg-[#14532D] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {savingSig ? "Kaydediliyor..." : "İmzayı Belgeye İşle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
