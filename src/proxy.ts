import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  PANEL_SESSION_COOKIE,
  verifyPanelSession,
} from "@/lib/auth-token";

const PUBLIC_API_PREFIXES = ["/api/auth/", "/api/public/"];

function isPublicApi(pathname: string): boolean {
  if (pathname === "/api/whatsapp/webhook") return true;
  return PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(PANEL_SESSION_COOKIE)?.value;
  const session = verifyPanelSession(token);

  if (pathname === "/panel/giris") {
    if (session) {
      return NextResponse.redirect(new URL("/panel", request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/panel" || pathname.startsWith("/panel/")) {
    if (!session) {
      const loginUrl = new URL("/panel/giris", request.url);
      const nextPath = `${pathname}${search}`;
      if (nextPath && nextPath !== "/panel") {
        loginUrl.searchParams.set("next", nextPath);
      }
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    if (isPublicApi(pathname)) {
      return NextResponse.next();
    }
    if (!session) {
      return NextResponse.json(
        { error: "Bu işlem için panel oturumu gerekli." },
        { status: 401 }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/panel", "/panel/:path*", "/api/:path*"],
};
