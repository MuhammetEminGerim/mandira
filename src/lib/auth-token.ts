import { createHmac, timingSafeEqual } from "node:crypto";
import type { PanelSessionUser } from "@/types/mandira";

export const PANEL_SESSION_COOKIE = "mandira_panel_session";
export const PANEL_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 gün

const LOGIN_TICKET_MAX_AGE_SECONDS = 60 * 5; // 5 dakika

interface PanelSessionPayload extends PanelSessionUser {
  kind: "session";
  exp: number;
}

interface LoginTicketPayload {
  kind: "login";
  exp: number;
}

function getSessionSecret(): string {
  return (
    process.env.PANEL_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "mandira-panel-local-dev-secret-change-me"
  );
}

function signEncodedPayload(encoded: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
}

function encodePayload(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function readSignedPayload<T>(token: string | null | undefined): T | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = signEncodedPayload(encoded);
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    return JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as T;
  } catch {
    return null;
  }
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

export function signPanelSession(user: PanelSessionUser): string {
  const payload: PanelSessionPayload = {
    kind: "session",
    id: user.id,
    display_name: user.display_name,
    role: user.role,
    exp: nowSeconds() + PANEL_SESSION_MAX_AGE_SECONDS,
  };

  const encoded = encodePayload(payload);
  return `${encoded}.${signEncodedPayload(encoded)}`;
}

export function verifyPanelSession(
  token: string | null | undefined
): PanelSessionUser | null {
  const payload = readSignedPayload<Partial<PanelSessionPayload>>(token);
  if (!payload) return null;

  if (
    payload.kind !== "session" ||
    typeof payload.id !== "string" ||
    typeof payload.display_name !== "string" ||
    (payload.role !== "admin" && payload.role !== "staff") ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }

  if (payload.exp <= nowSeconds()) return null;

  return {
    id: payload.id,
    display_name: payload.display_name,
    role: payload.role,
  };
}

export function signLoginTicket(): string {
  const payload: LoginTicketPayload = {
    kind: "login",
    exp: nowSeconds() + LOGIN_TICKET_MAX_AGE_SECONDS,
  };

  const encoded = encodePayload(payload);
  return `${encoded}.${signEncodedPayload(encoded)}`;
}

export function verifyLoginTicket(
  token: string | null | undefined
): boolean {
  const payload = readSignedPayload<Partial<LoginTicketPayload>>(token);
  if (!payload) return false;
  return (
    payload.kind === "login" &&
    typeof payload.exp === "number" &&
    payload.exp > nowSeconds()
  );
}
