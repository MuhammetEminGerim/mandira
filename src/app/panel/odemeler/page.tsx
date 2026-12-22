"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Banknote, CreditCard, Landmark, Beef, ChevronDown, Wallet, PieChart, RefreshCw, Search } from "lucide-react";
import { PaymentActions, PaymentDialog } from "@/components/payment-dialog";
import { usePanel } from "@/components/panel-context";
import {
  EASE_OUT_EXPO,
  RollingNumber,
  SPRING_SNAPPY,
  SpotlightCard,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion-primitives";
import { ListSkeleton } from "@/components/ui";
import {
  dayInTurkey, formatCurrency, formatDateTR, formatDateTimeTR, formatPhoneTR,
  PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS,
} from "@/lib/format";
import type { PaymentMethod, SaleType, SaleWithDetails } from "@/types/mandira";

const methods = [
  { key: "nakit", Icon: Banknote, bar: "bg-emerald-700", tone: "bg-emerald-50 text-emerald-700" },
  { key: "iban_havale", Icon: Landmark, bar: "bg-sky-600", tone: "bg-sky-50 text-sky-700" },
  { key: "kredi_karti", Icon: CreditCard, bar: "bg-violet-600", tone: "bg-violet-50 text-violet-700" },
] as const;

const timeInTurkey = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "short",
});

