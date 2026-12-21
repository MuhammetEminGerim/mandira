"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock3,
  Edit3,
  Info,
  Phone,
  PieChart,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { Skeleton } from "@/components/ui";
import { useFeedback } from "@/components/feedback";
import {
  getCustomerKind,
  type CustomerKind,
} from "@/lib/customer-segments";
import {
  formatCurrency,
  formatPhoneTR,
} from "@/lib/format";
import { CustomerDetails } from "@/components/customer-details";
import type { Customer } from "@/types/mandira";

interface CustomerFormState {
  id: string | null;
  full_name: string;
  phone: string;
  notes: string;
}

type CustomerTab = "all" | "bekleyen" | "deleted" | CustomerKind;

function PaymentProgress({ sales }: { sales: { agreed_price: number; paid_amount: number }[] }) {
  const total = sales.reduce((sum, sale) => sum + sale.agreed_price, 0);
  const paid = sales.reduce((sum, sale) => sum + sale.paid_amount, 0);
  if (!total) return <span className="text-xs text-slate-500">—</span>;
  const settled = paid >= total;
  const percent = settled ? 100 : Math.floor(paid * 100 / total);
  return <div className="space-y-1.5">
    <div className="flex justify-between text-xs font-semibold">
      <span className={settled ? "text-emerald-800" : "text-amber-800"}>{settled ? "Ödendi" : paid ? "Kısmi ödeme" : "Ödeme bekliyor"}</span>
      <span>%{percent}</span>
    </div>
    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
      <div className={settled ? "h-full bg-emerald-700" : "h-full bg-amber-500"} style={{ width: percent + "%" }} />
    </div>
  </div>;
}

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
      return "border-share/25 bg-share-soft text-share-ink";
    case "tam":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "karma":
      return "border-amber-200 bg-amber-50 text-amber-900";
    case "yok":
      return "border-red-200 bg-red-50 text-red-800";
  }
}

