"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Clock, FileText, MessageCircle, Save, Settings } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import {
  buildCustomerWhatsAppLink,
  formatCurrency,
  getDeliveryTypeTone,
} from "@/lib/format";
import {
  DELIVERY_TYPE_LABELS,
  DELIVERY_TYPE_SHORT,
} from "@/lib/slaughter-schedule";
import type { AnimalWithOccupancy } from "@/types/mandira";

export default function KesimSirasiPage() {
  const { snapshot, loading, refresh } = usePanel();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const [selectedDay, setSelectedDay] = useState(1);
  const [orderDrafts, setOrderDrafts] = useState<Record<string, string>>({});
  const [busyAnimalId, setBusyAnimalId] = useState<string | null>(null);

  const dayScheduledAnimals = useMemo(() => {
    return (snapshot?.animals ?? [])
      .filter(
        (a) =>
          a.delivery_type !== "canli_teslim" && a.slaughter_day === selectedDay
      )
      .sort(
        (a, b) =>
          (a.slaughter_order_no ?? 9999) - (b.slaughter_order_no ?? 9999)
      );
  }, [snapshot?.animals, selectedDay]);

  const liveDeliveryAnimals = useMemo(() => {
    return (snapshot?.animals ?? []).filter(
      (a) => a.delivery_type === "canli_teslim"
    );
  }, [snapshot?.animals]);

  async function saveOrderNo(animal: AnimalWithOccupancy) {
    const raw = orderDrafts[animal.id];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    setBusyAnimalId(animal.id);
    try {
      await fetch(`/api/animals/${animal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slaughter_order_no: Math.round(parsed) }),
      });
      await refresh();
      setOrderDrafts((prev) => {
        const next = { ...prev };
        delete next[animal.id];
        return next;
      });
    } finally {
      setBusyAnimalId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
            Kesim Sırası ve Tahmini Saat Planı
          </h1>
          <p className="mt-1 text-sm text-[#4E5D55]">
            Tahmini kesim saatleri sıra numarasına göre otomatik hesaplanır
            (söküm süresi kesim sırasına dahil edilmez)
          </p>
        </div>

        <Link
          href="/panel/ayarlar"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2 text-sm font-semibold text-[#111915] hover:bg-[#EDF2EF]"
        >
          <Settings className="h-4 w-4 text-[#14532D]" />
          Algoritma Ayarları
        </Link>
      </div>

      {snapshot ? (
        <div className="rounded-xl border border-[#DCE3DF] bg-white px-4 py-3 text-xs text-[#4E5D55] tabular-nums">
          Aktif kesim algoritması:{" "}
          <strong className="text-[#111915]">
            İlk {snapshot.settings.initial_batch_count} mal (
            {snapshot.settings.slaughter_start_time} -{" "}
            {snapshot.settings.initial_batch_end_time} Namazdan Hemen Sonra)
          </strong>{" "}
          · Sonrası her{" "}
          <strong className="text-[#111915]">
            {snapshot.settings.batch_duration_min} dk&apos;da ortalama{" "}
            {snapshot.settings.batch_size} mal
          </strong>
        </div>
      ) : null}

      <div className="inline-flex rounded-xl border border-[#DCE3DF] bg-white p-1">
        {[1, 2, 3, 4].map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => setSelectedDay(day)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150 ${
              selectedDay === day
                ? "bg-[#14532D] text-white"
                : "text-[#4E5D55] hover:bg-[#EDF2EF] hover:text-[#111915]"
            }`}
          >
            Bayram {day}. Gün
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
          Kesim planı yükleniyor...
        </div>
      ) : dayScheduledAnimals.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-center text-sm text-[#4E5D55]">
          Bayram {selectedDay}. gün için kesim sırasına alınmış kurbanlık
          bulunmuyor.
        </div>
      ) : (
        <div className="space-y-4">
          {dayScheduledAnimals.map((animal) => {
            const animalSales = (snapshot?.sales ?? []).filter(
              (s) => s.animal_id === animal.id && s.sale_status !== "iptal"
            );
            const draftValue =
              orderDrafts[animal.id] ?? String(animal.slaughter_order_no ?? "");
            const orderChanged =
              draftValue !== String(animal.slaughter_order_no ?? "");

            return (
              <article
                key={animal.id}
                className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-[#EDF2EF] p-5 lg:flex-row lg:items-center">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[#14532D] text-white tabular-nums">
                      <span className="text-[11px] font-medium text-[#BBF7D0]">
                        SIRA
                      </span>
                      <span className="text-xl font-extrabold leading-none">
                        #{animal.slaughter_order_no ?? "-"}
                      </span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-lg font-extrabold text-[#111915] tabular-nums">
                          {animal.ear_tag_no}
                        </h2>
                        <span
                          className={`rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${getDeliveryTypeTone(animal.delivery_type)}`}
                        >
                          {DELIVERY_TYPE_LABELS[animal.delivery_type]}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#4E5D55] tabular-nums">
                        <span>{animal.breed}</span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#14532D]">
                          <Clock className="h-3.5 w-3.5" />
                          {animal.computed_slaughter_time}
                        </span>
                        <span>
                          {animal.sold_shares}/{animal.total_shares} hisse (
                          {animalSales.length} müşteri)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#4E5D55]">
                      <span>Sıra No:</span>
                      <input
                        type="number"
                        min={1}
                        value={draftValue}
                        onChange={(e) =>
                          setOrderDrafts((prev) => ({
                            ...prev,
                            [animal.id]: e.target.value,
                          }))
                        }
                        className="w-20 rounded-xl border border-[#C6D2CB] px-2.5 py-1.5 text-sm font-bold text-[#111915] tabular-nums focus:border-[#14532D] focus:outline-none"
                      />
                    </label>
                    {orderChanged ? (
                      <button
                        type="button"
                        disabled={busyAnimalId === animal.id}
                        onClick={() => saveOrderNo(animal)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-60"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Güncelle
                      </button>
                    ) : null}
                  </div>
                </div>

                {animalSales.length > 0 ? (
                  <div className="divide-y divide-[#EDF2EF] bg-[#F6F8F7]/50 px-5 py-2">
                    {animalSales.map((sale) => {
                      const shareLabel =
                        animal.sale_mode === "tekil"
                          ? "Tam Kurban"
                          : `${sale.share_count} / ${animal.total_shares} Hisse`;
                      const waHref = buildCustomerWhatsAppLink({
                        phone: sale.customer.phone,
                        businessName:
                          snapshot?.settings.business_name || "Mandıra",
                        customerName: sale.customer.full_name,
                        saleCode: sale.sale_code,
                        earTagNo: animal.ear_tag_no,
                        shareLabel,
                        deliveryType: sale.delivery_type,
                        slaughterDay: animal.slaughter_day,
                        slaughterOrderNo: animal.slaughter_order_no,
                        computedSlaughterTime: sale.computed_slaughter_time,
                        agreedPrice: sale.agreed_price,
                        paidAmount: sale.paid_amount,
                        remainingAmount: sale.remaining_amount,
                        baseUrl,
                      });

                      return (
                        <div
                          key={sale.id}
                          className="flex flex-col justify-between gap-2 py-2.5 text-sm sm:flex-row sm:items-center"
                        >
                          <div className="tabular-nums">
                            <span className="font-bold text-[#111915]">
                              {sale.customer.full_name}
                            </span>{" "}
                            <span className="text-[#4E5D55]">
                              ({shareLabel} · {sale.sale_code})
                            </span>
                            {sale.remaining_amount > 0 ? (
                              <span className="ml-2 font-semibold text-[#B91C1C]">
                                Kalan: {formatCurrency(sale.remaining_amount)}
                              </span>
                            ) : (
                              <span className="ml-2 font-semibold text-[#15803D]">
                                Ödeme Tamam
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <Link
                              href={`/belge/${sale.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1 text-xs font-semibold text-[#111915] hover:bg-[#EDF2EF]"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#14532D]" />
                              Belge
                            </Link>
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-2.5 py-1 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              WhatsApp Gönder
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-5 py-3 text-xs text-[#4E5D55]">
                    Bu kurbanlığa henüz müşteri atanmamış.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {liveDeliveryAnimals.length > 0 ? (
        <section className="rounded-2xl border border-amber-200 bg-white p-5">
          <h2 className="text-base font-bold text-[#111915]">
            Canlı Teslim (Kesimsiz) Kurbanlıklar
          </h2>
          <p className="mt-0.5 text-xs text-[#4E5D55]">
            Bu hayvanlar kesim sırasına girmez; sahipleri tarafından canlı teslim
            alınır.
          </p>
          <div className="mt-3 divide-y divide-[#EDF2EF]">
            {liveDeliveryAnimals.map((animal) => (
              <div
                key={animal.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm tabular-nums"
              >
                <div>
                  <strong className="text-[#111915]">{animal.ear_tag_no}</strong>{" "}
                  · {animal.breed}
                </div>
                <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                  {DELIVERY_TYPE_SHORT.canli_teslim}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
