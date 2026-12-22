"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Beef,
  ClipboardList,
  ExternalLink,
  Home,
  Menu,
  X,
  ListOrdered,
  LogOut,
  MessageSquare,
  PieChart,
  Search,
  Settings,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { PanelProvider, usePanel } from "@/components/panel-context";
import { FeedbackProvider } from "@/components/feedback";
import { CommandPalette } from "@/components/command-palette";
import { PwaInstallButton } from "@/components/pwa-install-modal";
import { PulseDot, SPRING_SNAPPY } from "@/components/motion-primitives";
import { PANEL_ACTORS } from "@/lib/panel-actors";

const NAV_ITEMS = [
  { href: "/panel", label: "Anasayfa", icon: Home, exact: true },
  { href: "/panel/kurbanliklar", label: "Hayvanlar", icon: Beef },
  { href: "/panel/musteriler", label: "Müşteriler", icon: Users },
  { href: "/panel/satislar", label: "Satış İşlemleri", icon: ClipboardList },
  { href: "/panel/odemeler", label: "Ödemeler", icon: Wallet },
  { href: "/panel/hisse-atama", label: "Hisse Atama", icon: PieChart },
  { href: "/panel/kesim-sirasi", label: "Kesim Sırası", icon: ListOrdered },
  { href: "/panel/whatsapp-bot", label: "WhatsApp Bot", icon: MessageSquare },
  { href: "/panel/ayarlar", label: "Ayarlar", icon: Settings },
];

