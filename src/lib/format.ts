import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type {
  AnimalSpecies,
  DeliveryType,
  PaymentMethod,
  PaymentType,
} from "@/types/mandira";

const currencyFormatter = new Intl.NumberFormat("tr-TR", {
  maximumFractionDigits: 0,
});

export function formatCurrency(amount: number | null | undefined): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${currencyFormatter.format(Math.round(safe))} ₺`;
}

/** Fiyat kutuları için binlik ayraçlı gösterim: "250000" -> "250.000" */
export function formatPriceInput(value: string | number | null | undefined): string {
  const digits = extractDigits(String(value ?? ""));
  if (!digits) return "";
  const normalized = digits.replace(/^0+(?=\d)/, "");
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return "";
  return currencyFormatter.format(Math.round(numeric));
}

/** Fiyat kutusundaki "250.000" gibi metni sayıya çevirir. */
export function parsePriceInput(value: string | null | undefined): number {
  const digits = extractDigits(value);
  return digits ? Number(digits) || 0 : 0;
}

export function extractDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

/**
 * Normalizes Turkish phone numbers to 10-digit comparison key: 5xxxxxxxxx
 */
export function normalizePhoneKey(input: string | null | undefined): string {
  const digits = extractDigits(input);
  if (digits.length === 12 && digits.startsWith("90")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  if (digits.length === 10 && digits.startsWith("5")) {
    return digits;
  }
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function formatPhoneTR(input: string | null | undefined): string {
  const key = normalizePhoneKey(input);
  if (key.length === 10 && key.startsWith("5")) {
    return `0${key.slice(0, 3)} ${key.slice(3, 6)} ${key.slice(6, 8)} ${key.slice(8, 10)}`;
  }
  return (input ?? "").trim();
}

export function toWhatsAppPhone(input: string | null | undefined): string {
  const key = normalizePhoneKey(input);
  if (key.length === 10 && key.startsWith("5")) {
    return `90${key}`;
  }
  return extractDigits(input);
}

export function maskTcNo(tc: string | null | undefined): string | null {
  const digits = extractDigits(tc);
  if (digits.length !== 11) return null;
  return `*******${digits.slice(-4)}`;
}

export const dayInTurkey = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
});

export function formatDateTR(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateTimeTR(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export const SPECIES_LABELS: Record<AnimalSpecies, string> = {
  buyukbas: "Büyükbaş",
  kucukbas: "Küçükbaş",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  nakit: "Nakit",
  iban_havale: "IBAN / Havale",
  kredi_karti: "Kredi Kartı",
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  kapora: "Kapora",
  ara_odeme: "Ara Ödeme",
  kalan_tahsilat: "Kalan Tahsilat",
};

export function getDeliveryTypeTone(deliveryType: DeliveryType): string {
  switch (deliveryType) {
    case "kesim_ve_sokum":
      return "bg-emerald-50 text-emerald-900 border-emerald-200";
    case "sadece_kesim":
      return "bg-sky-50 text-sky-900 border-sky-200";
    case "canli_teslim":
      return "bg-amber-50 text-amber-900 border-amber-200";
  }
}

/** Hisse satışında hayvan atanana kadar kesim saati yerine gösterilen metin */
export const UNASSIGNED_ANIMAL_TEXT = "Hayvan ataması bekleniyor";

/** Satışın hisse/tam etiketi: "Tam Kurban" veya "2 Hisse (42.000 ₺)" */
export function getSaleShareLabel(sale: {
  sale_type: "tam" | "hisse";
  share_count: number;
  share_unit_price: number | null;
  animal?: { sale_mode: "tekil" | "hisseli"; total_shares: number } | null;
}): string {
  if (sale.sale_type === "hisse") {
    const price =
      sale.share_unit_price != null
        ? ` (${formatCurrency(sale.share_unit_price)})`
        : "";
    return `${sale.share_count} Hisse${price}`;
  }
  if (sale.animal && sale.animal.sale_mode === "hisseli") {
    return `${sale.share_count} / ${sale.animal.total_shares} Hisse`;
  }
  return "Tam Kurban";
}

export function buildCustomerWhatsAppLink(params: {
  phone: string;
  businessName: string;
  customerName: string;
  saleCode: string;
  earTagNo: string | null;
  shareLabel: string;
  deliveryType: DeliveryType;
  slaughterDay: number | null;
  slaughterOrderNo: number | null;
  computedSlaughterTime: string;
  agreedPrice: number;
  paidAmount: number;
  remainingAmount: number;
  baseUrl: string;
}): string {
  const waPhone = toWhatsAppPhone(params.phone);
  const trackingUrl = `${params.baseUrl.replace(/\/$/, "")}/sorgula?kod=${encodeURIComponent(params.saleCode)}`;

  const scheduleLine = !params.earTagNo
    ? "Kesim Planı: Hayvan ataması yapılınca bildirilecek"
    : params.deliveryType === "canli_teslim"
      ? "Teslim: Canlı Teslim (Kesim sırasına dahil değildir)"
      : `Kesim Planı: Bayram ${params.slaughterDay ?? "-"}. Gün · Sıra #${params.slaughterOrderNo ?? "-"} · Tahmini Kesim: ${params.computedSlaughterTime}`;

  const lines = [
    `Selamün Aleyküm Sayın ${params.customerName},`,
    `${params.businessName} kurban kaydınızın bilgileri:`,
    "",
    `Belge No: ${params.saleCode}`,
    params.earTagNo
      ? `Küpe No: ${params.earTagNo} · ${params.shareLabel}`
      : `Hisse: ${params.shareLabel}`,
    `Hizmet Şekli: ${DELIVERY_TYPE_LABELS[params.deliveryType]}`,
    scheduleLine,
    `Toplam Tutar: ${formatCurrency(params.agreedPrice)}`,
    `Ödenen (Kapora): ${formatCurrency(params.paidAmount)}`,
    `Kalan Miktar: ${formatCurrency(params.remainingAmount)}`,
    "",
    `Dijital kayıt ve PDF belgeniz: ${trackingUrl}`,
  ];
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(lines.join("\n"))}`;
}