function CollectionBreakdown({ sales, paid }: { sales: SaleWithDetails[]; paid: number }) {
  const [selected, setSelected] = useState<PaymentMethod | null>(null);
  const [period, setPeriod] = useState<"all" | "today" | "range">("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [today, setToday] = useState(() => dayInTurkey.format(new Date()));
  useEffect(() => {
    if (period !== "today") return;
    const timer = setInterval(() => setToday(dayInTurkey.format(new Date())), 30_000);
    return () => clearInterval(timer);
  }, [period]);
  const from = period === "today" ? today : start;
  const to = period === "today" ? today : end;
  const dateError = period !== "range" ? "" : !start || !end
    ? "Başlangıç ve bitiş tarihlerini seçin."
    : start > end ? "Bitiş tarihi başlangıçtan önce olamaz." : "";
  const customers = new Map<string, {
    customer: SaleWithDetails["customer"];
    total: number;
    entries: { payment: SaleWithDetails["payments"][number]; sale: SaleWithDetails }[];
  }>();
  const totals: Record<PaymentMethod, number> = { nakit: 0, iban_havale: 0, kredi_karti: 0 };
  for (const sale of sales) {
    for (const payment of sale.payments) {
      if (period !== "all") {
        const timestamp = Date.parse(payment.paid_at);
        if (dateError || !Number.isFinite(timestamp)) continue;
        const day = dayInTurkey.format(timestamp);
        if (day < from || day > to) continue;
      }
      const cents = Math.round(payment.amount * 100);
      totals[payment.payment_method] += cents;
      if (payment.payment_method !== selected) continue;
      let group = customers.get(sale.customer_id);
      if (!group) {
        group = { customer: sale.customer, entries: [], total: 0 };
        customers.set(sale.customer_id, group);
      }
      group.total += cents;
      group.entries.push({ payment, sale });
    }
  }
  const recorded = Object.values(totals).reduce((sum, amount) => sum + amount, 0);
  const difference = period === "all" ? Math.round(paid * 100) - recorded : 0;
  const base = recorded + Math.max(0, difference);
  const breakdown = methods.map(method => ({
    ...method,
    amount: totals[method.key] / 100,
    percent: base ? totals[method.key] * 100 / base : 0,
  }));

  return (
    <section aria-labelledby="collection-methods" className="ui-card px-4 py-3 sm:px-5 sm:py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="collection-methods" className="text-sm font-bold text-ink">Tahsilat dağılımı</h2>
        <div role="group" aria-label="Tahsilat tarihi" className="relative flex w-full rounded-xl bg-line-soft p-1 sm:w-auto">
          {([["all", "Tüm zamanlar"], ["today", "Bugün"], ["range", "Tarih aralığı"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={period === id}
              onClick={() => {
                setToday(dayInTurkey.format(new Date()));
                setPeriod(id);
              }}
              className="ui-press relative z-10 flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold text-ink-muted transition-colors aria-pressed:text-brand sm:px-4">
              {period === id ? (
                <motion.span
                  layoutId="payments-period-pill"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-lg bg-white shadow-sm"
                />
              ) : null}
              {label}
            </button>
          ))}
        </div>
      </div>
      {period === "range" && (
        <div className="mt-3 grid gap-2 sm:flex sm:justify-end">
          <label className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
            Başlangıç
            <input type="date" value={start} onChange={e => setStart(e.target.value)}
              className="min-w-0 rounded-lg border border-line px-2 py-2 text-sm" />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted">
            Bitiş
            <input type="date" min={start || undefined} value={end} onChange={e => setEnd(e.target.value)}
              className="min-w-0 rounded-lg border border-line px-2 py-2 text-sm" />
          </label>
        </div>
      )}
      {dateError ? <p role="status" className="mt-3 text-sm text-amber-800">{dateError}</p> : <>
        {period !== "all" && (
          <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
            <span>{period === "today" ? "Bugün tahsil edilen" : "Seçilen aralıkta tahsil edilen"}</span>
            <strong className="text-lg tabular-nums text-emerald-800">{formatCurrency(recorded / 100)}</strong>
          </div>
        )}
        <div aria-hidden="true" className="mt-3 flex h-2 overflow-hidden rounded-full bg-line-soft">
          {breakdown.map(({ key, bar, percent }) => (
            <motion.div
              key={key}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              className={bar}
            />
          ))}
        </div>
      <div className="mt-3 grid gap-1 md:grid-cols-3 md:gap-3">
        {breakdown.map(({ key, Icon, tone, amount, percent }) => (
          <button key={key} type="button" aria-expanded={selected === key} aria-controls="method-customers"
            onClick={() => setSelected(selected === key ? null : key)}
            className={"flex min-w-0 items-center justify-between gap-2 rounded-xl border p-2 text-left transition-colors md:flex-col md:items-stretch xl:flex-row xl:items-center " +
              (selected === key ? tone + " border-current" : "border-transparent hover:border-line hover:bg-page")}>
            <span className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
              <span className={"rounded-lg p-2 " + tone}><Icon aria-hidden="true" className="size-4" /></span>
              {PAYMENT_METHOD_LABELS[key]}
            </span>
            <span className="flex flex-wrap items-center justify-end gap-x-2 tabular-nums md:justify-between xl:justify-end">
              <strong className="whitespace-nowrap text-sm text-ink sm:text-base">{formatCurrency(amount)}</strong>
              <span className="text-xs text-ink-muted">{(percent / 100).toLocaleString("tr-TR", { style: "percent", maximumFractionDigits: 1 })}</span>
              <ChevronDown aria-hidden="true" className={"size-4 transition-transform " + (selected === key ? "rotate-180" : "")} />
            </span>
          </button>
        ))}
      </div>
      <div id="method-customers" hidden={!selected}>
        {selected && (
          <div key={[selected, period, from, to].join("/")} className="mt-3 overflow-hidden rounded-xl border border-line text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-page px-3 py-2.5">
              <h3 className="font-bold">{PAYMENT_METHOD_LABELS[selected]} · {customers.size} müşteri</h3>
              <button type="button" className="ui-press px-2 py-1 text-xs font-semibold text-brand hover:underline"
                onClick={() => setSelected(null)}>Kapat</button>
            </div>
            <div className="max-h-80 divide-y divide-line-soft overflow-y-auto overscroll-contain">
              {!customers.size && <p className="p-4 text-ink-muted">Seçili satışlarda bu yöntemle tahsilat yok.</p>}
              {Array.from(customers.values()).sort((a, b) => b.total - a.total).map(({ customer, total, entries }) => (
                <details key={customer.id} className="group px-3">
                  <summary className="flex cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <strong className="block break-words">{customer.full_name}</strong>
                      <span className="text-xs text-ink-muted">{formatPhoneTR(customer.phone)} · {entries.length} tahsilat</span>
                    </span>
                    <strong className="tabular-nums">{formatCurrency(total / 100)}</strong>
                    <ChevronDown aria-hidden="true" className="size-4 text-ink-muted group-open:rotate-180" />
                  </summary>
                  <ul className="mb-3 divide-y divide-line rounded-lg bg-page px-3 text-xs">
                    {entries.sort((a, b) => Date.parse(b.payment.paid_at) - Date.parse(a.payment.paid_at)).map(({ payment, sale }) => (
                      <li key={payment.id} className="flex items-center justify-between gap-2 py-3">
                        <div>
                          <p className="font-semibold">{PAYMENT_TYPE_LABELS[payment.payment_type]} · {sale.sale_type === "hisse" ? sale.share_count + " hisse" : "Tam Kurban"} · {sale.sale_code}</p>
                          <p className="mt-1 text-ink-muted">{timeInTurkey.format(new Date(payment.paid_at))}{payment.received_by && " · " + payment.received_by}</p>
                        </div>
                        <strong className="whitespace-nowrap tabular-nums">{formatCurrency(payment.amount)}</strong>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </div>
        )}
      </div>
      {difference !== 0 && (
        <p className="mt-2 text-xs font-medium text-amber-800">
          {difference > 0 ? "Yöntemi bilinmeyen tahsilat " : "Tahsilat geçmişindeki fazla tutar "}
          {formatCurrency(Math.abs(difference) / 100)}
        </p>
      )}
      </>}
    </section>
  );
}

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
      <summary className="grid cursor-pointer list-none grid-cols-3 items-center gap-3 p-4 text-sm hover:bg-page xl:grid-cols-[minmax(12rem,2fr)_1.2fr_1fr_1fr_1fr_1.1fr_6.5rem_1rem] [&::-webkit-details-marker]:hidden">
        <div className="col-span-2 min-w-0 xl:col-span-1">
          <div className="break-words font-bold">{sale.customer.full_name}</div>
          <div className="mt-1 text-xs text-ink-muted">{formatPhoneTR(sale.customer.phone)}</div>
        </div>
        <div className="col-span-3 text-xs xl:col-span-1">
          {sale.sale_type === "hisse" ? (
            <div className="mb-1 font-bold text-share-ink">
              {sale.share_count} hisse{sale.share_unit_price != null && " × " + formatCurrency(sale.share_unit_price)}
            </div>
          ) : <div className="mb-1 font-bold text-earth-ink">Tam Kurban</div>}
          {sale.animal?.ear_tag_no ?? "Atama bekliyor"}
        </div>
        {[
          ["Satış", sale.agreed_price, "text-ink"],
          ["Ödenen", sale.paid_amount, "text-emerald-800"],
          ["Kalan", sale.remaining_amount, sale.remaining_amount > 0 ? "text-red-800" : "text-ink-muted"],
        ].map(([label, amount, color]) => (
          <div key={label} className="min-w-0 xl:text-right">
            <span className="block text-xs text-ink-muted xl:hidden">{label}</span>
            <strong className={`text-xs tabular-nums sm:text-sm ${color}`}>{formatCurrency(Number(amount))}</strong>
          </div>
        ))}
        <div className="col-start-3 row-start-1 text-right xl:col-auto xl:row-auto">
          <span className={`inline-block rounded-md px-2 py-1 text-xs font-bold ${status.color}`}>{status.label}</span>
          <span className="mt-1 block text-xs text-ink-muted">{last ? formatDateTR(last.paid_at) : "–"}</span>
        </div>
        <div className="col-span-3 xl:col-span-1 xl:text-right">
          {sale.remaining_amount > 0 && (
            <button type="button" aria-label={sale.customer.full_name + " için ödeme ekle"}
              onClick={(event) => {
                event.preventDefault();
                onPayment();
              }}
              className="ui-press w-full rounded-lg bg-brand px-2 py-2.5 text-xs font-bold text-white hover:bg-brand-hover">
              Ödeme Ekle
            </button>
          )}
        </div>
        <ChevronDown className="hidden size-4 group-open:rotate-180 xl:block" />
        <span className="col-span-3 flex items-center justify-between text-xs font-semibold text-brand xl:hidden">
          Tahsilat geçmişi <ChevronDown className="size-4 group-open:rotate-180" />
        </span>
      </summary>
      <div className="mx-4 mb-4 rounded-xl border border-line bg-white px-4 text-sm">
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <strong>Tahsilat geçmişi · {sale.sale_code}</strong>
          <span className="text-ink-muted">Satış tarihi {formatDateTR(sale.created_at)}</span>
        </div>
        {!last && <p className="pb-3 text-ink-muted">Tahsilat kaydı yok.</p>}
        {sale.payments.map((payment) => (
          <div key={payment.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-t border-line-soft py-3">
            <span>{PAYMENT_TYPE_LABELS[payment.payment_type]} · {PAYMENT_METHOD_LABELS[payment.payment_method]}</span>
            <strong className="tabular-nums text-emerald-800">{formatCurrency(payment.amount)}</strong>
            <span className="col-span-2 text-xs text-ink-muted">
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
  const [type, setType] = useState<SaleType | "all">("all");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("balance");
  const [selectedSale, setSelectedSale] = useState<SaleWithDetails | null>(null);
  const [notice, setNotice] = useState("");
  if (loading || !snapshot) return error
    ? <p className="ui-card border-red-200 bg-red-50 p-5 text-sm font-medium text-red-800">{error}</p>
    : <ListSkeleton label="Ödemeler yükleniyor" />;

  const active = snapshot.sales.filter((sale) => sale.sale_status !== "iptal");
  const sales = type === "all" ? active : active.filter((sale) => sale.sale_type === type);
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
  const control = "min-w-0 rounded-lg border border-line bg-white px-3 py-2 text-sm";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Ödemeler</h1>
        <button type="button" onClick={() => void refresh()} className="ui-press flex items-center gap-2 py-2 text-sm font-semibold text-brand">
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
      <AnimatePresence>
        {notice ? (
          <motion.div
            key="payment-notice"
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            role="status"
            className="fixed inset-x-4 top-20 z-40 mx-auto flex max-w-lg items-center justify-between gap-4 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white shadow-xl"
          >
            <span>{notice}</span>
            <button type="button" className="ui-press underline" onClick={() => setNotice("")}>Kapat</button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="relative grid grid-cols-[1fr_1.4fr_1fr] gap-1 rounded-xl bg-[#E5EEE8] p-1 sm:max-w-xl">
        {([["all", "Tümü", Wallet], ["tam", "Tam Kurban", Beef], ["hisse", "Hisse", PieChart]] as const).map(([id, label, Icon]) => {
          const activeTab = type === id;
          return (
            <button key={id} type="button" aria-pressed={activeTab}
              onClick={() => { setType(id); setStatus(""); setTier(""); setSearch(""); }}
              className={`ui-press relative z-10 flex items-center justify-center gap-1 rounded-lg px-1 py-3 text-xs font-bold transition-colors sm:gap-2 sm:text-sm ${
                activeTab ? "text-white" : "text-ink-muted hover:text-ink"
              }`}>
              {activeTab ? (
                <motion.span
                  layoutId="payments-type-pill"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className={`absolute inset-0 -z-10 rounded-lg shadow-xs ${id === "hisse" ? "bg-share" : "bg-brand"}`}
                />
              ) : null}
              <Icon className="hidden size-4 sm:block" />{label} ({id === "all" ? active.length : active.filter((s) => s.sale_type === id).length})
            </button>
          );
        })}
      </div>
      <StaggerGroup
        stagger={0.05}
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {[
          {
            title: status || query || tier ? "Filtrelenen satışlar" : "Toplam satış",
            numeric: agreed,
            isCurrency: true,
            caption: rows.length + " satış kaydı",
            color: "text-ink",
            tone: "neutral" as const,
          },
          {
            title: "Tahsil edilen",
            numeric: paid,
            isCurrency: true,
            caption: "%" + rate + " tahsilat",
            color: "text-emerald-800",
            tone: "brand" as const,
          },
          {
            title: "Kalan alacak",
            numeric: remaining,
            isCurrency: true,
            caption: debtors + " müşteride bakiye",
            color: "text-red-800",
            tone: "pending" as const,
          },
          {
            title: "Ödemesi tamamlanan",
            numeric: rows.filter((s) => !s.remaining_amount).length,
            isCurrency: false,
            caption: "satış kaydı",
            color: "text-ink",
            tone: "earth" as const,
          },
        ].map((card) => (
          <StaggerItem key={card.title}>
            <SpotlightCard tone={card.tone} className="ui-card ui-card-hover h-full p-3 sm:p-5">
              <div className="text-sm text-ink-muted">{card.title}</div>
              <div className={`my-1 text-lg font-extrabold tabular-nums sm:text-2xl ${card.color}`}>
                <RollingNumber value={card.numeric} currency={card.isCurrency} />
              </div>
              <div className="text-xs text-ink-muted">{card.caption}</div>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </StaggerGroup>
      <CollectionBreakdown sales={rows} paid={paid} />
      <section className="overflow-hidden ui-card">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            <label className={control + " flex flex-auto items-center gap-2"}>
              <Search className="size-4 shrink-0 text-ink-muted" />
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
                className={`rounded-lg px-3 py-2 ${status === key ? "bg-[#E5EEE8] text-brand" : "text-ink-muted hover:bg-page"}`}>
                {label} ({key ? matches.filter((s) => statusOf(s) === key).length : matches.length})
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-muted">Toplamlar listedeki satışlara aittir. Tahsilat geçmişi için satırı açın.</p>
        </div>
        <div className="hidden grid-cols-[minmax(12rem,2fr)_1.2fr_1fr_1fr_1fr_1.1fr_6.5rem_1rem] gap-3 bg-page p-4 text-right text-xs font-semibold text-ink-muted xl:grid">
          <span className="text-left">Müşteri</span><span className="text-left">Hayvan / Satış</span>
          <span>Satış tutarı</span><span>Ödenen</span><span>Kalan</span><span>Son ödeme</span>
        </div>
        <div className="divide-y divide-line-soft border-t border-line">
          {rows.map((sale) => <PaymentRow onNotice={setNotice} key={sale.id} sale={sale} onPayment={() => { setNotice(""); setSelectedSale(sale); }} />)}
          {!rows.length && <p className="p-8 text-center text-sm text-ink-muted">Filtreye uygun satış bulunamadı.</p>}
        </div>
      </section>
    </div>
  );
}
