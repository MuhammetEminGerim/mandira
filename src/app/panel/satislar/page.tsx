"use client";

import { Suspense, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  Beef,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileText,
  MessageCircle,
  PieChart,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import {
  getCustomerKind,
  isCustomerEligibleForSaleType,
  type CustomerKind,
} from "@/lib/customer-segments";
import { PriceInput } from "@/components/price-input";
import { usePanel } from "@/components/panel-context";
import { useFeedback } from "@/components/feedback";
import { MorphingButton, PulseDot } from "@/components/motion-primitives";
import { Button, ListSkeleton, Skeleton, StepTitle, buttonClass } from "@/components/ui";
import { SignaturePad } from "@/components/signature-pad";
import {
  buildCustomerWhatsAppLink,
  extractDigits,
  formatCurrency,
  formatPhoneTR,
  formatPriceInput,
  parsePriceInput,
  SPECIES_LABELS,
  getSaleShareLabel,
} from "@/lib/format";
import {
  calculateEstimatedSlaughterTime,
  DELIVERY_TYPE_DESCRIPTIONS,
  DELIVERY_TYPE_LABELS,
  DELIVERY_TYPE_SHORT,
} from "@/lib/slaughter-schedule";
import type {
  DeliveryType,
  PaymentMethod,
  SaleWithDetails,
} from "@/types/mandira";

type SalesFilter = "bekleyen" | "aktif" | "borclu" | "odendi" | "iptal";

// Düzenleme penceresi: önce bölüm seçilir, sonra ilgili form açılır.
// Formdaki boş (undefined) alanlar kaydın mevcut değerini gösterir.
type SaleEditView = "secim" | "musteri" | "kesim";

interface CustomerEditFields {
  full_name?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

interface SlaughterEditFields {
  slaughter_day?: string;
  slaughter_order_no?: string;
  estimated_slaughter_time?: string;
  delivery_type?: DeliveryType;
  share_count?: string;
  agreed_price?: string;
  sale_notes?: string;
}

interface SaleEditState {
  saleId: string;
  view: SaleEditView;
  customer: CustomerEditFields;
  slaughter: SlaughterEditFields;
}

const SLAUGHTER_DAYS = [1, 2, 3, 4];

const DELIVERY_OPTIONS: DeliveryType[] = [
  "kesim_ve_sokum",
  "sadece_kesim",
  "canli_teslim",
];

function SaleCustomer({ sale }: { sale: SaleWithDetails }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="break-words text-[15px] font-bold text-ink">{sale.customer.full_name}</div>
      <a href={"tel:" + sale.customer.phone} className="ui-press block whitespace-nowrap text-sm font-semibold tabular-nums text-brand hover:underline">
        {formatPhoneTR(sale.customer.phone)}
      </a>
      {sale.created_by_name && (
        <div className="text-xs text-[#66736B]">Kaydeden {sale.created_by_name}</div>
      )}
    </div>
  );
}

function SaleAnimal({ sale }: { sale: SaleWithDetails }) {
  const shared = sale.sale_type === "hisse";
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={shared
          ? "inline-flex items-center gap-1 rounded-md bg-share-soft px-2 py-1 text-xs font-bold text-share-ink"
          : "rounded-md bg-earth-soft px-2 py-1 text-xs font-bold text-earth-ink"}>
          {shared && <PieChart className="size-3.5" />}
          {shared ? sale.share_count + " Hisse" : "Tam Kurban"}
        </span>
        {shared && sale.share_unit_price != null && (
          <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-share-ink">{formatCurrency(sale.share_unit_price)} / hisse</span>
        )}
      </div>
      {sale.animal && (
        <>
          <div className="text-sm font-semibold">{sale.animal.ear_tag_no}</div>
          <div className="text-xs text-ink-muted">{DELIVERY_TYPE_SHORT[sale.delivery_type]}</div>
        </>
      )}
    </div>
  );
}

function SaleSchedule({ sale }: { sale: SaleWithDetails }) {
  if (sale.sale_status === "iptal") return <span className="text-sm text-red-700">İptal edildi</span>;
  if (!sale.animal) return (
    <span className="inline-flex items-center gap-2 rounded-lg bg-amber-100 px-2.5 py-1.5 text-sm font-bold text-amber-950">
      <PulseDot tone="pending" className="!size-2" />Atama bekliyor
    </span>
  );
  if (sale.delivery_type === "canli_teslim") return <span>Kesimsiz</span>;
  return (
    <div>
      <div className="text-sm font-semibold text-brand">
        {sale.animal.slaughter_day}. Gün · Sıra #{sale.animal.slaughter_order_no ?? "–"}
      </div>
      <div className="mt-0.5 text-xs text-ink-muted">{sale.computed_slaughter_time}</div>
    </div>
  );
}

