"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Clock, PieChart, Undo2 } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { useFeedback } from "@/components/feedback";
import {
  EASE_OUT_EXPO,
  MorphingButton,
  SPRING_SNAPPY,
  SpotlightCard,
} from "@/components/motion-primitives";
import { ListSkeleton, StepTitle } from "@/components/ui";
import { formatCurrency, formatPhoneTR } from "@/lib/format";
import { calculateEstimatedSlaughterTime } from "@/lib/slaughter-schedule";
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
  oldestAt: number;
}

function HisseAtamaContent() {
  const searchParams = useSearchParams();
  const urlSaleId = searchParams.get("saleId");
  const urlAnimalId = searchParams.get("animalId");

  const { snapshot, loading, refresh } = usePanel();
  const { confirm } = useFeedback();
  const [tierChoice, setTierChoice] = useState<number | null | undefined>(undefined);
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

  // Eski satışlarda hisse tipi bulunmayabilir. Atama kaldırılınca bu kayıtlar da erişilebilir kalır.
  const tiers = useMemo(() => {
    const options: { price: number | null }[] =
      [...(snapshot?.settings.share_tiers ?? [])];
    for (const sale of activeShareSales) {
      const price = sale.share_unit_price;
      if ((!sale.animal_id || price != null) && !options.some((t) => t.price === price)) {
        options.push({ price });
      }
    }
    return options;
  }, [snapshot?.settings.share_tiers, activeShareSales]);

  const pendingShareCountByTier = useMemo(() => {
    const map = new Map<number | null, number>();
    for (const s of activeShareSales) {
      if (s.animal_id) continue;
      map.set(
        s.share_unit_price,
        (map.get(s.share_unit_price) ?? 0) + s.share_count
      );
    }
    return map;
  }, [activeShareSales]);

  // URL'den satış veya hayvan geldiyse ilgili hisse tipiyle açılır;
  // yoksa bekleyen hissesi olan ilk tipe, o da yoksa ilk tipe düşer
  const preferred = tiers.find((t) => (pendingShareCountByTier.get(t.price) ?? 0) > 0);
  const defaultTier = urlSale?.sale_type === "hisse"
    ? urlSale.share_unit_price
    : targetAnimal?.share_tier_price ?? (preferred ? preferred.price : tiers[0]?.price ?? null);
  const tier = tiers.some((t) => t.price === tierChoice) ? tierChoice ?? null : defaultTier;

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
          oldestAt: new Date(sale.created_at).getTime(),
        };
        map.set(sale.customer_id, group);
      }
      group.sales.push(sale);
      group.shareCount += Number(sale.share_count);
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
    for (const s of activeShareSales) {
      if (s.sale_status === "iptal" || !s.animal_id) continue;
      const arr = map.get(s.animal_id) ?? [];
      arr.push(s);
      map.set(s.animal_id, arr);
    }
    return map;
  }, [activeShareSales]);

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

  async function handleUnassign(sales: SaleWithDetails[]) {
    const first = sales[0];
    if (!first) return;
    const shareTotal = sales.reduce(
      (total, sale) => total + Number(sale.share_count),
      0
    );
    const recordSuffix = sales.length > 1 ? `${sales.length} kayıt · ` : "";
    const ok = await confirm({
      title: `${first.customer.full_name} kurbanlıktan çıkarılsın mı?`,
      text: `${recordSuffix}${shareTotal} hisse · Küpe ${first.animal?.ear_tag_no ?? ""}\n\nMüşteri tekrar "Atama Bekleyenler" listesine döner.`,
      confirmLabel: "Evet, çıkar",
      tone: "danger",
    });
    if (ok) void assignGroup(sales.map((sale) => sale.id), null);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          Hisse Atama
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Aynı müşterinin bu tipteki bekleyen hisse kayıtlarını tek kartta
          toplayıp birlikte uygun hisseli kurbanlığa atayın. Bir müşterinin
          bütün hisseleri tek hayvana yerleşir.
        </p>
      </div>

      {/* Hisse tipi sekmeleri */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          className="inline-flex flex-wrap rounded-xl border border-line bg-white p-1"
          role="tablist"
        >
          {tiers.map((t) => {
            const active = t.price === tier;
            return (
              <button
                key={t.price ?? "legacy"}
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
                    ? "bg-brand text-white"
                    : "text-ink-muted hover:bg-line-soft hover:text-ink"
                }`}
              >
                {t.price == null ? "Tipi belirtilmemiş" : formatCurrency(t.price) + " Hisse"}
                <span
                  className={`ml-1.5 text-xs font-medium ${
                    active ? "text-white/75" : "text-ink-muted"
                  }`}
                >
                  ({pendingShareCountByTier.get(t.price) ?? 0} bekleyen hisse)
                </span>
              </button>
            );
          })}
        </div>

      </div>

      {message ? (
        <div
          ref={messageRef}
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-3 text-sm font-medium ${
            message.tone === "ok"
              ? "border-sage-strong bg-sage text-brand"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {message.text}
        </div>
      ) : null}

      {loading && !snapshot ? (
        <ListSkeleton label="Yükleniyor" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          {/* Sol: atama bekleyen hisse müşterileri */}
          <section className="space-y-3 lg:col-span-2">
            <h2 className="flex flex-wrap items-center gap-x-1.5">
              <StepTitle n={1}>Müşteri seçin</StepTitle>
              <span className="text-sm font-medium text-ink-muted">
                ({pendingCustomerCount} müşteri · {pendingTotalShares} hisse bekliyor)
              </span>
            </h2>

            {highlightedAnimal && !selectedGroup ? (
              <p className="rounded-xl border border-pending/30 bg-pending-soft px-3 py-2 text-xs font-medium text-pending-ink">
                Küpe {highlightedAnimal.ear_tag_no} kurbanlığı seçildi.
                Yerleştirmek için bir müşteri seçin.
              </p>
            ) : null}

            {pendingGroups.length === 0 ? (
              <div className="ui-card p-6 text-center text-sm text-ink-muted">
                Bu hisse tipinde atama bekleyen müşteri yok.
                <div className="mt-3">
                  <Link
                    href="/panel/satislar?yeni=1&tur=hisse"
                    className="ui-press inline-flex items-center gap-1.5 rounded-xl border border-brand bg-white px-3.5 py-2 text-sm font-semibold text-brand hover:bg-sage"
                  >
                    <PieChart className="h-4 w-4" />
                    Hisse Satışı Yap
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <AnimatePresence mode="popLayout" initial={false}>
                  {pendingGroups.map((group) => {
                    const active =
                      group.customer.id === effectiveSelectedCustomerId;
                    return (
                      <motion.button
                        key={group.customer.id}
                        layout
                        initial={{ opacity: 0, y: 10, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, x: 28, scale: 0.94 }}
                        transition={SPRING_SNAPPY}
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.985 }}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setDismissedUrlSaleId(urlSaleId);
                          setSelectedCustomerId(
                            active ? null : group.customer.id
                          );
                          setMessage(null);
                        }}
                        className={`w-full rounded-2xl border p-3.5 text-left transition-colors duration-150 ${
                          active
                            ? "border-share bg-share-soft ring-1 ring-share/20 shadow-sm"
                            : "border-line bg-white hover:bg-page"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate font-bold text-ink">
                              {group.customer.full_name}
                            </div>
                            <div className="text-xs text-ink-muted tabular-nums">
                              {group.sales.length > 1
                                ? `${group.sales.length} kayıt · `
                                : `${group.sales[0].sale_code} · `}
                              {formatPhoneTR(group.customer.phone)}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg bg-share px-2.5 py-1 text-center text-sm font-extrabold text-white tabular-nums">
                            {group.shareCount} Hisse
                          </span>
                        </div>
                        {group.sales.length > 1 ? (
                          <div className="mt-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-[11px] font-medium text-share-ink">
                            {group.sales.length} ayrı satış kaydı tek seferde
                            atanacak
                          </div>
                        ) : null}
                      </motion.button>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>

          {/* Sağ: hisseli kurbanlıklar */}
          <section
            ref={animalsSectionRef}
            className="scroll-mt-32 space-y-3 lg:col-span-3"
          >
            <h2 className="flex flex-wrap items-center gap-x-1.5 text-sm">
              <StepTitle n={2}>Hayvan seçin</StepTitle>
              {selectedGroup ? (
                <span className="font-medium text-brand">
                  · {selectedGroup.customer.full_name} için yer seçin (
                  {selectedGroup.sales.length > 1
                    ? `${selectedGroup.sales.length} kayıt · `
                    : ""}
                  {selectedGroup.shareCount} hisse)
                </span>
              ) : highlightedAnimal ? (
                <span className="font-medium text-pending-ink">
                  · Küpe {highlightedAnimal.ear_tag_no} seçildi, müşteri
                  seçin
                </span>
              ) : (
                <span className="font-medium text-ink-muted">
                  · önce bir müşteri seçin
                </span>
              )}
            </h2>

            {animals.length === 0 ? (
              <div className="ui-card p-6 text-center text-sm text-ink-muted">
                Bu hisse tipine uygun hisseli kurbanlık yok.
                <div className="mt-1">
                  Hayvanlar sayfasından satış şekli &quot;Hisseli&quot;
                  olan bir kurbanlık ekleyin.
                </div>
                <div className="mt-3">
                  <Link
                    href="/panel/kurbanliklar"
                    className="ui-press inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-line-soft"
                  >
                    Hayvanlara Git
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
                    slaughterTime={
                      animal.slaughter_order_no != null
                        ? calculateEstimatedSlaughterTime({
                            orderNo: animal.slaughter_order_no,
                            deliveryType: animal.delivery_type,
                            settings: snapshot?.settings,
                          })
                        : ""
                    }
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
  slaughterTime,
}: {
  animal: AnimalWithOccupancy;
  tier: number | null;
  shareholders: SaleWithDetails[];
  selectedShareCount: number | null;
  highlighted: boolean;
  busy: boolean;
  onAssign: (animalId: string) => void;
  onUnassign: (sales: SaleWithDetails[]) => void;
  slaughterTime: string;
}) {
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
    <motion.div
      layout
      transition={SPRING_SNAPPY}
      className="scroll-mt-32"
    >
      <SpotlightCard
        tone={full ? "brand" : "share"}
        className={`rounded-2xl border bg-white p-4 transition-colors duration-200 ${
          fits ? "border-share ring-1 ring-share/20" : "border-line"
        } ${highlighted ? "ring-2 ring-pending ring-offset-2" : ""}`}
      >
        <article>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-lg font-extrabold text-ink tabular-nums">
              Küpe {animal.ear_tag_no}
            </div>
            {highlighted ? (
              <span className="rounded-full bg-pending-soft px-2 py-0.5 text-[11px] font-bold text-pending-ink">
                Seçilen kurbanlık
              </span>
            ) : null}
          </div>
          <div className="text-xs text-ink-muted tabular-nums">
            {animal.breed}
            {animal.live_weight_kg ? ` · Canlı ağırlık ${animal.live_weight_kg} kg` : ""}
          </div>
          {animal.share_tier_price == null ? (
            <div className="mt-1 text-xs font-medium text-amber-800">
              {tier ? "İlk atamada " + formatCurrency(tier) + " olarak işaretlenir." : "Hisse tipi belirtilmemiş."}
            </div>
          ) : (
            <div className="mt-1 inline-flex items-center rounded-full bg-share-soft px-2 py-0.5 text-xs font-semibold text-share-ink tabular-nums">
              Hisse tipi: {formatCurrency(animal.share_tier_price)} / hisse
            </div>
          )}
        </div>

        <div className="text-right">
          <div
            className={`text-sm font-bold tabular-nums ${
              full ? "text-ink-muted" : "text-brand"
            }`}
          >
            {full
              ? "Dolu"
              : `${animal.available_shares} / ${animal.total_shares} boş`}
          </div>
          <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-page px-2 py-1 text-xs font-semibold text-ink tabular-nums ring-1 ring-line">
            <Clock className="h-3.5 w-3.5 text-brand" />
            Bayram {animal.slaughter_day}. Gün
            {animal.slaughter_order_no != null ? (
              <>
                {" "}· Sıra #{animal.slaughter_order_no}
                {slaughterTime ? <span className="text-brand">· {slaughterTime}</span> : null}
              </>
            ) : (
              <span className="font-medium text-ink-muted">· sıra henüz yok</span>
            )}
          </div>
        </div>
      </div>

      {/* Hisse doluluk kutuları */}
      <div className="mt-3 flex gap-1.5" aria-hidden>
        {cells.map((c, i) => (
          <motion.span
            key={i}
            animate={{
              scale: c.highlight ? [1, 1.06, 1] : 1,
            }}
            transition={
              c.highlight
                ? { repeat: Infinity, duration: 1.4, ease: "easeInOut" }
                : { duration: 0.25, ease: EASE_OUT_EXPO }
            }
            className={`h-2.5 flex-1 rounded-full transition-colors duration-300 ${
              c.filled
                ? full ? "bg-brand" : "bg-share"
                : c.highlight
                  ? "bg-share/45"
                  : "bg-line-soft"
            }`}
          />
        ))}
      </div>

      {holderGroups.length > 0 ? (
        <ul className="mt-3 divide-y divide-line-soft rounded-xl border border-line-soft">
          <AnimatePresence initial={false}>
            {holderGroups.map((holder) => {
              const canUnassign = holder.sales.every(
                (sale) => sale.sale_type === "hisse"
              );
              return (
                <motion.li
                  key={holder.customer.id}
                  layout
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={SPRING_SNAPPY}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-ink">
                      {holder.customer.full_name}
                    </span>
                    <span className="ml-1.5 text-xs text-ink-muted tabular-nums">
                      {holder.shareCount} hisse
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
                      className="ui-press inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ink-muted hover:bg-line-soft hover:text-ink disabled:opacity-50"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Çıkar
                    </button>
                  ) : null}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      ) : null}

      {selectedShareCount !== null ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          {!fits ? (
            <span className="text-xs text-ink-muted">
              {full
                ? "Bu kurbanlık dolu"
                : `Yalnızca ${animal.available_shares} boş hisse var`}
            </span>
          ) : null}
          <MorphingButton
            type="button"
            disabled={!fits}
            status={busy ? "loading" : "idle"}
            onClick={() => onAssign(animal.id)}
            idleIcon={<CheckCircle2 className="h-4 w-4" />}
            idleLabel={`Buraya Ata (${selectedShareCount} hisse)`}
            loadingLabel="Atanıyor..."
            className="w-full rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-40 sm:w-auto sm:py-2"
          />
        </div>
      ) : null}
        </article>
      </SpotlightCard>
    </motion.div>
  );
}

export default function HisseAtamaPage() {
  return (
    <Suspense
      fallback={
        <ListSkeleton label="Hisse atama ekranı yükleniyor" />
      }
    >
      <HisseAtamaContent />
    </Suspense>
  );
}