export default function MusterilerPage() {
  const { snapshot, loading, refresh } = usePanel();
  const { confirm, alert, toast } = useFeedback();
  const [search, setSearch] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CustomerTab>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<CustomerFormState>(emptyCustomerForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const records = useMemo(() => {
    const customers = [...(snapshot?.customers ?? []), ...(snapshot?.archived_customers ?? [])];
    const sales = snapshot?.sales ?? [];

    return customers.map((customer) => {
      const history = sales.filter(s => s.customer_id === customer.id);
      const customerSales = history.filter(s => s.sale_status !== "iptal");
      const removedCodes = snapshot?.activity?.flatMap(event =>
        event.removed_sale?.customer_id === customer.id ? [event.removed_sale.sale_code] : []) ?? [];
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
        history,
        removedCodes,
        pendingShareSales,
        assignedShareSales,
      };
    });
  }, [snapshot?.customers, snapshot?.archived_customers, snapshot?.sales, snapshot?.activity]);

  const allRows = useMemo(() => records.filter(row => !row.customer.archived_at), [records]);
  const detail = records.find((row) => row.customer.id === detailId);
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
    { id: "hisse", label: "Hisse Müşterileri", count: counts.hisse + counts.karma },
    { id: "bekleyen", label: "Atama Bekleyenler", count: allRows.filter((row) => row.pendingShareSales.length > 0).length },
    { id: "tam", label: "Tam Kurban Müşterileri", count: counts.tam + counts.karma },
  ];
  if (counts.karma > 0) {
    tabs.push({ id: "karma", label: "Karma", count: counts.karma });
  }
  if (counts.yok > 0) {
    tabs.push({ id: "yok", label: "Satışsız Kayıtlar", count: counts.yok });
  }

  const deletedCount = snapshot?.archived_customers?.length ?? 0;
  if (deletedCount || activeTab === "deleted") {
    tabs.push({ id: "deleted", label: "Silinenler", count: deletedCount });
  }

  const visibleRows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    return records.filter(({ customer, kind, history, removedCodes, pendingShareSales }) => {
      if (Boolean(customer.archived_at) !== (activeTab === "deleted")) return false;
      const mixed = kind === "karma" && (activeTab === "tam" || activeTab === "hisse");
      if (activeTab === "bekleyen") {
        if (!pendingShareSales.length) return false;
      } else if (activeTab !== "all" && activeTab !== "deleted" && kind !== activeTab && !mixed) return false;
      if (!q) return true;
      return (
        customer.full_name.toLocaleLowerCase("tr-TR").includes(q) ||
        customer.phone.includes(q) ||
        removedCodes.some(code => code.toLowerCase().includes(q)) ||
        history.some((s) => s.sale_code.toLowerCase().includes(q) || s.animal?.ear_tag_no.toLowerCase().includes(q))
      );
    });
  }, [records, activeTab, search]);

  const hisseSummary = useMemo(() => {
    const hisseRows = allRows.filter((row) => row.kind === "hisse" || row.kind === "karma");
    let pendingSales = 0;
    let pendingShares = 0;
    let assignedShares = 0;
    for (const row of hisseRows) {
      pendingSales += row.pendingShareSales.length;
      pendingShares += row.pendingShareSales.reduce(
        (acc, sale) => acc + sale.share_count,
        0
      );
      assignedShares += row.assignedShareSales.reduce((sum, sale) => sum + sale.share_count, 0);
    }
    return {
      customers: hisseRows.length,
      pendingSales,
      pendingShares,
      assignedShares,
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
      toast("Müşteri kaydedildi.");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Kayıt hatası.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c: Customer) {
    const linked = (snapshot?.sales ?? []).filter((s) => s.customer_id === c.id && s.sale_status !== "iptal");
    if (linked.length > 0) {
      await alert({
        title: "Bu müşteri silinemez",
        text: `${c.full_name} adına kayıtlı ${linked.length} aktif satış var (${linked
          .map((s) => s.sale_code)
          .join(", ")}).\n\nAktif satış varken müşteri silinemez.`,
      });
      return;
    }
    const ok = await confirm({
      title: `${c.full_name} listeden silinsin mi?`,
      text: "Satış ve ödeme geçmişine Silinenler sekmesinden ulaşabilirsiniz.",
      confirmLabel: "Evet, sil",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast(data.error || "Müşteri silinemedi.", "error");
      return;
    }
    toast(c.full_name + " silindi.");
    if (form.id === c.id) setModalOpen(false);
    if (activeTab === "yok" && counts.yok === 1) setActiveTab("all");
    await refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Müşteri Kayıtları
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Hayvan, kesim planı ve ödeme bilgileri için müşteri adına veya Detay düğmesine dokunun.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Link
            href="/panel/satislar?yeni=1&tur=hisse"
            className="ui-press inline-flex items-center justify-center gap-2 max-sm:gap-1 max-sm:px-1 max-sm:text-xs rounded-xl border border-brand bg-white px-4 py-2.5 text-sm font-semibold text-brand transition-colors duration-150 hover:bg-[#ECFDF3]"
          >
            <PieChart className="h-4 w-4" />
            <span className="whitespace-nowrap">Hisse Satışı <span className="hidden sm:inline">Yap</span></span>
          </Link>
          <Link
            href="/panel/satislar?yeni=1&tur=tam"
            className="ui-press inline-flex items-center justify-center gap-2 max-sm:gap-1 max-sm:px-1 max-sm:text-xs rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            <span className="whitespace-nowrap">Tam Kurban Satışı <span className="hidden sm:inline">Yap</span></span>
          </Link>
        </div>
      </div>

      <div className="space-y-3 ui-card p-4">
        <div
          className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1 rounded-xl bg-line-soft p-1"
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
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors duration-150 sm:px-3.5 sm:text-sm ${
                  active
                    ? "bg-brand text-white"
                    : "text-ink-muted hover:bg-white/70 hover:text-ink"
                }`}
              >
                {tab.label}
                <span
                  className={`ml-1 text-xs font-semibold tabular-nums sm:ml-1.5 ${
                    active ? "text-[#BBF7D0]" : "text-[#6B7A72]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ad, telefon, küpe veya belge no ara..."
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-[#6B7A72] focus:border-brand focus:outline-none"
          />
        </div>

        {activeTab === "bekleyen" ? (
          <p className="text-sm font-semibold text-amber-900">{visibleRows.length} müşteri · {visibleRows.reduce((n, row) => n + row.pendingShareSales.reduce((sum, sale) => sum + sale.share_count, 0), 0)} hisse için hayvan ataması bekleniyor.</p>
        ) : activeTab === "hisse" ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900">
              {hisseSummary.customers} hisse müşterisi
            </span>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
              {hisseSummary.pendingSales} bekleyen kayıt ·{" "}
              {hisseSummary.pendingShares} hisse
            </span>
            <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900">
              {hisseSummary.assignedShares} atanmış hisse
            </span>
          </div>
        ) : null}

        {activeTab === "yok" ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            Aktif satışı olmayan müşterileri silebilirsiniz. Hesap geçmişleri Silinenler sekmesinde kalır.
          </p>
        ) : null}
      </div>

      <div className="overflow-hidden ui-card">
        {loading ? (
          <div className="space-y-3 p-4" aria-busy="true" aria-label="Yükleniyor">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : visibleRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">
            {search.trim()
              ? "Aramanıza uyan müşteri bulunamadı."
              : activeTab === "yok"
                ? "Satışsız kayıt bulunmuyor."
                : "Bu listede müşteri kaydı bulunamadı."}
          </div>
        ) : (
          <ul className="divide-y divide-line-soft">
            <li className="hidden gap-3 border-l-4 border-transparent bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 lg:grid lg:grid-cols-[1fr_1fr_0.8fr_1.3fr]">
              <span>Müşteri / Telefon</span><span>Hayvan / Satış</span><span>Ödeme</span><span className="text-right">İşlemler</span>
            </li>
            {visibleRows.map(({ customer, sales, pendingShareSales }) => (
              <li key={customer.id} className={`grid gap-3 border-l-4 px-4 py-3 text-sm lg:grid-cols-[1fr_1fr_0.8fr_1.3fr] lg:items-center ${
                pendingShareSales.length ? "border-amber-500 bg-amber-50/60" : "border-transparent hover:bg-page/60"
              }`}>
                <div className="min-w-0">
                  <span aria-hidden className="float-left mr-2 mt-1 hidden size-9 place-items-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-800 xl:grid">
                    {customer.full_name.split(/\s+/).slice(0, 2).map(n => n[0]).join("").toLocaleUpperCase("tr")}
                  </span>
                  <button type="button" onClick={() => setDetailId(customer.id)}
                    className="ui-press block break-words text-left text-base font-bold hover:text-brand hover:underline">
                    {customer.full_name}
                  </button>
                  <a href={"tel:" + customer.phone} className="ui-press mt-1 inline-flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums text-brand hover:underline">
                    <Phone className="size-3.5" />{formatPhoneTR(customer.phone)}
                  </a>
                </div>
                <div className="space-y-2">
                  {customer.archived_at ? <span className="text-xs font-medium text-slate-600">Silindi · {new Date(customer.archived_at).toLocaleDateString("tr-TR")}</span> : !sales.length && <span className="text-ink-muted">Aktif satış yok</span>}
                  {sales.map((sale) => (
                    <div key={sale.id} className="space-y-1">
                      {!sale.animal && (
                        <span className="flex items-center gap-1.5 font-bold text-amber-900">
                          <Clock3 className="size-4 text-amber-700" />Hayvan ataması bekliyor
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md border px-2 py-1 text-xs font-bold ${kindBadgeClass(sale.sale_type)}`}>
                          {sale.sale_type === "tam" ? "Tam Kurban" : sale.share_count + " hisse" + (sale.share_unit_price ? " × " + formatCurrency(sale.share_unit_price) : "")}
                        </span>
                        {sale.animal && <span className="font-medium">{sale.animal.ear_tag_no}</span>}
                      </div>
                    </div>
                  ))}
                </div>
                <PaymentProgress sales={sales} />
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold lg:justify-end">
                  {pendingShareSales.length > 0 && (
                    <Link href={"/panel/hisse-atama?saleId=" + pendingShareSales[0].id}
                      className="ui-press inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-700 px-3 text-white hover:bg-amber-800">
                      <PieChart className="size-4" />Hisse Ata
                    </Link>
                  )}
                  <button type="button" onClick={() => setDetailId(customer.id)}
                    className="ui-press inline-flex h-10 items-center gap-1 rounded-lg bg-brand px-3 text-white hover:bg-brand-hover">
                    <Info className="size-4" />Detay
                  </button>
                  {!customer.archived_at && <>
                  <button type="button" onClick={() => openEdit(customer)}
                    title="Düzenle" aria-label={customer.full_name + " kaydını düzenle"} className="ui-press inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-line bg-white px-2.5">
                    <Edit3 className="size-4" /><span className="hidden sm:inline">Düzenle</span>
                  </button>
                  <button type="button" onClick={() => handleDelete(customer)} title="Müşteriyi sil"
                    aria-label={customer.full_name + " kaydını sil"} className="ui-press grid size-10 place-items-center rounded-lg border border-red-100 bg-white text-red-700 hover:bg-red-50">
                    <Trash2 className="size-4" />
                  </button>
                  </>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {detail && (
        <CustomerDetails customer={detail.customer} sales={detail.history}
          activity={snapshot?.activity} onClose={() => setDetailId(null)} />
      )}

      {modalOpen ? (
        <div
          className="ui-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="ui-sheet max-h-[94dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-lg font-extrabold text-ink">
                Müşteri Bilgilerini Düzenle
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ui-press rounded-lg p-1.5 text-ink-muted hover:bg-line-soft"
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
                <label className="block text-sm font-medium text-ink">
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
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink">
                  Telefon Numarası *
                </label>
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="05XX XXX XX XX"
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink">
                  Özel İstek / Not
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Örn. Kemiksiz pay istiyor, 1. gün öğleden sonra gelecek..."
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="ui-press rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink-muted hover:bg-line-soft"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="ui-press rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-brand-hover disabled:opacity-60"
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
