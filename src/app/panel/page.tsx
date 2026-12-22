"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight, Wallet, History, RefreshCw, Plus, UserPlus,
  Beef,
  FileText,
  ImageOff,
  ListOrdered,
  MessageCircle,
  PieChart,
  Search,
  Trash2,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { ShareMeter } from "@/components/animal-details";
import { openCommandPalette } from "@/components/command-palette";
import {
  BlurReveal,
  EASE_OUT_EXPO,
  PulseDot,
  RollingNumber,
  SpotlightCard,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion-primitives";
import { AnimatedNumber, Badge, EmptyState, Skeleton, buttonClass } from "@/components/ui";
import {
  buildCustomerWhatsAppLink,
  formatCurrency, formatDateTimeTR,
  getSaleShareLabel,
} from "@/lib/format";
import { DELIVERY_TYPE_SHORT } from "@/lib/slaughter-schedule";

const money = (n: number) => formatCurrency(Math.round(n));

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Çiftlik verileri yükleniyor">
      <Skeleton className="h-14 w-64" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <Skeleton className="h-80 xl:col-span-7" />
        <Skeleton className="h-80 xl:col-span-5" />
      </div>
    </div>
  );
}

export default function PanelDashboardPage() {
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const { snapshot, loading, error, refresh, user } = usePanel();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  if (loading) return <DashboardSkeleton />;

  if (error || !snapshot) {
    return (
      <div className="ui-card border-red-200 bg-red-50 p-6 text-sm font-medium text-red-800">
        {error || "Veriler alınamadı."}
        <button type="button" onClick={() => void refresh()} className={buttonClass("secondary", "sm") + " ml-3"}>
          Tekrar dene
        </button>
      </div>
    );
  }

  const events = (snapshot.activity ?? []).filter(e =>
    [e.title, e.detail, e.actor].join(" ").toLocaleLowerCase("tr").includes(query.trim().toLocaleLowerCase("tr")));
  const { summary, sales, animals, settings } = snapshot;
  const recentSales = sales.filter((s) => s.sale_status !== "iptal").slice(0, 20);
  const openAnimals = animals.filter((a) => a.available_shares > 0);
  const sharedSales = sales.filter((s) => s.sale_type === "hisse" && s.sale_status !== "iptal");
  const pendingShareSales = sharedSales.filter((s) => !s.animal_id);
  const pendingShareCount = pendingShareSales.reduce(
    (total, sale) => total + sale.share_count,
    0
  );
  const pendingCustomerCount = new Set(
    pendingShareSales.map((sale) => sale.customer_id)
  ).size;
  const sharedAnimals = animals.filter((a) => a.sale_mode === "hisseli");
  const shareCustomers = new Set(sharedSales.map((s) => s.customer_id)).size;
  const soldShares = sharedSales.reduce((n, sale) => n + sale.share_count, 0);
  const shareCapacity = sharedAnimals.reduce((n, a) => n + a.total_shares, 0);
  const filledShares = sharedAnimals.reduce((n, a) => n + a.sold_shares, 0);
  const partialCount = sharedAnimals.filter((a) => a.sold_shares > 0 && a.available_shares > 0).length;
  const collectedPct = summary.total_agreed_revenue > 0
    ? Math.min(100, Math.round((summary.total_collected_amount / summary.total_agreed_revenue) * 100))
    : 0;
  const fillPct = shareCapacity > 0 ? Math.round((filledShares / shareCapacity) * 100) : 0;

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-ink-muted">
            {user ? "Hoş geldin, " + user.display_name : "Hoş geldin"}
          </p>
          <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            {settings.business_name}
          </h1>
        </div>
        <nav aria-label="Hızlı işlemler" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex">
          {[
            { label: "Yeni satış", href: "/panel/satislar?yeni=1", Icon: UserPlus, variant: "primary" as const },
            { label: "Ödeme al", href: "/panel/odemeler", Icon: Wallet, variant: "secondary" as const },
            { label: "Hayvan ekle", href: "/panel/kurbanliklar?yeni=1", Icon: Plus, variant: "secondary" as const },
            { label: "Hisse Ata", href: "/panel/hisse-atama", Icon: PieChart, variant: "secondary" as const },
          ].map(({ label, href, Icon, variant }) => (
            <Link key={href} href={href} className={buttonClass(variant) + " justify-start sm:justify-center"}>
              <Icon className="size-[18px] shrink-0" />{label}
            </Link>
          ))}
        </nav>
      </div>

      {pendingShareCount > 0 ? (
        <BlurReveal y={10}>
          <SpotlightCard
            tone="pending"
            className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-pending-soft p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3 sm:items-center">
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-pending-ink">
                <PieChart className="size-5" />
                <PulseDot tone="pending" className="absolute -right-0.5 -top-0.5" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-pending-ink tabular-nums">
                  <RollingNumber value={pendingShareCount} /> hisse atama bekliyor
                </h2>
                <p className="mt-0.5 text-sm text-amber-900">
                  {pendingCustomerCount} müşteri bekliyor. Müşterileri uygun kurbanlıklara atayın.
                </p>
              </div>
            </div>
            <Link
              href="/panel/hisse-atama"
              className="ui-press inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-pending px-4 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Hisse Ata
              <ArrowRight className="size-4" />
            </Link>
          </SpotlightCard>
        </BlurReveal>
      ) : null}

      <StaggerGroup
        stagger={0.055}
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      >
        <StaggerItem className="min-w-0">
          <SpotlightCard tone="earth" className="ui-card ui-card-hover h-full">
            <Link href="/panel/kurbanliklar" className="block h-full p-4 sm:p-5">
              <div className="flex items-center justify-between text-sm font-medium text-ink-muted">
                Hayvanlar
                <span className="flex size-8 items-center justify-center rounded-lg bg-earth-soft text-earth-ink"><Beef className="size-4" /></span>
              </div>
              <div className="mt-2 text-2xl font-extrabold leading-tight text-ink sm:text-3xl">
                <AnimatedNumber value={summary.total_animals} />
              </div>
              <div className="mt-1 text-xs text-ink-muted tabular-nums sm:text-sm">
                {openAnimals.length} satışa açık · {summary.sold_animals_count} satıldı
              </div>
              <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
                {summary.buyukbas_count} büyükbaş · {summary.kucukbas_count} küçükbaş
              </div>
            </Link>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem className="min-w-0">
          <SpotlightCard tone="share" className="ui-card ui-card-hover h-full">
            <Link href="/panel/hisse-atama" className="block h-full p-4 sm:p-5">
              <div className="flex items-center justify-between text-sm font-medium text-ink-muted">
                Hisse doluluğu
                <span className="flex size-8 items-center justify-center rounded-lg bg-share-soft text-share-ink"><PieChart className="size-4" /></span>
              </div>
              <div className="mt-2 flex items-baseline gap-1 text-2xl font-extrabold leading-tight text-ink sm:text-3xl">
                <AnimatedNumber value={filledShares} />
                <span className="text-base font-semibold text-ink-muted">/ {shareCapacity}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-share-soft" aria-hidden="true">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.min(1, fillPct / 100) }}
                  transition={{ duration: 0.75, ease: EASE_OUT_EXPO }}
                  style={{ transformOrigin: "left center" }}
                  className="h-full w-full rounded-full bg-share"
                />
              </div>
              <div className="mt-2 text-xs text-ink-muted tabular-nums sm:text-sm">
                {soldShares} hisse satıldı · {shareCustomers} müşteri
                {partialCount ? " · " + partialCount + " hayvan kısmi" : ""}
              </div>
            </Link>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem className="col-span-2 min-w-0">
          <SpotlightCard tone="brand" className="ui-card ui-card-hover h-full">
            <Link href="/panel/odemeler" className="block h-full p-4 sm:p-5">
              <div className="flex items-center justify-between text-sm font-medium text-ink-muted">
                Tahsilat
                <span className="font-bold text-brand tabular-nums">
                  <RollingNumber value={collectedPct} prefix="%" />
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-2xl font-extrabold leading-tight text-emerald-700 sm:text-3xl">
                  <AnimatedNumber value={summary.total_collected_amount} format={money} />
                </span>
                <span className="text-sm text-ink-muted tabular-nums">/ {money(summary.total_agreed_revenue)}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-sage" aria-hidden="true">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.min(1, collectedPct / 100) }}
                  transition={{ duration: 0.85, ease: EASE_OUT_EXPO }}
                  style={{ transformOrigin: "left center" }}
                  className="h-full w-full rounded-full bg-brand"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs sm:text-sm">
                <span className="font-semibold text-danger tabular-nums">
                  Kalan alacak <AnimatedNumber value={summary.total_remaining_amount} format={money} />
                </span>
                <span className="text-ink-muted tabular-nums">{summary.active_sales_count} satış kaydı</span>
              </div>
            </Link>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      <div className="grid min-w-0 gap-4 sm:gap-5 xl:grid-cols-12">
        <section className="ui-card flex h-[clamp(22rem,52dvh,34rem)] min-w-0 flex-col overflow-hidden xl:col-span-7">
          <header className="flex flex-wrap items-center gap-2 border-b border-line-soft px-4 py-3 sm:px-5">
            <h2 className="mr-auto font-bold">
              Son hareketler <span className="text-xs font-medium text-ink-muted tabular-nums">({events.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              aria-label="Hareketleri yenile"
              className="ui-press flex size-9 items-center justify-center rounded-lg text-brand hover:bg-sage"
            >
              <RefreshCw className={"size-4 " + (refreshing ? "animate-spin" : "")} />
            </button>
            {/* Mobilde Ctrl+K yerine Komut Paleti (müşteri, küpe, belge, hızlı işlemler) açılır */}
            <button
              type="button"
              onClick={() => openCommandPalette()}
              className="ui-press flex w-full items-center gap-2 rounded-xl border border-line bg-page px-3 py-2.5 text-left text-sm text-ink-muted transition-colors hover:border-brand/40 hover:bg-white sm:hidden"
            >
              <Search className="size-4 shrink-0 text-brand" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">
                Müşteri, küpe veya belge ara…
              </span>
              <span className="shrink-0 rounded-md bg-sage px-2 py-0.5 text-[10px] font-bold text-brand">
                Hızlı Ara
              </span>
            </button>

            <label className="relative hidden w-64 sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                aria-label="Hareketlerde ara"
                className="w-full rounded-xl border border-line bg-page py-2 pl-9 pr-3 text-sm transition-colors focus:border-brand focus:bg-white focus:outline-none"
                placeholder="Müşteri, işlem veya kaydeden ara…"
              />
            </label>
          </header>
          <ul key={query} className="min-h-0 flex-1 divide-y divide-line-soft overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
            {!events.length && (
              <li>
                <EmptyState
                  icon={<History className="size-6" />}
                  title={query ? "Aramaya uyan hareket yok" : "Henüz hareket yok"}
                  text={query ? "Farklı bir isim veya işlem deneyin." : "Satış, ödeme ve hayvan kayıtları burada listelenir."}
                />
              </li>
            )}
            {events.map(e => {
              const isMoney = /ödeme|tahsilat|kapora/i.test(e.title.toLocaleLowerCase("tr"));
              const removed = /silindi|iptal/.test(e.title);
              const isShare = /hisse/i.test(e.title.toLocaleLowerCase("tr"));
              const Icon = removed ? Trash2 : isMoney ? Wallet : isShare ? PieChart : History;
              const tone = removed ? "bg-red-50 text-red-700"
                : isMoney ? "bg-emerald-50 text-emerald-800"
                : isShare ? "bg-share-soft text-share-ink"
                : "bg-earth-soft text-earth-ink";
              return <li key={e.id} className="flex items-start gap-3 px-4 py-3 text-sm transition-colors hover:bg-page sm:px-5">
                <span className={"mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl " + tone}><Icon className="size-4" /></span>
                <div className="min-w-0 flex-1 break-words">
                  <p className="font-semibold text-ink">{e.title}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{e.detail}</p>
                </div>
                <div className="max-w-28 shrink-0 text-right text-xs text-ink-muted sm:max-w-none">
                  <p className="font-semibold text-ink">{e.actor}</p>
                  <time dateTime={e.created_at}>{formatDateTimeTR(e.created_at)}</time>
                </div>
              </li>;
            })}
          </ul>
        </section>

        <section className="ui-card flex h-[clamp(22rem,52dvh,34rem)] min-w-0 flex-col overflow-hidden xl:col-span-5">
          <header className="flex items-center justify-between border-b border-line-soft px-4 py-3 sm:px-5">
            <h2 className="font-bold">
              Satışa açık kurbanlıklar <span className="text-xs font-medium text-ink-muted tabular-nums">({openAnimals.length})</span>
            </h2>
            <Link href="/panel/kurbanliklar" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline">
              Tümü <ArrowRight className="size-4" />
            </Link>
          </header>

          <div role="region" aria-label="Satışa açık kurbanlıklar" tabIndex={0} className="min-h-0 flex-1 divide-y divide-line-soft overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]">
            {openAnimals.length === 0 ? (
              <EmptyState
                icon={<Beef className="size-6" />}
                title={animals.length === 0 ? "Henüz kurbanlık eklenmedi." : "Tüm kurbanlıklar satıldı."}
                action={animals.length === 0
                  ? <Link href="/panel/kurbanliklar?yeni=1" className={buttonClass("primary", "sm")}><Plus className="size-4" />Hayvan ekle</Link>
                  : undefined}
              />
            ) : (
              openAnimals.map((animal) => {
                const isHisseli = animal.sale_mode === "hisseli";
                return (
                  <div key={animal.id} className="flex gap-3 p-3 transition-colors hover:bg-page sm:p-4">
                    {animal.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={animal.photo_url} alt={animal.breed + " · " + animal.ear_tag_no}
                        loading="lazy" className="size-[72px] shrink-0 rounded-xl object-cover sm:h-20 sm:w-24" />
                    ) : (
                      <div className="flex size-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl bg-line-soft text-[11px] text-ink-muted sm:h-20 sm:w-24">
                        <ImageOff className="size-5" />Fotoğraf yok
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-ink tabular-nums">{animal.ear_tag_no}</div>
                          <div className="truncate text-xs text-ink-muted">
                            {animal.breed} · {animal.live_weight_kg ? `${animal.live_weight_kg} kg canlı` : "Kilo girilmedi"}
                          </div>
                        </div>
                        {isHisseli
                          ? <Badge tone="share">Hisseli{animal.share_tier_price ? " · " + formatCurrency(animal.share_tier_price) : ""}</Badge>
                          : <Badge tone="earth">Tam kurban</Badge>}
                      </div>
                      <div className="mt-2 flex items-end gap-3">
                        <div className="min-w-0 flex-1">
                          {isHisseli ? <ShareMeter animal={animal} /> : <p className="text-xs text-ink-muted">Satışa uygun</p>}
                        </div>
                        <Link
                          href={isHisseli ? `/panel/hisse-atama?animalId=${animal.id}` : `/panel/satislar?yeni=1&animalId=${animal.id}`}
                          className={buttonClass("soft", "sm") + " shrink-0"}
                        >
                          {isHisseli ? "Hisse Ata" : "Satış yap"}
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-line-soft p-3 sm:p-4">
            <Link href="/panel/kesim-sirasi" className={buttonClass("secondary") + " w-full"}>
              <ListOrdered className="size-4 text-brand" />
              Kesim sırası
              <span className="text-xs font-medium text-ink-muted tabular-nums">
                · {summary.scheduled_slaughter_count} kesimli · {summary.live_delivery_count} canlı teslim
              </span>
            </Link>
          </div>
        </section>
      </div>

      <section className="ui-card flex h-[clamp(22rem,54dvh,36rem)] min-w-0 flex-col overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3 sm:px-5">
          <h2 className="font-bold">Son satışlar ve müşteri atamaları</h2>
          <Link href="/panel/satislar" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand hover:underline">
            Tüm satışlar <ArrowRight className="size-4" />
          </Link>
        </header>

        <div role="region" aria-label="Son satışlar" tabIndex={0} className="grid min-h-0 flex-1 auto-rows-min divide-y divide-line-soft overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable] md:grid-cols-2 md:divide-y-0 md:gap-px md:bg-line-soft">
          {!recentSales.length && (
            <div className="bg-white md:col-span-2">
              <EmptyState
                icon={<UserPlus className="size-6" />}
                title="Henüz satış yok"
                action={<Link href="/panel/satislar?yeni=1" className={buttonClass("primary", "sm")}><Plus className="size-4" />Yeni satış</Link>}
              />
            </div>
          )}
          {recentSales.map((sale) => {
            const shared = sale.sale_type === "hisse";
            const animal = sale.animal;
            const waHref = buildCustomerWhatsAppLink({
              phone: sale.customer.phone,
              businessName: settings.business_name,
              customerName: sale.customer.full_name,
              saleCode: sale.sale_code,
              earTagNo: animal?.ear_tag_no ?? null,
              shareLabel: getSaleShareLabel(sale),
              deliveryType: sale.delivery_type,
              slaughterDay: animal?.slaughter_day ?? null,
              slaughterOrderNo: animal?.slaughter_order_no ?? null,
              computedSlaughterTime: sale.computed_slaughter_time,
              agreedPrice: sale.agreed_price,
              paidAmount: sale.paid_amount,
              remainingAmount: sale.remaining_amount,
              baseUrl,
            });
            return (
              <article key={sale.id} className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3.5 sm:px-5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="break-words text-sm">{sale.customer.full_name}</strong>
                    {shared
                      ? <Badge tone="share">{sale.share_count} hisse</Badge>
                      : <Badge tone="earth">Tam kurban</Badge>}
                  </div>
                  <p className={"text-xs " + (animal ? "text-ink" : "font-semibold text-pending-ink")}>
                    {animal ? "Küpe " + animal.ear_tag_no : "Hayvan ataması bekliyor"}
                    <span className="font-normal text-ink-muted">
                      {" · "}{DELIVERY_TYPE_SHORT[sale.delivery_type]}
                      {animal && sale.delivery_type !== "canli_teslim" && (
                        <> · {animal.slaughter_day}. gün · Sıra {animal.slaughter_order_no ?? "belirlenmedi"} · {sale.computed_slaughter_time}</>
                      )}
                    </span>
                  </p>
                  {sale.remaining_amount > 0
                    ? <p className="text-xs font-semibold text-danger tabular-nums">Kalan {formatCurrency(sale.remaining_amount)}</p>
                    : <p className="text-xs font-semibold text-emerald-700">Ödeme tamam</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  {shared && !animal && (
                    <Link className="ui-press inline-flex min-h-9 items-center rounded-lg bg-pending-soft px-3 text-xs font-bold text-pending-ink hover:bg-amber-100" href={"/panel/hisse-atama?saleId=" + sale.id}>Hisse Ata</Link>
                  )}
                  <Link href={"/belge/" + sale.id} className={buttonClass("secondary", "sm")}>
                    <FileText className="size-4" />PDF
                  </Link>
                  <a href={waHref} target="_blank" rel="noreferrer" aria-label={sale.customer.full_name + " için WhatsApp"}
                    className="ui-press flex size-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
                    <MessageCircle className="size-[18px]" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
