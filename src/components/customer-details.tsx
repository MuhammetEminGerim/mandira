"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Edit3, Plus, Trash2, X } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { buttonClass } from "@/components/ui";
import { PaymentActions, PaymentDialog } from "@/components/payment-dialog";
import { customerLedger } from "@/lib/customer-ledger";
import { formatCurrency, formatPhoneTR, formatDateTR, formatDateTimeTR, PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { Customer, PanelActivity, Payment, SaleWithDetails } from "@/types/mandira";

type Row = ReturnType<typeof customerLedger>["rows"][number];

function paymentSummary(p: Payment) {
  return [formatDateTR(p.paid_at), formatCurrency(p.amount), PAYMENT_METHOD_LABELS[p.payment_method], p.note]
    .filter(Boolean).join(" · ");
}

function MovementDetails({ row }: { row: Row }) {
  const { current, payment, changes, sale, removal } = row;
  if (!payment) {
    const animal = current?.animal;
    return <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <p>{formatDateTimeTR(sale.created_at)}{sale.created_by_name && " · Kaydeden " + sale.created_by_name}</p>
        {current && <>
          <p>{animal && [animal.breed, animal.live_weight_kg && animal.live_weight_kg + " kg canlı ağırlık"].filter(Boolean).join(" · ")}
            {current.share_unit_price ? " · " + formatCurrency(current.share_unit_price) + " / hisse" : ""}</p>
          <p>{DELIVERY_TYPE_LABELS[current.delivery_type]}
            {animal && current.delivery_type !== "canli_teslim" && " · " + animal.slaughter_day + ". gün · Sıra " +
              (animal.slaughter_order_no ? animal.slaughter_order_no + " · " + current.computed_slaughter_time : "belirlenmedi")}
          </p>
          {!row.excluded && <p>Bu satışta ödenen <b>{formatCurrency(current.paid_amount)}</b> · Kalan <b>{formatCurrency(current.remaining_amount)}</b></p>}
        </>}
        {removal && <p>Silindi · {formatDateTimeTR(removal.created_at)} · {removal.actor}</p>}
      </div>
      {current && !row.excluded && <Link className="ui-press font-semibold text-emerald-800 underline" href={"/belge/" + sale.id}>PDF Belge</Link>}
    </div>;
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-x-5 gap-y-1">
      <p>Tahsilat tarihi <strong>{formatDateTR(payment.paid_at)}</strong></p>
      <p>Sisteme giriş <strong>{payment.recorded_at ? formatDateTimeTR(payment.recorded_at) : "Bilinmiyor"}</strong></p>
      <p>Kaydeden <strong>{payment.received_by || "Bilinmiyor"}</strong></p>
    </div>
    {payment.note && <p className="break-words">{payment.note}</p>}
    {changes.map(event => {
      const change = event.payment_change!;
      return <div key={event.id} className="space-y-1 border-t border-line pt-2">
        <p className="font-semibold">{change.after ? "Düzeltme" : "Silme"} · {formatDateTimeTR(event.created_at)} · {event.actor}</p>
        <p className="break-words text-slate-600">{change.after ? "Önceki" : "Silinen"} · {paymentSummary(change.before)}</p>
        {change.after && <p className="break-words text-emerald-800">Yeni · {paymentSummary(change.after)}</p>}
      </div>;
    })}
    {!row.excluded && current && <PaymentActions payment={payment} sale={current}/>}
  </div>;
}

export function CustomerDetails({ customer, sales, activity = [], onClose, onEdit, onDelete }: {
  customer: Customer;
  sales: SaleWithDetails[];
  activity?: PanelActivity[];
  onClose: () => void;
  /** Verilirse başlıkta Düzenle / Sil düğmeleri görünür. */
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const { refresh } = usePanel();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [paymentSale, setPaymentSale] = useState<SaleWithDetails | null>(null);
  const [notice, setNotice] = useState("");
  const outstanding = sales.filter(s =>
    s.customer_id === customer.id && s.sale_status !== "iptal" && s.remaining_amount > 0
  );

  function startPayment() {
    setNotice("");
    if (outstanding.length === 1) {
      setPaymentSale(outstanding[0]);
    } else {
      setChoosing(!choosing);
      dialog.current?.scrollTo({ top: 0 });
    }
  }

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const { rows, total, paid, remaining, reconciled } = customerLedger(customer.id, sales, activity);

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="customer-title"
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="ui-sheet m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-white text-ink shadow-xl backdrop:bg-black/50 sm:m-auto sm:max-h-[92dvh] sm:w-[96vw] sm:max-w-5xl sm:rounded-2xl">
      <div>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-white px-4 py-3 sm:gap-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <h2 id="customer-title" className="truncate text-lg font-extrabold">{customer.full_name}</h2>
            <a href={"tel:" + customer.phone} className="ui-press whitespace-nowrap text-sm text-brand tabular-nums">{formatPhoneTR(customer.phone)}</a>
          </div>
          {outstanding.length > 0 && (
            <button type="button" onClick={startPayment}
              aria-expanded={outstanding.length > 1 ? choosing : undefined}
              className={buttonClass("primary") + " shrink-0 max-sm:px-3"}>
              <Plus className="size-4" />Ödeme<span className="hidden sm:inline"> Ekle</span>
            </button>
          )}
          {onEdit && (
            <button type="button" onClick={onEdit} title="Müşteriyi düzenle" aria-label={customer.full_name + " kaydını düzenle"}
              className={"ui-press grid size-10 shrink-0 place-items-center rounded-full bg-page hover:bg-line-soft" + ""}>
              <Edit3 className="size-4" />
            </button>
          )}
          {onDelete && (
            <button type="button" onClick={onDelete} title="Müşteriyi sil" aria-label={customer.full_name + " kaydını sil"}
              className="ui-press grid size-10 shrink-0 place-items-center rounded-full bg-page text-danger hover:bg-red-50">
              <Trash2 className="size-4" />
            </button>
          )}
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Detayı kapat"
            className="ui-press rounded-full bg-page p-2.5 hover:bg-line-soft"><X className="size-5"/></button>
        </header>
        <div className="space-y-4 p-3 sm:p-6">
          {paymentSale && (
            <PaymentDialog sale={paymentSale} onClose={() => setPaymentSale(null)}
              onSaved={async () => {
                setPaymentSale(null);
                setOpen(null);
                dialog.current?.scrollTo({ top: 0 });
                setNotice(paymentSale.sale_code + " · Ödeme kaydedildi.");
                await refresh();
              }}/>
          )}
          {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{notice}</p>}
          {choosing && outstanding.length > 1 && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <h3 className="font-bold">Ödeme hangi satışa ait?</h3>
                <button type="button" onClick={() => setChoosing(false)} className="ui-press p-1 text-xs font-semibold text-emerald-900">Vazgeç</button>
              </div>
              <div className="grid max-h-64 gap-2 overflow-y-auto">
                {outstanding.map(sale => (
                  <button key={sale.id} type="button" onClick={() => { setChoosing(false); setPaymentSale(sale); }}
                    className="ui-press flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-3 text-left text-sm hover:border-emerald-700">
                    <span>
                      <strong>{sale.sale_type === "hisse" ? sale.share_count + " hisse" +
                        (sale.share_unit_price ? " × " + formatCurrency(sale.share_unit_price) : "") : "Tam Kurban"}</strong>
                      <span className="mt-1 block text-xs text-ink-muted">{sale.animal?.ear_tag_no ?? "Atama bekliyor"} · {sale.sale_code}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-ink-muted">Kalan
                      <strong className="block text-sm text-emerald-900 tabular-nums">{formatCurrency(sale.remaining_amount)}</strong>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {customer.notes && <p className="break-words text-sm text-ink-muted">{customer.notes}</p>}
          <dl className="grid grid-cols-3 divide-x divide-line rounded-xl bg-page py-3 text-center tabular-nums">
            {[["Satış",total,""],["Tahsil edilen",paid,"text-emerald-800"],["Kalan borç",remaining,remaining ? "text-red-700" : "text-emerald-800"]].map(([label,value,tone]) =>
              <div className="px-1" key={label}>
                <dt className="text-xs text-ink-muted">{label}</dt>
                <dd className={"mt-1 text-xs font-extrabold sm:text-xl " + tone}>{formatCurrency(Number(value))}</dd>
              </div>)}
          </dl>
          <div>
            <h3 className="font-bold">Hesap hareketleri</h3>
            <p className="mt-1 text-xs text-ink-muted">Satış ve kesim bilgileri veya ödeme geçmişi için ilgili satırı açın.</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-ink" />Satış tutarı (borca eklenir)</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-emerald-600" />Ödeme (borçtan düşer)</span>
            </p>
          </div>
          {!reconciled && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Kayıtlı tahsilatlar ile satış toplamları uyuşmuyor. Hareket bakiyelerini kontrol edin.</p>}
          {!rows.length ? <p className="text-sm">Henüz hesap hareketi yok.</p> : (
            <table aria-label="Hesap hareketleri" className="block w-full text-left text-sm tabular-nums md:table">
              <thead className="hidden bg-line-soft text-xs text-ink-muted md:table-header-group">
                <tr className="[&>th]:p-3">
                  <th>Tarih</th><th>İşlem / Satış</th><th>Yöntem</th>
                  <th className="text-right">Tutar</th><th className="text-right">Kalan borç</th><th aria-label="Detay"/>
                </tr>
              </thead>
              <tbody className="block md:table-row-group">
                {rows.map(row => {
                  const { sale, payment, current, excluded, changes } = row;
                  const key = payment ? "payment-" + payment.id : "sale-" + sale.id;
                  const expanded = open === key;
                  const title = payment ? PAYMENT_TYPE_LABELS[payment.payment_type] :
                    sale.sale_type === "hisse" ? sale.share_count + " hisse satışı" : "Tam kurban satışı";
                  const tag = current?.animal?.ear_tag_no ?? (current && !payment ? "Atama bekliyor" : "");
                  const toggle = () => setOpen(expanded ? null : key);
                  return <Fragment key={key}>
                    <tr onClick={toggle} className={"grid cursor-pointer grid-cols-[1fr_auto_1.5rem] items-center gap-x-2 border-b border-line-soft py-3 hover:bg-page md:table-row md:[&>td]:p-3 " + (expanded ? "bg-page" : "")}>
                      <td className="text-xs text-ink-muted">{formatDateTR(row.date)}</td>
                      <td className="col-start-1 row-start-2">
                        <button type="button" aria-expanded={expanded} onClick={e => {e.stopPropagation();toggle();}}
                          className="ui-press text-left font-bold hover:underline">{title}</button>
                        {excluded ? <span className="ml-2 inline-block rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-800">{excluded}</span>
                          : !!changes.length && <span className="ml-2 inline-block rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">Düzenlendi</span>}
                        <p className="mt-1 text-xs text-ink-muted">{[sale.sale_code, tag].filter(Boolean).join(" · ")}</p>
                      </td>
                      <td className="col-start-1 row-start-3 text-xs text-ink-muted">{payment ? PAYMENT_METHOD_LABELS[payment.payment_method] : null}</td>
                      <td className="col-start-2 row-start-2 whitespace-nowrap text-right">
                        {/* İşaret yerine renk: ödeme yeşil, satış koyu yazı. */}
                        <span className={"inline-block rounded-lg px-2 py-0.5 font-bold " + (excluded ? "text-slate-500 line-through"
                          : payment ? "bg-emerald-50 text-emerald-800" : "text-ink")}>
                          {formatCurrency(row.amount)}
                        </span>
                      </td>
                      <td className={"col-start-2 row-start-3 whitespace-nowrap text-right text-xs font-semibold md:text-sm " +
                        (excluded ? "" : row.balance > 0 ? "text-danger" : "text-emerald-700")}>
                        {excluded ? "—" : <><span className="font-normal text-ink-muted md:hidden">Kalan </span>{row.balance > 0 ? formatCurrency(row.balance) : "Ödendi"}</>}
                      </td>
                      <td className="col-start-3 row-start-2"><ChevronDown aria-hidden className={"size-4 text-emerald-800 " + (expanded ? "rotate-180" : "")}/></td>
                    </tr>
                    {expanded && <tr className="block md:table-row">
                      <td colSpan={6} className="block rounded-lg bg-page p-3 text-xs leading-5 md:table-cell md:p-4">
                        <MovementDetails row={row}/>
                      </td>
                    </tr>}
                  </Fragment>;
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </dialog>
  );
}
