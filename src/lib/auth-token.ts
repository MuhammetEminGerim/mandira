import { createHmac, timingSafeEqual } from "node:crypto";
import type { PanelSessionUser } from "@/types/mandira";

export const PANEL_SESSION_COOKIE = "mandira_panel_session";
export const PANEL_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 gün

interface PanelSessionPayload extends PanelSessionUser {
  exp: number;
}

function getSessionSecret(): string {
  return (
    process.env.PANEL_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "mandira-panel-local-dev-secret-change-me"
  );
}

export function signPanelSession(user: PanelSessionUser): string {
  const payload: PanelSessionPayload = {
    username: user.username,
    display_name: user.display_name,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + PANEL_SESSION_MAX_AGE_SECONDS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${signature}`;
}

export function verifyPanelSession(
  token: string | null | undefined
): PanelSessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<PanelSessionPayload>;

    if (
      typeof payload.username !== "string" ||
      typeof payload.display_name !== "string" ||
      (payload.role !== "admin" && payload.role !== "staff") ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

    return {
      username: payload.username,
      display_name: payload.display_name,
      role: payload.role,
    };
  } catch {
    return null;
  }
}
