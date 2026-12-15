"use client";

import { Suspense, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  MessageCircle,
  Plus,
  Search,
  Wallet,
  X,
} from "lucide-react";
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

const DELIVERY_OPTIONS: DeliveryType[] = [
  "kesim_ve_sokum",
  "sadece_kesim",
  "canli_teslim",
];

function SatislarContent() {
  const searchParams = useSearchParams();
  const { snapshot, loading, refresh, staffName } = usePanel();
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
  const [customerMode, setCustomerMode] = useState<"existing" | "new">(
    "existing"
  );
  const [selectedCustomerId, setSelectedCustomerId] =
    useState(initialCustomerId);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerTc, setNewCustomerTc] = useState("");
  const [newCustomerAddress, setNewCustomerAddress] = useState("");

  const [shareCount, setShareCount] = useState("1");
  const [deliveryType, setDeliveryType] =
    useState<DeliveryType>("kesim_ve_sokum");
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

  // Tahsilat Ekle modal state
  const [paymentModalSale, setPaymentModalSale] =
    useState<SaleWithDetails | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("nakit");
  const [payNote, setPayNote] = useState("");
  const [savingPay, setSavingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const openAnimals = useMemo(
    () => (snapshot?.animals ?? []).filter((a) => a.available_shares > 0),
    [snapshot?.animals]
  );

  const selectedAnimal = useMemo(() => {
    const id = selectedAnimalId || openAnimals[0]?.id || "";
    return openAnimals.find((a) => a.id === id) ?? null;
  }, [openAnimals, selectedAnimalId]);

  const effectiveDeliveryType: DeliveryType =
    selectedAnimal?.sale_mode === "hisseli" ? "kesim_ve_sokum" : deliveryType;

  const estimatedTimePreview = useMemo(() => {
    if (!selectedAnimal) return "";
    return calculateEstimatedSlaughterTime({
      orderNo: selectedAnimal.slaughter_order_no,
      deliveryType: effectiveDeliveryType,
      settings: snapshot?.settings,
    });
  }, [selectedAnimal, effectiveDeliveryType, snapshot?.settings]);

  const effectiveAgreedPrice = useMemo(() => {
    if (agreedPrice !== "") return Number(agreedPrice) || 0;
    if (!selectedAnimal) return 0;
    const count = Math.min(
      selectedAnimal.available_shares,
      Math.max(1, Number(shareCount) || 1)
    );
    return selectedAnimal.share_price * count;
  }, [agreedPrice, selectedAnimal, shareCount]);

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
          s.animal.ear_tag_no.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot?.sales, filter, search]);

  function openNewSaleModal() {
    setCreatedSale(null);
    setSaleError(null);
    setAgreedPrice("");
    setDepositAmount("");
    setShareCount("1");
    setDeliveryType("kesim_ve_sokum");
    setSaleNotes("");
    setCustomerSignature(null);
    setCreateOpen(true);
  }

  async function handleCreateSale(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAnimal) {
      setSaleError("Satışa uygun boş hisseli kurbanlık bulunamadı.");
      return;
    }

    setSavingSale(true);
    setSaleError(null);

    try {
      const shares = Math.min(
        selectedAnimal.available_shares,
        Math.max(1, Number(shareCount) || 1)
      );
      const total = effectiveAgreedPrice;
      const deposit = Math.max(0, Number(depositAmount) || 0);

      const payload: Record<string, unknown> = {
        animal_id: selectedAnimal.id,
        share_count: shares,
        delivery_type: effectiveDeliveryType,
        agreed_price: total,
        deposit_amount: deposit,
        payment_method: paymentMethod,
        customer_signature: customerSignature,
        created_by_name: staffName,
        notes: saleNotes || null,
      };

      if (customerMode === "new") {
        payload.new_customer = {
          full_name: newCustomerName,
          phone: newCustomerPhone,
          tc_no: newCustomerTc || null,
          address: newCustomerAddress || null,
        };
      } else {
        payload.customer_id =
          selectedCustomerId || snapshot?.customers[0]?.id || "";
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

      await refresh();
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
          received_by: staffName,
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
                  const shareLabel =
                    sale.animal.sale_mode === "tekil"
                      ? "Tam Kurban"
                      : `${sale.share_count} / ${sale.animal.total_shares} Hisse`;
                  const waHref = buildCustomerWhatsAppLink({
                    phone: sale.customer.phone,
                    businessName:
                      snapshot?.settings.business_name || "Mandıra",
                    customerName: sale.customer.full_name,
                    saleCode: sale.sale_code,
                    earTagNo: sale.animal.ear_tag_no,
                    shareLabel,
                    deliveryType: sale.delivery_type,
                    slaughterDay: sale.animal.slaughter_day,
                    slaughterOrderNo: sale.animal.slaughter_order_no,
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
                          {sale.animal.ear_tag_no} ({shareLabel})
                        </div>
                        <div className="mt-1">
                          <span
                            className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${getDeliveryTypeTone(sale.delivery_type)}`}
                          >
                            {DELIVERY_TYPE_SHORT[sale.delivery_type]}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        {sale.delivery_type === "canli_teslim" ? (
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

                          {sale.sale_status !== "iptal" ? (
                            <button
                              type="button"
                              onClick={() => handleCancelSale(sale)}
                              className="rounded-lg px-2 py-1.5 text-xs font-medium text-[#4E5D55] hover:bg-red-50 hover:text-red-700"
                            >
                              İptal
                            </button>
                          ) : null}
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
                  ? "Satış Kaydı ve Belge Oluşturuldu"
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
                      {createdSale.sale_code} belge numarasıyla kaydedildi
                    </div>
                    <div className="mt-1 text-[#111915] tabular-nums">
                      {createdSale.customer.full_name} ·{" "}
                      {createdSale.animal.ear_tag_no} ·{" "}
                      {DELIVERY_TYPE_LABELS[createdSale.delivery_type]} ·{" "}
                      {createdSale.computed_slaughter_time} · Kalan:{" "}
                      <strong>
                        {formatCurrency(createdSale.remaining_amount)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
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
                      earTagNo: createdSale.animal.ear_tag_no,
                      shareLabel:
                        createdSale.animal.sale_mode === "tekil"
                          ? "Tam Kurban"
                          : `${createdSale.share_count} / ${createdSale.animal.total_shares} Hisse`,
                      deliveryType: createdSale.delivery_type,
                      slaughterDay: createdSale.animal.slaughter_day,
                      slaughterOrderNo: createdSale.animal.slaughter_order_no,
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

                <div>
                  <label className="block text-sm font-semibold text-[#111915]">
                    1. Kurbanlık Seçimi (Boş hissesi olanlar)
                  </label>
                  <select
                    required
                    value={selectedAnimal?.id || ""}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedAnimalId(nextId);
                      setShareCount("1");
                      setAgreedPrice("");
                      const found = openAnimals.find((a) => a.id === nextId);
                      setDeliveryType(
                        found?.sale_mode === "tekil"
                          ? found.delivery_type
                          : "kesim_ve_sokum"
                      );
                    }}
                    className="mt-1.5 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2.5 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    {openAnimals.length === 0 ? (
                      <option value="">Satışa uygun boş kurbanlık yok</option>
                    ) : (
                      openAnimals.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.ear_tag_no} · {a.breed} (
                          {a.sale_mode === "tekil"
                            ? "Tekil"
                            : `${a.available_shares}/${a.total_shares} boş`}
                          ) · {formatCurrency(a.share_price)}
                          {a.slaughter_order_no != null
                            ? ` · ${a.slaughter_day}. Gün #${a.slaughter_order_no}`
                            : " · Canlı Teslim"}
                        </option>
                      ))
                    )}
                  </select>

                  {selectedAnimal ? (
                    <div className="mt-3 flex flex-col gap-3.5 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-3.5 sm:flex-row sm:items-center">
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
                            {selectedAnimal.sale_mode === "hisseli"
                              ? " / hisse"
                              : " (tam)"}
                          </div>
                        </div>

                        <div className="text-xs text-[#4E5D55]">
                          {SPECIES_LABELS[selectedAnimal.species]} ·{" "}
                          {selectedAnimal.breed}
                          {selectedAnimal.pen_no
                            ? ` · ${selectedAnimal.pen_no}`
                            : ""}
                        </div>

                        <div className="grid grid-cols-2 gap-2 border-t border-[#DCE3DF] pt-2 text-xs tabular-nums sm:grid-cols-3">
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
                          <div className="col-span-2 sm:col-span-1">
                            <span className="text-[#4E5D55]">Durum: </span>
                            <strong className="text-[#14532D]">
                              {selectedAnimal.sale_mode === "tekil"
                                ? "Tekil (Satışa Açık)"
                                : `${selectedAnimal.available_shares} / ${selectedAnimal.total_shares} hisse boş`}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* 2. Müşteri Seçimi */}
                <div className="space-y-3 border-t border-[#EDF2EF] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111915]">
                      2. Müşteri Seçimi
                    </span>
                    <div className="inline-flex rounded-lg bg-[#EDF2EF] p-0.5 text-xs">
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
                    </div>
                  </div>

                  {customerMode === "existing" ? (
                    <select
                      required
                      value={
                        selectedCustomerId || snapshot?.customers[0]?.id || ""
                      }
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2.5 text-sm focus:border-[#14532D] focus:outline-none"
                    >
                      {(snapshot?.customers ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} · {formatPhoneTR(c.phone)}
                          {c.tc_no ? ` · TC ${c.tc_no}` : ""}
                        </option>
                      ))}
                    </select>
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
                        className="rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={newCustomerAddress}
                        onChange={(e) => setNewCustomerAddress(e.target.value)}
                        placeholder="Adres / İlçe"
                        className="rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {/* 3. Kesim ve Teslim Hizmet Şekli */}
                <div className="space-y-2.5 border-t border-[#EDF2EF] pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111915]">
                      3. Kesim ve Teslim Şekli
                    </span>
                    {selectedAnimal?.sale_mode === "hisseli" ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D]">
                        <Lock className="h-3.5 w-3.5" />
                        Hisseli kurbanda otomatik
                      </span>
                    ) : null}
                  </div>

                  {selectedAnimal?.sale_mode === "hisseli" ? (
                    <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] p-3.5 text-sm">
                      <div className="font-bold text-[#14532D]">
                        Kesim ve Söküm Dahil
                      </div>
                      <p className="mt-0.5 text-xs text-[#4E5D55]">
                        Hisseli büyükbaş kurbanlar otomatik olarak kesim ve
                        söküm dahil kapsamında işlenir.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      {DELIVERY_OPTIONS.map((opt) => {
                        const checked = effectiveDeliveryType === opt;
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
                  )}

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

                {/* 4. Fiyat ve Kapora */}
                <div className="grid gap-4 border-t border-[#EDF2EF] pt-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Hisse Adedi
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={selectedAnimal?.available_shares ?? 1}
                      disabled={selectedAnimal?.sale_mode === "tekil"}
                      value={
                        selectedAnimal?.sale_mode === "tekil" ? "1" : shareCount
                      }
                      onChange={(e) => {
                        setShareCount(e.target.value);
                        setAgreedPrice("");
                      }}
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums disabled:bg-[#F6F8F7] focus:border-[#14532D] focus:outline-none"
                    />
                  </div>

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
                    disabled={savingSale || !selectedAnimal}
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
