"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  ListOrdered,
  MessageCircle,
  PieChart,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import {
  buildCustomerWhatsAppLink,
  formatCurrency,
  getDeliveryTypeTone,
  getSaleShareLabel,
} from "@/lib/format";
import { DELIVERY_TYPE_SHORT } from "@/lib/slaughter-schedule";

export default function PanelDashboardPage() {
  const { snapshot, loading, error } = usePanel();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
        Mandıra verileri yükleniyor...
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

  const { summary, sales, animals, settings } = snapshot;
  const recentSales = sales.filter((s) => s.sale_status !== "iptal").slice(0, 6);
  const openAnimals = animals.filter((a) => a.available_shares > 0);
  const pendingShareSales = sales.filter(
    (s) =>
      s.sale_type === "hisse" &&
      s.sale_status !== "iptal" &&
      !s.animal_id
  );
  const pendingShareCount = pendingShareSales.reduce(
    (total, sale) => total + sale.share_count,
    0
  );
  const pendingCustomerCount = new Set(
    pendingShareSales.map((sale) => sale.customer_id)
  ).size;
  const pendingTierBreakdown = [
    ...pendingShareSales.reduce((map, sale) => {
      const price = sale.share_unit_price;
      if (price == null) return map;
      map.set(price, (map.get(price) ?? 0) + sale.share_count);
      return map;
    }, new Map<number, number>()),
  ].sort((a, b) => b[0] - a[0]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-[#111915] sm:text-2xl">
          {settings.business_name}
        </h1>
        <p className="mt-1 text-sm text-[#4E5D55]">
          Kurbanlık doluluk durumu, kapora tahsilatı ve sıraya göre tahmini kesim
          planı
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
              {pendingTierBreakdown.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {pendingTierBreakdown.map(([price, shares]) => (
                    <span
                      key={price}
                      className="rounded-full border border-amber-300 bg-white/80 px-2 py-0.5 text-xs font-semibold text-amber-950 tabular-nums"
                    >
                      {formatCurrency(price)} · {shares} hisse
                    </span>
                  ))}
                </div>
              ) : null}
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

      <section className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">
            Toplam İşlenen (Kayıtlı) Mal
          </div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.total_animals} hayvan
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {summary.buyukbas_count} büyükbaş · {summary.kucukbas_count} küçükbaş
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Satılan Mal Sayısı</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.sold_animals_count} hayvan
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {summary.active_sales_count} aktif müşteri satış kaydı
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Total Hisse Sayısı</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {summary.total_shares_capacity} hisse
          </div>
          <div className="mt-1 text-sm text-[#4E5D55] tabular-nums">
            {summary.sold_shares_total} satılan ·{" "}
            {summary.available_shares_total} boş hisse
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Toplam Satış Tutarı</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#111915] tabular-nums sm:mt-2 sm:text-2xl">
            {formatCurrency(summary.total_agreed_revenue)}
          </div>
          <div className="mt-1 text-sm text-[#4E5D55]">
            Tüm aktif satışların toplamı
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">Tahsil Edilen Tutar</div>
          <div className="mt-1.5 text-lg font-extrabold leading-tight text-[#15803D] tabular-nums sm:mt-2 sm:text-2xl">
            {formatCurrency(summary.total_collected_amount)}
          </div>
          <div className="mt-1 text-sm text-[#4E5D55]">
            Kapora + ara ödemeler
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#DCE3DF] bg-white p-3 sm:rounded-2xl sm:p-5">
          <div className="text-sm text-[#4E5D55]">
            Kalan Alınacak (Tahsil Edilecek) Tutar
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

      <div className="grid min-w-0 gap-4 sm:gap-6 lg:grid-cols-12">
        <section className="min-w-0 rounded-2xl border border-[#DCE3DF] bg-white lg:col-span-8">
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

          <div className="divide-y divide-[#EDF2EF] lg:hidden">
            {recentSales.map((sale) => (
              <article key={sale.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#111915]">{sale.customer.full_name}</div>
                    <div className="mt-0.5 text-xs text-[#4E5D55] tabular-nums">{sale.sale_code} · {getSaleShareLabel(sale)}</div>
                  </div>
                  <strong className="shrink-0 text-sm tabular-nums text-[#111915]">{formatCurrency(sale.agreed_price)}</strong>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-[#F6F8F7] px-3 py-2 text-xs tabular-nums">
                  <span className="text-[#15803D]">Ödenen {formatCurrency(sale.paid_amount)}</span>
                  <span className={sale.remaining_amount > 0 ? "font-bold text-[#B91C1C]" : "font-bold text-[#15803D]"}>Kalan {formatCurrency(sale.remaining_amount)}</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {sale.sale_type === "hisse" && sale.sale_status !== "iptal" && !sale.animal_id ? (
                    <Link href={`/panel/hisse-atama?saleId=${encodeURIComponent(sale.id)}`} className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white">
                      <PieChart className="h-3.5 w-3.5" />Ata
                    </Link>
                  ) : null}
                  <Link href={`/belge/${sale.id}`} className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-3 py-2 text-xs font-semibold text-[#111915]">
                    <FileText className="h-3.5 w-3.5 text-[#14532D]" />PDF
                  </Link>
                  <a href={buildCustomerWhatsAppLink({ phone: sale.customer.phone, businessName: settings.business_name, customerName: sale.customer.full_name, saleCode: sale.sale_code, earTagNo: sale.animal?.ear_tag_no ?? null, shareLabel: getSaleShareLabel(sale), deliveryType: sale.delivery_type, slaughterDay: sale.animal?.slaughter_day ?? null, slaughterOrderNo: sale.animal?.slaughter_order_no ?? null, computedSlaughterTime: sale.computed_slaughter_time, agreedPrice: sale.agreed_price, paidAmount: sale.paid_amount, remainingAmount: sale.remaining_amount, baseUrl })} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-3 py-2 text-xs font-semibold text-[#14532D]">
                    <MessageCircle className="h-3.5 w-3.5" />WhatsApp
                  </a>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto overscroll-x-contain lg:block">
            <table className="w-full min-w-[660px] text-left text-sm">
              <thead className="border-b border-[#DCE3DF] bg-[#F6F8F7] text-[#4E5D55]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Müşteri / Belge</th>
                  <th className="px-4 py-3 font-semibold">
                    Kurban / Kesim Planı
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">Ödenen</th>
                  <th className="px-4 py-3 font-semibold text-right">Kalan</th>
                  <th className="px-4 py-3 font-semibold text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF]">
                {recentSales.map((sale) => {
                  const shareLabel = getSaleShareLabel(sale);
                  const waHref = buildCustomerWhatsAppLink({
                    phone: sale.customer.phone,
                    businessName: settings.business_name,
                    customerName: sale.customer.full_name,
                    saleCode: sale.sale_code,
                    earTagNo: sale.animal?.ear_tag_no ?? null,
                    shareLabel,
                    deliveryType: sale.delivery_type,
                    slaughterDay: sale.animal?.slaughter_day ?? null,
                    slaughterOrderNo: sale.animal?.slaughter_order_no ?? null,
                    computedSlaughterTime: sale.computed_slaughter_time,
                    agreedPrice: sale.agreed_price,
                    paidAmount: sale.paid_amount,
                    remainingAmount: sale.remaining_amount,
                    baseUrl,
                  });

                  return (
                    <tr key={sale.id} className="hover:bg-[#F6F8F7]/60">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#111915]">
                          {sale.customer.full_name}
                        </div>
                        <div className="text-xs text-[#4E5D55] tabular-nums">
                          {sale.sale_code} · {shareLabel}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#111915] tabular-nums">
                          <span>{sale.animal?.ear_tag_no ?? "Atanmadı"}</span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getDeliveryTypeTone(sale.delivery_type)}`}
                          >
                            {DELIVERY_TYPE_SHORT[sale.delivery_type]}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-[#4E5D55] tabular-nums">
                          {!sale.animal
                            ? sale.computed_slaughter_time
                            : sale.delivery_type === "canli_teslim"
                              ? "Kesim sırasına girmez"
                              : `${sale.animal.slaughter_day}. Gün #${sale.animal.slaughter_order_no ?? "-"} · ${sale.computed_slaughter_time}`}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#15803D] tabular-nums">
                        {formatCurrency(sale.paid_amount)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-bold tabular-nums ${
                          sale.remaining_amount > 0
                            ? "text-[#B91C1C]"
                            : "text-[#15803D]"
                        }`}
                      >
                        {formatCurrency(sale.remaining_amount)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {sale.sale_type === "hisse" &&
                          sale.sale_status !== "iptal" &&
                          !sale.animal_id ? (
                            <Link
                              href={`/panel/hisse-atama?saleId=${encodeURIComponent(sale.id)}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-amber-700"
                            >
                              <PieChart className="h-3.5 w-3.5" />
                              Ata
                            </Link>
                          ) : null}
                          <Link
                            href={`/belge/${sale.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF]"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#14532D]" />
                            PDF
                          </Link>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-2.5 py-1.5 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#DCFCE7]"
                            title="WhatsApp mesajı gönder"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WP
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#DCE3DF] bg-white lg:col-span-4">
          <div>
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

            <div className="divide-y divide-[#EDF2EF]">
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
                    <div key={animal.id} className="p-4">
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
                          {isHisseli ? "Hisse Ata" : "Müşteriye Ata"}
                        </Link>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#4E5D55] tabular-nums">
                        <span>
                          {isHisseli
                            ? `${animal.sold_shares} / ${animal.total_shares} hisse dolu (${animal.available_shares} boş)`
                            : "Satışa uygun (Tekil kurban)"}
                        </span>
                        <span className="font-semibold text-[#111915] tabular-nums">
                          {isHisseli
                            ? `${formatCurrency(
                                animal.share_tier_price ?? animal.share_price
                              )} / hisse`
                            : formatCurrency(animal.total_price)}
                        </span>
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
