import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { PANEL_SESSION_COOKIE, verifyPanelSession } from "@/lib/auth-token";
import type { PanelSessionUser, PanelUserRole } from "@/types/mandira";

interface PanelAccount extends PanelSessionUser {
  password: string;
}

function envPassword(envKey: string, fallback: string): string {
  const fromEnv = process.env[envKey];
  return fromEnv && fromEnv.trim().length > 0 ? fromEnv.trim() : fallback;
}

/**
 * Varsayılan panel kullanıcıları.
 * Canlı ortamda şifreler .env.local / Vercel Environment Variables üzerinden
 * PANEL_ADMIN_PASSWORD, PANEL_AHMET_PASSWORD, ... ile değiştirilmelidir.
 */
export function getPanelAccounts(): PanelAccount[] {
  const accounts: Array<{
    username: string;
    display_name: string;
    role: PanelUserRole;
    envKey: string;
    fallbackPassword: string;
  }> = [
    {
      username: "admin",
      display_name: "Admin",
      role: "admin",
      envKey: "PANEL_ADMIN_PASSWORD",
      fallbackPassword: "admin2026",
    },
    {
      username: "ahmet",
      display_name: "Ahmet",
      role: "staff",
      envKey: "PANEL_AHMET_PASSWORD",
      fallbackPassword: "ahmet2026",
    },
    {
      username: "mehmet",
      display_name: "Mehmet",
      role: "staff",
      envKey: "PANEL_MEHMET_PASSWORD",
      fallbackPassword: "mehmet2026",
    },
    {
      username: "mustafa",
      display_name: "Mustafa",
      role: "staff",
      envKey: "PANEL_MUSTAFA_PASSWORD",
      fallbackPassword: "mustafa2026",
    },
    {
      username: "ali",
      display_name: "Ali",
      role: "staff",
      envKey: "PANEL_ALI_PASSWORD",
      fallbackPassword: "ali2026",
    },
  ];

  return accounts.map((account) => ({
    username: account.username,
    display_name: account.display_name,
    role: account.role,
    password: envPassword(account.envKey, account.fallbackPassword),
  }));
}

function secureCompare(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest();
  const hashB = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(hashA, hashB);
}

export function authenticatePanelUser(
  usernameInput: string,
  passwordInput: string
): PanelSessionUser | null {
  const username = (usernameInput ?? "").trim().toLowerCase();
  const password = passwordInput ?? "";
  if (!username || !password) return null;

  const account = getPanelAccounts().find(
    (item) => item.username.toLowerCase() === username
  );
  if (!account) return null;
  if (!secureCompare(account.password, password)) return null;

  return {
    username: account.username,
    display_name: account.display_name,
    role: account.role,
  };
}

export async function getPanelSessionUser(): Promise<PanelSessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PANEL_SESSION_COOKIE)?.value;
  return verifyPanelSession(token);
}
