"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Info, PieChart, Undo2 } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { formatCurrency, formatPhoneTR } from "@/lib/format";
import type { AnimalWithOccupancy, SaleWithDetails } from "@/types/mandira";

/**
 * Hisse Atama: hayvansız kaydedilen hisse satışlarını hisseli kurbanlıklara dağıtır.
 * - Her müşterinin seçili hisse tipindeki bekleyen satış kayıtları tek kartta gruplanır.
 * - Bir müşterinin gruptaki tüm hisseleri birlikte tek hayvana atanır
 *   (boş hisse yetmezse atanamaz).
 * - Hisse tipi belirtilmemiş hisseli hayvan, ilk atamada o hisse tipine işaretlenir.
 */
interface PendingGroup {
  customer: SaleWithDetails["customer"];
  sales: SaleWithDetails[];
  shareCount: number;
  paidAmount: number;
  remainingAmount: number;
  oldestAt: number;
}

function HisseAtamaContent() {
  const searchParams = useSearchParams();
  const urlSaleId = searchParams.get("saleId");
  const urlAnimalId = searchParams.get("animalId");

  const { snapshot, loading, refresh } = usePanel();
  const tiers = useMemo(
    () => snapshot?.settings.share_tiers ?? [],
    [snapshot?.settings.share_tiers]
  );
  const [tierChoice, setTierChoice] = useState<number | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );
  const [dismissedUrlSaleId, setDismissedUrlSaleId] = useState<string | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const messageRef = useRef<HTMLDivElement | null>(null);
  const animalsSectionRef = useRef<HTMLElement | null>(null);
  const previousAutoScrolledSaleId = useRef<string | null>(null);

  const activeShareSales = useMemo(
    () =>
      (snapshot?.sales ?? []).filter(
        (s) => s.sale_type === "hisse" && s.sale_status !== "iptal"
      ),
    [snapshot?.sales]
  );

  const urlSale = useMemo(
    () => (snapshot?.sales ?? []).find((s) => s.id === urlSaleId) ?? null,
    [snapshot?.sales, urlSaleId]
  );

  const targetAnimal = useMemo(
    () =>
      (snapshot?.animals ?? []).find(
        (a) => a.id === urlAnimalId && a.sale_mode === "hisseli"
      ) ?? null,
    [snapshot?.animals, urlAnimalId]
  );
  const targetAnimalId = targetAnimal?.id ?? null;

  const pendingShareCountByTier = useMemo(() => {
    const map = new Map<number, number>();
    for (const s of activeShareSales) {
      if (s.animal_id || s.share_unit_price == null) continue;
      map.set(
        s.share_unit_price,
        (map.get(s.share_unit_price) ?? 0) + s.share_count
      );
    }
    return map;
  }, [activeShareSales]);

  // URL'den satış veya hayvan geldiyse ilgili hisse tipiyle açılır;
  // yoksa bekleyen hissesi olan ilk tipe, o da yoksa ilk tipe düşer
  const defaultTier =
    (urlSale?.sale_type === "hisse" ? urlSale.share_unit_price : null) ??
    targetAnimal?.share_tier_price ??
    tiers.find((t) => (pendingShareCountByTier.get(t.price) ?? 0) > 0)?.price ??
    tiers[0]?.price ??
    null;
  const tier = tierChoice ?? defaultTier;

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

  // Aynı müşterinin bu tipteki bekleyen kayıtlarını tek grupta topla
  const pendingGroups = useMemo<PendingGroup[]>(() => {
    const map = new Map<string, PendingGroup>();
    for (const sale of pending) {
      let group = map.get(sale.customer_id);
      if (!group) {
        group = {
          customer: sale.customer,
          sales: [],
          shareCount: 0,
          paidAmount: 0,
          remainingAmount: 0,
          oldestAt: new Date(sale.created_at).getTime(),
        };
        map.set(sale.customer_id, group);
      }
      group.sales.push(sale);
      group.shareCount += Number(sale.share_count);
      group.paidAmount += Number(sale.paid_amount);
      group.remainingAmount += Number(sale.remaining_amount);
      group.oldestAt = Math.min(
        group.oldestAt,
        new Date(sale.created_at).getTime()
      );
    }
    return [...map.values()].sort((a, b) => a.oldestAt - b.oldestAt);
  }, [pending]);

  // URL'den gelen satış kaydı, müşterisinin tüm bekleyen grubunu seçer
  const urlSelectedCustomerId =
    urlSale &&
    urlSale.sale_type === "hisse" &&
    !urlSale.animal_id &&
    urlSale.share_unit_price === tier &&
    urlSale.id !== dismissedUrlSaleId
      ? urlSale.customer_id
      : null;
  const effectiveSelectedCustomerId =
    selectedCustomerId ?? urlSelectedCustomerId;
  const selectedGroup =
    pendingGroups.find(
      (group) => group.customer.id === effectiveSelectedCustomerId
    ) ?? null;
  const pendingCustomerCount = pendingGroups.length;
  const pendingTotalShares = pending.reduce(
    (total, sale) => total + sale.share_count,
    0
  );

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

  // Bu hisse tipine uygun hisseli kurbanlıklar: URL'den seçilen, tipi eşleşen, sonra boş olanlar
  const animals = useMemo(
    () =>
      (snapshot?.animals ?? [])
        .filter(
          (a) =>
            a.sale_mode === "hisseli" &&
            (a.share_tier_price === tier || a.share_tier_price == null)
        )
        .sort((a, b) => {
          const aTarget = a.id === targetAnimalId ? 0 : 1;
          const bTarget = b.id === targetAnimalId ? 0 : 1;
          if (aTarget !== bTarget) return aTarget - bTarget;
          const aMatch = a.share_tier_price === tier ? 0 : 1;
          const bMatch = b.share_tier_price === tier ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
          return b.available_shares - a.available_shares;
        }),
    [snapshot?.animals, tier, targetAnimalId]
  );

  const highlightedAnimal =
    animals.find((a) => a.id === targetAnimalId) ?? null;

  const tierInfo = tiers.find((t) => t.price === tier) ?? null;

  // Mobilde müşteri seçilince kurbanlık listesine kaydır
  useEffect(() => {
    if (!selectedGroup) {
      previousAutoScrolledSaleId.current = null;
      return;
    }
    if (previousAutoScrolledSaleId.current === selectedGroup.customer.id) {
      return;
    }
    previousAutoScrolledSaleId.current = selectedGroup.customer.id;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      animalsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [selectedGroup]);

  // İşlem sonucu mesajı görünür alana gelsin
  useEffect(() => {
    if (!message) return;
    const el = messageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const visible = rect.top >= 0 && rect.bottom <= window.innerHeight;
    if (!visible) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [message]);

  async function assignGroup(saleIds: string[], animalId: string | null) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/sales/assign-group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sale_ids: saleIds, animal_id: animalId }),
      });
      const data = (await res.json()) as {
        sales?: SaleWithDetails[];
        error?: string;
      };
      if (!res.ok || !data.sales?.length) {
        throw new Error(data.error || "Hisse ataması yapılamadı.");
      }
      const first = data.sales[0];
      const shareTotal = data.sales.reduce(
        (total, sale) => total + Number(sale.share_count),
        0
      );
      const recordSuffix =
        data.sales.length > 1 ? `${data.sales.length} kayıt · ` : "";
      await refresh();
      setSelectedCustomerId(null);
      setDismissedUrlSaleId(urlSaleId);
      setMessage({
        tone: "ok",
        text: animalId
          ? `${first.customer.full_name} (${recordSuffix}${shareTotal} hisse) Küpe ${
              first.animal?.ear_tag_no ?? ""
            } kurbanlığına atandı.`
          : `${first.customer.full_name} (${recordSuffix}${shareTotal} hisse) ataması kaldırıldı; tekrar atama bekleyenler listesinde.`,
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

  function handleUnassign(sales: SaleWithDetails[]) {
    const first = sales[0];
    if (!first) return;
    const shareTotal = sales.reduce(
      (total, sale) => total + Number(sale.share_count),
      0
    );
    const recordSuffix = sales.length > 1 ? `${sales.length} kayıt · ` : "";
    const ok = window.confirm(
      `${first.customer.full_name} (${recordSuffix}${shareTotal} hisse) Küpe ${
        first.animal?.ear_tag_no ?? ""
      } kurbanlığından çıkarılsın mı?\n\nMüşteri tekrar "Atama Bekleyenler" listesine döner.`
    );
    if (ok) void assignGroup(sales.map((sale) => sale.id), null);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
          Hisse Atama
        </h1>
        <p className="mt-1 text-sm text-[#4E5D55]">
          Aynı müşterinin bu tipteki bekleyen hisse kayıtlarını tek kartta
          toplayıp birlikte uygun hisseli kurbanlığa atayın. Bir müşterinin
          bütün hisseleri tek hayvana yerleşir.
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
                  setSelectedCustomerId(null);
                  setDismissedUrlSaleId(urlSaleId);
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
                  ({pendingShareCountByTier.get(t.price) ?? 0} hisse)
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
          ref={messageRef}
          role="status"
          aria-live="polite"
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
                ({pendingCustomerCount} müşteri · {pendingTotalShares} hisse)
              </span>
            </h2>

            {highlightedAnimal && !selectedGroup ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                Küpe {highlightedAnimal.ear_tag_no} kurbanlığı seçildi.
                Yerleştirmek için soldan bir müşteri seçin.
              </p>
            ) : null}

            {pendingGroups.length === 0 ? (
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
                {pendingGroups.map((group) => {
                  const active =
                    group.customer.id === effectiveSelectedCustomerId;
                  return (
                    <button
                      key={group.customer.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setDismissedUrlSaleId(urlSaleId);
                        setSelectedCustomerId(
                          active ? null : group.customer.id
                        );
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
                            {group.customer.full_name}
                          </div>
                          <div className="text-xs text-[#4E5D55] tabular-nums">
                            {group.sales.length > 1
                              ? `${group.sales.length} kayıt · `
                              : `${group.sales[0].sale_code} · `}
                            {formatPhoneTR(group.customer.phone)}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[#14532D] px-2.5 py-1 text-center text-sm font-extrabold text-white tabular-nums">
                          {group.shareCount} Hisse
                          {tier != null ? (
                            <span className="block text-[10px] font-semibold text-[#BBF7D0]">
                              {formatCurrency(tier)} / hisse
                            </span>
                          ) : null}
                        </span>
                      </div>
                      {group.sales.length > 1 ? (
                        <div className="mt-2 rounded-lg bg-[#F6F8F7] px-2.5 py-1.5 text-[11px] font-medium text-[#14532D]">
                          {group.sales.length} ayrı satış kaydı tek seferde
                          atanacak
                        </div>
                      ) : null}
                      <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#4E5D55]">
                          Ödenen: {formatCurrency(group.paidAmount)}
                        </span>
                        <span
                          className={
                            group.remainingAmount > 0
                              ? "font-semibold text-[#B91C1C]"
                              : "font-semibold text-[#15803D]"
                          }
                        >
                          Kalan: {formatCurrency(group.remainingAmount)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Sağ: hisseli kurbanlıklar */}
          <section
            ref={animalsSectionRef}
            className="scroll-mt-32 space-y-3 lg:col-span-3"
          >
            <h2 className="text-sm font-bold text-[#111915]">
              2. Hisseli Kurbanlıklar
              {selectedGroup ? (
                <span className="ml-1.5 font-medium text-[#14532D]">
                  · {selectedGroup.customer.full_name} için yer seçin (
                  {selectedGroup.sales.length > 1
                    ? `${selectedGroup.sales.length} kayıt · `
                    : ""}
                  {selectedGroup.shareCount} hisse)
                </span>
              ) : highlightedAnimal ? (
                <span className="ml-1.5 font-medium text-amber-800">
                  · Küpe {highlightedAnimal.ear_tag_no} seçildi, soldan müşteri
                  seçin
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
                    selectedShareCount={selectedGroup?.shareCount ?? null}
                    highlighted={animal.id === highlightedAnimal?.id}
                    busy={busy}
                    onAssign={(animalId) =>
                      selectedGroup
                        ? assignGroup(
                            selectedGroup.sales.map((sale) => sale.id),
                            animalId
                          )
                        : null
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
  selectedShareCount,
  highlighted,
  busy,
  onAssign,
  onUnassign,
}: {
  animal: AnimalWithOccupancy;
  tier: number | null;
  shareholders: SaleWithDetails[];
  selectedShareCount: number | null;
  highlighted: boolean;
  busy: boolean;
  onAssign: (animalId: string) => void;
  onUnassign: (sales: SaleWithDetails[]) => void;
}) {
  const perShareMeat =
    animal.estimated_meat_kg && animal.total_shares > 0
      ? Math.round((animal.estimated_meat_kg / animal.total_shares) * 10) / 10
      : null;
  const fits =
    selectedShareCount !== null &&
    selectedShareCount <= animal.available_shares;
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
      fits && selectedShareCount !== null && i - used < selectedShareCount;
    cells.push({ filled: false, highlight: willFill });
  }

  // Aynı müşterinin bu hayvandaki kayıtlarını tek satırda göster
  const holderMap = new Map<
    string,
    {
      customer: SaleWithDetails["customer"];
      sales: SaleWithDetails[];
      shareCount: number;
    }
  >();
  for (const sale of shareholders) {
    let holder = holderMap.get(sale.customer_id);
    if (!holder) {
      holder = {
        customer: sale.customer,
        sales: [],
        shareCount: 0,
      };
      holderMap.set(sale.customer_id, holder);
    }
    holder.sales.push(sale);
    holder.shareCount += Number(sale.share_count);
  }
  const holderGroups = [...holderMap.values()];

  return (
    <article
      className={`scroll-mt-32 rounded-2xl border bg-white p-4 ${
        fits ? "border-[#14532D]" : "border-[#DCE3DF]"
      } ${highlighted ? "ring-2 ring-amber-400 ring-offset-2" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-lg font-extrabold text-[#111915] tabular-nums">
              Küpe {animal.ear_tag_no}
            </div>
            {highlighted ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                Seçilen kurbanlık
              </span>
            ) : null}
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
          ) : (
            <div className="mt-1 inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#ECFDF3] px-2 py-0.5 text-xs font-semibold text-[#14532D] tabular-nums">
              Hisse tipi: {formatCurrency(animal.share_tier_price)} / hisse
            </div>
          )}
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

      {holderGroups.length > 0 ? (
        <ul className="mt-3 divide-y divide-[#EDF2EF] rounded-xl border border-[#EDF2EF]">
          {holderGroups.map((holder) => {
            const canUnassign = holder.sales.every(
              (sale) => sale.sale_type === "hisse"
            );
            const holderTierPrice =
              holder.sales[0]?.share_unit_price ??
              animal.share_tier_price ??
              tier;
            return (
              <li
                key={holder.customer.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[#111915]">
                    {holder.customer.full_name}
                  </span>
                  <span className="ml-1.5 text-xs text-[#4E5D55] tabular-nums">
                    {holder.shareCount} hisse
                    {holderTierPrice != null
                      ? ` · ${formatCurrency(holderTierPrice)} / hisse`
                      : ""}
                    {holder.sales.length > 1
                      ? ` · ${holder.sales.length} kayıt`
                      : ` · ${holder.sales[0].sale_code}`}
                  </span>
                </div>
                {canUnassign ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUnassign(holder.sales)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#4E5D55] hover:bg-[#EDF2EF] hover:text-[#111915] disabled:opacity-50"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Çıkar
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {selectedShareCount !== null ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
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
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:py-2"
          >
            <CheckCircle2 className="h-4 w-4" />
            {busy ? "Atanıyor..." : `Buraya Ata (${selectedShareCount} hisse)`}
          </button>
        </div>
      ) : null}
    </article>
  );
}

export default function HisseAtamaPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
          Hisse atama ekranı yükleniyor...
        </div>
      }
    >
      <HisseAtamaContent />
    </Suspense>
  );
}
