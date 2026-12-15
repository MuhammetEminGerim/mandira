import { NextResponse } from "next/server";
import { getPanelActor, getPanelSessionUser } from "@/lib/auth";
import {
  PANEL_SESSION_COOKIE,
  PANEL_SESSION_MAX_AGE_SECONDS,
  signPanelSession,
} from "@/lib/auth-token";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await getPanelSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Panel oturumu bulunamadı." },
        { status: 401 }
      );
    }

    const body = (await request.json()) as { actor_id?: string };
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
      err instanceof Error ? err.message : "Kullanıcı değiştirilemedi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