// Alt menü 5 kısayolla sınırlı; Hisse Atama da mobilde doğrudan erişilebilir
const MOBILE_NAV_ITEMS = [
  { href: "/panel", label: "Anasayfa", icon: Home, exact: true },
  { href: "/panel/kurbanliklar", label: "Hayvanlar", icon: Beef },
  { href: "/panel/satislar", label: "Satış", icon: ClipboardList },
  { href: "/panel/hisse-atama", label: "Hisse Ata", icon: PieChart },
  { href: "/panel/musteriler", label: "Müşteri", icon: Users },
  { href: "/panel/odemeler", label: "Ödeme", icon: Wallet },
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

  const drawer = useRef<HTMLDialogElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const current = NAV_ITEMS.find((item) => item.href === pathname);
  const businessName = snapshot?.settings.business_name || "Yörükhan Besi Çiftliği";
  const groups = [
    { title: "Kurbanlık", items: NAV_ITEMS.slice(1, 7) },
    { title: "Sistem", items: NAV_ITEMS.slice(7) },
  ];
  const renderNavLink = (item: (typeof NAV_ITEMS)[number], scope: "desktop" | "drawer") => {
    const Icon = item.icon;
    const active = item.href === current?.href;
    const isPendingItem = item.href === "/panel/hisse-atama" && pendingShareCount > 0;
    const count =
      item.href === "/panel/kurbanliklar" ? snapshot?.animals.length :
      item.href === "/panel/musteriler" ? snapshot?.customers.length :
      isPendingItem ? pendingShareCount : null;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => drawer.current?.close()}
        aria-current={active ? "page" : undefined}
        className={`ui-press relative flex min-h-11 items-center gap-3 overflow-hidden rounded-xl px-3 py-2 text-sm transition-colors duration-150 ${
          active ? "font-semibold text-white" : "text-[#bdd0c6] hover:bg-white/[0.06] hover:text-white"
        }`}
      >
        {active ? (
          <>
            <motion.span
              layoutId={`sidebar-active-bg-${scope}`}
              aria-hidden="true"
              transition={SPRING_SNAPPY}
              className="absolute inset-0 rounded-xl bg-white/[0.13]"
            />
            <motion.span
              layoutId={`sidebar-active-bar-${scope}`}
              aria-hidden="true"
              transition={SPRING_SNAPPY}
              className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-[#4ade80]"
            />
          </>
        ) : null}
        <Icon className="relative z-10 size-[18px] shrink-0" />
        <span className="relative z-10">{item.label}</span>
        {count != null && (
          <span
            className={`relative z-10 ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
              isPendingItem ? "bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/40" : "bg-white/15"
            }`}
          >
            {isPendingItem ? <PulseDot tone="pending" className="!size-1.5" /> : null}
            {count}
          </span>
        )}
      </Link>
    );
  };

  const renderSidebar = (scope: "desktop" | "drawer") => (
    <div className="flex min-h-full flex-col bg-[#0d1d16] px-3 pb-5 text-white">
      <div className="flex items-center gap-2.5 border-b border-white/10 px-2 py-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={snapshot?.settings.logo_url || "/farm-logo-default.svg"} alt=""
          className="size-10 shrink-0 rounded-xl bg-white object-contain" />
        <div className="min-w-0">
          <div className="break-words text-sm font-bold leading-tight">{businessName}</div>
          <div className="mt-1 text-xs text-[#a3bdb0]">Kurban Takip Paneli</div>
        </div>
        <button type="button" aria-label="Menüyü kapat" className="ml-auto p-2 lg:hidden"
          onClick={() => drawer.current?.close()}>
          <X className="size-5" />
        </button>
      </div>
      <nav aria-label="Panel menüsü" className="mt-5">
        {renderNavLink(NAV_ITEMS[0], scope)}
        {groups.map(({ title, items }) => (
          <div key={title} className="mt-6 space-y-1">
            <h2 className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-[#94b2a3]">{title}</h2>
            {items.map((item) => renderNavLink(item, scope))}
          </div>
        ))}
      </nav>
      <div className="mt-auto pt-6">
        <Link href="/sorgula" onClick={() => drawer.current?.close()}
          className="flex items-center gap-3 border-t border-white/10 px-3 pt-4 text-sm text-[#bdd0c6] transition-colors hover:text-white">
          <ExternalLink className="size-4" /> Müşteri Ekranı
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8F7] pb-24 text-[#111915] lg:pl-60 lg:pb-8">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 overflow-y-auto lg:block">
        {renderSidebar("desktop")}
      </aside>
      <dialog
        ref={drawer}
        aria-label="Panel menüsü"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[90vw] overflow-y-auto bg-[#0d1d16] p-0 backdrop:bg-black/50 open:[animation:ui-drawer-in_240ms_var(--ease-out-soft)_both]"
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
      >
        {renderSidebar("drawer")}
      </dialog>
      <header className="sticky top-0 z-30 border-b border-[#DCE3DF] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" aria-label="Menüyü aç" aria-haspopup="dialog"
              className="-ml-2 p-2 text-[#14532D] lg:hidden" onClick={() => drawer.current?.showModal()}>
              <Menu className="size-6" />
            </button>
            <span className="hidden min-[360px]:block truncate text-sm font-bold sm:text-base">{current?.label}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Hızlı arama ve komut paletini aç (Ctrl+K)"
              title="Hızlı arama (Ctrl+K)"
              className="ui-press inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-2.5 text-sm font-medium text-[#4E5D55] transition-colors hover:border-[#14532D]/35 hover:bg-white hover:text-[#111915] sm:w-44 md:w-56"
            >
              <Search className="size-4 shrink-0 text-[#14532D]" />
              <span className="hidden truncate sm:inline">Hızlı ara…</span>
              <kbd className="ml-auto hidden rounded border border-[#DCE3DF] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#4E5D55] sm:inline-block">
                Ctrl K
              </kbd>
            </button>

            <label className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-1 sm:px-2.5 text-sm">
              <UserCheck className="hidden h-4 w-4 shrink-0 text-[#14532D] sm:block" />
              <span className="sr-only">İşlem yapan kişi</span>
              <select
                value={user?.id ?? ""}
                onChange={(e) => switchActor(e.target.value)}
                disabled={!user}
                title="İşlem yapan kişiyi değiştir"
                className="max-w-[84px] sm:max-w-[116px] bg-transparent text-sm font-semibold text-[#111915] focus:outline-none disabled:opacity-60"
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
      </header>

      <main key={pathname} className="ui-page mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(17,25,21,0.06)] backdrop-blur-md lg:hidden"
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
              aria-current={active ? "page" : undefined}
              className={`ui-press relative flex min-h-[60px] flex-col items-center justify-center gap-1 min-w-0 px-0.5 py-2 text-[10px] min-[375px]:text-[11px] font-semibold transition-colors duration-150 sm:text-xs ${
                active ? "text-brand" : "text-ink-muted"
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="mobile-nav-bar"
                  aria-hidden="true"
                  transition={SPRING_SNAPPY}
                  className="absolute top-0 h-[3px] w-8 rounded-b-full bg-brand"
                />
              ) : null}
              <span className="relative flex h-7 w-12 items-center justify-center rounded-full">
                {active ? (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    aria-hidden="true"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-sage"
                  />
                ) : null}
                <Icon className="relative z-10 h-5 w-5" />
                {item.href === "/panel/hisse-atama" &&
                pendingShareCount > 0 ? (
                  <span className="absolute -right-0.5 -top-1.5 z-20 flex min-w-[18px] items-center justify-center rounded-full bg-pending px-1 text-[10px] font-bold leading-4 text-white tabular-nums">
                    {pendingShareCount > 99 ? "99+" : pendingShareCount}
                  </span>
                ) : null}
              </span>
              <span className="truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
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
      <FeedbackProvider>
        <PanelShell>{children}</PanelShell>
      </FeedbackProvider>
    </PanelProvider>
  );
}
