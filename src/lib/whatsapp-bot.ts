import {
  appendWhatsAppLog,
  inquireCustomerStatus,
} from "@/lib/data-service";
import { formatCurrency, toWhatsAppPhone } from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { PublicInquiryRecord } from "@/types/mandira";

function extractLookupToken(messageText: string): string | null {
  const trimmed = messageText.trim();

  // Sorgulama yalnızca belge numarası (KRB-YYYY-NNN) ile yapılır.
  const codeMatch = trimmed.match(/\bKRB-\d{4}-\d+\b/i);
  if (codeMatch) return codeMatch[0].toUpperCase();

  return null;
}

function formatSingleRecordBlock(
  rec: PublicInquiryRecord,
  baseUrl: string
): string {
  const shareText = rec.share_label;

  const scheduleLines = !rec.animal_assigned
    ? ["Kesim Planı: Hayvan ataması yapılınca bildirilecek"]
    : rec.delivery_type === "canli_teslim"
      ? ["Teslim Şekli: Canlı Teslim (Kesim sırasına dahil değildir)"]
      : [
          `Kesim Planı: Bayram ${rec.slaughter_day}. Gün · Sıra #${rec.slaughter_order_no ?? "-"}`,
          `Tahmini Kesim Zamanı: ${rec.computed_slaughter_time}`,
        ];

  const trackingUrl = `${baseUrl.replace(/\/$/, "")}/sorgula?kod=${encodeURIComponent(rec.sale_code)}`;

  return [
    `Sayın ${rec.customer_name}`,
    `Belge No: ${rec.sale_code}`,
    rec.animal_assigned
      ? `Küpe No: ${rec.ear_tag_no} (${rec.breed} - ${shareText})`
      : `Hisse: ${shareText}`,
    `Hizmet Şekli: ${DELIVERY_TYPE_LABELS[rec.delivery_type]}`,
    ...scheduleLines,
    `Ödeme: Toplam ${formatCurrency(rec.agreed_price)} | Ödenen ${formatCurrency(rec.paid_amount)} | Kalan ${formatCurrency(rec.remaining_amount)}`,
    `Dijital kayıt ve PDF belgeniz: ${trackingUrl}`,
  ].join("\n");
}

export async function processWhatsAppInquiry(params: {
  senderPhone: string;
  messageText: string;
  baseUrl?: string;
  source: "webhook" | "simulator";
}): Promise<{
  replyText: string;
  matchedSaleCode: string | null;
  matchedCount: number;
}> {
  const baseUrl =
    params.baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";

  const token = extractLookupToken(params.messageText);
  const inquiry = await inquireCustomerStatus(token ?? "");

  let replyText: string;
  let matchedSaleCode: string | null = null;

  if (inquiry.results.length > 0) {
    matchedSaleCode = inquiry.results[0].sale_code;
    const blocks = inquiry.results.map((rec) =>
      formatSingleRecordBlock(rec, baseUrl)
    );
    replyText = [
      `*${inquiry.settings.business_name}*`,
      "Kurban kayıt, kesim sırası ve bakiye bilginiz:",
      "",
      blocks.join("\n\n---\n\n"),
    ].join("\n");
  } else {
    replyText = [
      `*${inquiry.settings.business_name}*`,
      "Hoş geldiniz. Kurban kaydınızı, kesim sıranızı, tahmini kesim saatinizi ve kalan bakiyenizi öğrenmek için belge numaranızı yazın:",
      "",
      "- Belge Numaranız (örn: KRB-2026-101)",
      "",
      `Dijital sorgulama ekranı: ${baseUrl.replace(/\/$/, "")}/sorgula`,
    ].join("\n");
  }

  await appendWhatsAppLog({
    sender_phone:
      toWhatsAppPhone(params.senderPhone) || params.senderPhone || "Bilinmiyor",
    incoming_text: params.messageText.trim(),
    reply_text: replyText,
    matched_sale_code: matchedSaleCode,
    source: params.source,
  });

  return {
    replyText,
    matchedSaleCode,
    matchedCount: inquiry.results.length,
  };
}

export async function sendMetaWhatsAppText(
  toPhone: string,
  textBody: string
): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    return {
      sent: false,
      reason:
        "WHATSAPP_ACCESS_TOKEN veya WHATSAPP_PHONE_NUMBER_ID tanımlı değil.",
    };
  }

  const normalizedTo = toWhatsAppPhone(toPhone);
  const res = await fetch(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizedTo,
        type: "text",
        text: {
          preview_url: true,
          body: textBody,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { sent: false, reason: `Meta API ${res.status}: ${errText}` };
  }

  return { sent: true };
}
