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
  PieChart,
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
  { href: "/panel/hisse-atama", label: "Hisse Atama", icon: PieChart },
  { href: "/panel/kesim-sirasi", label: "Kesim Sırası", icon: ListOrdered },
  { href: "/panel/whatsapp-bot", label: "WhatsApp Bot", icon: MessageSquare },
  { href: "/panel/ayarlar", label: "Ayarlar", icon: Settings },
];

// Alt menü 5 kısayolla sınırlı; Hisse Atama da mobilde doğrudan erişilebilir
const MOBILE_NAV_ITEMS = [
  { href: "/panel", label: "Özet", icon: LayoutDashboard, exact: true },
  { href: "/panel/kurbanliklar", label: "Kurbanlık", icon: Beef },
  { href: "/panel/satislar", label: "Satış", icon: ClipboardList },
  { href: "/panel/hisse-atama", label: "Hisse Ata", icon: PieChart },
  { href: "/panel/musteriler", label: "Müşteri", icon: Users },
];

function PanelShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { snapshot, user, switchActor, logout } = usePanel();
  const pendingShareCount = (snapshot?.sales ?? []).reduce(
    (total, sale) =>
      sale.sale_type === "hisse" &&
      sale.sale_status !== "iptal" &&
      !sale.animal_id
        ? total + sale.share_count
        : total,
    0
  );

  return (
    <div className="min-h-screen bg-[#F6F8F7] pb-24 text-[#111915] md:pb-8">
      <header className="sticky top-0 z-30 border-b border-[#DCE3DF] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
          <Link href="/panel" className="flex shrink-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={snapshot?.settings.logo_url || "/farm-logo-default.svg"}
              alt="Mandıra Logo"
              className="h-8 w-8 shrink-0 rounded-lg border border-[#DCE3DF] bg-white object-contain sm:h-9 sm:w-9"
            />
            <span className="whitespace-nowrap text-sm font-extrabold tracking-tight text-[#111915] sm:text-lg">
              Mandıra Panel
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <label className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-2.5 text-sm sm:inline-flex">
              <UserCheck className="h-4 w-4 shrink-0 text-[#14532D]" />
              <span className="sr-only">İşlem yapan kişi</span>
              <select
                value={user?.id ?? ""}
                onChange={(e) => switchActor(e.target.value)}
                disabled={!user}
                title="İşlem yapan kişiyi değiştir"
                className="max-w-[116px] bg-transparent text-sm font-semibold text-[#111915] focus:outline-none disabled:opacity-60"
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
              className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-sm font-medium text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF] sm:inline-flex 2xl:px-3"
              title="Müşteri Sorgulama Ekranı"
            >
              <ExternalLink className="h-4 w-4 shrink-0 text-[#14532D]" />
              <span className="hidden 2xl:inline">Müşteri Ekranı</span>
            </Link>

            <button
              type="button"
              onClick={logout}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-sm font-medium text-[#B91C1C] transition-colors duration-150 hover:bg-red-50 sm:px-3"
              title="Çıkış Yap"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>

        <nav
          className="mx-auto hidden max-w-7xl items-center gap-1 overflow-x-auto overscroll-x-contain border-t border-[#EDF2EF] px-4 py-2 [scrollbar-width:none] sm:px-6 md:flex [&::-webkit-scrollbar]:hidden"
          aria-label="Panel menüsü"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[#14532D] font-semibold text-white"
                    : "text-[#4E5D55] hover:bg-[#EDF2EF]"
                }`}
              >
                {item.label}
                {item.href === "/panel/hisse-atama" &&
                pendingShareCount > 0 ? (
                  <span
                    className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {pendingShareCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        {snapshot ? (
          <div className="mb-4 hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE3DF] bg-white px-4 py-2.5 text-sm text-[#4E5D55] sm:flex">
            <span className="tabular-nums font-medium text-[#111915]">
              Kayıt yapan: {user?.display_name ?? "-"}
            </span>
          </div>
        ) : null}

        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#DCE3DF] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(17,25,21,0.06)] md:hidden"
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
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors duration-150 sm:text-xs ${
                active ? "text-[#14532D]" : "text-[#4E5D55]"
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.href === "/panel/hisse-atama" &&
                pendingShareCount > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-bold leading-4 text-white tabular-nums">
                    {pendingShareCount > 99 ? "99+" : pendingShareCount}
                  </span>
                ) : null}
              </span>
              <span className="truncate max-w-[72px]">{item.label}</span>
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
