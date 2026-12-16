"use client";

import { Suspense, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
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
  Wallet,
  X,
} from "lucide-react";
import {
  getCustomerKind,
  isCustomerEligibleForSaleType,
  type CustomerKind,
} from "@/lib/customer-segments";
import { usePanel } from "@/components/panel-context";
import { SignaturePad } from "@/components/signature-pad";
import {
  buildCustomerWhatsAppLink,
  formatCurrency,
  formatDateTimeTR,
  formatPhoneTR,
  getDeliveryTypeTone,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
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

type SalesFilter = "aktif" | "borclu" | "odendi" | "iptal";

// Düzenleme penceresi: önce bölüm seçilir, sonra ilgili form açılır.
// Formdaki boş (undefined) alanlar kaydın mevcut değerini gösterir.
type SaleEditView = "secim" | "musteri" | "kesim";

interface CustomerEditFields {
  full_name?: string;
  phone?: string;
  tc_no?: string;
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

function SatislarContent() {
  const searchParams = useSearchParams();
  const { snapshot, loading, refresh } = usePanel();
  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const initialAnimalId = searchParams.get("animalId") || "";
  const initialCustomerId = searchParams.get("customerId") || "";

  const [filter, setFilter] = useState<SalesFilter>("aktif");
  const [search, setSearch] = useState("");

  // Yeni Satış / Kurban Atama modal state
  const [createOpen, setCreateOpen] = useState(
    () => searchParams.get("yeni") === "1"
  );
  const [selectedAnimalId, setSelectedAnimalId] = useState(initialAnimalId);
  // Satış türü: tam kurban (hayvan seçilir) veya hisse (hayvan sonra atanır)
  const [saleType, setSaleType] = useState<"tam" | "hisse">(() =>
    searchParams.get("tur") === "hisse" ? "hisse" : "tam"
  );
  // Müşteri genelde satış anında gelir: varsayılan yeni müşteri formu
  const [customerMode, setCustomerMode] = useState<"existing" | "new">(
    initialCustomerId ? "existing" : "new"
  );
  const [selectedCustomerId, setSelectedCustomerId] =
    useState(initialCustomerId);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerTc, setNewCustomerTc] = useState("");
  // Adres yalnızca canlı teslimde (hayvan müşteriye götürülecekse) sorulur
  const [deliveryAddress, setDeliveryAddress] = useState("");

  const [deliveryType, setDeliveryType] =
    useState<DeliveryType>("kesim_ve_sokum");
  // Hisse satışı: hisse tipi (tek hisse bedeli) ve adedi
  const [shareTierPrice, setShareTierPrice] = useState<number | null>(null);
  const [hisseCount, setHisseCount] = useState("1");
  const [agreedPrice, setAgreedPrice] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("nakit");
  const [saleNotes, setSaleNotes] = useState("");
  const [customerSignature, setCustomerSignature] = useState<string | null>(
    null
  );
  const [savingSale, setSavingSale] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [createdSale, setCreatedSale] = useState<SaleWithDetails | null>(null);
  const [createdAppended, setCreatedAppended] = useState(false);
  const [consolidating, setConsolidating] = useState(false);
  const [consolidateNotice, setConsolidateNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  // Tahsilat Ekle modal state
  const [paymentModalSale, setPaymentModalSale] =
    useState<SaleWithDetails | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("nakit");
  const [payNote, setPayNote] = useState("");
  const [savingPay, setSavingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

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
    const agreed = f.agreed_price ?? String(editSale.agreed_price);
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
      remaining: Math.max(0, (Number(agreed) || 0) - editSale.paid_amount),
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

  const estimatedTimePreview = useMemo(() => {
    if (!selectedAnimal) return "";
    return calculateEstimatedSlaughterTime({
      orderNo: selectedAnimal.slaughter_order_no,
      deliveryType: effectiveDeliveryType,
      settings: snapshot?.settings,
    });
  }, [selectedAnimal, effectiveDeliveryType, snapshot?.settings]);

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
    if (agreedPrice !== "") return Number(agreedPrice) || 0;
    if (saleType === "hisse") return hisseDefaultTotal;
    return selectedAnimal?.share_price ?? 0;
  }, [agreedPrice, saleType, hisseDefaultTotal, selectedAnimal]);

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

  const effectiveSelectedCustomerId = useMemo(() => {
    if (
      selectedCustomerId &&
      eligibleExistingCustomers.some((c) => c.id === selectedCustomerId)
    ) {
      return selectedCustomerId;
    }
    return eligibleExistingCustomers[0]?.id ?? "";
  }, [eligibleExistingCustomers, selectedCustomerId]);

  const filteredSales = useMemo(() => {
    const list = snapshot?.sales ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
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
          (s.customer.tc_no ?? "").includes(q) ||
          (s.animal?.ear_tag_no ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot?.sales, filter, search]);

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
    setSelectedAnimalId("");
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
      const deposit = Math.max(0, Number(depositAmount) || 0);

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
          tc_no: newCustomerTc || null,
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
      setCreatedAppended(existedBefore);
      setCreatedSale(data.sale);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : "Satış hatası.");
    } finally {
      setSavingSale(false);
    }
  }

  async function handleAddPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!paymentModalSale) return;
    setSavingPay(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/sales/${paymentModalSale.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(payAmount) || 0,
          payment_method: payMethod,
          note: payNote || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Tahsilat eklenemedi.");
      await refresh();
      setPaymentModalSale(null);
      setPayAmount("");
      setPayNote("");
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Tahsilat hatası.");
    } finally {
      setSavingPay(false);
    }
  }

  async function handleCancelSale(sale: SaleWithDetails) {
    const ok = window.confirm(
      `${sale.sale_code} (${sale.customer.full_name}) kaydını iptal edip hisseleri tekrar satışa açmak istiyor musunuz?`
    );
    if (!ok) return;
    await fetch(`/api/sales/${sale.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sale_status: "iptal" }),
    });
    if (edit?.saleId === sale.id) setEdit(null);
    await refresh();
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
        if (c.tc_no !== undefined) body.tc_no = c.tc_no || null;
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
          saleBody.agreed_price = Number(s.agreed_price) || 0;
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
    const ok = window.confirm(
      `${sale.sale_code} (${sale.customer.full_name}) satışı ve ${sale.payments.length} tahsilat kaydı KALICI olarak silinecek. Bu işlem geri alınamaz.\n\nSadece geçici olarak kaldırmak istiyorsanız "İptal" butonunu kullanın.\n\nSilmek istediğinize emin misiniz?`
    );
    if (!ok) return;
    const res = await fetch(`/api/sales/${sale.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      window.alert(data.error || "Satış silinemedi.");
      return;
    }
    if (edit?.saleId === sale.id) setEdit(null);
    await refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
            Satışlar, Kurban Atama ve Tahsilat
          </h1>
          <p className="mt-1 text-sm text-[#4E5D55]">
            Kurbanları müşterilere atayın, kesim/söküm hizmet şeklini belirleyin,
            kapora ve kalan bakiyeyi takip edip dijital PDF belge oluşturun
          </p>
        </div>

        <button
          type="button"
          onClick={openNewSaleModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
        >
          <Plus className="h-4 w-4" />
          Yeni Satış / Kurban Ata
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
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <PieChart className="h-4 w-4" />
            {consolidating
              ? "Birleştiriliyor..."
              : "Tekrarlayan Kayıtları Birleştir"}
          </button>
        </div>
      ) : null}

      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DCE3DF] bg-white p-4 md:flex-row md:items-center">
        <div
          className="inline-flex flex-wrap rounded-xl bg-[#EDF2EF] p-1"
          role="tablist"
        >
          {(
            [
              { id: "aktif", label: "Aktif Satışlar" },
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
                  ? "bg-white font-semibold text-[#111915] shadow-xs"
                  : "text-[#4E5D55] hover:text-[#111915]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5D55]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Belge no, müşteri, TC veya küpe ara..."
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-2 pl-9 pr-3 text-sm text-[#111915] placeholder:text-[#6B7A72] focus:border-[#14532D] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        {loading ? (
          <div className="p-8 text-sm text-[#4E5D55]">Yükleniyor...</div>
        ) : filteredSales.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4E5D55]">
            Bu filtrede satış kaydı bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-[#DCE3DF] bg-[#F6F8F7] text-[#4E5D55]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Belge / Müşteri</th>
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
              <tbody className="divide-y divide-[#EDF2EF]">
                {filteredSales.map((sale) => {
                  const shareLabel = getSaleShareLabel(sale);
                  const waHref = buildCustomerWhatsAppLink({
                    phone: sale.customer.phone,
                    businessName:
                      snapshot?.settings.business_name || "Mandıra",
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
                        <div className="font-bold text-[#111915]">
                          {sale.customer.full_name}
                        </div>
                        <div className="text-xs text-[#4E5D55] tabular-nums">
                          {sale.sale_code} · {formatPhoneTR(sale.customer.phone)}
                        </div>
                        {sale.created_by_name ? (
                          <div className="text-xs text-[#4E5D55]">
                            Kaydeden: {sale.created_by_name}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <div className="font-semibold text-[#111915]">
                          {sale.animal
                            ? `Küpe ${sale.animal.ear_tag_no} · ${shareLabel}`
                            : shareLabel}
                        </div>
                        <div className="mt-1">
                          {sale.animal ? (
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getDeliveryTypeTone(sale.delivery_type)}`}
                            >
                              {DELIVERY_TYPE_SHORT[sale.delivery_type]}
                            </span>
                          ) : sale.sale_type === "hisse" &&
                            sale.sale_status !== "iptal" ? (
                            <Link
                              href={`/panel/hisse-atama?saleId=${encodeURIComponent(sale.id)}`}
                              className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-1 text-[11px] font-semibold text-amber-900 transition-colors duration-150 hover:bg-amber-100"
                            >
                              <PieChart className="h-3 w-3" />
                              Hayvan ataması bekliyor · Hisse Ata
                            </Link>
                          ) : (
                            <span className="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Hayvan ataması bekliyor
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        {!sale.animal ? (
                          <div className="text-xs font-semibold text-amber-800">
                            Atama yapılınca belli olacak
                          </div>
                        ) : sale.delivery_type === "canli_teslim" ? (
                          <div className="text-xs font-semibold text-amber-800">
                            Canlı Teslim (Kesimsiz)
                          </div>
                        ) : (
                          <>
                            <div className="font-semibold text-[#14532D]">
                              {sale.animal.slaughter_day}. Gün · Sıra #
                              {sale.animal.slaughter_order_no ?? "-"}
                            </div>
                            <div className="text-xs text-[#4E5D55]">
                              {sale.computed_slaughter_time}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-[#111915] tabular-nums">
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
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {sale.sale_type === "hisse" &&
                          sale.sale_status !== "iptal" &&
                          !sale.animal_id ? (
                            <Link
                              href={`/panel/hisse-atama?saleId=${encodeURIComponent(sale.id)}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-amber-700"
                            >
                              <PieChart className="h-3.5 w-3.5" />
                              Hisse Ata
                            </Link>
                          ) : null}

                          <Link
                            href={`/belge/${sale.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            PDF Belge
                          </Link>

                          {sale.sale_status !== "iptal" &&
                          sale.remaining_amount > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModalSale(sale);
                                setPayAmount(String(sale.remaining_amount));
                                setPayNote("");
                                setPayError(null);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111915] hover:bg-[#EDF2EF]"
                            >
                              <Wallet className="h-3.5 w-3.5 text-[#14532D]" />
                              Tahsilat
                            </button>
                          ) : null}

                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#DCFCE7]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WP
                          </a>

                          <button
                            type="button"
                            onClick={() => openEditSale(sale)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111915] hover:bg-[#EDF2EF]"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#14532D]" />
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
        )}
      </div>

      {/* Yeni Satış / Kurban Atama Modalı */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-4">
              <h2 className="text-lg font-extrabold text-[#111915]">
                {createdSale
                  ? createdAppended
                    ? "Hisse Mevcut Kayda Eklendi"
                    : "Satış Kaydı ve Belge Oluşturuldu"
                  : "Yeni Satış ve Kurban Atama"}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createdSale ? (
              <div className="mt-5 space-y-5">
                <div className="flex items-start gap-3 rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#14532D]" />
                  <div className="text-sm">
                    <div className="font-bold text-[#14532D]">
                      {createdSale.sale_code}{" "}
                      {createdAppended
                        ? "kaydına eklendi"
                        : "belge numarasıyla kaydedildi"}
                    </div>
                    <div className="mt-1 text-[#111915] tabular-nums">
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
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-700"
                    >
                      <PieChart className="h-4 w-4" />
                      Hisse Ata
                    </Link>
                  ) : null}
                  <Link
                    href={`/belge/${createdSale.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0F3F22]"
                  >
                    <FileText className="h-4 w-4" />
                    PDF Belgeyi Aç ve İndir
                  </Link>
                  <a
                    href={buildCustomerWhatsAppLink({
                      phone: createdSale.customer.phone,
                      businessName:
                        snapshot?.settings.business_name || "Mandıra",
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
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#14532D] bg-white px-4 py-3 text-sm font-semibold text-[#14532D] hover:bg-[#EDF2EF]"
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
                        desc: "Müşteri hisse tipi ve adedini seçer; aynı tipteki bekleyen kayda eklenir, hayvan ataması sonra yapılır.",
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
                          setAgreedPrice("");
                          setSaleError(null);
                          if (
                            selectedCustomerId &&
                            !isCustomerEligibleForSaleType(
                              customerKindById.get(selectedCustomerId) ?? "yok",
                              opt.id
                            )
                          ) {
                            setSelectedCustomerId("");
                          }
                        }}
                        className={`rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                          checked
                            ? "border-[#14532D] bg-[#ECFDF3]"
                            : "border-[#DCE3DF] bg-white hover:bg-[#F6F8F7]"
                        }`}
                      >
                        <span className="block text-sm font-bold text-[#111915]">
                          {opt.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-[#4E5D55]">
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 1. Müşteri Seçimi */}
                <div className="space-y-3 border-t border-[#EDF2EF] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111915]">
                      1. Müşteri Seçimi
                    </span>
                    <div className="inline-flex rounded-lg bg-[#EDF2EF] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setCustomerMode("new")}
                        className={`rounded-md px-2.5 py-1 font-semibold ${
                          customerMode === "new"
                            ? "bg-white text-[#111915]"
                            : "text-[#4E5D55]"
                        }`}
                      >
                        Hızlı Yeni Müşteri
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomerMode("existing")}
                        className={`rounded-md px-2.5 py-1 font-semibold ${
                          customerMode === "existing"
                            ? "bg-white text-[#111915]"
                            : "text-[#4E5D55]"
                        }`}
                      >
                        Kayıtlı Müşteri
                      </button>
                    </div>
                  </div>

                  {customerMode === "existing" ? (
                    eligibleExistingCustomers.length > 0 ? (
                      <div className="space-y-2">
                        <select
                          required
                          value={effectiveSelectedCustomerId}
                          onChange={(e) =>
                            setSelectedCustomerId(e.target.value)
                          }
                          className="w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2.5 text-sm focus:border-[#14532D] focus:outline-none"
                        >
                          {eligibleExistingCustomers.map((c) => {
                            const kind = customerKindById.get(c.id) ?? "yok";
                            const typeTag =
                              kind === "hisse"
                                ? " · Hisse Müşterisi"
                                : kind === "tam"
                                  ? " · Tam Kurban Müşterisi"
                                  : kind === "karma"
                                    ? " · Karma"
                                    : "";
                            return (
                              <option key={c.id} value={c.id}>
                                {c.full_name} · {formatPhoneTR(c.phone)}
                                {c.tc_no ? ` · TC ${c.tc_no}` : ""}
                                {typeTag}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-xs leading-relaxed text-[#4E5D55]">
                          Listede bu satış türüne uygun müşteriler görünür;
                          hisse ve tam kurban müşterileri birbirine
                          karıştırılmaz.
                        </p>
                      </div>
                    ) : (
                      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900">
                        Bu satış türü için uygun kayıtlı müşteri yok. Aynı kişi
                        farklı türde kayıtlıysa karıştırmamak için farklı adla
                        &quot;Hızlı Yeni Müşteri&quot; oluşturun.
                      </p>
                    )
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        required
                        type="text"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        placeholder="Ad Soyad *"
                        className="rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                      />
                      <input
                        required
                        type="tel"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="Telefon (05XX...) *"
                        className="rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={11}
                        value={newCustomerTc}
                        onChange={(e) =>
                          setNewCustomerTc(
                            e.target.value.replace(/\D/g, "").slice(0, 11)
                          )
                        }
                        placeholder="TC Kimlik No (11 hane)"
                        className="rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none sm:col-span-2"
                      />
                      <p className="text-xs leading-relaxed text-[#4E5D55] sm:col-span-2">
                        Müşteri kaydı yalnızca bu satış kaydedildiğinde
                        otomatik oluşturulur; ayrı müşteri ekleme ekranı yoktur.
                      </p>
                    </div>
                  )}
                </div>

                {saleType === "hisse" ? (
                  <>
                    {/* 2. Hisse Tipi */}
                    <div className="space-y-2.5 border-t border-[#EDF2EF] pt-4">
                      <span className="text-sm font-semibold text-[#111915]">
                        2. Hisse Tipi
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
                                setAgreedPrice("");
                              }}
                              className={`rounded-xl border p-3.5 text-left transition-colors duration-150 ${
                                checked
                                  ? "border-[#14532D] bg-[#ECFDF3]"
                                  : "border-[#DCE3DF] bg-white hover:bg-[#F6F8F7]"
                              }`}
                            >
                              <span className="block text-base font-extrabold text-[#111915] tabular-nums">
                                {formatCurrency(tier.price)}
                              </span>
                              <span className="mt-0.5 block text-xs text-[#4E5D55]">
                                {tier.target_meat_kg
                                  ? `Hisse başı yaklaşık ${tier.target_meat_kg} kg et hedeflenir`
                                  : "Tek hisse bedeli"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Hisse Adedi */}
                    <div className="space-y-2.5 border-t border-[#EDF2EF] pt-4">
                      <label className="block text-sm font-semibold text-[#111915]">
                        3. Hisse Adedi
                      </label>
                      <div className="flex flex-wrap items-center gap-3">
                        <select
                          value={String(hisseCountNumber)}
                          onChange={(e) => {
                            setHisseCount(e.target.value);
                            setAgreedPrice("");
                          }}
                          className="w-28 rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                        >
                          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                            <option key={n} value={n}>
                              {n} Hisse
                            </option>
                          ))}
                        </select>
                        {shareTierPrice ? (
                          <span className="text-sm text-[#4E5D55] tabular-nums">
                            {hisseCountNumber} × {formatCurrency(shareTierPrice)} ={" "}
                            <strong className="text-[#111915]">
                              {formatCurrency(hisseDefaultTotal)}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-sm text-[#4E5D55]">
                            Önce hisse tipini seçin
                          </span>
                        )}
                      </div>
                      <p className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-3.5 py-2.5 text-xs leading-relaxed text-[#4E5D55]">
                        Hayvan şimdi seçilmez. Hisse dağıtımı hayvanların
                        kilosuna göre bayrama yakın yapılır; birden fazla hisse
                        alan müşterinin hisseleri aynı hayvana atanır. Aynı
                        müşterinin bu tipte bekleyen bir kaydı varsa yeni kod
                        açılmaz; hisseler mevcut kayda eklenir. Belgede kesim
                        bilgisi atamaya kadar &quot;Hayvan ataması yapılınca
                        bildirilecek&quot; olarak görünür.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    {/* 2. Kesim ve Teslim Hizmet Şekli */}
                    <div className="space-y-2.5 border-t border-[#EDF2EF] pt-4">
                      <span className="text-sm font-semibold text-[#111915]">
                        2. Kesim ve Teslim Şekli
                      </span>

                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {DELIVERY_OPTIONS.map((opt) => {
                          const checked = deliveryType === opt;
                          return (
                            <label
                              key={opt}
                              className={`flex cursor-pointer flex-col rounded-xl border p-3 transition-colors duration-150 ${
                                checked
                                  ? "border-[#14532D] bg-[#ECFDF3]"
                                  : "border-[#DCE3DF] bg-white hover:bg-[#F6F8F7]"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="delivery_type"
                                  value={opt}
                                  checked={checked}
                                  onChange={() => setDeliveryType(opt)}
                                  className="h-4 w-4 accent-[#14532D]"
                                />
                                <span className="text-xs font-bold text-[#111915]">
                                  {DELIVERY_TYPE_SHORT[opt]}
                                </span>
                              </div>
                              <span className="mt-1.5 text-[11px] leading-snug text-[#4E5D55]">
                                {DELIVERY_TYPE_DESCRIPTIONS[opt]}
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {deliveryType === "canli_teslim" ? (
                        <div>
                          <label className="block text-sm font-medium text-[#111915]">
                            Teslimat Adresi{" "}
                            <span className="font-normal text-[#4E5D55]">
                              (canlı teslim için)
                            </span>
                          </label>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Hayvanın götürüleceği adres"
                            className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                          />
                        </div>
                      ) : null}
                    </div>

                    {/* 3. Kurbanlık Seçimi */}
                    <div className="space-y-3 border-t border-[#EDF2EF] pt-4">
                      <label className="block text-sm font-semibold text-[#111915]">
                        3. Kurbanlık Seçimi (Satışa açık tam kurbanlar)
                      </label>
                      <select
                        required
                        value={selectedAnimal?.id || ""}
                        onChange={(e) => {
                          setSelectedAnimalId(e.target.value);
                          setAgreedPrice("");
                        }}
                        className="w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2.5 text-sm focus:border-[#14532D] focus:outline-none"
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
                            {a.live_weight_kg ? ` · ${a.live_weight_kg} kg` : ""}
                          </option>
                        ))}
                      </select>

                      {selectedAnimal ? (
                        <div className="flex flex-col gap-3.5 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-3.5 sm:flex-row sm:items-center">
                          <div className="shrink-0 overflow-hidden rounded-lg border border-[#C6D2CB] bg-[#EDF2EF] sm:w-40">
                            {selectedAnimal.photo_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={selectedAnimal.photo_url}
                                alt={`Küpe No ${selectedAnimal.ear_tag_no}`}
                                className="aspect-[4/3] w-full object-cover"
                              />
                            ) : (
                              <div className="flex aspect-[4/3] items-center justify-center text-xs text-[#4E5D55]">
                                Fotoğraf yok
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div className="font-extrabold text-[#111915] tabular-nums">
                                {selectedAnimal.ear_tag_no}
                              </div>
                              <div className="font-bold text-[#14532D] tabular-nums">
                                {formatCurrency(selectedAnimal.share_price)}
                              </div>
                            </div>

                            <div className="text-xs text-[#4E5D55]">
                              {SPECIES_LABELS[selectedAnimal.species]} ·{" "}
                              {selectedAnimal.breed}
                              {selectedAnimal.pen_no
                                ? ` · ${selectedAnimal.pen_no}`
                                : ""}
                            </div>

                            <div className="grid grid-cols-2 gap-2 border-t border-[#DCE3DF] pt-2 text-xs tabular-nums">
                              <div>
                                <span className="text-[#4E5D55]">Canlı Kilo: </span>
                                <strong className="text-[#111915]">
                                  {selectedAnimal.live_weight_kg
                                    ? `${selectedAnimal.live_weight_kg} kg`
                                    : "-"}
                                </strong>
                              </div>
                              <div>
                                <span className="text-[#4E5D55]">Karkas: </span>
                                <strong className="text-[#111915]">
                                  {selectedAnimal.estimated_meat_kg
                                    ? `${selectedAnimal.estimated_meat_kg} kg`
                                    : "-"}
                                </strong>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : null}

                      {selectedAnimal ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-3.5 py-2.5 text-xs tabular-nums">
                          <span className="inline-flex items-center gap-1.5 text-[#4E5D55]">
                            <Clock className="h-3.5 w-3.5 text-[#14532D]" />
                            Belgeye yazılacak tahmini kesim zamanı:
                          </span>
                          <strong className="font-bold text-[#14532D]">
                            {estimatedTimePreview}
                          </strong>
                        </div>
                      ) : null}
                    </div>

                  </>
                )}

                {/* 4. Fiyat ve Kapora (iki türde de) */}
                <div className="grid gap-4 border-t border-[#EDF2EF] pt-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Anlaşılan Tutar (₺) *
                    </label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={
                        agreedPrice === ""
                          ? String(effectiveAgreedPrice)
                          : agreedPrice
                      }
                      onChange={(e) => setAgreedPrice(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Verilen Kapora (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={effectiveAgreedPrice}
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      placeholder="0"
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F8F7] px-4 py-3 text-sm tabular-nums">
                  <span className="text-[#4E5D55]">
                    Hesaplanan Kalan Miktar:
                  </span>
                  <strong className="text-lg font-extrabold text-[#B91C1C]">
                    {formatCurrency(
                      Math.max(
                        0,
                        effectiveAgreedPrice - (Number(depositAmount) || 0)
                      )
                    )}
                  </strong>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Ödeme Yöntemi
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(e.target.value as PaymentMethod)
                      }
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                    >
                      <option value="nakit">Nakit</option>
                      <option value="iban_havale">IBAN / Havale</option>
                      <option value="kredi_karti">Kredi Kartı</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Satış Notu
                    </label>
                    <input
                      type="text"
                      value={saleNotes}
                      onChange={(e) => setSaleNotes(e.target.value)}
                      placeholder="Örn. Kalan ödeme bayram sabahı alınacak"
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>

                <SignaturePad
                  label="Müşteri Dijital İmzası (Yüz yüze satışta isteğe bağlı)"
                  value={customerSignature}
                  onChange={setCustomerSignature}
                />

                <div className="flex justify-end gap-2.5 border-t border-[#DCE3DF] pt-4">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55] hover:bg-[#EDF2EF]"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={
                      savingSale ||
                      (saleType === "tam" ? !selectedAnimal : !shareTierPrice)
                    }
                    className="rounded-xl bg-[#14532D] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
                  >
                    {savingSale
                      ? "Kaydediliyor..."
                      : "Satışı Kaydet ve Belge Üret"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Satış Düzenle Modalı */}
      {edit && editSale ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#DCE3DF] bg-white shadow-xl">
            {/* Başlık */}
            <div className="flex items-start justify-between gap-3 border-b border-[#DCE3DF] px-6 py-4">
              <div className="flex min-w-0 items-start gap-2">
                {edit.view !== "secim" ? (
                  <button
                    type="button"
                    onClick={() => setEditView("secim")}
                    aria-label="Geri"
                    className="-ml-2 mt-0.5 rounded-lg p-1 text-[#4E5D55] hover:bg-[#EDF2EF]"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                ) : null}
                <div className="min-w-0">
                  <h2 className="text-lg font-extrabold text-[#111915]">
                    {edit.view === "musteri"
                      ? "Müşteri Bilgilerini Güncelle"
                      : edit.view === "kesim"
                        ? "Kesim Bilgilerini Güncelle"
                        : "Satışı Düzenle"}
                  </h2>
                  <p className="truncate text-xs text-[#4E5D55] tabular-nums">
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
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 1) Bölüm seçimi */}
            {edit.view === "secim" ? (
              <div className="space-y-5 px-6 py-5">
                <p className="text-sm text-[#4E5D55]">
                  Neyi güncellemek istiyorsunuz?
                </p>

                <div className="grid gap-3">
                  <button
                    type="button"
                    onClick={() => setEditView("musteri")}
                    className="group flex items-center gap-4 rounded-xl border border-[#DCE3DF] bg-white p-4 text-left transition-colors duration-150 hover:border-[#14532D] hover:bg-[#F6F8F7]"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#14532D]">
                      <UserRound className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-[#111915]">
                        Müşteri Bilgilerini Güncelle
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-[#4E5D55]">
                        Ad soyad, telefon, TC ve not. Müşteriler
                        sayfasında ve bu müşterinin tüm belgelerinde güncellenir.
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#4E5D55] transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditView("kesim")}
                    className="group flex items-center gap-4 rounded-xl border border-[#DCE3DF] bg-white p-4 text-left transition-colors duration-150 hover:border-[#14532D] hover:bg-[#F6F8F7]"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#14532D]">
                      <CalendarClock className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-[#111915]">
                        Kesim Bilgilerini Güncelle
                      </span>
                      <span className="mt-0.5 block text-xs leading-snug text-[#4E5D55]">
                        Kesim günü, sıra no, saat, teslim şekli, hisse ve tutar.
                        Özet, kesim sırası ve belgelere otomatik yansır.
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#4E5D55] transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>

                {/* Kayıt işlemleri */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF2EF] pt-4">
                  <span className="text-xs font-semibold text-[#4E5D55]">
                    Kayıt işlemleri
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {editSale.sale_status !== "iptal" ? (
                      <button
                        type="button"
                        onClick={() => handleCancelSale(editSale)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DF] px-3 py-1.5 text-xs font-semibold text-[#4E5D55] hover:bg-[#F6F8F7]"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        İptal Et / Arşivle
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleDeleteSale(editSale)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Kalıcı Sil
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
                  <label className="block text-sm font-medium text-[#111915]">
                    Ad Soyad
                  </label>
                  <input
                    required
                    type="text"
                    value={edit.customer.full_name ?? editSale.customer.full_name}
                    onChange={(e) => updateCustomerField("full_name", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Telefon
                    </label>
                    <input
                      required
                      type="tel"
                      value={edit.customer.phone ?? editSale.customer.phone}
                      onChange={(e) => updateCustomerField("phone", e.target.value)}
                      placeholder="05XX XXX XX XX"
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      TC Kimlik No
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={11}
                      value={edit.customer.tc_no ?? editSale.customer.tc_no ?? ""}
                      onChange={(e) =>
                        updateCustomerField(
                          "tc_no",
                          e.target.value.replace(/\D/g, "").slice(0, 11)
                        )
                      }
                      placeholder="11 hane"
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>

                {editSale.delivery_type === "canli_teslim" ? (
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Teslimat Adresi{" "}
                      <span className="font-normal text-[#4E5D55]">
                        (canlı teslim için)
                      </span>
                    </label>
                    <input
                      type="text"
                      value={edit.customer.address ?? editSale.customer.address ?? ""}
                      onChange={(e) => updateCustomerField("address", e.target.value)}
                      placeholder="Hayvanın götürüleceği adres"
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Müşteri Notu
                  </label>
                  <textarea
                    rows={2}
                    value={edit.customer.notes ?? editSale.customer.notes ?? ""}
                    onChange={(e) => updateCustomerField("notes", e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                {(() => {
                  const otherCount = (snapshot?.sales ?? []).filter(
                    (s) =>
                      s.customer_id === editSale.customer_id && s.id !== editSale.id
                  ).length;
                  return otherCount > 0 ? (
                    <p className="rounded-xl bg-[#F6F8F7] px-3.5 py-2.5 text-xs text-[#4E5D55]">
                      Bu müşterinin {otherCount} satışı daha var; değişiklik
                      hepsinde görünecek.
                    </p>
                  ) : null;
                })()}

                <div className="flex justify-end gap-2.5 border-t border-[#DCE3DF] pt-4">
                  <button
                    type="button"
                    onClick={() => setEditView("secim")}
                    className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55] hover:bg-[#EDF2EF]"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-xl bg-[#14532D] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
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
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#4E5D55]">
                    Kesim Sırası
                  </h3>

                  {editSale.animal.sale_mode === "tekil" ? (
                    <div>
                      <label className="block text-sm font-medium text-[#111915]">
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
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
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
                          <label className="block text-sm font-medium text-[#111915]">
                            Kesim Günü
                          </label>
                          <select
                            value={slaughterView.day}
                            onChange={(e) =>
                              updateSlaughterField("slaughter_day", e.target.value)
                            }
                            className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                          >
                            {SLAUGHTER_DAYS.map((d) => (
                              <option key={d} value={String(d)}>
                                Bayramın {d}. Günü
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-[#111915]">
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
                            className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[#111915]">
                          Özel Kesim Saati{" "}
                          <span className="font-normal text-[#4E5D55]">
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
                          className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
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

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-3.5 py-2.5 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-[#4E5D55]">
                      <Clock className="h-3.5 w-3.5 text-[#14532D]" />
                      Belgede görünecek saat
                    </span>
                    <strong className="text-right font-bold text-[#14532D]">
                      {slaughterView.previewTime}
                    </strong>
                  </div>

                  {editSale.animal.sale_mode === "hisseli" ? (
                    <p className="text-xs text-[#4E5D55]">
                      Bu kurban hisseli: kesim günü ve sırası, bu kurbandaki tüm
                      hissedarların belgesinde değişir.
                    </p>
                  ) : null}
                </section>
                )}

                {/* Hisse ve tutar */}
                <section className="space-y-3 border-t border-[#EDF2EF] pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#4E5D55]">
                    Hisse ve Tutar
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-[#111915]">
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
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums disabled:bg-[#F6F8F7] disabled:text-[#4E5D55] focus:border-[#14532D] focus:outline-none"
                      />
                      <p className="mt-1 text-xs text-[#4E5D55]">
                        {editSale.animal?.sale_mode === "tekil"
                          ? "Tam kurban"
                          : `En fazla ${editMaxShares} hisse`}
                      </p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#111915]">
                        Anlaşılan Tutar (₺)
                      </label>
                      <input
                        type="number"
                        min={editSale.paid_amount}
                        value={slaughterView.agreed}
                        onChange={(e) =>
                          updateSlaughterField("agreed_price", e.target.value)
                        }
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F8F7] px-4 py-3 text-sm tabular-nums">
                    <span className="text-[#4E5D55]">
                      Ödenen:{" "}
                      <strong className="text-[#15803D]">
                        {formatCurrency(editSale.paid_amount)}
                      </strong>
                    </span>
                    <span className="text-[#4E5D55]">
                      Kalan:{" "}
                      <strong className="text-[#B91C1C]">
                        {formatCurrency(slaughterView.remaining)}
                      </strong>
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Satış Notu
                    </label>
                    <input
                      type="text"
                      value={slaughterView.saleNotes}
                      onChange={(e) =>
                        updateSlaughterField("sale_notes", e.target.value)
                      }
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </section>

                <div className="flex justify-end gap-2.5 border-t border-[#DCE3DF] pt-4">
                  <button
                    type="button"
                    onClick={() => setEditView("secim")}
                    className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55] hover:bg-[#EDF2EF]"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-xl bg-[#14532D] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
                  >
                    {savingEdit ? "Kaydediliyor..." : "Kesim Bilgilerini Kaydet"}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Tahsilat Ekle Modalı */}
      {paymentModalSale ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#111915]">
                  Tahsilat Ekle
                </h2>
                <p className="text-xs text-[#4E5D55] tabular-nums">
                  {paymentModalSale.sale_code} ·{" "}
                  {paymentModalSale.customer.full_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalSale(null)}
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-[#F6F8F7] p-3 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#4E5D55]">Kalan Bakiye:</span>
                <strong className="text-[#B91C1C]">
                  {formatCurrency(paymentModalSale.remaining_amount)}
                </strong>
              </div>
            </div>

            {paymentModalSale.payments.length > 0 ? (
              <div className="mt-4 space-y-1.5">
                <div className="text-xs font-semibold text-[#4E5D55]">
                  Önceki Ödemeler
                </div>
                {paymentModalSale.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between border-b border-[#EDF2EF] py-1.5 text-xs tabular-nums"
                  >
                    <span>
                      {PAYMENT_TYPE_LABELS[p.payment_type]} (
                      {PAYMENT_METHOD_LABELS[p.payment_method]}) ·{" "}
                      {formatDateTimeTR(p.paid_at)}
                    </span>
                    <strong className="text-[#15803D]">
                      {formatCurrency(p.amount)}
                    </strong>
                  </div>
                ))}
              </div>
            ) : null}

            <form onSubmit={handleAddPayment} className="mt-4 space-y-3.5">
              {payError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-800">
                  {payError}
                </div>
              ) : null}

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Tahsil Edilen Tutar (₺) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Ödeme Yöntemi
                </label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as PaymentMethod)
                  }
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                >
                  <option value="nakit">Nakit</option>
                  <option value="iban_havale">IBAN / Havale</option>
                  <option value="kredi_karti">Kredi Kartı</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Açıklama
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Örn. Kalan bakiye elden alındı"
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalSale(null)}
                  className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55]"
                >
                  Kapat
                </button>
                <button
                  type="submit"
                  disabled={savingPay}
                  className="rounded-xl bg-[#14532D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {savingPay ? "Kaydediliyor..." : "Tahsilatı Kaydet"}
                </button>
              </div>
            </form>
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
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
          Satış ekranı yükleniyor...
        </div>
      }
    >
      <SatislarContent />
    </Suspense>
  );
}
