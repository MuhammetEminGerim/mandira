"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  PieChart,
  Plus,
  Search,
  X,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { buttonClass, Skeleton } from "@/components/ui";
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

type SortMode = "yeni" | "borc" | "az";
const PAGE_SIZE = 25;

function PaymentCell({ sales }: { sales: { agreed_price: number; paid_amount: number }[] }) {
  const total = sales.reduce((sum, sale) => sum + sale.agreed_price, 0);
  const paid = sales.reduce((sum, sale) => sum + sale.paid_amount, 0);
  if (!total) return <span className="text-xs text-ink-muted">—</span>;
  const remaining = Math.max(0, total - paid);
  const percent = remaining === 0 ? 100 : Math.floor((paid * 100) / total);
  return (
    <span className="block min-w-0 text-right lg:text-left">
      <span className={`block text-sm font-bold tabular-nums ${remaining ? "text-danger" : "text-emerald-700"}`}>
        {remaining ? "Kalan " + formatCurrency(remaining) : "Ödendi"}
      </span>
      <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-line-soft lg:max-w-32">
        <span className={`block h-full ${remaining ? "bg-pending" : "bg-emerald-600"}`} style={{ width: percent + "%" }} />
      </span>
    </span>
  );
}

function emptyCustomerForm(): CustomerFormState {
  return {
    id: null,
    full_name: "",
    phone: "",
    notes: "",
  };
}

