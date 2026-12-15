import { NextResponse } from "next/server";
import { getPanelActor } from "@/lib/auth";
import {
  PANEL_SESSION_COOKIE,
  PANEL_SESSION_MAX_AGE_SECONDS,
  signPanelSession,
  verifyLoginTicket,
} from "@/lib/auth-token";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      ticket?: string;
      actor_id?: string;
    };

    if (!verifyLoginTicket(body.ticket ?? "")) {
      return NextResponse.json(
        { error: "Giriş süresi doldu. Lütfen şifreyi tekrar girin." },
        { status: 401 }
      );
    }

    const user = getPanelActor(body.actor_id ?? "");
    if (!user) {
      return NextResponse.json(
        { error: "Geçersiz kullanıcı seçimi." },
        { status: 400 }
      );
    }

    const token = signPanelSession(user);
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const isHttps =
      forwardedProto === "https" || new URL(request.url).protocol === "https:";

    const response = NextResponse.json({ user });
    response.cookies.set(PANEL_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: PANEL_SESSION_MAX_AGE_SECONDS,
    });
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Kullanıcı seçimi kaydedilemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