function SatislarContent() {
  const searchParams = useSearchParams();
  const { snapshot, loading, refresh } = usePanel();
  const { confirm, toast } = useFeedback();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const initialAnimalId = searchParams.get("animalId") || "";

  const [filter, setFilter] = useState<SalesFilter>("aktif");
  const [tierFilter, setTierFilter] = useState("");
  const [search, setSearch] = useState(() => searchParams.get("kupe") ?? "");

  // Yeni Satış Yap modal state
  const [createOpen, setCreateOpen] = useState(
    () => searchParams.get("yeni") === "1"
  );
  const [selectedAnimalId, setSelectedAnimalId] = useState(initialAnimalId);
  const [slaughterDay, setSlaughterDay] = useState("");
  const [slaughterOrderNo, setSlaughterOrderNo] = useState("");
  // Satış türü: tam kurban (hayvan seçilir) veya hisse (hayvan sonra atanır)
  const [saleType, setSaleType] = useState<"tam" | "hisse">(() =>
    searchParams.get("tur") === "hisse" ? "hisse" : "tam"
  );
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  // Adres yalnızca canlı teslimde (hayvan müşteriye götürülecekse) sorulur
  const [deliveryAddress, setDeliveryAddress] = useState("");

  const [deliveryType, setDeliveryType] =
    useState<DeliveryType>("kesim_ve_sokum");
  // Hisse satışı: hisse tipi (tek hisse bedeli) ve adedi
  const [shareTierPrice, setShareTierPrice] = useState<number | null>(null);
  const [hisseCount, setHisseCount] = useState("1");
  const [agreedPrice, setAgreedPrice] = useState(() => {
    if (!initialAnimalId) return "";
    const animal = snapshot?.animals.find((a) => a.id === initialAnimalId);
    return animal && animal.share_price > 0
      ? formatPriceInput(animal.share_price)
      : "";
  });
  const [depositAmount, setDepositAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("nakit");

  const [saleNotes, setSaleNotes] = useState("");
  const [customerSignature, setCustomerSignature] = useState<string | null>(
    null
  );
  const [savingSale, setSavingSale] = useState(false);
  const [savedSaleOk, setSavedSaleOk] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [createdSale, setCreatedSale] = useState<SaleWithDetails | null>(null);
  const [createdAppended, setCreatedAppended] = useState(false);
  const [consolidating, setConsolidating] = useState(false);
  const [consolidateNotice, setConsolidateNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  // Satış Düzenle modal state
  const [edit, setEdit] = useState<SaleEditState | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const editSale = useMemo(
    () =>
      edit
        ? (snapshot?.sales ?? []).find((s) => s.id === edit.saleId) ?? null
        : null,
    [edit, snapshot?.sales]
  );
  const editAnimal = useMemo(
    () =>
      editSale
        ? (snapshot?.animals ?? []).find((a) => a.id === editSale.animal_id) ??
          null
        : null,
    [editSale, snapshot?.animals]
  );
  const editMaxShares = editSale
    ? !editSale.animal_id
      ? 7 // atanmamış hisse satışı: hayvan seçilince kontrol edilir
      : (editAnimal?.available_shares ?? 0) +
      (editSale.sale_status === "iptal" ? 0 : editSale.share_count)
    : 1;

  // Kesim formunda o an görünen değerler (değiştirilmediyse kayıttaki değer)
  const slaughterView = useMemo(() => {
    if (!edit || !editSale) return null;
    const f = edit.slaughter;
    const animal = editSale.animal;
    const deliveryType = f.delivery_type ?? editSale.delivery_type;
    const day = f.slaughter_day ?? String(animal?.slaughter_day ?? 1);
    const orderNo =
      f.slaughter_order_no ??
      (animal?.slaughter_order_no != null ? String(animal.slaughter_order_no) : "");
    const customTime =
      f.estimated_slaughter_time ?? animal?.estimated_slaughter_time ?? "";
    const agreed = f.agreed_price ?? formatPriceInput(editSale.agreed_price);
    const conflict =
      animal && deliveryType !== "canli_teslim" && orderNo
        ? (snapshot?.animals ?? []).find(
            (a) =>
              a.id !== animal.id &&
              a.delivery_type !== "canli_teslim" &&
              a.slaughter_day === Number(day) &&
              a.slaughter_order_no === Number(orderNo)
          ) ?? null
        : null;
    const previewTime = calculateEstimatedSlaughterTime({
      orderNo: orderNo ? Number(orderNo) : null,
      deliveryType,
      settings: snapshot?.settings,
      customOverride: customTime,
    });
    return {
      deliveryType,
      day,
      orderNo,
      customTime,
      agreed,
      shareCount: f.share_count ?? String(editSale.share_count),
      saleNotes: f.sale_notes ?? editSale.notes ?? "",
      remaining: Math.max(
        0,
        parsePriceInput(agreed) - editSale.paid_amount
      ),
      conflict,
      previewTime,
    };
  }, [edit, editSale, snapshot?.animals, snapshot?.settings]);

  // Tam kurban satışında yalnızca satılmamış tekil (tam satış) hayvanlar listelenir
  const openAnimals = useMemo(
    () =>
      (snapshot?.animals ?? []).filter(
        (a) => a.sale_mode === "tekil" && a.available_shares > 0
      ),
    [snapshot?.animals]
  );

  const selectedAnimal = useMemo(
    () => openAnimals.find((a) => a.id === selectedAnimalId) ?? null,
    [openAnimals, selectedAnimalId]
  );

  const effectiveDeliveryType: DeliveryType = deliveryType;
  const effectiveSlaughterDay = Math.min(
    4,
    Math.max(
      1,
      Number(slaughterDay) || selectedAnimal?.slaughter_day || 1
    )
  );
  const nextSlaughterOrderNo = useMemo(() => {
    const soldAnimalIds = new Set(
      (snapshot?.sales ?? [])
        .filter((sale) => sale.sale_status !== "iptal" && sale.animal_id)
        .map((sale) => sale.animal_id as string)
    );
    const maxOrder = (snapshot?.animals ?? [])
      .filter(
        (animal) =>
          animal.id !== selectedAnimal?.id &&
          soldAnimalIds.has(animal.id) &&
          animal.delivery_type !== "canli_teslim" &&
          animal.slaughter_day === effectiveSlaughterDay &&
          animal.slaughter_order_no != null
      )
      .reduce(
        (max, animal) => Math.max(max, animal.slaughter_order_no ?? 0),
        0
      );
    return maxOrder + 1;
  }, [snapshot?.animals, snapshot?.sales, selectedAnimal, effectiveSlaughterDay]);
  // Seçili bayram gününde dolu olan sıralar (sıra no → küpe no); önizleme için
  const takenSlaughterOrders = useMemo(() => {
    const soldAnimalIds = new Set(
      (snapshot?.sales ?? [])
        .filter((sale) => sale.sale_status !== "iptal" && sale.animal_id)
        .map((sale) => sale.animal_id as string)
    );
    const map = new Map<number, string>();
    for (const animal of snapshot?.animals ?? []) {
      if (
        animal.id !== selectedAnimal?.id &&
        soldAnimalIds.has(animal.id) &&
        animal.delivery_type !== "canli_teslim" &&
        animal.slaughter_day === effectiveSlaughterDay &&
        animal.slaughter_order_no != null
      ) {
        map.set(animal.slaughter_order_no, animal.ear_tag_no);
      }
    }
    return map;
  }, [snapshot?.animals, snapshot?.sales, selectedAnimal, effectiveSlaughterDay]);
  const effectiveSlaughterOrderNo =
    Number(slaughterOrderNo) > 0
      ? Math.round(Number(slaughterOrderNo))
      : nextSlaughterOrderNo;

  const estimatedTimePreview = useMemo(() => {
    return calculateEstimatedSlaughterTime({
      orderNo: effectiveSlaughterOrderNo,
      deliveryType: effectiveDeliveryType,
      settings: snapshot?.settings,
    });
  }, [effectiveSlaughterOrderNo, effectiveDeliveryType, snapshot?.settings]);

  const shareTiers = useMemo(
    () => snapshot?.settings.share_tiers ?? [],
    [snapshot?.settings.share_tiers]
  );
  const hisseCountNumber = Math.min(
    7,
    Math.max(1, Math.round(Number(hisseCount) || 1))
  );
  // Hisse satışında varsayılan tutar: hisse bedeli × hisse adedi
  const hisseDefaultTotal = (shareTierPrice ?? 0) * hisseCountNumber;

  const effectiveAgreedPrice = useMemo(() => {
    if (agreedPrice !== "") return parsePriceInput(agreedPrice);
    return 0;
  }, [agreedPrice]);

  const customerKindById = useMemo(() => {
    const map = new Map<string, CustomerKind>();
    for (const customer of snapshot?.customers ?? []) {
      map.set(
        customer.id,
        getCustomerKind(
          (snapshot?.sales ?? []).filter((s) => s.customer_id === customer.id)
        )
      );
    }
    return map;
  }, [snapshot?.customers, snapshot?.sales]);

  const eligibleExistingCustomers = useMemo(
    () =>
      (snapshot?.customers ?? []).filter((customer) =>
        isCustomerEligibleForSaleType(
          customerKindById.get(customer.id) ?? "yok",
          saleType
        )
      ),
    [customerKindById, saleType, snapshot?.customers]
  );

  // Müşteri her zaman satış anında ad + telefonla girilir. Telefon, aynı türde
  // (hisse / tam) kayıtlı bir müşteriyle eşleşirse satış o müşteriye yazılır;
  // böylece aynı kişi çift kayıt olmaz ve ek hisseler mevcut kayda eklenir.
  const matchedCustomer = useMemo(() => {
    const digits = extractDigits(newCustomerPhone).replace(/^0/, "");
    if (digits.length < 10) return undefined;
    return eligibleExistingCustomers.find(
      (c) => extractDigits(c.phone).replace(/^0/, "") === digits
    );
  }, [eligibleExistingCustomers, newCustomerPhone]);
  const customerMode: "existing" | "new" = matchedCustomer ? "existing" : "new";
  const effectiveSelectedCustomerId = matchedCustomer?.id ?? "";
  // Kayıtlı müşteriye aynı tipte hisse eklenirken nereye gideceğini önceden göster
  // (sunucudaki createSale ile aynı kural).
  const shareTarget = (() => {
    if (saleType !== "hisse" || customerMode !== "existing" || !shareTierPrice || !effectiveSelectedCustomerId) return null;
    const same = (snapshot?.sales ?? []).filter((s) => s.sale_type === "hisse" && s.sale_status !== "iptal" &&
      s.customer_id === effectiveSelectedCustomerId && s.share_unit_price === shareTierPrice);
    if (!same.length) return null;
    const pending = same.find((s) => !s.animal_id);
    if (pending) return { tone: "info" as const, text: `${pending.sale_code} kaydına eklenecek (şu an ${pending.share_count} hisse, atama bekliyor).` };
    const roomy = same.find((s) => (snapshot?.animals.find((a) => a.id === s.animal_id)?.available_shares ?? 0) >= hisseCountNumber);
    if (roomy) return { tone: "info" as const, text: `${roomy.sale_code} kaydına eklenecek ve aynı hayvana (Küpe ${roomy.animal?.ear_tag_no}) girecek.` };
    const tag = same[0].animal?.ear_tag_no;
    return { tone: "warn" as const, text: `Bu müşterinin hayvanında (Küpe ${tag}) ${hisseCountNumber} hisselik yer yok. Yeni hisseler ayrı kayıt olarak açılacak ve Hisse Atama'da bekleyecek.` };
  })();

  const filteredSales = useMemo(() => {
    const list = snapshot?.sales ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      if (tierFilter && (s.sale_type !== "hisse" || String(s.share_unit_price) !== tierFilter)) return false;
      if (filter === "bekleyen" && (s.sale_type !== "hisse" || s.animal_id || s.sale_status === "iptal")) return false;
      if (filter === "aktif" && s.sale_status === "iptal") return false;
      if (
        filter === "borclu" &&
        (s.sale_status === "iptal" || s.remaining_amount <= 0)
      ) {
        return false;
      }
      if (
        filter === "odendi" &&
        (s.sale_status === "iptal" || s.remaining_amount > 0)
      ) {
        return false;
      }
      if (filter === "iptal" && s.sale_status !== "iptal") return false;
      if (q) {
        return (
          s.sale_code.toLowerCase().includes(q) ||
          s.customer.full_name.toLowerCase().includes(q) ||
          s.customer.phone.includes(q) ||

          (s.animal?.ear_tag_no ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot?.sales, filter, search, tierFilter]);

  const tierTotals = filteredSales.reduce((sum, sale) => ({
    shares: sum.shares + sale.share_count,
    paid: sum.paid + sale.paid_amount,
    remaining: sum.remaining + sale.remaining_amount,
  }), { shares: 0, paid: 0, remaining: 0 });

  const duplicateShareSaleCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sale of snapshot?.sales ?? []) {
      if (sale.sale_type !== "hisse" || sale.sale_status === "iptal") continue;
      const key = [
        sale.customer_id,
        sale.share_unit_price ?? "yok",
        sale.animal_id ?? "bekliyor",
      ].join("|");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    let duplicates = 0;
    for (const count of counts.values()) {
      if (count > 1) duplicates += count - 1;
    }
    return duplicates;
  }, [snapshot?.sales]);

  async function handleConsolidateShareSales() {
    if (consolidating) return;
    setConsolidating(true);
    setConsolidateNotice(null);
    try {
      const res = await fetch("/api/sales/consolidate", { method: "POST" });
      const data = (await res.json()) as {
        mergedGroups?: number;
        removedSales?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Tekrarlayan kayıtlar birleştirilemedi.");
      }
      await refresh();
      setConsolidateNotice({
        tone: "ok",
        text: `${data.mergedGroups ?? 0} grup birleştirildi; ${data.removedSales ?? 0} tekrar kayıt kaldırıldı. Müşteri başına tek kayıt/kod kaldı.`,
      });
    } catch (err) {
      setConsolidateNotice({
        tone: "error",
        text:
          err instanceof Error
            ? err.message
            : "Tekrarlayan kayıtlar birleştirilemedi.",
      });
    } finally {
      setConsolidating(false);
    }
  }

  function openNewSaleModal() {
    setCreatedSale(null);
    setCreatedAppended(false);
    setSaleError(null);
    setAgreedPrice("");
    setDepositAmount("");
    setPaymentMethod("nakit");

    setSelectedAnimalId("");
    setSlaughterDay("");
    setSlaughterOrderNo("");
    setShareTierPrice(null);
    setHisseCount("1");
    setDeliveryType("kesim_ve_sokum");
    setSaleNotes("");
    setDeliveryAddress("");
    setCustomerSignature(null);
    setCreateOpen(true);
  }

  async function handleCreateSale(e: React.FormEvent) {
    e.preventDefault();
    if (saleType === "tam" && !selectedAnimal) {
      setSaleError("Lütfen satılacak kurbanlığı seçin.");
      return;
    }
    if (saleType === "hisse" && !shareTierPrice) {
      setSaleError("Lütfen hisse tipini seçin.");
      return;
    }

    setSavingSale(true);
    setSaleError(null);

    try {
      const total = effectiveAgreedPrice;
      const deposit = Math.max(0, parsePriceInput(depositAmount));

      const payload: Record<string, unknown> =
        saleType === "hisse"
          ? {
              sale_type: "hisse",
              share_unit_price: shareTierPrice,
              share_count: hisseCountNumber,
            }
          : {
              sale_type: "tam",
              animal_id: selectedAnimal?.id,
              share_count: 1,
              delivery_type: effectiveDeliveryType,
              slaughter_day: effectiveSlaughterDay,
              slaughter_order_no:
                effectiveDeliveryType === "canli_teslim"
                  ? null
                  : effectiveSlaughterOrderNo,
            };
      Object.assign(payload, {
        agreed_price: total,
        deposit_amount: deposit,
        payment_method: paymentMethod,
        customer_signature: customerSignature,
        notes: saleNotes || null,
      });

      const address =
        saleType === "tam" && effectiveDeliveryType === "canli_teslim"
          ? deliveryAddress.trim()
          : "";

      if (customerMode === "new") {
        payload.new_customer = {
          full_name: newCustomerName,
          phone: newCustomerPhone,
          address: address || null,
        };
      } else {
        payload.customer_id = effectiveSelectedCustomerId;
      }

      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        sale?: SaleWithDetails;
        error?: string;
      };
      if (!res.ok || !data.sale) {
        throw new Error(data.error || "Satış kaydı oluşturulamadı.");
      }

      // Kayıtlı müşteriye canlı teslim adresi girildiyse müşteri kaydına işle
      if (customerMode === "existing" && address) {
        await fetch(`/api/customers/${data.sale.customer_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address }),
        });
      }

      const existedBefore =
        snapshot?.sales.some((s) => s.id === data.sale?.id) ?? false;
      await refresh();
      setSavingSale(false);
      setSavedSaleOk(true);
      await new Promise((r) => window.setTimeout(r, 420));
      setSavedSaleOk(false);
      setCreatedAppended(existedBefore);
      setCreatedSale(data.sale);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Satış hatası.");
    } finally {
      setSavingSale(false);
    }
  }

  async function handleCancelSale(sale: SaleWithDetails) {
    const ok = await confirm({
      title: `${sale.sale_code} satışı iptal edilsin mi?`,
      text: sale.customer.full_name,
      confirmLabel: "Evet, iptal et",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/sales/${sale.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sale_status: "iptal" }),
    });
    if (edit?.saleId === sale.id) setEdit(null);
    await refresh();
    toast(res.ok ? sale.sale_code + " iptal edildi." : "Satış iptal edilemedi.", res.ok ? "success" : "error");
  }

  function openEditSale(sale: SaleWithDetails) {
    setEditError(null);
    setEdit({ saleId: sale.id, view: "secim", customer: {}, slaughter: {} });
  }

  function setEditView(view: SaleEditView) {
    if (!edit) return;
    setEditError(null);
    setEdit({ ...edit, view, customer: {}, slaughter: {} });
  }

  function updateCustomerField(field: keyof CustomerEditFields, value: string) {
    if (!edit) return;
    setEdit({ ...edit, customer: { ...edit.customer, [field]: value } });
  }

  function updateSlaughterField<K extends keyof SlaughterEditFields>(
    field: K,
    value: SlaughterEditFields[K]
  ) {
    if (!edit) return;
    setEdit({ ...edit, slaughter: { ...edit.slaughter, [field]: value } });
  }

  async function patchJson(url: string, body: Record<string, unknown>) {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(data.error || "Kayıt güncellenemedi.");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || !editSale) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      if (edit.view === "musteri") {
        // Müşteri kaydı güncellenir; Müşteriler sayfası ve tüm satışları aynı kaydı kullanır
        const c = edit.customer;
        const body: Record<string, unknown> = {};
        if (c.full_name !== undefined) body.full_name = c.full_name;
        if (c.phone !== undefined) body.phone = c.phone;
        if (c.address !== undefined) body.address = c.address || null;
        if (c.notes !== undefined) body.notes = c.notes || null;
        if (Object.keys(body).length > 0) {
          await patchJson(`/api/customers/${editSale.customer_id}`, body);
        }
      } else if (edit.view === "kesim") {
        // Kesim günü/sırası hayvan kaydında tutulur: özet, kesim sırası ve belgeler buradan okur
        const s = edit.slaughter;
        const animalBody: Record<string, unknown> = {};
        if (s.slaughter_day !== undefined)
          animalBody.slaughter_day = Number(s.slaughter_day);
        if (s.slaughter_order_no !== undefined && s.slaughter_order_no !== "")
          animalBody.slaughter_order_no = Number(s.slaughter_order_no);
        if (s.estimated_slaughter_time !== undefined)
          animalBody.estimated_slaughter_time =
            s.estimated_slaughter_time.trim() || null;
        if (Object.keys(animalBody).length > 0 && editSale.animal_id) {
          await patchJson(`/api/animals/${editSale.animal_id}`, animalBody);
        }

        const saleBody: Record<string, unknown> = {};
        if (s.delivery_type !== undefined) saleBody.delivery_type = s.delivery_type;
        if (s.share_count !== undefined)
          saleBody.share_count = Number(s.share_count) || 1;
        if (s.agreed_price !== undefined)
          saleBody.agreed_price = parsePriceInput(s.agreed_price);
        if (s.sale_notes !== undefined) saleBody.notes = s.sale_notes;
        if (Object.keys(saleBody).length > 0) {
          await patchJson(`/api/sales/${editSale.id}`, saleBody);
        }
      }
      await refresh();
      setEdit(null);
    } catch (err) {
      await refresh();
      setEditError(err instanceof Error ? err.message : "Güncelleme hatası.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteSale(sale: SaleWithDetails) {
    const ok = await confirm({
      title: `${sale.sale_code} satışı silinsin mi?`,
      text: `${sale.customer.full_name}\n\nSatış listeden ve toplamlardan çıkarılacak. Satış ve tahsilat geçmişi müşteri hesabında saklanacak.`,
      confirmLabel: "Evet, sil",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/sales/${sale.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast(data.error || "Satış silinemedi.", "error");
      return;
    }
    if (edit?.saleId === sale.id) setEdit(null);
    await refresh();
    toast(sale.sale_code + " silindi.");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Satış İşlemleri
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Tam kurban ve hisse satışlarını, tahsilatları ve belgeleri yönetin.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewSaleModal}
          className="ui-press inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-hover"
        >
          <Plus className="h-4 w-4" />
          Yeni Satış Yap
        </button>
      </div>

      {consolidateNotice ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            consolidateNotice.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {consolidateNotice.text}
        </div>
      ) : null}

      {duplicateShareSaleCount > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-amber-950">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <div className="font-bold">
                {duplicateShareSaleCount} tekrarlayan hisse satış kaydı var
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                Aynı müşterinin aynı hisse tipindeki kayıtları tek kodda
                birleştirilir; hisse adedi, tahsilatlar ve notlar korunur.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleConsolidateShareSales}
            disabled={consolidating}
            className="ui-press inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <PieChart className="h-4 w-4" />
            {consolidating
              ? "Birleştiriliyor..."
              : "Tekrarlayan Kayıtları Birleştir"}
          </button>
        </div>
      ) : null}

      <div className="flex flex-col justify-between gap-3 ui-card p-4 md:flex-row md:items-center">
        <div
          className="inline-flex flex-wrap rounded-xl bg-line-soft p-1"
          role="tablist"
        >
          {(
            [
              { id: "aktif", label: "Aktif Satışlar" },
              { id: "bekleyen", label: "Atama Bekleyenler" },
              { id: "borclu", label: "Kalan Ödemesi Olanlar" },
              { id: "odendi", label: "Tamamı Ödenenler" },
              { id: "iptal", label: "İptal / Arşiv" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                filter === tab.id
                  ? "bg-white font-semibold text-ink shadow-xs"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select aria-label="Hisse tipine göre filtrele" value={tierFilter}
          onChange={(event) => setTierFilter(event.target.value)}
          className="rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm font-semibold">
          <option value="">Tüm tipler</option>
          {shareTiers.map((tier) => (
            <option key={tier.price} value={tier.price}>{formatCurrency(tier.price)} / hisse</option>
          ))}
        </select>
        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Belge no, müşteri veya küpe ara..."
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-[#6B7A72] focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      {tierFilter && filter !== "iptal" && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl bg-share-soft px-4 py-3 text-sm text-share-ink tabular-nums" aria-live="polite">
          <strong>Filtredeki {tierTotals.shares} hisse</strong>
          <span>Tahsil edilen <b>{formatCurrency(tierTotals.paid)}</b></span>
          <span>Kalan <b>{formatCurrency(tierTotals.remaining)}</b></span>
        </div>
      )}
      <div className="overflow-hidden ui-card">
        {loading ? (
          <div className="space-y-3 p-4" aria-busy="true" aria-label="Yükleniyor">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : filteredSales.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">
            Bu filtrede satış kaydı bulunmuyor.
          </div>
        ) : (
          <>
          <div className="divide-y divide-line-soft md:grid md:grid-cols-2 md:divide-y-0 md:gap-px md:bg-line-soft xl:hidden">
            {filteredSales.map((sale) => {
              const waHref = buildCustomerWhatsAppLink({
                phone: sale.customer.phone,
                businessName: snapshot?.settings.business_name || "Yörükhan Besi Çiftliği",
                customerName: sale.customer.full_name,
                saleCode: sale.sale_code,
                earTagNo: sale.animal?.ear_tag_no ?? null,
                shareLabel: getSaleShareLabel(sale),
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
                <article key={sale.id} className={sale.sale_status !== "iptal" && !sale.animal_id ? "border-l-4 border-amber-500 bg-amber-50 p-4" : "bg-white p-4"}>
                  <SaleCustomer sale={sale} />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <SaleAnimal sale={sale} />
                    <SaleSchedule sale={sale} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line-soft pt-3 text-xs text-ink-muted tabular-nums">
                    <div>Toplam<strong className="mt-1 block text-ink">{formatCurrency(sale.agreed_price)}</strong></div>
                    <div>Ödenen<strong className="mt-1 block text-emerald-800">{formatCurrency(sale.paid_amount)}</strong></div>
                    <div>Kalan<strong className="mt-1 block text-ink">{formatCurrency(sale.remaining_amount)}</strong></div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {sale.sale_type === "hisse" && sale.sale_status !== "iptal" && !sale.animal_id ? (
                      <Link href={`/panel/hisse-atama?saleId=${encodeURIComponent(sale.id)}`} className="ui-press col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white">
                        <PieChart className="h-3.5 w-3.5" />Hisse Ata
                      </Link>
                    ) : null}
                    <Link href={`/belge/${sale.id}`} className="ui-press inline-flex items-center justify-center gap-1 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white">
                      <FileText className="h-3.5 w-3.5" />PDF Belge
                    </Link>
                    <a href={waHref} target="_blank" rel="noreferrer" className="ui-press inline-flex items-center justify-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-3 py-2 text-xs font-semibold text-brand">
                      <MessageCircle className="h-3.5 w-3.5" />WhatsApp
                    </a>
                    <button type="button" onClick={() => openEditSale(sale)} className="ui-press col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-ink">
                      <Edit3 className="h-3.5 w-3.5" />Düzenle
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="hidden overflow-x-auto overscroll-x-contain xl:block">
            <table className="w-full text-left text-sm [&_td.text-right]:whitespace-nowrap">
              <thead className="border-b border-line bg-page text-ink-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">Müşteri</th>
                  <th className="px-4 py-3 font-semibold">Kurban / Hizmet</th>
                  <th className="px-4 py-3 font-semibold">
                    Kesim Sırası ve Saat
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">Toplam</th>
                  <th className="px-4 py-3 font-semibold text-right">Ödenen</th>
                  <th className="px-4 py-3 font-semibold text-right">Kalan</th>
                  <th className="px-5 py-3 font-semibold text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {filteredSales.map((sale) => {
                  const shareLabel = getSaleShareLabel(sale);
                  const waHref = buildCustomerWhatsAppLink({
                    phone: sale.customer.phone,
                    businessName:
                      snapshot?.settings.business_name || "Yörükhan Besi Çiftliği",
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
                    <tr key={sale.id} className={sale.sale_status !== "iptal" && !sale.animal_id ? "bg-amber-50/60 shadow-[inset_4px_0_0_#f59e0b]" : "hover:bg-page/60"}>
                      <td className="px-5 py-3.5"><SaleCustomer sale={sale} /></td>
                      <td className="px-4 py-3.5"><SaleAnimal sale={sale} /></td>
                      <td className="px-4 py-3.5"><SaleSchedule sale={sale} /></td>
                      <td className="px-4 py-3.5 text-right font-semibold text-ink tabular-nums">
                        {formatCurrency(sale.agreed_price)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#15803D] tabular-nums">
                        {formatCurrency(sale.paid_amount)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-extrabold tabular-nums ${
                          sale.remaining_amount > 0
                            ? "text-[#B91C1C]"
                            : "text-[#15803D]"
                        }`}
                      >
                        {formatCurrency(sale.remaining_amount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="ml-auto grid w-[180px] grid-cols-2 gap-1.5">
                          {sale.sale_type === "hisse" &&
                          sale.sale_status !== "iptal" &&
                          !sale.animal_id ? (
                            <Link
                              href={`/panel/hisse-atama?saleId=${encodeURIComponent(sale.id)}`}
                              className="ui-press col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-amber-700"
                            >
                              <PieChart className="h-3.5 w-3.5" />
                              Hisse Ata
                            </Link>
                          ) : null}

                          <Link
                            href={`/belge/${sale.id}`}
                            className="ui-press inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-brand px-1.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-brand-hover"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            PDF Belge
                          </Link>

                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="ui-press inline-flex items-center justify-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-2.5 py-1.5 text-xs font-semibold text-brand hover:bg-[#DCFCE7]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>

                          <button
                            type="button"
                            onClick={() => openEditSale(sale)}
                            className="ui-press col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-line-soft"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-brand" />
                            Düzenle
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Yeni Satış Yap Modalı */}
      {createOpen ? (
        <div
          className="ui-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="ui-sheet max-h-[94dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl sm:max-h-[92dvh] sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-lg font-extrabold text-ink">
                {createdSale
                  ? createdAppended
                    ? "Hisse Mevcut Kayda Eklendi"
                    : "Satış Kaydı ve Belge Oluşturuldu"
                  : "Yeni Satış Yap"}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="ui-press rounded-lg p-1.5 text-ink-muted hover:bg-line-soft"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createdSale ? (
              <div className="mt-5 space-y-5">
                <div className="flex items-start gap-3 rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                  <div className="text-sm">
                    <div className="font-bold text-brand">
                      {createdSale.sale_code}{" "}
                      {createdAppended
                        ? "kaydına eklendi"
                        : "belge numarasıyla kaydedildi"}
                    </div>
                    <div className="mt-1 text-ink tabular-nums">
                      {createdSale.customer.full_name} ·{" "}
                      {createdSale.animal
                        ? `${createdSale.animal.ear_tag_no} · ${DELIVERY_TYPE_LABELS[createdSale.delivery_type]}`
                        : getSaleShareLabel(createdSale)}{" "}
                      ·{" "}
                      {createdSale.computed_slaughter_time} · Kalan:{" "}
                      <strong>
                        {formatCurrency(createdSale.remaining_amount)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  {!createdSale.animal && createdSale.sale_type === "hisse" ? (
                    <Link
                      href={`/panel/hisse-atama?saleId=${encodeURIComponent(createdSale.id)}`}
                      className="ui-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-700"
                    >
                      <PieChart className="h-4 w-4" />
                      Hisse Ata
                    </Link>
                  ) : null}
                  <Link
                    href={`/belge/${createdSale.id}`}
                    className="ui-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-hover"
                  >
                    <FileText className="h-4 w-4" />
                    PDF Belgeyi Aç ve İndir
                  </Link>
                  <a
                    href={buildCustomerWhatsAppLink({
                      phone: createdSale.customer.phone,
                      businessName:
                        snapshot?.settings.business_name || "Yörükhan Besi Çiftliği",
                      customerName: createdSale.customer.full_name,
                      saleCode: createdSale.sale_code,
                      earTagNo: createdSale.animal?.ear_tag_no ?? null,
                      shareLabel: getSaleShareLabel(createdSale),
                      deliveryType: createdSale.delivery_type,
                      slaughterDay: createdSale.animal?.slaughter_day ?? null,
                      slaughterOrderNo:
                        createdSale.animal?.slaughter_order_no ?? null,
                      computedSlaughterTime: createdSale.computed_slaughter_time,
                      agreedPrice: createdSale.agreed_price,
                      paidAmount: createdSale.paid_amount,
                      remainingAmount: createdSale.remaining_amount,
                      baseUrl,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="ui-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-brand bg-white px-4 py-3 text-sm font-semibold text-brand hover:bg-line-soft"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp&apos;tan Müşteriye Gönder
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateSale} className="mt-5 space-y-5">
                {saleError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                    {saleError}
                  </div>
                ) : null}

                {/* Satış Türü */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: "tam",
                        title: "Tam Kurban",
                        desc: "Müşteri bütün bir hayvanı alır; kesim şekli ve hayvan seçilir.",
                      },
                      {
                        id: "hisse",
                        title: "Hisse",
                        desc: "Müşteri hisse tipi ve adedini seçer; hayvana ataması sonra yapılır.",
                      },
                    ] as const
                  ).map((opt) => {
                    const checked = saleType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => {
                          setSaleType(opt.id);
                          setSaleError(null);
                          if (opt.id === "hisse") {
                            setAgreedPrice(
                              shareTierPrice
                                ? formatPriceInput(
                                    shareTierPrice * hisseCountNumber
                                  )
                                : ""
                            );
                          } else {
                            setAgreedPrice(
                              selectedAnimal && selectedAnimal.share_price > 0
                                ? formatPriceInput(selectedAnimal.share_price)
                                : ""
                            );
                          }
                        }}
                        className={`ui-press flex gap-3 rounded-2xl border p-3.5 text-left transition-colors duration-150 ${
                          checked
                            ? opt.id === "hisse"
                              ? "border-share bg-share-soft ring-1 ring-share/20"
                              : "border-earth bg-earth-soft ring-1 ring-earth/20"
                            : "border-line bg-white hover:bg-page"
                        }`}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                          checked
                            ? opt.id === "hisse" ? "bg-share text-white" : "bg-earth text-white"
                            : "bg-line-soft text-ink-muted"
                        }`}>
                          {opt.id === "hisse" ? <PieChart className="h-4 w-4" /> : <Beef className="h-4 w-4" />}
                        </span>
                        <span className="min-w-0">
                        <span className="block text-sm font-bold text-ink">
                          {opt.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                          {opt.desc}
                        </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 1. Müşteri Seçimi */}
                <div className="space-y-3 border-t border-line-soft pt-4">
                  <StepTitle n={1}>Müşteri</StepTitle>

                  {
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        required={!matchedCustomer}
                        type="text"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        placeholder="Ad Soyad *"
                        className="rounded-xl border border-line px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                      />
                      <input
                        required
                        type="tel"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="Telefon (05XX...) *"
                        className="rounded-xl border border-line px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                      />
                      {matchedCustomer ? (
                        <p role="status" className="rounded-lg bg-sage px-3 py-2 text-xs font-medium text-brand sm:col-span-2">
                          Bu numara {matchedCustomer.full_name} adına kayıtlı. Satış bu müşterinin kaydına yazılacak.
                        </p>
                      ) : (
                        <p className="text-xs leading-relaxed text-ink-muted sm:col-span-2">
                          Müşteri kaydı yalnızca bu satış kaydedildiğinde
                          otomatik oluşturulur; ayrı müşteri ekleme ekranı yoktur.
                        </p>
                      )}
                    </div>
                  }
                </div>

                {saleType === "hisse" ? (
                  <>
                    {/* 2. Hisse Tipi */}
                    <div className="space-y-2.5 border-t border-line-soft pt-4">
                      <span className="text-sm font-semibold text-ink">
                        <StepTitle n={2}>Hisse tipi</StepTitle>
                      </span>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {shareTiers.map((tier) => {
                          const checked = shareTierPrice === tier.price;
                          return (
                            <button
                              key={tier.price}
                              type="button"
                              aria-pressed={checked}
                              onClick={() => {
                                setShareTierPrice(tier.price);
                                setAgreedPrice(
                                  formatPriceInput(tier.price * hisseCountNumber)
                                );
                              }}
                              className={`rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                                checked
                                  ? "border-brand bg-sage ring-1 ring-brand/20"
                                  : "border-line bg-white hover:bg-page"
                              }`}
                            >
                              <span className="block text-base font-extrabold text-ink tabular-nums">
                                {formatCurrency(tier.price)}
                              </span>
                              <span className="mt-0.5 block text-xs text-ink-muted">
                                Tek hisse bedeli
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Hisse Adedi */}
                    <div className="space-y-2.5 border-t border-line-soft pt-4">
                      <label className="block text-sm font-semibold text-ink">
                        <StepTitle n={3}>Hisse adedi</StepTitle>
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={String(hisseCountNumber)}
                          onChange={(e) => {
                            const nextCount = e.target.value;
                            setHisseCount(nextCount);
                            const count = Math.min(
                              7,
                              Math.max(1, Math.round(Number(nextCount) || 1))
                            );
                            setAgreedPrice(
                              shareTierPrice
                                ? formatPriceInput(shareTierPrice * count)
                                : ""
                            );
                          }}
                          className="w-28 rounded-xl border border-line bg-white px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                        >
                          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                            <option key={n} value={n}>
                              {n} Hisse
                            </option>
                          ))}
                        </select>
                        {shareTierPrice ? (
                          <span className="text-sm text-ink-muted tabular-nums">
                            {hisseCountNumber} × {formatCurrency(shareTierPrice)} ={" "}
                            <strong className="text-ink">
                              {formatCurrency(hisseDefaultTotal)}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-sm text-ink-muted">
                            Önce hisse tipini seçin
                          </span>
                        )}
                      </div>
                      {shareTarget ? (
                        <p role="status" className={"mt-2 rounded-lg px-3 py-2 text-xs font-medium " +
                          (shareTarget.tone === "warn" ? "bg-pending-soft text-pending-ink" : "bg-share-soft text-share-ink")}>
                          {shareTarget.text}
                        </p>
                      ) : null}
                      <p className="rounded-xl border border-line bg-page px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
                        Hayvan şimdi seçilmez. Hisse dağıtımı hayvanların
                        kilosuna göre bayrama yakın yapılır; birden fazla hisse
                        alan müşterinin hisseleri aynı hayvana atanır. Aynı
                        müşterinin bu tipte bekleyen bir kaydı varsa yeni kod
                        açılmaz; hisseler mevcut kayda eklenir. Belgede kesim
                        bilgisi atamaya kadar &quot;Hayvan ataması yapılınca
                        bildirilecek&quot; olarak görünür.
                      </p>
                    </div>
                    {/* 4. Kesim Sırası */}
                    <div className="space-y-2 border-t border-line-soft pt-4">
                      <StepTitle n={4}>Kesim sırası</StepTitle>
                      <p className="flex items-start gap-2 rounded-xl bg-share-soft px-3 py-2.5 text-xs leading-snug text-share-ink">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        Hisse müşterisi, hissesinin atandığı hayvanın kesim sırasını alır. Hisse Atama&apos;da hayvan seçilince sıra ve saat belli olur.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    {/* 2. Kesim ve Teslim Hizmet Şekli */}
                    <div className="space-y-2.5 border-t border-line-soft pt-4">
                      <span className="text-sm font-semibold text-ink">
                        <StepTitle n={2}>Kesim ve teslim şekli</StepTitle>
                      </span>

                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {DELIVERY_OPTIONS.map((opt) => {
                          const checked = deliveryType === opt;
                          return (
                            <label
                              key={opt}
                              className={`flex cursor-pointer flex-col rounded-xl border p-3 transition-colors duration-150 ${
                                checked
                                  ? "border-brand bg-sage ring-1 ring-brand/20"
                                  : "border-line bg-white hover:bg-page"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="delivery_type"
                                  value={opt}
                                  checked={checked}
                                  onChange={() => setDeliveryType(opt)}
                                  className="h-4 w-4 accent-brand"
                                />
                                <span className="text-xs font-bold text-ink">
                                  {DELIVERY_TYPE_SHORT[opt]}
                                </span>
                              </div>
                              <span className="mt-1.5 text-[11px] leading-snug text-ink-muted">
                                {DELIVERY_TYPE_DESCRIPTIONS[opt]}
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {deliveryType === "canli_teslim" ? (
                        <div>
                          <label className="block text-sm font-medium text-ink">
                            Teslimat Adresi{" "}
                            <span className="font-normal text-ink-muted">
                              (canlı teslim için)
                            </span>
                          </label>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Hayvanın götürüleceği adres"
                            className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                          />
                        </div>
                      ) : null}
                    </div>

                    {/* 3. Kurbanlık Seçimi */}
                    <div className="space-y-3 border-t border-line-soft pt-4">
                      <label className="block text-sm font-semibold text-ink">
                        <StepTitle n={3}>Kurbanlık</StepTitle>
                      </label>
                      <select
                        required
                        value={selectedAnimal?.id || ""}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSelectedAnimalId(nextId);
                          const nextAnimal = openAnimals.find(
                            (a) => a.id === nextId
                          );
                          setSlaughterDay(
                            nextAnimal ? String(nextAnimal.slaughter_day) : ""
                          );
                          setSlaughterOrderNo("");
                          setAgreedPrice(
                            nextAnimal && nextAnimal.share_price > 0
                              ? formatPriceInput(nextAnimal.share_price)
                              : ""
                          );
                        }}
                        className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                      >
                        <option value="">
                          {openAnimals.length === 0
                            ? "Satışa açık tam kurban yok"
                            : "Kurbanlık seçin..."}
                        </option>
                        {openAnimals.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.ear_tag_no} · {a.breed} ·{" "}
                            {formatCurrency(a.share_price)}
                            {a.live_weight_kg ? ` · Canlı ağırlık ${a.live_weight_kg} kg` : ""}
                          </option>
                        ))}
                      </select>

                      {selectedAnimal ? (
                        <div className="flex flex-col gap-3.5 rounded-xl border border-line bg-page p-3.5 sm:flex-row sm:items-center">
                          <div className="shrink-0 overflow-hidden rounded-lg border border-line bg-line-soft sm:w-40">
                            {selectedAnimal.photo_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={selectedAnimal.photo_url}
                                alt={`Küpe No ${selectedAnimal.ear_tag_no}`}
                                className="aspect-[4/3] w-full object-cover"
                              />
                            ) : (
                              <div className="flex aspect-[4/3] items-center justify-center text-xs text-ink-muted">
                                Fotoğraf yok
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div className="font-extrabold text-ink tabular-nums">
                                {selectedAnimal.ear_tag_no}
                              </div>
                              <div className="font-bold text-brand tabular-nums">
                                {formatCurrency(selectedAnimal.share_price)}
                              </div>
                            </div>

                            <div className="text-xs text-ink-muted">
                              {SPECIES_LABELS[selectedAnimal.species]} ·{" "}
                              {selectedAnimal.breed}
                              {selectedAnimal.pen_no
                                ? ` · ${selectedAnimal.pen_no}`
                                : ""}
                            </div>

                            <div className="border-t border-line pt-2 text-xs tabular-nums">
                              <div>
                                <span className="text-ink-muted">Canlı ağırlık </span>
                                <strong className="text-ink">
                                  {selectedAnimal.live_weight_kg
                                    ? `${selectedAnimal.live_weight_kg} kg`
                                    : "-"}
                                </strong>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : null}

                    </div>

                    {/* 4. Kesim Sırası */}
                    <div className="space-y-3 border-t border-line-soft pt-4">
                      <StepTitle n={4}>Kesim sırası</StepTitle>
                        <div className="space-y-3 rounded-2xl border border-line bg-page p-3.5 text-xs tabular-nums">
                          <div>
                            <p className="text-[11px] leading-snug text-ink-muted">
                              Sıra, hayvanın kayıt tarihine göre değil bu satışta belirlenir. Sıra numarasını boş bırakırsanız o günün sıradaki numarası verilir.
                            </p>
                          </div>

                          {effectiveDeliveryType === "canli_teslim" ? (
                            <div className="rounded-lg bg-white px-3 py-2 font-semibold text-earth-ink">
                              Canlı teslim · Kesim sırası yok
                            </div>
                          ) : (
                            <>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="block font-semibold text-ink">
                                    Kesim Günü
                                  </label>
                                  <select
                                    value={slaughterDay || String(selectedAnimal?.slaughter_day ?? 1)}
                                    onChange={(e) => setSlaughterDay(e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                                  >
                                    {[1, 2, 3, 4].map((day) => (
                                      <option key={day} value={day}>
                                        Bayram {day}. Gün
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-semibold text-ink">
                                    Kesim Sıra No
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    value={slaughterOrderNo}
                                    onChange={(e) =>
                                      setSlaughterOrderNo(e.target.value.replace(/\D/g, ""))
                                    }
                                    placeholder={`Otomatik: ${nextSlaughterOrderNo ?? 1}`}
                                    className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                                  />
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-line">
                                <span className="flex items-center gap-1.5 font-semibold text-ink">
                                  <Clock className="h-3.5 w-3.5 text-brand" />
                                  Bayram {effectiveSlaughterDay}. Gün · Sıra #{effectiveSlaughterOrderNo ?? "-"}
                                </span>
                                <span className="font-semibold text-brand">
                                  {estimatedTimePreview}
                                </span>
                              </div>
                              {effectiveSlaughterOrderNo != null && takenSlaughterOrders.has(effectiveSlaughterOrderNo) ? (
                                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-semibold text-danger">
                                  Sıra #{effectiveSlaughterOrderNo} dolu (Küpe {takenSlaughterOrders.get(effectiveSlaughterOrderNo)}). Aşağıdan boş bir sıra seçin.
                                </p>
                              ) : null}
                              <div>
                                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-ink">
                                    Bayram {effectiveSlaughterDay}. Gün sıraları
                                  </span>
                                  <span className="flex items-center gap-3 text-[11px] text-ink-muted">
                                    <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-line" />Dolu</span>
                                    <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-white ring-1 ring-line" />Boş</span>
                                    <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-brand" />Seçili</span>
                                  </span>
                                </div>
                                <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
                                  {Array.from(
                                    { length: Math.max(10, Math.max(0, ...takenSlaughterOrders.keys()) + 3) },
                                    (_, i) => i + 1
                                  ).map((no) => {
                                    const tag = takenSlaughterOrders.get(no);
                                    const selected = no === effectiveSlaughterOrderNo;
                                    return tag ? (
                                      <span
                                        key={no}
                                        title={`Sıra #${no} dolu · Küpe ${tag}`}
                                        className={`grid h-7 min-w-8 place-items-center rounded-md px-1 text-[11px] font-semibold tabular-nums ${
                                          selected ? "bg-danger text-white" : "bg-line text-ink-muted line-through"
                                        }`}
                                      >
                                        {no}
                                      </span>
                                    ) : (
                                      <button
                                        key={no}
                                        type="button"
                                        title={`Sıra #${no} boş`}
                                        aria-pressed={selected}
                                        onClick={() => setSlaughterOrderNo(String(no))}
                                        className={`ui-press grid h-7 min-w-8 place-items-center rounded-md px-1 text-[11px] font-semibold tabular-nums ${
                                          selected ? "bg-brand text-white" : "bg-white text-ink ring-1 ring-line hover:bg-sage"
                                        }`}
                                      >
                                        {no}
                                      </button>
                                    );
                                  })}
                                </div>
                                <p className="mt-1 text-[11px] text-ink-muted">
                                  Boş bir sıraya dokunarak seçebilirsiniz. Dolu sıranın üzerine gelince hangi hayvanın olduğu görünür.
                                </p>
                              </div>
                            </>
                          )}
                        </div>
                    </div>
                  </>
                )}

                {/* Tutar ve satış anında alınan başlangıç kaporası */}
                <div className="space-y-3 border-t border-line-soft pt-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-ink">
                        Anlaşılan Tutar (₺) *
                      </label>
                      <PriceInput
                        required
                        value={agreedPrice}
                        onChange={setAgreedPrice}
                        placeholder={
                          effectiveAgreedPrice > 0
                            ? formatPriceInput(effectiveAgreedPrice)
                            : "0"
                        }
                        className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-ink">
                        Satış Anında Verilen Kapora (₺)
                      </label>
                      <PriceInput
                        value={depositAmount}
                        onChange={setDepositAmount}
                        placeholder="0"
                        className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                      />
                    </div>
                  </div>

                  {parsePriceInput(depositAmount) > 0 ? (
                    <div>
                      <label className="block text-sm font-medium text-ink">
                        Kapora Ödeme Yöntemi
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(e.target.value as PaymentMethod)
                        }
                        className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                      >
                        <option value="nakit">Nakit</option>
                        <option value="iban_havale">IBAN / Havale</option>
                        <option value="kredi_karti">Kredi Kartı</option>
                      </select>
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between gap-3 rounded-xl bg-page px-3.5 py-2.5 text-sm tabular-nums">
                    <span className="text-ink-muted">Kapora sonrası kalan:</span>
                    <strong className="font-extrabold text-danger">
                      {formatCurrency(
                        Math.max(
                          0,
                          effectiveAgreedPrice - parsePriceInput(depositAmount)
                        )
                      )}
                    </strong>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink">
                    Satış Notu
                  </label>
                  <input
                    type="text"
                    value={saleNotes}
                    onChange={(e) => setSaleNotes(e.target.value)}
                    placeholder="Örn. Kişisel teslim notu"
                    className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <SignaturePad
                  label="Müşteri Dijital İmzası (Yüz yüze satışta isteğe bağlı)"
                  value={customerSignature}
                  onChange={setCustomerSignature}
                />

                <div className="sticky bottom-0 -mx-4 -mb-4 flex justify-end gap-2.5 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6">
                  <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                    Vazgeç
                  </Button>
                  <MorphingButton
                    type="submit"
                    status={savedSaleOk ? "success" : savingSale ? "loading" : "idle"}
                    disabled={saleType === "tam" ? !selectedAnimal : !shareTierPrice}
                    idleLabel="Satışı Kaydet ve Belge Üret"
                    loadingLabel="Kaydediliyor..."
                    successLabel="Satış Kaydedildi"
                    className={buttonClass("primary")}
                  />
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Satış Düzenle Modalı */}
      {edit && editSale ? (
        <div
          className="ui-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="ui-sheet max-h-[94dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:max-h-[92dvh] sm:rounded-2xl">
            {/* Başlık */}
            <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
              <div className="flex min-w-0 items-start gap-2">
                {edit.view !== "secim" ? (
                  <button
                    type="button"
                    onClick={() => setEditView("secim")}
                    aria-label="Geri"
                    className="ui-press -ml-2 mt-0.5 rounded-lg p-1 text-ink-muted hover:bg-line-soft"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                ) : null}
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-ink">
                    {edit.view === "musteri"
                      ? "Müşteri Bilgilerini Güncelle"
                      : edit.view === "kesim"
                        ? "Kesim Bilgilerini Güncelle"
                        : "Satışı Düzenle"}
                  </h2>
                  <p className="truncate text-xs text-ink-muted tabular-nums">
                    {editSale.sale_code} · {editSale.customer.full_name} ·{" "}
                    {editSale.animal
                      ? `Küpe ${editSale.animal.ear_tag_no}`
                      : getSaleShareLabel(editSale)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEdit(null)}
                aria-label="Kapat"
                className="ui-press rounded-lg p-1.5 text-ink-muted hover:bg-line-soft"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 1) Bölüm seçimi */}
            {edit.view === "secim" ? (
              <div className="space-y-5 px-6 py-5">
                <p className="text-sm text-ink-muted">
                  Neyi güncellemek istiyorsunuz?
                </p>

                <div className="grid gap-3">
                  <button
                    type="button"
                    onClick={() => setEditView("musteri")}
                    className="ui-press group flex items-center gap-4 rounded-xl border border-line bg-white p-4 text-left transition-colors duration-150 hover:border-brand hover:bg-page"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF3] text-brand">
                      <UserRound className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-ink">
                        Müşteri Bilgilerini Güncelle
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                        Ad soyad, telefon ve not. Müşteriler sayfasında ve bu
                        müşterinin tüm belgelerinde güncellenir.
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditView("kesim")}
                    className="ui-press group flex items-center gap-4 rounded-xl border border-line bg-white p-4 text-left transition-colors duration-150 hover:border-brand hover:bg-page"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF3] text-brand">
                      <CalendarClock className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-ink">
                        Kesim Bilgilerini Güncelle
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-ink-muted">
                        Kesim günü, sıra no, saat, teslim şekli, hisse ve tutar.
                        Anasayfa, kesim sırası ve belgelere otomatik yansır.
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>

                {/* Kayıt işlemleri */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-4">
                  <span className="text-xs font-semibold text-ink-muted">
                    Kayıt işlemleri
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {editSale.sale_status !== "iptal" ? (
                      <button
                        type="button"
                        onClick={() => handleCancelSale(editSale)}
                        className="ui-press inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink-muted hover:bg-page"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        İptal Et / Arşivle
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleDeleteSale(editSale)}
                      className="ui-press inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Satışı Sil
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* 2) Müşteri bilgileri formu */}
            {edit.view === "musteri" ? (
              <form onSubmit={handleSaveEdit} className="space-y-4 px-6 py-5">
                {editError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                    {editError}
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-ink">
                    Ad Soyad
                  </label>
                  <input
                    required
                    type="text"
                    value={edit.customer.full_name ?? editSale.customer.full_name}
                    onChange={(e) => updateCustomerField("full_name", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink">
                    Telefon
                  </label>
                  <input
                    required
                    type="tel"
                    value={edit.customer.phone ?? editSale.customer.phone}
                    onChange={(e) => updateCustomerField("phone", e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none"
                  />
                </div>

                {editSale.delivery_type === "canli_teslim" ? (
                  <div>
                    <label className="block text-sm font-medium text-ink">
                      Teslimat Adresi{" "}
                      <span className="font-normal text-ink-muted">
                        (canlı teslim için)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={edit.customer.address ?? editSale.customer.address ?? ""}
                      onChange={(e) => updateCustomerField("address", e.target.value)}
                      placeholder="Hayvanın götürüleceği adres"
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-ink">
                    Müşteri Notu
                  </label>
                  <textarea
                    rows={2}
                    value={edit.customer.notes ?? editSale.customer.notes ?? ""}
                    onChange={(e) => updateCustomerField("notes", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </div>

                {(() => {
                  const otherCount = (snapshot?.sales ?? []).filter(
                    (s) =>
                      s.customer_id === editSale.customer_id && s.id !== editSale.id
                  ).length;
                  return otherCount > 0 ? (
                    <p className="rounded-xl bg-page px-3.5 py-2.5 text-xs text-ink-muted">
                      Bu müşterinin {otherCount} satışı daha var; değişiklik
                      hepsinde görünecek.
                    </p>
                  ) : null;
                })()}

                <div className="flex justify-end gap-2.5 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => setEditView("secim")}
                    className="ui-press rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-line-soft"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="ui-press rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-hover disabled:opacity-60"
                  >
                    {savingEdit ? "Kaydediliyor..." : "Müşteriyi Güncelle"}
                  </button>
                </div>
              </form>
            ) : null}

            {/* 3) Kesim bilgileri formu */}
            {edit.view === "kesim" && slaughterView ? (
              <form onSubmit={handleSaveEdit} className="space-y-5 px-6 py-5">
                {editError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                    {editError}
                  </div>
                ) : null}

                {/* Kesim sırası */}
                {!editSale.animal ? (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                    Bu hisse satışına henüz hayvan atanmadı. Kesim günü ve sırası,
                    hayvan ataması yapıldıktan sonra burada düzenlenebilir.
                  </p>
                ) : (
                <section className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                    Kesim Sırası
                  </h3>

                  {editSale.animal.sale_mode === "tekil" ? (
                    <div>
                      <label className="block text-sm font-medium text-ink">
                        Kesim ve Teslim Şekli
                      </label>
                      <select
                        value={slaughterView.deliveryType}
                        onChange={(e) =>
                          updateSlaughterField(
                            "delivery_type",
                            e.target.value as DeliveryType
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
                      >
                        {DELIVERY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {DELIVERY_TYPE_LABELS[opt]}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {slaughterView.deliveryType !== "canli_teslim" ? (
                    <>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-sm font-medium text-ink">
                            Kesim Günü
                          </label>
                          <select
                            value={slaughterView.day}
                            onChange={(e) =>
                              updateSlaughterField("slaughter_day", e.target.value)
                            }
                            className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-brand focus:outline-none"
                          >
                            {SLAUGHTER_DAYS.map((d) => (
                              <option key={d} value={String(d)}>
                                Bayramın {d}. Günü
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-ink">
                            Sıra No
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={slaughterView.orderNo}
                            onChange={(e) =>
                              updateSlaughterField("slaughter_order_no", e.target.value)
                            }
                            placeholder="Otomatik"
                            className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-ink">
                          Özel Kesim Saati{" "}
                          <span className="font-normal text-ink-muted">
                            (isteğe bağlı)
                          </span>
                        </label>
                        <input
                          type="text"
                          value={slaughterView.customTime}
                          onChange={(e) =>
                            updateSlaughterField(
                              "estimated_slaughter_time",
                              e.target.value
                            )
                          }
                          placeholder="Boş bırakılırsa sıraya göre otomatik hesaplanır"
                          className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                        />
                      </div>

                      {slaughterView.conflict ? (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            {slaughterView.day}. gün {slaughterView.orderNo}. sırada
                            zaten küpe <strong>{slaughterView.conflict.ear_tag_no}</strong>{" "}
                            var. Kaydederseniz iki kurban aynı sırada görünür.
                          </span>
                        </div>
                      ) : null}
                    </>
                  ) : null}

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-page px-3.5 py-2.5 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <Clock className="h-3.5 w-3.5 text-brand" />
                      Belgede görünecek saat
                    </span>
                    <strong className="text-right font-bold text-brand">
                      {slaughterView.previewTime}
                    </strong>
                  </div>

                  {editSale.animal.sale_mode === "hisseli" ? (
                    <p className="text-xs text-ink-muted">
                      Bu kurban hisseli: kesim günü ve sırası, bu kurbandaki tüm
                      hissedarların belgesinde değişir.
                    </p>
                  ) : null}
                </section>
                )}

                {/* Hisse ve tutar */}
                <section className="space-y-3 border-t border-line-soft pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                    {editSale.sale_type === "hisse" ? "Hisse ve Tutar" : "Satış Tutarı"}
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {editSale.sale_type === "hisse" && <div>
                      <label className="block text-sm font-medium text-ink">
                        Hisse Adedi
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={editMaxShares}
                        disabled={editSale.animal?.sale_mode === "tekil"}
                        value={
                          editSale.animal?.sale_mode === "tekil"
                            ? "1"
                            : slaughterView.shareCount
                        }
                        onChange={(e) =>
                          updateSlaughterField("share_count", e.target.value)
                        }
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums disabled:bg-page disabled:text-ink-muted focus:border-brand focus:outline-none"
                      />
                      <p className="mt-1 text-xs text-ink-muted">
                        {editSale.animal?.sale_mode === "tekil"
                          ? "Tam kurban"
                          : `En fazla ${editMaxShares} hisse`}
                      </p>
                    </div>}
                    <div>
                      <label className="block text-sm font-medium text-ink">
                        Anlaşılan Tutar (₺)
                      </label>
                      <PriceInput
                        value={slaughterView.agreed}
                        onChange={(value) =>
                          updateSlaughterField("agreed_price", value)
                        }
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-page px-4 py-3 text-sm tabular-nums">
                    <span className="text-ink-muted">
                      Ödenen:{" "}
                      <strong className="text-[#15803D]">
                        {formatCurrency(editSale.paid_amount)}
                      </strong>
                    </span>
                    <span className="text-ink-muted">
                      Kalan:{" "}
                      <strong className="text-[#B91C1C]">
                        {formatCurrency(slaughterView.remaining)}
                      </strong>
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-ink">
                      Satış Notu
                    </label>
                    <input
                      type="text"
                      value={slaughterView.saleNotes}
                      onChange={(e) =>
                        updateSlaughterField("sale_notes", e.target.value)
                      }
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                    />
                  </div>
                </section>

                <div className="flex justify-end gap-2.5 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => setEditView("secim")}
                    className="ui-press rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-line-soft"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="ui-press rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-hover disabled:opacity-60"
                  >
                    {savingEdit ? "Kaydediliyor..." : "Kesim Bilgilerini Kaydet"}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}

    </div>
  );
}

export default function SatislarPage() {
  return (
    <Suspense
      fallback={
        <ListSkeleton label="Satış ekranı yükleniyor" />
      }
    >
      <SatislarContent />
    </Suspense>
  );
}