export default function MusterilerPage() {
  const { snapshot, loading, refresh } = usePanel();
  const { confirm, alert, toast } = useFeedback();
  const [search, setSearchRaw] = useState("");
  const [sort, setSortRaw] = useState<SortMode>("yeni");
  const [limit, setLimit] = useState(PAGE_SIZE);
  // Arama, sekme veya sıralama değişince liste yeniden ilk 25'ten başlar
  const setSearch = (v: string) => { setSearchRaw(v); setLimit(PAGE_SIZE); };
  const setSort = (v: SortMode) => { setSortRaw(v); setLimit(PAGE_SIZE); };
  const [detailId, setDetailId] = useState<string | null>(null);
  const [activeTab, setActiveTabRaw] = useState<CustomerTab>("all");
  const setActiveTab = (v: CustomerTab) => { setActiveTabRaw(v); setLimit(PAGE_SIZE); };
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

  const sortedRows = useMemo(() => {
    const remainingOf = (row: (typeof visibleRows)[number]) =>
      row.sales.reduce((sum, s) => sum + Math.max(0, s.agreed_price - s.paid_amount), 0);
    const list = [...visibleRows];
    if (sort === "az") {
      list.sort((a, b) => a.customer.full_name.localeCompare(b.customer.full_name, "tr-TR"));
    } else if (sort === "borc") {
      list.sort((a, b) => remainingOf(b) - remainingOf(a));
    } else {
      list.sort((a, b) => new Date(b.customer.created_at).getTime() - new Date(a.customer.created_at).getTime());
    }
    return list;
  }, [visibleRows, sort]);
  const shownRows = sortedRows.slice(0, limit);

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

  async function handleDelete(c: Customer): Promise<boolean> {
    const linked = (snapshot?.sales ?? []).filter((s) => s.customer_id === c.id && s.sale_status !== "iptal");
    if (linked.length > 0) {
      await alert({
        title: "Bu müşteri silinemez",
        text: `${c.full_name} adına kayıtlı ${linked.length} aktif satış var (${linked
          .map((s) => s.sale_code)
          .join(", ")}).\n\nAktif satış varken müşteri silinemez.`,
      });
      return false;
    }
    const ok = await confirm({
      title: `${c.full_name} listeden silinsin mi?`,
      text: "Satış ve ödeme geçmişine Silinenler sekmesinden ulaşabilirsiniz.",
      confirmLabel: "Evet, sil",
      tone: "danger",
    });
    if (!ok) return false;
    const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      toast(data.error || "Müşteri silinemedi.", "error");
      return false;
    }
    toast(c.full_name + " silindi.");
    if (form.id === c.id) setModalOpen(false);
    if (activeTab === "yok" && counts.yok === 1) setActiveTab("all");
    await refresh();
    return true;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Müşteri Kayıtları
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Hayvan, kesim planı, ödeme ve düzenleme için müşterinin satırına dokunun.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Link
            href="/panel/satislar?yeni=1&tur=hisse"
            className="ui-press inline-flex items-center justify-center gap-2 max-sm:gap-1 max-sm:px-1 max-sm:text-xs rounded-xl border border-brand bg-white px-4 py-2.5 text-sm font-semibold text-brand transition-colors duration-150 hover:bg-sage"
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
                    active ? "text-white/75" : "text-ink-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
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

      <div className="sticky top-14 z-20 -mx-3 flex gap-2 bg-page/95 px-3 py-2 backdrop-blur sm:top-16 sm:-mx-6 sm:px-6">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ad, telefon, küpe veya belge no ara..."
            aria-label="Müşteri ara"
            className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortMode)}
          aria-label="Sıralama"
          className="w-36 shrink-0 rounded-xl border border-line bg-white px-2.5 py-2.5 text-sm font-medium text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 sm:w-44"
        >
          <option value="yeni">Son eklenen</option>
          <option value="borc">Borcu olan önce</option>
          <option value="az">A–Z</option>
        </select>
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
          <>
          <ul className="divide-y divide-line-soft">
            <li className="hidden gap-3 bg-page px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)_7rem]">
              <span>Müşteri</span><span>Satış</span><span>Ödeme</span><span />
            </li>
            {shownRows.map(({ customer, sales, pendingShareSales }) => (
              <li key={customer.id} className={`flex items-center gap-2 border-l-4 pr-3 ${
                pendingShareSales.length ? "border-pending bg-pending-soft/50" : "border-transparent"
              }`}>
                <button type="button" onClick={() => setDetailId(customer.id)}
                  aria-label={customer.full_name + " detayını aç"}
                  className="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 pl-3 text-left transition-colors hover:bg-page/70 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)] lg:pl-4">
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-ink group-hover:text-brand">{customer.full_name}</span>
                    <span className="block text-xs tabular-nums text-ink-muted">{formatPhoneTR(customer.phone)}</span>
                  </span>
                  <span className="col-start-1 row-start-2 flex min-w-0 flex-wrap items-center gap-1.5 lg:col-start-auto lg:row-start-auto">
                    {customer.archived_at ? (
                      <span className="text-xs text-ink-muted">Silindi · {new Date(customer.archived_at).toLocaleDateString("tr-TR")}</span>
                    ) : !sales.length ? (
                      <span className="text-xs text-ink-muted">Aktif satış yok</span>
                    ) : null}
                    {sales.slice(0, 2).map((sale) => (
                      <span key={sale.id} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        sale.sale_type === "tam" ? "bg-earth-soft text-earth-ink" : "bg-share-soft text-share-ink"
                      }`}>
                        {sale.sale_type === "tam" ? "Tam Kurban" : sale.share_count + " Hisse" + (sale.share_unit_price ? " · " + formatCurrency(sale.share_unit_price) : "")}
                        {sale.animal ? <span className="font-medium opacity-80">· {sale.animal.ear_tag_no}</span> : null}
                      </span>
                    ))}
                    {sales.length > 2 ? <span className="text-[11px] font-semibold text-ink-muted">+{sales.length - 2}</span> : null}
                    {pendingShareSales.length > 0 ? (
                      <span className="rounded-md bg-pending-soft px-1.5 py-0.5 text-[11px] font-bold text-pending-ink ring-1 ring-pending/30">Atama bekliyor</span>
                    ) : null}
                  </span>
                  <span className="row-span-2 self-center lg:row-span-1">
                    <PaymentCell sales={sales} />
                  </span>
                </button>
                {pendingShareSales.length > 0 ? (
                  <Link href={"/panel/hisse-atama?saleId=" + pendingShareSales[0].id}
                    className="ui-press inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-pending px-2.5 text-xs font-bold text-white hover:bg-amber-700">
                    <PieChart className="size-3.5" /><span className="hidden sm:inline">Hisse Ata</span>
                  </Link>
                ) : (
                  <span className="hidden w-[5.6rem] shrink-0 lg:block" aria-hidden />
                )}
                <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
              </li>
            ))}
          </ul>
          {sortedRows.length > shownRows.length ? (
            <div className="border-t border-line-soft p-3 text-center">
              <button type="button" onClick={() => setLimit((n) => n + PAGE_SIZE)} className={buttonClass("secondary")}>
                {Math.min(PAGE_SIZE, sortedRows.length - shownRows.length)} müşteri daha göster{" "}
                <span className="font-normal text-ink-muted">({sortedRows.length - shownRows.length} kaldı)</span>
              </button>
            </div>
          ) : null}
          </>
        )}
      </div>

      {detail && (
        <CustomerDetails customer={detail.customer} sales={detail.history}
          activity={snapshot?.activity} onClose={() => setDetailId(null)}
          onEdit={detail.customer.archived_at ? undefined : () => { const c = detail.customer; setDetailId(null); openEdit(c); }}
          onDelete={detail.customer.archived_at ? undefined : async () => { if (await handleDelete(detail.customer)) setDetailId(null); }} />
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
