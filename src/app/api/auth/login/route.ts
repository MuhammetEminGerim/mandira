import { NextResponse } from "next/server";
import { authenticatePanelPassword } from "@/lib/auth";
import { signLoginTicket } from "@/lib/auth-token";
import { PANEL_ACTORS } from "@/lib/panel-actors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: string };

    if (!authenticatePanelPassword(body.password ?? "")) {
      return NextResponse.json(
        { error: "Şifre hatalı." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      ticket: signLoginTicket(),
      actors: PANEL_ACTORS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Giriş işlemi başarısız oldu.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
