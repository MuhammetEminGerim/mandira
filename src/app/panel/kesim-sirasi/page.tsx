"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Info, Settings } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import {
  formatCurrency,
  formatPhoneTR,
  getDeliveryTypeTone,
} from "@/lib/format";
import { DELIVERY_TYPE_SHORT } from "@/lib/slaughter-schedule";
import type { AnimalWithOccupancy, SaleWithDetails } from "@/types/mandira";

const DAYS = [1, 2, 3, 4];

interface ScheduleRow {
  animal: AnimalWithOccupancy;
  sales: SaleWithDetails[];
  remaining: number;
}

/**
 * Kesim Sırası: yalnızca satışı yapılmış kurbanlıkların görüntüleme ekranı.
 * Satış sırasında müşteriyle belirlenen gün ve sıra, hayvan kaydına işlenir.
 */
export default function KesimSirasiPage() {
  const { snapshot, loading } = usePanel();
  const [selectedDay, setSelectedDay] = useState(1);

  const salesByAnimal = useMemo(() => {
    const map = new Map<string, SaleWithDetails[]>();
    for (const sale of snapshot?.sales ?? []) {
      if (sale.sale_status === "iptal" || !sale.animal_id) continue;
      const arr = map.get(sale.animal_id) ?? [];
      arr.push(sale);
      map.set(sale.animal_id, arr);
    }
    return map;
  }, [snapshot?.sales]);

  const toRow = (animal: AnimalWithOccupancy): ScheduleRow => {
    const sales = salesByAnimal.get(animal.id) ?? [];
    return {
      animal,
      sales,
      remaining: sales.reduce((acc, s) => acc + s.remaining_amount, 0),
    };
  };

  const scheduled = (snapshot?.animals ?? []).filter(
    (a) => a.delivery_type !== "canli_teslim" && a.active_sales_count > 0
  );

  const countByDay = DAYS.map(
    (d) => scheduled.filter((a) => a.slaughter_day === d).length
  );

  const dayRows = scheduled
    .filter((a) => a.slaughter_day === selectedDay)
    .sort(
      (a, b) => (a.slaughter_order_no ?? 9999) - (b.slaughter_order_no ?? 9999)
    )
    .map(toRow);

  const liveRows = (snapshot?.animals ?? [])
    .filter(
      (a) => a.delivery_type === "canli_teslim" && a.active_sales_count > 0
    )
    .map(toRow);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
            Kesim Sırası
          </h1>
          <p className="mt-1 text-sm text-[#4E5D55]">
            Bayram günlerine göre sıralı kesim listesi. Tahmini saatler sıra
            numarasına göre otomatik hesaplanır.
          </p>
        </div>

        <Link
          href="/panel/ayarlar"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2 text-sm font-semibold text-[#111915] hover:bg-[#EDF2EF] sm:self-auto"
        >
          <Settings className="h-4 w-4 text-[#14532D]" />
          Saat Ayarları
        </Link>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          className="inline-flex flex-wrap rounded-xl border border-[#DCE3DF] bg-white p-1"
          role="tablist"
        >
          {DAYS.map((day, i) => (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={selectedDay === day}
              onClick={() => setSelectedDay(day)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold tabular-nums transition-colors duration-150 ${
                selectedDay === day
                  ? "bg-[#14532D] text-white"
                  : "text-[#4E5D55] hover:bg-[#EDF2EF] hover:text-[#111915]"
              }`}
            >
              Bayram {day}. Gün
              <span
                className={`ml-1.5 text-xs font-medium ${
                  selectedDay === day ? "text-[#BBF7D0]" : "text-[#6B7A72]"
                }`}
              >
                ({countByDay[i]})
              </span>
            </button>
          ))}
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs text-[#4E5D55]">
          <Info className="h-3.5 w-3.5 text-[#14532D]" />
          Yeni kesim sırasını satış sırasında seçin; kayıtlı sıra için Satışlar → Düzenle
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        {loading ? (
          <div className="p-8 text-sm text-[#4E5D55]">Kesim listesi yükleniyor...</div>
        ) : dayRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4E5D55]">
            Bayramın {selectedDay}. günü için kesim sırasına alınmış kurban yok.
          </div>
        ) : (
          <>
          <div className="divide-y divide-[#EDF2EF] md:hidden">
            {dayRows.map(({ animal, sales, remaining }) => (
              <article key={animal.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#14532D] text-sm font-extrabold text-white tabular-nums">
                    {animal.slaughter_order_no ?? "–"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#111915] tabular-nums">{animal.ear_tag_no}</div>
                    <div className="text-xs text-[#4E5D55]">{animal.breed}</div>
                    <div className="mt-1 break-words text-xs font-bold text-[#14532D] tabular-nums">{animal.computed_slaughter_time}</div>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5 rounded-xl border border-[#EDF2EF] bg-[#FAFBFA] p-3">
                  {sales.length === 0 ? <div className="text-xs text-[#6B7A72]">Atanmadı</div> : sales.map((s) => (
                    <Link key={s.id} href={`/belge/${s.id}`} className="block text-sm font-semibold text-[#111915]">
                      {s.customer.full_name}
                      <span className="ml-1 text-xs font-normal text-[#6B7A72] tabular-nums">{formatPhoneTR(s.customer.phone)}{animal.sale_mode === "hisseli" ? ` · ${s.share_count} hisse` : ""}</span>
                    </Link>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#EDF2EF] pt-3 text-xs">
                  <span className="text-[#4E5D55]">Hisse: {animal.sale_mode === "tekil" ? "Tam" : `${animal.sold_shares}/${animal.total_shares}`}</span>
                  <strong className={`tabular-nums ${remaining > 0 ? "text-[#B91C1C]" : "text-[#15803D]"}`}>{sales.length === 0 ? "–" : remaining > 0 ? formatCurrency(remaining) : "Ödendi"}</strong>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto overscroll-x-contain md:block">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead className="bg-[#F6F8F7] text-xs uppercase tracking-wide text-[#4E5D55]">
                <tr className="border-b border-[#DCE3DF]">
                  <th className="w-16 px-4 py-3 text-center font-semibold">Sıra</th>
                  <th className="px-4 py-3 font-semibold">Küpe No</th>
                  <th className="px-4 py-3 font-semibold">Irk</th>
                  <th className="px-4 py-3 font-semibold">Hizmet</th>
                  <th className="px-4 py-3 font-semibold">Tahmini Saat</th>
                  <th className="px-4 py-3 font-semibold">Müşteri</th>
                  <th className="px-4 py-3 text-center font-semibold">Hisse</th>
                  <th className="px-4 py-3 text-right font-semibold">Kalan Ödeme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF] tabular-nums">
                {dayRows.map(({ animal, sales, remaining }, idx) => (
                  <tr
                    key={animal.id}
                    className={`align-top ${idx % 2 === 1 ? "bg-[#FAFBFA]" : "bg-white"}`}
                  >
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-[#14532D] px-2 text-sm font-extrabold text-white">
                        {animal.slaughter_order_no ?? "–"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#111915]">
                      {animal.ear_tag_no}
                    </td>
                    <td className="px-4 py-3 text-[#111915]">{animal.breed}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getDeliveryTypeTone(animal.delivery_type)}`}
                      >
                        {DELIVERY_TYPE_SHORT[animal.delivery_type]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#14532D]">
                      {animal.computed_slaughter_time}
                    </td>
                    <td className="px-4 py-3">
                      {sales.length === 0 ? (
                        <span className="text-xs text-[#6B7A72]">Atanmadı</span>
                      ) : (
                        <ul className="space-y-1">
                          {sales.map((s) => (
                            <li key={s.id} className="leading-tight">
                              <Link
                                href={`/belge/${s.id}`}
                                className="font-semibold text-[#111915] hover:text-[#14532D] hover:underline"
                              >
                                {s.customer.full_name}
                              </Link>
                              <span className="ml-1.5 text-xs text-[#6B7A72]">
                                {formatPhoneTR(s.customer.phone)}
                                {animal.sale_mode === "hisseli"
                                  ? ` · ${s.share_count} hisse${
                                      s.share_unit_price != null
                                        ? ` · ${formatCurrency(s.share_unit_price)}`
                                        : ""
                                    }`
                                  : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center text-[#111915]">
                      {animal.sale_mode === "tekil"
                        ? "Tam"
                        : `${animal.sold_shares}/${animal.total_shares}`}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        sales.length === 0
                          ? "text-[#6B7A72]"
                          : remaining > 0
                            ? "text-[#B91C1C]"
                            : "text-[#15803D]"
                      }`}
                    >
                      {sales.length === 0
                        ? "–"
                        : remaining > 0
                          ? formatCurrency(remaining)
                          : "Ödendi"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {liveRows.length > 0 ? (
        <section className="space-y-2">
          <div>
            <h2 className="text-base font-bold text-[#111915]">
              Canlı Teslim (Kesimsiz)
            </h2>
            <p className="text-xs text-[#4E5D55]">
              Bu kurbanlar kesim sırasına girmez; canlı olarak teslim edilir.
            </p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white">
            <div className="divide-y divide-[#EDF2EF] md:hidden">
              {liveRows.map(({ animal, sales, remaining }) => (
                <article key={animal.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#111915] tabular-nums">{animal.ear_tag_no}</div>
                      <div className="text-xs text-[#4E5D55]">{animal.breed}</div>
                    </div>
                    <strong className={`text-sm tabular-nums ${remaining > 0 ? "text-[#B91C1C]" : "text-[#15803D]"}`}>{sales.length === 0 ? "–" : remaining > 0 ? formatCurrency(remaining) : "Ödendi"}</strong>
                  </div>
                  <div className="mt-3 space-y-2 rounded-xl border border-[#EDF2EF] bg-[#FAFBFA] p-3">
                    {sales.length === 0 ? <div className="text-xs text-[#6B7A72]">Atanmadı</div> : sales.map((s) => (
                      <Link key={s.id} href={`/belge/${s.id}`} className="block text-sm font-semibold text-[#111915]">
                        {s.customer.full_name}
                        <span className="ml-1 text-xs font-normal text-[#6B7A72]">{formatPhoneTR(s.customer.phone)}</span>
                      </Link>
                    ))}
                    <div className="text-xs text-[#4E5D55]">{sales[0]?.customer.address || "Adres girilmedi"}</div>
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto overscroll-x-contain md:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-amber-50 text-xs uppercase tracking-wide text-amber-900">
                  <tr className="border-b border-amber-200">
                    <th className="px-4 py-3 font-semibold">Küpe No</th>
                    <th className="px-4 py-3 font-semibold">Irk</th>
                    <th className="px-4 py-3 font-semibold">Müşteri</th>
                    <th className="px-4 py-3 font-semibold">Teslimat Adresi</th>
                    <th className="px-4 py-3 text-right font-semibold">Kalan Ödeme</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] tabular-nums">
                  {liveRows.map(({ animal, sales, remaining }) => (
                    <tr key={animal.id} className="align-top">
                      <td className="px-4 py-3 font-bold text-[#111915]">
                        {animal.ear_tag_no}
                      </td>
                      <td className="px-4 py-3 text-[#111915]">{animal.breed}</td>
                      <td className="px-4 py-3">
                        {sales.length === 0 ? (
                          <span className="text-xs text-[#6B7A72]">Atanmadı</span>
                        ) : (
                          sales.map((s) => (
                            <div key={s.id} className="leading-tight">
                              <Link
                                href={`/belge/${s.id}`}
                                className="font-semibold text-[#111915] hover:text-[#14532D] hover:underline"
                              >
                                {s.customer.full_name}
                              </Link>
                              <span className="ml-1.5 text-xs text-[#6B7A72]">
                                {formatPhoneTR(s.customer.phone)}
                              </span>
                            </div>
                          ))
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#111915]">
                        {sales.map((s) => s.customer.address).filter(Boolean).join(" · ") || (
                          <span className="text-[#6B7A72]">Girilmedi</span>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold ${
                          sales.length === 0
                            ? "text-[#6B7A72]"
                            : remaining > 0
                              ? "text-[#B91C1C]"
                              : "text-[#15803D]"
                        }`}
                      >
                        {sales.length === 0
                          ? "–"
                          : remaining > 0
                            ? formatCurrency(remaining)
                            : "Ödendi"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
