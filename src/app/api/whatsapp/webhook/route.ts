import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  processWhatsAppInquiry,
  sendMetaWhatsAppText,
} from "@/lib/whatsapp-bot";

export const dynamic = "force-dynamic";

function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true;
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;

  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Meta WhatsApp Cloud API Webhook Doğrulama (GET)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken =
    process.env.WHATSAPP_VERIFY_TOKEN || "mandira_kurban_2026_verify";

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return NextResponse.json(
    { error: "Webhook doğrulaması başarısız." },
    { status: 403 }
  );
}

interface MetaWebhookPayload {
  entry?: Array<{
    changes?: Array<{
      value?: {
        messages?: Array<{
          from?: string;
          type?: string;
          text?: { body?: string };
        }>;
      };
    }>;
  }>;
}

/**
 * Meta WhatsApp Cloud API Gelen Mesaj İşleyici (POST)
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-hub-signature-256");

    if (!verifyMetaSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Geçersiz Meta imzası." }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as MetaWebhookPayload;
    const origin =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    const replies: Array<{
      to: string;
      reply: string;
      delivered: boolean;
      reason?: string;
    }> = [];

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const msg of change.value?.messages ?? []) {
          if (msg.type !== "text" || !msg.from || !msg.text?.body) continue;
          const result = await processWhatsAppInquiry({
            senderPhone: msg.from,
            messageText: msg.text.body,
            baseUrl: origin,
            source: "webhook",
          });
          const delivery = await sendMetaWhatsAppText(msg.from, result.replyText);
          replies.push({
            to: msg.from,
            reply: result.replyText,
            delivered: delivery.sent,
            reason: delivery.reason,
          });
        }
      }
    }

    return NextResponse.json({ status: "ok", processed: replies.length, replies });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Webhook işlenirken hata oluştu.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
