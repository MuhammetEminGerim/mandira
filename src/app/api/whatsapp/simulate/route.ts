import { recordActivity } from "@/lib/panel-activity";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { processWhatsAppInquiry } from "@/lib/whatsapp-bot";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await request.json()) as {
      phone?: string;
      text?: string;
    };

    const text = (body.text ?? "").trim();
    if (!text) {
      return NextResponse.json(
        { error: "Test mesajı boş olamaz." },
        { status: 400 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    const result = await processWhatsAppInquiry({
      senderPhone: body.phone ?? "",
      messageText: text,
      baseUrl: origin,
      source: "simulator",
    });

    await recordActivity(auth.session.display_name, "WhatsApp testi", body.phone ?? "");
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Bot simülasyonu çalıştırılamadı.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
