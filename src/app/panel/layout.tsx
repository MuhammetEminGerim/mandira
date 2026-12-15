"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Beef,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  MessageSquare,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";
import { PanelProvider, usePanel } from "@/components/panel-context";
import { PwaInstallButton } from "@/components/pwa-install-modal";
import { PANEL_ACTORS } from "@/lib/panel-actors";

const NAV_ITEMS = [
  { href: "/panel", label: "Özet", icon: LayoutDashboard, exact: true },
  { href: "/panel/kurbanliklar", label: "Kurbanlıklar", icon: Beef },
  { href: "/panel/musteriler", label: "Müşteriler", icon: Users },
  { href: "/panel/satislar", label: "Satış ve Atama", icon: ClipboardList },
  { href: "/panel/kesim-sirasi", label: "Kesim Sırası", icon: ListOrdered },
  { href: "/panel/whatsapp-bot", label: "WhatsApp Bot", icon: MessageSquare },
  { href: "/panel/ayarlar", label: "Ayarlar", icon: Settings },
];

const MOBILE_NAV_ITEMS = NAV_ITEMS.slice(0, 5);

function PanelShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { snapshot, user, switchActor, logout } = usePanel();

  return (
    <div className="min-h-screen bg-[#F6F8F7] pb-20 text-[#111915] md:pb-8">
      <header className="sticky top-0 z-30 border-b border-[#DCE3DF] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/panel" className="flex items-center gap-2.5 shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={snapshot?.settings.logo_url || "/farm-logo-default.svg"}
                alt="Mandıra Logo"
                className="h-9 w-9 rounded-lg border border-[#DCE3DF] bg-white object-contain"
              />
              <span className="text-base font-extrabold tracking-tight text-[#111915] sm:text-lg">
                Mandıra Panel
              </span>
            </Link>

            <nav className="hidden items-center gap-1 lg:flex" aria-label="Panel menüsü">
              {NAV_ITEMS.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? "bg-[#14532D] text-white"
                        : "text-[#4E5D55] hover:bg-[#EDF2EF] hover:text-[#111915]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <label className="hidden items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-2.5 py-1.5 text-sm sm:inline-flex">
              <UserCheck className="h-4 w-4 shrink-0 text-[#14532D]" />
              <span className="sr-only">İşlem yapan kişi</span>
              <select
                value={user?.id ?? ""}
                onChange={(e) => switchActor(e.target.value)}
                disabled={!user}
                title="İşlem yapan kişiyi değiştir"
                className="max-w-[112px] bg-transparent text-sm font-semibold text-[#111915] focus:outline-none disabled:opacity-60"
              >
                {!user ? (
                  <option value="" disabled>
                    Yükleniyor...
                  </option>
                ) : null}
                {PANEL_ACTORS.map((actor) => (
                  <option key={actor.id} value={actor.id}>
                    {actor.display_name}
                  </option>
                ))}
              </select>
            </label>

            <PwaInstallButton />

            <Link
              href="/sorgula"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-sm font-medium text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF]"
              title="Müşteri Sorgulama Ekranı"
            >
              <ExternalLink className="h-4 w-4 text-[#14532D]" />
              <span className="hidden xl:inline">Müşteri Ekranı</span>
            </Link>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-white px-3 py-1.5 text-sm font-medium text-[#B91C1C] transition-colors duration-150 hover:bg-red-50"
              title="Çıkış Yap"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>

        <nav
          className="flex items-center gap-1 overflow-x-auto border-t border-[#EDF2EF] px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
          aria-label="Hızlı menü"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[#14532D] text-white"
                    : "text-[#4E5D55] hover:bg-[#EDF2EF]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {snapshot ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE3DF] bg-white px-4 py-2.5 text-sm text-[#4E5D55]">
            {snapshot.meta.supabase_connected ? (
              <span>
                Veritabanı:{" "}
                <strong className="text-[#14532D]">
                  Supabase Bulut Bağlı (Canlı Ortak Veritabanı)
                </strong>
              </span>
            ) : (
              <span>
                Çalışma modu:{" "}
                <strong className="text-[#111915]">Yerel Demo Veritabanı</strong>{" "}
                (tüm eklemeler anında kaydedilir; arkadaşınızın Supabase
                bilgilerini{" "}
                <Link
                  href="/panel/ayarlar"
                  className="font-semibold text-[#14532D] underline underline-offset-2"
                >
                  Ayarlar
                </Link>{" "}
                bölümünden bağlayabilirsiniz).
              </span>
            )}
            <span className="tabular-nums font-medium text-[#111915]">
              Kayıt yapan: {user?.display_name ?? "-"}
            </span>
          </div>
        ) : null}

        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#DCE3DF] bg-white md:hidden"
        aria-label="Mobil alt menü"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold transition-colors duration-150 ${
                active ? "text-[#14532D]" : "text-[#4E5D55]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[72px]">{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export default function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  // Giriş ekranı panel kabuğu ve veri sağlayıcısı olmadan gösterilir.
  if (pathname === "/panel/giris") {
    return <>{children}</>;
  }

  return (
    <PanelProvider>
      <PanelShell>{children}</PanelShell>
    </PanelProvider>
  );
}
