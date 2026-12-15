import { NextResponse } from "next/server";
import { authenticatePanelUser } from "@/lib/auth";
import {
  PANEL_SESSION_COOKIE,
  PANEL_SESSION_MAX_AGE_SECONDS,
  signPanelSession,
} from "@/lib/auth-token";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
    };

    const user = authenticatePanelUser(
      body.username ?? "",
      body.password ?? ""
    );
    if (!user) {
      return NextResponse.json(
        { error: "Kullanıcı adı veya şifre hatalı." },
        { status: 401 }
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
      err instanceof Error ? err.message : "Giriş işlemi başarısız oldu.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
