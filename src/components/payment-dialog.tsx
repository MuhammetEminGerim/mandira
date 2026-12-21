"use client";

import { useEffect, useRef, useState } from "react";
import { usePanel } from "@/components/panel-context";
import { useFeedback } from "@/components/feedback";
import { dayInTurkey, formatCurrency, formatPriceInput, parsePriceInput, PAYMENT_METHOD_LABELS } from "@/lib/format";
import type { Payment, SaleWithDetails } from "@/types/mandira";

export function PaymentDialog({ sale, payment, deleting = false, onClose, onSaved }: {
  sale: SaleWithDetails;
  payment?: Payment;
  deleting?: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { user } = usePanel();
  const { toast } = useFeedback();
  const dialog = useRef<HTMLDialogElement>(null);
  const sending = useRef(false);
  const today = dayInTurkey.format(new Date());
  const [paidDate, setPaidDate] = useState(() => payment ? dayInTurkey.format(new Date(payment.paid_at)) : today);
  const [value, setValue] = useState(payment ? formatPriceInput(payment.amount) : "");
  const [method, setMethod] = useState<string>(payment?.payment_method ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const amount = parsePriceInput(value);
  const maximum = sale.remaining_amount + (payment?.amount ?? 0);
  const balance = maximum - (deleting ? 0 : amount);
  const valid = !!user && (deleting || (amount > 0 && balance >= 0 && !!method && !!paidDate && paidDate <= today));

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending.current) return;
    const note = new FormData(event.currentTarget).get("note");
    sending.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/sales/" + encodeURIComponent(sale.id) + "/payments" + (payment ? "/" + payment.id : ""), {
        method: deleting ? "DELETE" : payment ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          paid_date: deleting ? undefined : paidDate,
          previous_paid_at: payment?.paid_at,
          previous_amount: payment?.amount,
          previous_method: payment?.payment_method,
          previous_note: payment?.note,
          expected_remaining: sale.remaining_amount,
          payment_method: method,
          note,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Ödeme kaydedilemedi.");
      const remaining = result.sale.remaining_amount;
      const message = sale.customer.full_name + " · " + (deleting ? "Tahsilat silindi. " : payment ? "Tahsilat güncellendi. " : formatCurrency(amount) + " kaydedildi. ") +
        (remaining === 0 ? "Borç kapandı." : "Kalan " + formatCurrency(remaining));
      toast(message);
      onSaved(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tahsilat geçmişini kontrol edin.");
      sending.current = false;
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="payment-title" onClose={(e) => { e.stopPropagation(); onClose(); }}
      onCancel={(event) => { if (sending.current) event.preventDefault(); }}
      className="ui-sheet m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] text-ink shadow-xl backdrop:bg-black/50 sm:m-auto sm:max-h-[92dvh] sm:w-[94vw] sm:max-w-md sm:rounded-2xl">
      <form onSubmit={save} className="space-y-3 p-4 sm:space-y-4 sm:p-6">
        <header>
          <h2 id="payment-title" className="text-xl font-extrabold">{deleting ? "Ödemeyi silmek istiyor musunuz?" : payment ? "Ödemeyi Düzenle" : "Ödeme Ekle"}</h2>
          <p className="mt-2 font-bold">{sale.customer.full_name}</p>
          <p className="text-sm text-ink-muted">
            {sale.sale_type === "hisse"
              ? sale.share_count + " hisse" + (sale.share_unit_price ? " × " + formatCurrency(sale.share_unit_price) : "")
              : "Tam Kurban"}
            {" · "}{sale.animal?.ear_tag_no ?? "Atama bekliyor"} · {sale.sale_code}
          </p>
        </header>
        <div className="flex items-center justify-between rounded-xl bg-line-soft px-3 py-2 text-sm">
          Kalan borç <strong className="text-lg tabular-nums">{formatCurrency(sale.remaining_amount)}</strong>
        </div>
        {payment && !deleting && <p className="text-sm font-medium">Önceki tutar {formatCurrency(payment.amount)}</p>}
        {deleting ? (
          <p className="rounded-xl bg-red-50 p-3 text-red-800">
            <strong>{formatCurrency(maximum - sale.remaining_amount)}</strong> tutarındaki tahsilat hesaplardan düşülecek ve geçmişte saklanacak.
            Yeni borç <strong>{formatCurrency(maximum)}</strong> olacak.
          </p>
        ) : <>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm font-semibold">
            <label htmlFor="paid-now">Alınan tutar (TL)</label>
            <button type="button" disabled={saving} onClick={() => setValue(formatPriceInput(maximum))}
              className="ui-press py-1 text-brand underline underline-offset-2">Kalanın tamamı</button>
          </div>
          <input id="paid-now" autoFocus required inputMode="numeric" autoComplete="off" disabled={saving}
            className="w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-xl font-bold tabular-nums focus:outline-brand"
            placeholder="0" value={value}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text").trim();
              event.preventDefault();
              if (/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(text)) {
                setValue(formatPriceInput(text));
                setError("");
              } else {
                setValue("");
                setError("Tutarı tam TL olarak girin.");
              }
            }}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw.split(".").length > value.split(".").length) return;
              if (/^[0-9.]*$/.test(raw)) {
                setValue(formatPriceInput(raw));
                setError("");
              } else {
                setValue("");
                setError("Tutarı tam TL olarak girin.");
              }
            }} />
          <p aria-live="polite" className={balance < 0 ? "mt-1 text-sm text-red-700" : "mt-1 text-sm text-brand"}>
            {balance < 0 ? "Tutar kalan borcu aşamaz." : amount > 0 &&
              (balance === 0 ? "Bu ödemeyle borç kapanacak." : "Ödeme sonrası kalan " + formatCurrency(balance))}
          </p>
        </div>
        <fieldset disabled={saving}>
          <legend className="mb-2 text-sm font-semibold">Ödeme yöntemi</legend>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(PAYMENT_METHOD_LABELS).map(([key, label]) => (
              <button type="button" key={key} aria-pressed={method === key} onClick={() => setMethod(key)}
                className={`rounded-lg border px-1 py-2.5 text-xs font-semibold sm:text-sm ${method === key
                  ? "border-brand bg-brand text-white" : "border-[#C6D2CB] hover:bg-line-soft"}`}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm font-semibold">
          Tahsilat tarihi
          <input type="date" required max={today} value={paidDate} disabled={saving}
            onChange={e => { setPaidDate(e.target.value); setError(""); }}
            className="mt-1 block min-w-0 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 font-normal tabular-nums focus:outline-brand" />
          {paidDate > today && <span className="text-xs text-red-700">Gelecek tarih seçilemez.</span>}
        </label>
        <input name="note" defaultValue={payment?.note ?? ""} aria-label="Ödeme notu" disabled={saving} placeholder="Not (isteğe bağlı)" maxLength={250}
          className="w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm" />
        </>}
        <p className="text-xs text-ink-muted">İşlemi yapan {user?.display_name}</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" disabled={saving} onClick={() => dialog.current?.close()}
            className="ui-press rounded-xl border border-line px-4 py-3 text-sm font-semibold">Vazgeç</button>
          <button type="submit" disabled={!valid || saving}
            className={"flex-1 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50 " + (deleting ? "bg-red-700" : "bg-brand")}>
            {saving ? "Kaydediliyor…" : deleting ? "Ödemeyi Sil" : payment ? "Değişikliği Kaydet" : "Ödemeyi Kaydet"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function PaymentActions({ sale, payment, onNotice }: { sale: SaleWithDetails; payment: Payment; onNotice?: (text: string) => void }) {
  const [action, setAction] = useState<"edit" | "delete" | null>(null);
  const { refresh } = usePanel();
  if (sale.sale_status === "iptal") return null;
  return (
    <div className="col-span-2 flex w-full justify-end gap-2 text-xs font-semibold">
      <button type="button" className="ui-press rounded-lg border border-emerald-200 px-3 py-2 text-emerald-900 hover:bg-emerald-50" onClick={() => setAction("edit")}>Düzenle</button>
      <button type="button" className="ui-press rounded-lg border border-red-100 px-3 py-2 text-red-700 hover:bg-red-50" onClick={() => setAction("delete")}>Sil</button>
      {action && <PaymentDialog sale={sale} payment={payment} deleting={action === "delete"}
        onClose={() => setAction(null)} onSaved={(message) => { setAction(null); onNotice?.(message); void refresh(); }} />}
    </div>
  );
}
