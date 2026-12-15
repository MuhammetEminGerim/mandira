"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Info, PieChart, Undo2 } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { formatCurrency, formatPhoneTR } from "@/lib/format";
import type { AnimalWithOccupancy, SaleWithDetails } from "@/types/mandira";

/**
 * Hisse Atama: hayvansız kaydedilen hisse satışlarını hisseli kurbanlıklara dağıtır.
 * - Hisseler hisse tipine (ör. 42.000 / 36.000) göre gruplanır.
 * - Bir müşterinin tüm hisseleri aynı hayvana atanır (boş hisse yetmezse atanamaz).
 * - Hisse tipi belirtilmemiş hisseli hayvan, ilk atamada o hisse tipine işaretlenir.
 */
export default function HisseAtamaPage() {
  const { snapshot, loading, refresh } = usePanel();
  const tiers = useMemo(
    () => snapshot?.settings.share_tiers ?? [],
    [snapshot?.settings.share_tiers]
  );
  const [tierChoice, setTierChoice] = useState<number | null>(null);
  const tier = tierChoice ?? tiers[0]?.price ?? null;
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const activeShareSales = useMemo(
    () =>
      (snapshot?.sales ?? []).filter(
        (s) => s.sale_type === "hisse" && s.sale_status !== "iptal"
      ),
    [snapshot?.sales]
  );

  const pendingCountByTier = useMemo(() => {
    const map = new Map<number, number>();
    for (const s of activeShareSales) {
      if (s.animal_id || s.share_unit_price == null) continue;
      map.set(s.share_unit_price, (map.get(s.share_unit_price) ?? 0) + 1);
    }
    return map;
  }, [activeShareSales]);

  // Atama bekleyenler: en eski kayıt en üstte (önce gelen önce yerleşir)
  const pending = useMemo(
    () =>
      activeShareSales
        .filter((s) => !s.animal_id && s.share_unit_price === tier)
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        ),
    [activeShareSales, tier]
  );

  const selectedSale =
    pending.find((s) => s.id === selectedSaleId) ?? null;

  const salesByAnimal = useMemo(() => {
    const map = new Map<string, SaleWithDetails[]>();
    for (const s of snapshot?.sales ?? []) {
      if (s.sale_status === "iptal" || !s.animal_id) continue;
      const arr = map.get(s.animal_id) ?? [];
      arr.push(s);
      map.set(s.animal_id, arr);
    }
    return map;
  }, [snapshot?.sales]);

  // Bu hisse tipine uygun hisseli kurbanlıklar: önce tipi eşleşenler, sonra tipi boş olanlar
  const animals = useMemo(
    () =>
      (snapshot?.animals ?? [])
        .filter(
          (a) =>
            a.sale_mode === "hisseli" &&
            (a.share_tier_price === tier || a.share_tier_price == null)
        )
        .sort((a, b) => {
          const aMatch = a.share_tier_price === tier ? 0 : 1;
          const bMatch = b.share_tier_price === tier ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
          return b.available_shares - a.available_shares;
        }),
    [snapshot?.animals, tier]
  );

  const tierInfo = tiers.find((t) => t.price === tier) ?? null;

  async function assign(saleId: string, animalId: string | null) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/sales/${saleId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ animal_id: animalId }),
      });
      const data = (await res.json()) as {
        sale?: SaleWithDetails;
        error?: string;
      };
      if (!res.ok || !data.sale) {
        throw new Error(data.error || "Hisse ataması yapılamadı.");
      }
      await refresh();
      setSelectedSaleId(null);
      setMessage({
        tone: "ok",
        text: animalId
          ? `${data.sale.customer.full_name} (${data.sale.share_count} hisse) Küpe ${data.sale.animal?.ear_tag_no ?? ""} kurbanlığına atandı.`
          : `${data.sale.customer.full_name} ataması kaldırıldı; tekrar atama bekleyenler listesinde.`,
      });
    } catch (err) {
      setMessage({
        tone: "error",
        text: err instanceof Error ? err.message : "Hisse ataması yapılamadı.",
      });
    } finally {
      setBusy(false);
    }
  }

  function handleUnassign(sale: SaleWithDetails) {
    const ok = window.confirm(
      `${sale.customer.full_name} (${sale.sale_code}) müşterisinin ${sale.share_count} hissesi Küpe ${sale.animal?.ear_tag_no ?? ""} kurbanlığından çıkarılsın mı?\n\nMüşteri tekrar "Atama Bekleyenler" listesine döner.`
    );
    if (ok) void assign(sale.id, null);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
          Hisse Atama
        </h1>
        <p className="mt-1 text-sm text-[#4E5D55]">
          Hisse müşterilerini, hayvanların kilosuna göre uygun hisseli
          kurbanlıklara yerleştirin. Bir müşterinin bütün hisseleri aynı
          hayvana atanır.
        </p>
      </div>

      {/* Hisse tipi sekmeleri */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          className="inline-flex flex-wrap rounded-xl border border-[#DCE3DF] bg-white p-1"
          role="tablist"
        >
          {tiers.map((t) => {
            const active = t.price === tier;
            return (
              <button
                key={t.price}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTierChoice(t.price);
                  setSelectedSaleId(null);
                  setMessage(null);
                }}
                className={`rounded-lg px-4 py-2 text-sm font-semibold tabular-nums transition-colors duration-150 ${
                  active
                    ? "bg-[#14532D] text-white"
                    : "text-[#4E5D55] hover:bg-[#EDF2EF] hover:text-[#111915]"
                }`}
              >
                {formatCurrency(t.price)} Hisse
                <span
                  className={`ml-1.5 text-xs font-medium ${
                    active ? "text-[#BBF7D0]" : "text-[#6B7A72]"
                  }`}
                >
                  ({pendingCountByTier.get(t.price) ?? 0} bekleyen)
                </span>
              </button>
            );
          })}
        </div>

        {tierInfo?.target_meat_kg ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-[#4E5D55]">
            <Info className="h-3.5 w-3.5 text-[#14532D]" />
            Bu tipte hisse başı yaklaşık {tierInfo.target_meat_kg} kg et
            hedeflenir
          </p>
        ) : null}
      </div>

      {message ? (
        <div
          className={`rounded-xl border p-3 text-sm font-medium ${
            message.tone === "ok"
              ? "border-[#BBF7D0] bg-[#ECFDF3] text-[#14532D]"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </div>
      ) : null}

      {loading && !snapshot ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
          Yükleniyor...
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          {/* Sol: atama bekleyen hisse müşterileri */}
          <section className="space-y-3 lg:col-span-2">
            <h2 className="text-sm font-bold text-[#111915]">
              1. Atama Bekleyenler
              <span className="ml-1.5 font-medium text-[#4E5D55]">
                ({pending.length})
              </span>
            </h2>

            {pending.length === 0 ? (
              <div className="rounded-2xl border border-[#DCE3DF] bg-white p-6 text-center text-sm text-[#4E5D55]">
                Bu hisse tipinde atama bekleyen müşteri yok.
                <div className="mt-3">
                  <Link
                    href="/panel/satislar?yeni=1&tur=hisse"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#14532D] bg-white px-3.5 py-2 text-sm font-semibold text-[#14532D] hover:bg-[#ECFDF3]"
                  >
                    <PieChart className="h-4 w-4" />
                    Hisse Müşterisi Ekle
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {pending.map((sale) => {
                  const active = sale.id === selectedSaleId;
                  return (
                    <button
                      key={sale.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedSaleId(active ? null : sale.id);
                        setMessage(null);
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                        active
                          ? "border-[#14532D] bg-[#ECFDF3]"
                          : "border-[#DCE3DF] bg-white hover:bg-[#F6F8F7]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#111915]">
                            {sale.customer.full_name}
                          </div>
                          <div className="text-xs text-[#4E5D55] tabular-nums">
                            {sale.sale_code} ·{" "}
                            {formatPhoneTR(sale.customer.phone)}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[#14532D] px-2.5 py-1 text-sm font-extrabold text-white tabular-nums">
                          {sale.share_count} Hisse
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#4E5D55]">
                          Ödenen: {formatCurrency(sale.paid_amount)}
                        </span>
                        <span
                          className={
                            sale.remaining_amount > 0
                              ? "font-semibold text-[#B91C1C]"
                              : "font-semibold text-[#15803D]"
                          }
                        >
                          Kalan: {formatCurrency(sale.remaining_amount)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Sağ: hisseli kurbanlıklar */}
          <section className="space-y-3 lg:col-span-3">
            <h2 className="text-sm font-bold text-[#111915]">
              2. Hisseli Kurbanlıklar
              {selectedSale ? (
                <span className="ml-1.5 font-medium text-[#14532D]">
                  · {selectedSale.customer.full_name} için yer seçin (
                  {selectedSale.share_count} hisse)
                </span>
              ) : (
                <span className="ml-1.5 font-medium text-[#4E5D55]">
                  · önce soldan bir müşteri seçin
                </span>
              )}
            </h2>

            {animals.length === 0 ? (
              <div className="rounded-2xl border border-[#DCE3DF] bg-white p-6 text-center text-sm text-[#4E5D55]">
                Bu hisse tipine uygun hisseli kurbanlık yok.
                <div className="mt-1">
                  Kurbanlıklar sayfasından satış şekli &quot;Hisseli&quot;
                  olan bir kurbanlık ekleyin.
                </div>
                <div className="mt-3">
                  <Link
                    href="/panel/kurbanliklar"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3DF] bg-white px-3.5 py-2 text-sm font-semibold text-[#111915] hover:bg-[#EDF2EF]"
                  >
                    Kurbanlıklara Git
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {animals.map((animal) => (
                  <AnimalCard
                    key={animal.id}
                    animal={animal}
                    tier={tier}
                    shareholders={salesByAnimal.get(animal.id) ?? []}
                    selectedSale={selectedSale}
                    busy={busy}
                    onAssign={(animalId) =>
                      selectedSale ? assign(selectedSale.id, animalId) : null
                    }
                    onUnassign={handleUnassign}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function AnimalCard({
  animal,
  tier,
  shareholders,
  selectedSale,
  busy,
  onAssign,
  onUnassign,
}: {
  animal: AnimalWithOccupancy;
  tier: number | null;
  shareholders: SaleWithDetails[];
  selectedSale: SaleWithDetails | null;
  busy: boolean;
  onAssign: (animalId: string) => void;
  onUnassign: (sale: SaleWithDetails) => void;
}) {
  const perShareMeat =
    animal.estimated_meat_kg && animal.total_shares > 0
      ? Math.round((animal.estimated_meat_kg / animal.total_shares) * 10) / 10
      : null;
  const fits =
    selectedSale !== null && selectedSale.share_count <= animal.available_shares;
  const full = animal.available_shares === 0;

  // Hisse kutuları: dolu hisseler müşteri sırasıyla, kalanlar boş
  const cells: { filled: boolean; highlight: boolean }[] = [];
  let used = 0;
  for (const s of shareholders) {
    for (let i = 0; i < s.share_count; i++) {
      cells.push({ filled: true, highlight: false });
      used++;
    }
  }
  for (let i = used; i < animal.total_shares; i++) {
    const willFill =
      fits && selectedSale !== null && i - used < selectedSale.share_count;
    cells.push({ filled: false, highlight: willFill });
  }

  return (
    <article
      className={`rounded-2xl border bg-white p-4 ${
        fits ? "border-[#14532D]" : "border-[#DCE3DF]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-lg font-extrabold text-[#111915] tabular-nums">
            Küpe {animal.ear_tag_no}
          </div>
          <div className="text-xs text-[#4E5D55] tabular-nums">
            {animal.breed}
            {animal.live_weight_kg ? ` · Canlı ${animal.live_weight_kg} kg` : ""}
            {animal.estimated_meat_kg
              ? ` · Karkas ${animal.estimated_meat_kg} kg`
              : ""}
            {perShareMeat ? ` · Hisse başı ~${perShareMeat} kg` : ""}
          </div>
          {animal.share_tier_price == null ? (
            <div className="mt-1 text-xs font-medium text-amber-800">
              Hisse tipi belirtilmemiş; ilk atamada{" "}
              {tier ? formatCurrency(tier) : ""} olarak işaretlenir.
            </div>
          ) : null}
        </div>

        <div className="text-right">
          <div
            className={`text-sm font-bold tabular-nums ${
              full ? "text-[#4E5D55]" : "text-[#14532D]"
            }`}
          >
            {full
              ? "Dolu"
              : `${animal.available_shares} / ${animal.total_shares} boş`}
          </div>
          <div className="text-xs text-[#4E5D55] tabular-nums">
            Bayram {animal.slaughter_day}. Gün · Sıra #
            {animal.slaughter_order_no ?? "-"}
          </div>
        </div>
      </div>

      {/* Hisse doluluk kutuları */}
      <div className="mt-3 flex gap-1.5" aria-hidden>
        {cells.map((c, i) => (
          <span
            key={i}
            className={`h-2.5 flex-1 rounded-full ${
              c.filled
                ? "bg-[#14532D]"
                : c.highlight
                  ? "bg-[#86EFAC]"
                  : "bg-[#EDF2EF]"
            }`}
          />
        ))}
      </div>

      {shareholders.length > 0 ? (
        <ul className="mt-3 divide-y divide-[#EDF2EF] rounded-xl border border-[#EDF2EF]">
          {shareholders.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <span className="font-semibold text-[#111915]">
                  {s.customer.full_name}
                </span>
                <span className="ml-1.5 text-xs text-[#4E5D55] tabular-nums">
                  {s.sale_code} · {s.share_count} hisse
                </span>
              </div>
              {s.sale_type === "hisse" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onUnassign(s)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#4E5D55] hover:bg-[#EDF2EF] hover:text-[#111915] disabled:opacity-50"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Çıkar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {selectedSale ? (
        <div className="mt-3 flex items-center justify-end gap-3">
          {!fits ? (
            <span className="text-xs text-[#4E5D55]">
              {full
                ? "Bu kurbanlık dolu"
                : `Yalnızca ${animal.available_shares} boş hisse var`}
            </span>
          ) : null}
          <button
            type="button"
            disabled={!fits || busy}
            onClick={() => onAssign(animal.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#14532D] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            {busy ? "Atanıyor..." : `Buraya Ata (${selectedSale.share_count} hisse)`}
          </button>
        </div>
      ) : null}
    </article>
  );
}
