"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Edit3,
  Phone,
  PieChart,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import {
  CUSTOMER_KIND_LABELS,
  getCustomerKind,
  type CustomerKind,
} from "@/lib/customer-segments";
import {
  formatCurrency,
  formatPhoneTR,
  getSaleShareLabel,
} from "@/lib/format";
import type { Customer } from "@/types/mandira";

interface CustomerFormState {
  id: string | null;
  full_name: string;
  phone: string;
  notes: string;
}

type CustomerTab = "all" | CustomerKind;

function emptyCustomerForm(): CustomerFormState {
  return {
    id: null,
    full_name: "",
    phone: "",
    notes: "",
  };
}

function kindBadgeClass(kind: CustomerKind): string {
  switch (kind) {
    case "hisse":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "tam":
      return "border-sky-200 bg-sky-50 text-sky-900";
    case "karma":
      return "border-violet-200 bg-violet-50 text-violet-900";
    case "yok":
      return "border-red-200 bg-red-50 text-red-800";
  }
}

export default function MusterilerPage() {
  const { snapshot, loading, refresh } = usePanel();
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<CustomerTab>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CustomerFormState>(emptyCustomerForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const allRows = useMemo(() => {
    const customers = snapshot?.customers ?? [];
    const sales = snapshot?.sales ?? [];

    return customers.map((customer) => {
      const customerSales = sales.filter(
        (s) => s.customer_id === customer.id && s.sale_status !== "iptal"
      );
      const totalAgreed = customerSales.reduce(
        (acc, s) => acc + s.agreed_price,
        0
      );
      const totalRemaining = customerSales.reduce(
        (acc, s) => acc + s.remaining_amount,
        0
      );
      const pendingShareSales = customerSales.filter(
        (s) => s.sale_type === "hisse" && !s.animal_id
      );
      const assignedShareSales = customerSales.filter(
        (s) => s.sale_type === "hisse" && Boolean(s.animal_id)
      );
      return {
        customer,
        kind: getCustomerKind(customerSales),
        sales: customerSales,
        totalAgreed,
        totalRemaining,
        pendingShareSales,
        assignedShareSales,
      };
    });
  }, [snapshot?.customers, snapshot?.sales]);

  const counts = useMemo(() => {
    const result: Record<CustomerKind, number> = {
      hisse: 0,
      tam: 0,
      karma: 0,
      yok: 0,
    };
    for (const row of allRows) result[row.kind] += 1;
    return result;
  }, [allRows]);

  const tabs: Array<{ id: CustomerTab; label: string; count: number }> = [
    { id: "all", label: "Tümü", count: allRows.length },
    { id: "hisse", label: "Hisse Müşterileri", count: counts.hisse },
    { id: "tam", label: "Normal Müşteriler", count: counts.tam },
  ];
  if (counts.karma > 0) {
    tabs.push({ id: "karma", label: "Karma", count: counts.karma });
  }
  if (counts.yok > 0) {
    tabs.push({ id: "yok", label: "Satışsız Kayıtlar", count: counts.yok });
  }

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter(({ customer, kind }) => {
      if (activeTab !== "all" && kind !== activeTab) return false;
      if (!q) return true;
      return (
        customer.full_name.toLowerCase().includes(q) ||
        customer.phone.includes(q)
      );
    });
  }, [allRows, activeTab, search]);

  const hisseSummary = useMemo(() => {
    const hisseRows = allRows.filter((row) => row.kind === "hisse");
    let pendingSales = 0;
    let pendingShares = 0;
    let assignedRecords = 0;
    for (const row of hisseRows) {
      pendingSales += row.pendingShareSales.length;
      pendingShares += row.pendingShareSales.reduce(
        (acc, sale) => acc + sale.share_count,
        0
      );
      assignedRecords += row.assignedShareSales.length;
    }
    return {
      customers: hisseRows.length,
      pendingSales,
      pendingShares,
      assignedRecords,
    };
  }, [allRows]);

  function openEdit(c: Customer) {
    setForm({
      id: c.id,
      full_name: c.full_name,
      phone: c.phone,
      notes: c.notes ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.id) return;
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch(`/api/customers/${form.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: form.full_name,
          phone: form.phone,
          notes: form.notes || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Müşteri kaydedilemedi.");
      await refresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Kayıt hatası.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c: Customer) {
    const linked = (snapshot?.sales ?? []).filter((s) => s.customer_id === c.id);
    if (linked.length > 0) {
      window.alert(
        `${c.full_name} adına kayıtlı ${linked.length} satış var (${linked
          .map((s) => s.sale_code)
          .join(", ")}).\n\nMüşteriyi silmeden önce Satışlar sayfasından bu satışları silin veya "Düzenle" ile başka bir müşteriye aktarın.`
      );
      return;
    }
    const ok = window.confirm(
      `${c.full_name} müşteri kaydı KALICI olarak silinecek. Bu işlem geri alınamaz.\n\nSilmek istediğinize emin misiniz?`
    );
    if (!ok) return;
    const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      window.alert(data.error || "Müşteri silinemedi.");
      return;
    }
    if (form.id === c.id) setModalOpen(false);
    await refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
            Müşteri Kayıtları
          </h1>
          <p className="mt-1 text-sm text-[#4E5D55]">
            Müşteri kaydı yalnızca satış yapıldığı anda oluşur. Hisse müşterileri
            ile normal (tam kurban) müşterileri ayrı listelenir.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Link
            href="/panel/satislar?yeni=1&tur=hisse"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#14532D] bg-white px-4 py-2.5 text-sm font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#ECFDF3]"
          >
            <PieChart className="h-4 w-4" />
            Hisse Satışı Yap
          </Link>
          <Link
            href="/panel/satislar?yeni=1&tur=tam"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
          >
            <Plus className="h-4 w-4" />
            Tam Kurban Satışı Yap
          </Link>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-[#DCE3DF] bg-white p-4">
        <div className="overflow-x-auto pb-0.5">
          <div
            className="inline-flex min-w-max rounded-xl bg-[#EDF2EF] p-1"
            role="tablist"
            aria-label="Müşteri türleri"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors duration-150 ${
                    active
                      ? "bg-[#14532D] text-white"
                      : "text-[#4E5D55] hover:bg-white/70 hover:text-[#111915]"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`ml-1.5 text-xs font-semibold tabular-nums ${
                      active ? "text-[#BBF7D0]" : "text-[#6B7A72]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5D55]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ad soyad veya telefon ara..."
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-2 pl-9 pr-3 text-sm text-[#111915] placeholder:text-[#6B7A72] focus:border-[#14532D] focus:outline-none"
          />
        </div>

        {activeTab === "hisse" ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
              {hisseSummary.customers} hisse müşterisi
            </span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
              {hisseSummary.pendingSales} bekleyen kayıt ·{" "}
              {hisseSummary.pendingShares} hisse
            </span>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900">
              {hisseSummary.assignedRecords} atanmış kayıt
            </span>
          </div>
        ) : null}

        {activeTab === "yok" ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            Bu kayıtların iptal edilmemiş satışı yok. Yeni kural gereği müşteri
            kaydı satışla oluşur; bu eski/boş kayıtları silebilirsiniz.
          </p>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        {loading ? (
          <div className="p-8 text-sm text-[#4E5D55]">Yükleniyor...</div>
        ) : visibleRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4E5D55]">
            {search.trim()
              ? "Aramanıza uyan müşteri bulunamadı."
              : activeTab === "yok"
                ? "Satışsız kayıt bulunmuyor."
                : "Bu listede müşteri kaydı bulunamadı."}
          </div>
        ) : (
          <>
          <div className="divide-y divide-[#EDF2EF] md:hidden">
            {visibleRows.map(({ customer, kind, sales, totalRemaining, pendingShareSales }) => (
              <article key={customer.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#111915]">{customer.full_name}</div>
                    <a href={`tel:${customer.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-[#14532D]">
                      <Phone className="h-3.5 w-3.5" />{formatPhoneTR(customer.phone)}
                    </a>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${kindBadgeClass(kind)}`}>
                    {CUSTOMER_KIND_LABELS[kind]}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {sales.length === 0 ? (
                    <span className="text-xs text-[#4E5D55]">Satış kaydı yok</span>
                  ) : sales.map((s) => (
                    <div key={s.id} className="w-full rounded-lg border border-[#EDF2EF] bg-[#FAFBFA] px-2.5 py-2 text-xs">
                      <Link href={`/belge/${s.id}`} className="font-bold text-[#14532D]">{s.sale_code}</Link>
                      <span className="ml-1.5 text-[#4E5D55]">
                        {s.animal ? `Küpe ${s.animal.ear_tag_no} · ${s.sale_type === "hisse" ? getSaleShareLabel(s) : "Tam Kurban"}` : s.sale_type === "hisse" ? `${getSaleShareLabel(s)} · Atama bekliyor` : "Tam Kurban"}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#EDF2EF] pt-3">
                  <span className="text-xs text-[#4E5D55]">Kalan Bakiye</span>
                  <strong className={`text-sm tabular-nums ${totalRemaining > 0 ? "text-[#B91C1C]" : "text-[#15803D]"}`}>{formatCurrency(totalRemaining)}</strong>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {pendingShareSales.length > 0 ? (
                    <Link href={`/panel/hisse-atama?saleId=${encodeURIComponent(pendingShareSales[0].id)}`} className="inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 py-2 text-xs font-semibold text-white">
                      <PieChart className="h-3.5 w-3.5" />Hisse Ata
                    </Link>
                  ) : <span />}
                  <button type="button" onClick={() => openEdit(customer)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-2 text-xs font-semibold text-[#111915]">
                    <Edit3 className="h-3.5 w-3.5" />Düzenle
                  </button>
                  <button type="button" onClick={() => handleDelete(customer)} className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-red-100 px-2.5 py-2 text-xs font-semibold text-red-700">
                    <Trash2 className="h-3.5 w-3.5" />Sil
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-[#DCE3DF] bg-[#F6F8F7] text-[#4E5D55]">
                <tr>
                  <th className="px-5 py-3 font-semibold">Müşteri</th>
                  <th className="px-4 py-3 font-semibold">Telefon</th>
                  <th className="px-4 py-3 font-semibold">
                    Kurban / Hisse Kayıtları
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    Kalan Bakiye
                  </th>
                  <th className="px-5 py-3 font-semibold text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF]">
                {visibleRows.map(
                  ({
                    customer,
                    kind,
                    sales,
                    totalRemaining,
                    pendingShareSales,
                  }) => (
                    <tr key={customer.id} className="hover:bg-[#F6F8F7]/60">
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#111915]">
                            {customer.full_name}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${kindBadgeClass(
                              kind
                            )}`}
                          >
                            {CUSTOMER_KIND_LABELS[kind]}
                          </span>
                        </div>
                        {customer.notes ? (
                          <div className="mt-0.5 text-xs text-[#4E5D55]">
                            Not: {customer.notes}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <a
                          href={`tel:${customer.phone}`}
                          className="inline-flex items-center gap-1 font-medium text-[#111915] hover:text-[#14532D]"
                        >
                          <Phone className="h-3.5 w-3.5 text-[#14532D]" />
                          {formatPhoneTR(customer.phone)}
                        </a>
                      </td>
                      <td className="px-4 py-3.5">
                        {sales.length === 0 ? (
                          <span className="text-xs text-[#4E5D55]">
                            Satış kaydı yok
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {sales.map((s) => (
                              <div
                                key={s.id}
                                className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums"
                              >
                                <Link
                                  href={`/belge/${s.id}`}
                                  className="font-semibold text-[#14532D] hover:underline"
                                >
                                  {s.sale_code}
                                </Link>
                                {s.animal ? (
                                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-900">
                                    Küpe {s.animal.ear_tag_no} ·{" "}
                                    {s.sale_type === "hisse"
                                      ? getSaleShareLabel(s)
                                      : "Tam Kurban"}
                                  </span>
                                ) : s.sale_type === "hisse" ? (
                                  <Link
                                    href={`/panel/hisse-atama?saleId=${encodeURIComponent(
                                      s.id
                                    )}`}
                                    className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-900 transition-colors duration-150 hover:bg-amber-100"
                                  >
                                    {getSaleShareLabel(s)} · Atama bekliyor
                                  </Link>
                                ) : (
                                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
                                    {getSaleShareLabel(s)} · Atama bekliyor
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-bold tabular-nums ${
                          totalRemaining > 0
                            ? "text-[#B91C1C]"
                            : "text-[#15803D]"
                        }`}
                      >
                        {formatCurrency(totalRemaining)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {pendingShareSales.length > 0 ? (
                            <Link
                              href={`/panel/hisse-atama?saleId=${encodeURIComponent(
                                pendingShareSales[0].id
                              )}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-amber-700"
                            >
                              <PieChart className="h-3.5 w-3.5" />
                              Hisse Ata
                            </Link>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEdit(customer)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111915] hover:bg-[#EDF2EF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(customer)}
                            title="Müşteriyi sil"
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Sil
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-4">
              <h2 className="text-lg font-extrabold text-[#111915]">
                Müşteri Bilgilerini Düzenle
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                  {formError}
                </div>
              ) : null}

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Ad Soyad *
                </label>
                <input
                  required
                  type="text"
                  value={form.full_name}
                  onChange={(e) =>
                    setForm({ ...form, full_name: e.target.value })
                  }
                  placeholder="Örn. Yusuf Karahan"
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Telefon Numarası *
                </label>
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="05XX XXX XX XX"
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Özel İstek / Not
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Örn. Kemiksiz pay istiyor, 1. gün öğleden sonra gelecek..."
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#DCE3DF] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55] hover:bg-[#EDF2EF]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#14532D] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {saving ? "Kaydediliyor..." : "Müşteriyi Güncelle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
