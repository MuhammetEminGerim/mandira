import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { PANEL_SESSION_COOKIE, verifyPanelSession } from "@/lib/auth-token";
import { findPanelActor } from "@/lib/panel-actors";
import type { PanelSessionUser } from "@/types/mandira";

const DEFAULT_SHARED_PASSWORD = "yorukhanbesi2026";

function getSharedPassword(): string {
  const fromEnv = process.env.PANEL_SHARED_PASSWORD;
  return fromEnv && fromEnv.trim().length > 0
    ? fromEnv.trim()
    : DEFAULT_SHARED_PASSWORD;
}

function secureCompare(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export function authenticatePanelPassword(passwordInput: string): boolean {
  const password = passwordInput ?? "";
  if (!password) return false;
  return secureCompare(getSharedPassword(), password);
}

export function getPanelActor(actorId: string): PanelSessionUser | null {
  const actor = findPanelActor(actorId);
  if (!actor) return null;
  return {
    id: actor.id,
    display_name: actor.display_name,
    role: "staff",
  };
}

export async function getPanelSessionUser(): Promise<PanelSessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PANEL_SESSION_COOKIE)?.value;
  return verifyPanelSession(token);
}

export async function requireAdminApi(): Promise<
  | { session: PanelSessionUser; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const session = await getPanelSessionUser();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: "Yetkisiz erişim. Lütfen yönetim paneline giriş yapın." },
        { status: 401 }
      ),
    };
  }
  return { session, errorResponse: null };
}
