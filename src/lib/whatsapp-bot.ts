import {
  appendWhatsAppLog,
  inquireCustomerStatus,
} from "@/lib/data-service";
import { formatCurrency, toWhatsAppPhone } from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { PublicInquiryRecord } from "@/types/mandira";

function extractLookupToken(messageText: string): string | null {
  const trimmed = messageText.trim();

  const codeMatch = trimmed.match(/\bKRB-\d{4}-\d+\b/i);
  if (codeMatch) return codeMatch[0].toUpperCase();

  const tagMatch = trimmed.match(/\bTR-[A-Z0-9-]{4,}\b/i);
  if (tagMatch) return tagMatch[0].toUpperCase();

  const compactDigits = trimmed.replace(/[\s()-]+/g, "");
  const tcMatch = compactDigits.match(/(?<!\d)(\d{11})(?!\d)/);
  if (tcMatch) return tcMatch[1];

  const phoneMatch = compactDigits.match(/(?<!\d)(0?5\d{9})(?!\d)/);
  if (phoneMatch) return phoneMatch[1];

  return null;
}

function formatSingleRecordBlock(
  rec: PublicInquiryRecord,
  baseUrl: string
): string {
  const shareText =
    rec.sale_mode === "tekil"
      ? "Tam Kurban"
      : `${rec.share_count} / ${rec.total_shares} Hisse`;

  const scheduleLines =
    rec.delivery_type === "canli_teslim"
      ? ["Teslim Şekli: Canlı Teslim (Kesim sırasına dahil değildir)"]
      : [
          `Kesim Planı: Bayram ${rec.slaughter_day}. Gün · Sıra #${rec.slaughter_order_no ?? "-"}`,
          `Tahmini Kesim Zamanı: ${rec.computed_slaughter_time}`,
        ];

  const trackingUrl = `${baseUrl.replace(/\/$/, "")}/sorgula?kod=${encodeURIComponent(rec.sale_code)}`;

  return [
    `Sayın ${rec.customer_name}`,
    `Belge No: ${rec.sale_code}`,
    `Küpe No: ${rec.ear_tag_no} (${rec.breed} - ${shareText})`,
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

  let inquiry = token ? await inquireCustomerStatus(token) : null;
  if (!inquiry || inquiry.results.length === 0) {
    if (params.senderPhone) {
      const byPhone = await inquireCustomerStatus(params.senderPhone);
      if (byPhone.results.length > 0) {
        inquiry = byPhone;
      } else if (!inquiry) {
        inquiry = byPhone;
      }
    }
  }

  if (!inquiry) {
    inquiry = await inquireCustomerStatus("");
  }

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
      "Hoş geldiniz. Kurban kaydınızı, kesim sıranızı, tahmini kesim saatinizi ve kalan bakiyenizi öğrenmek için aşağıdakilerden birini yazın:",
      "",
      "- 11 haneli TC Kimlik Numaranız (örn: 10482910482)",
      "- Belge Kodunuz (örn: KRB-2026-101)",
      "- Kayıtlı Telefon Numaranız",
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
