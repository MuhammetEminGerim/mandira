"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight, Wallet, History, RefreshCw, Plus, UserPlus,
  FileText,
  ImageOff,
  ListOrdered,
  MessageCircle,
  PieChart,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import {
  buildCustomerWhatsAppLink,
  formatCurrency, formatDateTimeTR,
  getSaleShareLabel,
} from "@/lib/format";
import { DELIVERY_TYPE_SHORT } from "@/lib/slaughter-schedule";

export default function PanelDashboardPage() {
  const [query, setQuery] = useState("");
  const { snapshot, loading, error, refresh } = usePanel();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
        Çiftlik verileri yükleniyor...
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-800">
        {error || "Veriler alınamadı."}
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-[#111915] sm:text-2xl">
          {settings.business_name}
        </h1>
        <p className="mt-1 text-sm text-[#4E5D55]">
          Hayvan kayıtları, satışlar ve tahsilatlar
        </p>
      </div>

      {pendingShareCount > 0 ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
              <PieChart className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-amber-950 tabular-nums">
                Atama Bekleyen {pendingShareCount} Hisse
              </h2>
              <p className="mt-0.5 text-sm text-amber-900">
                {pendingCustomerCount} müşteri bekliyor. Müşterileri uygun
                kurbanlıklara atayın.
              </p>
            </div>
          </div>
          <Link
            href="/panel/hisse-atama"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
          >
            Hisse Ata
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      ) : null}

      <nav aria-label="Hızlı işlemler" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Hayvan ekle", href: "/panel/kurbanliklar?yeni=1", Icon: Plus },
          { label: "Yeni satış yap", href: "/panel/satislar?yeni=1", Icon: UserPlus },
          { label: "Ödeme al", href: "/panel/odemeler", Icon: Wallet },
          { label: "Hisse ata", href: "/panel/hisse-atama", Icon: PieChart },
        ].map(({ label, href, Icon }) => (
          <Link key={href} href={href} className="flex items-center gap-2 rounded-xl border border-[#DCE3DF] bg-white p-3 text-sm font-bold text-[#14532D] first:bg-[#14532D] first:text-white hover:shadow-sm">
            <Icon className="size-5" />{label}
          </Link>
        ))}
      </nav>
      <section className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">
            Kayıtlı hayvan
          </div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.total_animals} hayvan
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {summary.buyukbas_count} büyükbaş · {summary.kucukbas_count} küçükbaş
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Tamamı satılan</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.sold_animals_count} hayvan
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {sharedAnimals.filter((a) => a.sold_shares > 0 && a.available_shares > 0).length} hayvan kısmen satıldı
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Satılan hisse</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {soldShares} hisse
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {shareCustomers} müşteri · {pendingShareCount} hisse atama bekliyor
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Toplam Satış Tutarı</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {formatCurrency(summary.total_agreed_revenue)}
          </div>
          <div className="mt-1 text-sm text-[#4E5D55]">
            {summary.active_sales_count} satış kaydı
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Tahsil Edilen Tutar</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#15803D] tabular-nums sm:mt-2 sm:text-2xl">
            {formatCurrency(summary.total_collected_amount)}
          </div>
          <div className="mt-1 text-sm text-[#4E5D55]">
            Kapora ve tüm tahsilatlar
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">
            Kalan Alacak
          </div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#B91C1C] tabular-nums sm:mt-2 sm:text-2xl">
            {formatCurrency(summary.total_remaining_amount)}
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {summary.scheduled_slaughter_count} kesimli ·{" "}
            {summary.live_delivery_count} canlı teslim
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        <header className="flex flex-wrap items-center gap-3 border-b border-[#EDF2EF] px-4 py-3">
          <h2 className="mr-auto font-bold">Son hareketler <span className="text-xs font-medium text-slate-500">({events.length})</span></h2>
          <button type="button" onClick={() => void refresh()} aria-label="Hareketleri yenile" className="p-2 text-emerald-800"><RefreshCw className="size-4" /></button>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Hareketlerde ara"
            className="w-full rounded-lg border border-[#DCE3DF] px-3 py-2 text-sm sm:w-72" placeholder="Müşteri, işlem veya kaydeden ara…" />
        </header>
        <ul key={query} className="max-h-72 divide-y divide-[#EDF2EF] overflow-y-auto overscroll-contain">
          {!events.length && <li className="p-5 text-sm">Hareket bulunamadı.</li>}
          {events.map(e => {
            const money = /ödeme|tahsilat|kapora/i.test(e.title.toLocaleLowerCase("tr"));
            const Icon = money ? Wallet : History;
            const tone = /silindi|iptal/.test(e.title) ? "bg-red-50 text-red-700" : money ? "bg-emerald-50 text-emerald-800" : "bg-blue-50 text-blue-700";
            return <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className={"shrink-0 rounded-full p-2 " + tone}><Icon className="size-4" /></span>
              <div className="min-w-0 flex-1 break-words">
                <strong>{e.title}</strong>
                <p className="mt-1 text-xs text-slate-600">{e.detail}</p>
              </div>
              <div className="max-w-28 text-right text-xs text-slate-600 sm:max-w-none">
                <p className="font-semibold">{e.actor}</p>
                <time dateTime={e.created_at}>{formatDateTimeTR(e.created_at)}</time>
              </div>
            </li>;
          })}
        </ul>
      </section>
      <div className="grid min-w-0 gap-4 sm:gap-6 xl:grid-cols-12">
        <section className="flex h-[clamp(22rem,54dvh,38rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE3DF] px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-base font-bold text-[#111915]">
              Son satışlar ve müşteri atamaları
            </h2>
            <Link
              href="/panel/satislar"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#14532D] hover:underline"
            >
              Tüm satışlar
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div role="region" aria-label="Son satışlar" tabIndex={0} className="min-h-0 flex-1 divide-y divide-[#EDF2EF] overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]">
            {!recentSales.length && <p className="p-5 text-sm text-[#4E5D55]">Henüz satış yok.</p>}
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
                <article key={sale.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={shared
                        ? "rounded-lg bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-900"
                        : "rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-900"}>
                        {shared ? "Hisseli · " + sale.share_count + " hisse" : "Tam Kurban"}
                      </span>
                      <strong className="break-words text-sm">{sale.customer.full_name}</strong>
                    </div>
                    <p className="text-sm">{animal ? "Küpe " + animal.ear_tag_no : "Hayvan ataması bekliyor"}</p>
                    <p className="text-xs text-[#4E5D55]">
                      {DELIVERY_TYPE_SHORT[sale.delivery_type]}
                      {animal && sale.delivery_type !== "canli_teslim" && (
                        <> · {animal.slaughter_day}. gün · Sıra {animal.slaughter_order_no ?? "belirlenmedi"} · {sale.computed_slaughter_time}</>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    {shared && !animal && (
                      <Link className="rounded-lg bg-amber-100 px-3 py-2 text-amber-900" href={"/panel/hisse-atama?saleId=" + sale.id}>Hisse Ata</Link>
                    )}
                    <Link href={"/belge/" + sale.id} className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DF] px-3 py-2">
                      <FileText className="size-4" />PDF
                    </Link>
                    <a href={waHref} target="_blank" rel="noreferrer" aria-label={sale.customer.full_name + " için WhatsApp"}
                      className="rounded-lg bg-emerald-50 p-2 text-emerald-800">
                      <MessageCircle className="size-5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="flex h-[clamp(22rem,54dvh,38rem)] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white xl:col-span-5">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-[#DCE3DF] px-5 py-4">
              <h2 className="text-base font-bold text-[#111915]">
                Satışa açık kurbanlıklar
              </h2>
              <Link
                href="/panel/kurbanliklar"
                className="text-sm font-semibold text-[#14532D] hover:underline"
              >
                Tümü
              </Link>
            </div>

            <div role="region" aria-label="Satışa açık kurbanlıklar" tabIndex={0} className="min-h-0 flex-1 divide-y divide-[#EDF2EF] overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]">
              {openAnimals.length === 0 ? (
                <div className="p-5 text-sm text-[#4E5D55]">
                  {animals.length === 0
                    ? "Henüz kurbanlık eklenmedi."
                    : "Tüm kurbanlıklar satıldı."}
                </div>
              ) : (
                openAnimals.map((animal) => {
                  const isHisseli = animal.sale_mode === "hisseli";
                  const pct = isHisseli
                    ? Math.round(
                        (animal.sold_shares / animal.total_shares) * 100
                      )
                    : 0;
                  return (
                    <div key={animal.id} className="flex flex-wrap items-center gap-3 p-4">
                      {animal.photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={animal.photo_url} alt={animal.breed + " · " + animal.ear_tag_no}
                          loading="lazy" className="h-20 w-24 rounded-xl border border-[#DCE3DF] object-cover" />
                      ) : (
                        <div className="flex h-20 w-24 flex-col items-center justify-center gap-1 rounded-xl bg-[#EDF2EF] text-xs text-[#4E5D55]">
                          <ImageOff className="size-5" />Fotoğraf yok
                        </div>
                      )}
                      <div className="min-w-0 flex-1 basis-44">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-[#111915] tabular-nums">
                            {animal.ear_tag_no}
                          </div>
                          <div className="text-xs text-[#4E5D55]">
                            {animal.breed} ·{" "}
                            {animal.live_weight_kg
                              ? `${animal.live_weight_kg} kg`
                              : "Kilo girilmedi"}
                            {isHisseli ? "" : " · Tekil"}
                          </div>
                        </div>
                        <Link
                          href={
                            isHisseli
                              ? `/panel/hisse-atama?animalId=${animal.id}`
                              : `/panel/satislar?yeni=1&animalId=${animal.id}`
                          }
                          className="shrink-0 rounded-lg bg-[#EDF2EF] px-3 py-1.5 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#DCE7E0]"
                        >
                          {isHisseli ? "Hisse Ata" : "Satış Yap"}
                        </Link>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#4E5D55] tabular-nums">
                        <span>
                          {isHisseli
                            ? `${animal.sold_shares} / ${animal.total_shares} hisse dolu (${animal.available_shares} boş)`
                            : "Satışa uygun (Tekil kurban)"}
                        </span>
                      </div>
                      </div>
                      {isHisseli ? (
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EDF2EF]">
                          <div
                            className="h-full rounded-full bg-[#14532D]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="border-t border-[#DCE3DF] p-4">
            <Link
              href="/panel/kesim-sirasi"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-4 py-2.5 text-sm font-semibold text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF]"
            >
              <ListOrdered className="h-4 w-4 text-[#14532D]" />
              Kesim Sırası ve Saat Planı
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
