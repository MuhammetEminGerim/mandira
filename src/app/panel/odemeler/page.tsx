"use client";

import { useState } from "react";
import { Beef, ChevronDown, PieChart, RefreshCw, Search } from "lucide-react";
import { PaymentActions, PaymentDialog } from "@/components/payment-dialog";
import { usePanel } from "@/components/panel-context";
import {
  formatCurrency, formatDateTR, formatDateTimeTR, formatPhoneTR,
  PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS,
} from "@/lib/format";
import type { SaleType, SaleWithDetails } from "@/types/mandira";

const statuses = {
  unpaid: { label: "Ödenmedi", color: "bg-rose-50 text-rose-800" },
  partial: { label: "Kısmi ödeme", color: "bg-amber-100 text-amber-900" },
  paid: { label: "Ödendi", color: "bg-emerald-100 text-emerald-900" },
};

function statusOf(sale: SaleWithDetails) {
  if (sale.remaining_amount === 0) return "paid";
  return sale.paid_amount > 0 ? "partial" : "unpaid";
}

function latest(sale: SaleWithDetails) {
  return sale.payments.length ? Date.parse(sale.payments[0].paid_at) : 0;
}

function PaymentRow({ sale, onPayment, onNotice }: { onNotice: (text: string) => void; sale: SaleWithDetails; onPayment: () => void }) {
  const status = statuses[statusOf(sale)];
  const last = sale.payments[0];
  return (
    <details className="group open:bg-[#F7FAF8]">
      <summary className="grid cursor-pointer list-none grid-cols-3 items-center gap-3 p-4 text-sm hover:bg-[#F6F8F7] xl:grid-cols-[minmax(12rem,2fr)_1.2fr_1fr_1fr_1fr_1.1fr_6.5rem_1rem] [&::-webkit-details-marker]:hidden">
        <div className="col-span-2 min-w-0 xl:col-span-1">
          <div className="break-words font-bold">{sale.customer.full_name}</div>
          <div className="mt-1 text-xs text-[#4E5D55]">{formatPhoneTR(sale.customer.phone)}</div>
        </div>
        <div className="col-span-3 text-xs xl:col-span-1">
          {sale.sale_type === "hisse" && (
            <div className="mb-1 font-bold text-violet-900">
              {sale.share_count} hisse{sale.share_unit_price != null && " × " + formatCurrency(sale.share_unit_price)}
            </div>
          )}
          {sale.animal?.ear_tag_no ?? "Atama bekliyor"}
        </div>
        {[
          ["Satış", sale.agreed_price, "text-[#111915]"],
          ["Ödenen", sale.paid_amount, "text-emerald-800"],
          ["Kalan", sale.remaining_amount, sale.remaining_amount > 0 ? "text-red-800" : "text-[#4E5D55]"],
        ].map(([label, amount, color]) => (
          <div key={label} className="min-w-0 xl:text-right">
            <span className="block text-xs text-[#4E5D55] xl:hidden">{label}</span>
            <strong className={`text-xs tabular-nums sm:text-sm ${color}`}>{formatCurrency(Number(amount))}</strong>
          </div>
        ))}
        <div className="col-start-3 row-start-1 text-right xl:col-auto xl:row-auto">
          <span className={`inline-block rounded-md px-2 py-1 text-xs font-bold ${status.color}`}>{status.label}</span>
          <span className="mt-1 block text-xs text-[#4E5D55]">{last ? formatDateTR(last.paid_at) : "–"}</span>
        </div>
        <div className="col-span-3 xl:col-span-1 xl:text-right">
          {sale.remaining_amount > 0 && (
            <button type="button" aria-label={sale.customer.full_name + " için ödeme ekle"}
              onClick={(event) => {
                event.preventDefault();
                onPayment();
              }}
              className="w-full rounded-lg bg-[#14532D] px-2 py-2.5 text-xs font-bold text-white hover:bg-[#0F3F22]">
              Ödeme Ekle
            </button>
          )}
        </div>
        <ChevronDown className="hidden size-4 group-open:rotate-180 xl:block" />
        <span className="col-span-3 flex items-center justify-between text-xs font-semibold text-[#14532D] xl:hidden">
          Tahsilat geçmişi <ChevronDown className="size-4 group-open:rotate-180" />
        </span>
      </summary>
      <div className="mx-4 mb-4 rounded-xl border border-[#DCE3DF] bg-white px-4 text-sm">
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <strong>Tahsilat geçmişi · {sale.sale_code}</strong>
          <span className="text-[#4E5D55]">Satış tarihi {formatDateTR(sale.created_at)}</span>
        </div>
        {!last && <p className="pb-3 text-[#4E5D55]">Tahsilat kaydı yok.</p>}
        {sale.payments.map((payment) => (
          <div key={payment.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-t border-[#EDF2EF] py-3">
            <span>{PAYMENT_TYPE_LABELS[payment.payment_type]} · {PAYMENT_METHOD_LABELS[payment.payment_method]}</span>
            <strong className="tabular-nums text-emerald-800">{formatCurrency(payment.amount)}</strong>
            <span className="col-span-2 text-xs text-[#4E5D55]">
              {formatDateTimeTR(payment.paid_at)} {payment.received_by && " · " + payment.received_by}
              {payment.note && " · " + payment.note}
            </span>
            <PaymentActions onNotice={onNotice} payment={payment} sale={sale} />
          </div>
        ))}
      </div>
    </details>
  );
}

export default function PaymentsPage() {
  const { snapshot, loading, error, refresh } = usePanel();
  const [type, setType] = useState<SaleType>("tam");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("balance");
  const [selectedSale, setSelectedSale] = useState<SaleWithDetails | null>(null);
  const [notice, setNotice] = useState("");
  if (loading || !snapshot) return <p>{error || "Ödemeler yükleniyor…"}</p>;

  const active = snapshot.sales.filter((sale) => sale.sale_status !== "iptal");
  const sales = active.filter((sale) => sale.sale_type === type);
  const tiers = [...new Set(sales.map((s) => s.share_unit_price))].sort((a, b) => Number(b) - Number(a));
  const query = search.trim().toLocaleLowerCase("tr-TR");
  const matches = sales.filter((sale) => {
    if (type === "hisse" && tier && String(sale.share_unit_price) !== tier) return false;
    return !query || [sale.customer.full_name, sale.customer.phone, formatPhoneTR(sale.customer.phone),
      sale.animal?.ear_tag_no, sale.sale_code].some((v) => v?.toLocaleLowerCase("tr-TR").includes(query));
  });
  const rows = matches.filter((sale) => !status || statusOf(sale) === status).sort((a, b) => {
    if (sort === "recent") return latest(b) - latest(a);
    if (sort === "name") return a.customer.full_name.localeCompare(b.customer.full_name, "tr");
    return b.remaining_amount - a.remaining_amount;
  });
  const agreed = rows.reduce((sum, s) => sum + s.agreed_price, 0);
  const paid = rows.reduce((sum, s) => sum + s.paid_amount, 0);
  const remaining = rows.reduce((sum, s) => sum + s.remaining_amount, 0);
  const debtors = new Set(rows.filter((s) => s.remaining_amount > 0).map((s) => s.customer_id)).size;
  const rate = agreed ? Math.round(100 * paid / agreed) : 0;
  const control = "min-w-0 rounded-lg border border-[#DCE3DF] bg-white px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Ödemeler</h1>
        <button type="button" onClick={() => void refresh()} className="flex items-center gap-2 py-2 text-sm font-semibold text-[#14532D]">
          <RefreshCw className="size-4" />Yenile
        </button>
      </div>
      {selectedSale && (
        <PaymentDialog sale={selectedSale} onClose={() => setSelectedSale(null)}
          onSaved={(message) => {
            setSelectedSale(null);
            setNotice(message);
            void refresh();
          }} />
      )}
      {notice && (
        <div role="status" className="fixed inset-x-4 top-20 z-40 mx-auto flex max-w-lg items-center justify-between gap-4 rounded-xl bg-[#14532D] px-4 py-3 text-sm font-semibold text-white shadow-lg">
          {notice}
          <button type="button" className="underline" onClick={() => setNotice("")}>Kapat</button>
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#E5EEE8] p-1 sm:max-w-lg">
        {([["tam", "Tam Kurban", Beef], ["hisse", "Hisse", PieChart]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" aria-pressed={type === id}
            onClick={() => { setType(id); setStatus(""); setTier(""); setSearch(""); }}
            className={`flex items-center justify-center gap-2 rounded-lg px-2 py-3 text-sm font-bold ${type === id
              ? id === "tam" ? "bg-[#14532D] text-white" : "bg-violet-800 text-white"
              : "text-[#4E5D55] hover:bg-white/70"}`}>
            <Icon className="hidden size-4 sm:block" />{label} ({active.filter((s) => s.sale_type === id).length})
          </button>
        ))}
      </div>
      <section aria-label="Seçili kayıtların toplamları" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ["Toplam satış", formatCurrency(agreed), rows.length + " satış kaydı", "text-[#111915]"],
          ["Tahsil edilen", formatCurrency(paid), "%" + rate + " tahsilat", "text-emerald-800"],
          ["Kalan alacak", formatCurrency(remaining), debtors + " müşteride bakiye", "text-red-800"],
          ["Ödemesi tamamlanan", rows.filter((s) => !s.remaining_amount).length, "satış kaydı", "text-[#111915]"],
        ].map(([title, value, caption, color]) => (
          <div key={title} className="rounded-2xl border border-[#DCE3DF] bg-white p-3 sm:p-5">
            <div className="text-sm text-[#4E5D55]">{title}</div>
            <div className={`my-1 text-lg font-extrabold tabular-nums sm:text-2xl ${color}`}>{value}</div>
            <div className="text-xs text-[#4E5D55]">{caption}</div>
          </div>
        ))}
      </section>
      <section className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            <label className={control + " flex flex-auto items-center gap-2"}>
              <Search className="size-4 shrink-0 text-[#4E5D55]" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                aria-label="Satış ara" placeholder="Ad, telefon, küpe veya belge no" className="min-w-0 flex-1" />
            </label>
            {type === "hisse" && (
              <select className={control} aria-label="Hisse tipi" value={tier} onChange={(e) => setTier(e.target.value)}>
                <option value="">Tüm hisse tipleri</option>
                {tiers.map((price) => <option key={String(price)} value={String(price)}>
                  {price == null ? "Tip belirtilmemiş" : formatCurrency(price) + " / hisse"}
                </option>)}
              </select>
            )}
            <select className={control} aria-label="Sıralama" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="balance">Kalan tutar · Çoktan aza</option>
              <option value="recent">Son ödeme · Yeniden eskiye</option>
              <option value="name">Müşteri · A–Z</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1 text-xs font-semibold sm:text-sm">
            {[["", "Tümü"], ...Object.entries(statuses).map(([key, value]) => [key, value.label])].map(([key, label]) => (
              <button type="button" key={key} aria-pressed={status === key} onClick={() => setStatus(key)}
                className={`rounded-lg px-3 py-2 ${status === key ? "bg-[#E5EEE8] text-[#14532D]" : "text-[#4E5D55] hover:bg-[#F6F8F7]"}`}>
                {label} ({key ? matches.filter((s) => statusOf(s) === key).length : matches.length})
              </button>
            ))}
          </div>
          <p className="text-xs text-[#4E5D55]">Toplamlar listedeki satışlara aittir. Tahsilat geçmişi için satırı açın.</p>
        </div>
        <div className="hidden grid-cols-[minmax(12rem,2fr)_1.2fr_1fr_1fr_1fr_1.1fr_6.5rem_1rem] gap-3 bg-[#F6F8F7] p-4 text-right text-xs font-semibold text-[#4E5D55] xl:grid">
          <span className="text-left">Müşteri</span><span className="text-left">Hayvan / Satış</span>
          <span>Satış tutarı</span><span>Ödenen</span><span>Kalan</span><span>Son ödeme</span>
        </div>
        <div className="divide-y divide-[#EDF2EF] border-t border-[#DCE3DF]">
          {rows.map((sale) => <PaymentRow onNotice={setNotice} key={sale.id} sale={sale} onPayment={() => { setNotice(""); setSelectedSale(sale); }} />)}
          {!rows.length && <p className="p-8 text-center text-sm text-[#4E5D55]">Filtreye uygun satış bulunamadı.</p>}
        </div>
      </section>
    </div>
  );
}
