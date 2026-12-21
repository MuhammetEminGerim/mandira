"use client";

import { PaymentActions } from "@/components/payment-dialog";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { formatCurrency, formatPhoneTR, formatDateTR, PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { Customer, SaleWithDetails } from "@/types/mandira";

export function CustomerDetails({ customer, sales, onClose }: {
  customer: Customer;
  sales: SaleWithDetails[];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const amounts = [
    { key: "agreed_price", label: "Satış tutarı" },
    { key: "paid_amount", label: "Ödenen" },
    { key: "remaining_amount", label: "Kalan" },
  ] as const;

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="customer-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="m-auto max-h-[90dvh] w-[95vw] max-w-5xl overflow-y-auto rounded-2xl bg-white text-[#111915] shadow-xl backdrop:bg-black/50">
      <div>
        <header className="sticky top-0 flex items-center justify-between gap-3 border-b border-[#DCE3DF] bg-white p-4 sm:px-6">
          <div>
            <h2 id="customer-title" className="text-lg font-extrabold">{customer.full_name}</h2>
            <a href={"tel:" + customer.phone} className="text-sm text-[#14532D]">{formatPhoneTR(customer.phone)}</a>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Detayı kapat"
            className="rounded-full bg-[#F6F8F7] p-2.5 hover:bg-[#EDF2EF]">
            <X className="size-5" />
          </button>
        </header>
        <div className="space-y-4 p-4 sm:p-6">
          {customer.notes && <p className="break-words text-sm text-[#4E5D55]">{customer.notes}</p>}
          {!sales.length ? <p>İptal edilmemiş satış kaydı yok.</p> : (
            <table className="block w-full text-left text-sm lg:table">
              <caption className="mb-3 block text-left font-bold lg:table-caption">Satış ve kesim bilgileri</caption>
              <thead className="hidden bg-[#EDF2EF] text-xs text-[#4E5D55] lg:table-header-group">
                <tr className="[&>th]:p-3">
                  <th>Hayvan ve belge</th>
                  <th>Satış türü</th>
                  <th>Hizmet ve kesim sırası</th>
                  {amounts.map(({ key, label }) => <th key={key} className="text-right">{label}</th>)}
                </tr>
              </thead>
              <tbody className="block space-y-3 lg:table-row-group">
                {sales.map((sale) => {
                  const animal = sale.animal;
                  const shared = sale.sale_type === "hisse";
                  return (
                    <tr key={sale.id} className="block rounded-xl border border-[#DCE3DF] p-3 lg:table-row lg:border-x-0 lg:[&>td]:p-3">
                      <td className="block lg:table-cell">
                        <strong>{animal?.ear_tag_no ?? "Atama bekliyor"}</strong>
                        {animal && <div>{animal.breed}{animal.live_weight_kg ? " · " + animal.live_weight_kg + " kg" : ""}</div>}
                        <Link className="text-xs font-semibold text-[#14532D] underline" href={"/belge/" + sale.id}>{sale.sale_code}</Link>
                      </td>
                      <td className="block py-2 lg:table-cell">
                        <span className={shared ? "font-bold text-violet-800" : "font-bold text-emerald-800"}>
                          {shared ? sale.share_count + " hisse" : "Tam Kurban"}
                        </span>
                        {shared && sale.share_unit_price != null && (
                          <div className="text-xs text-[#4E5D55]">{formatCurrency(sale.share_unit_price)} / hisse</div>
                        )}
                      </td>
                      <td className="block pb-3 lg:table-cell">
                        {DELIVERY_TYPE_LABELS[sale.delivery_type]}
                        {animal && sale.delivery_type !== "canli_teslim" && (
                          <div className="mt-1 font-semibold">
                            {animal.slaughter_day}. gün · Sıra {animal.slaughter_order_no ?? "belirlenmedi"}
                            {animal.slaughter_order_no != null && <div className="text-xs text-[#4E5D55]">{sale.computed_slaughter_time}</div>}
                          </div>
                        )}
                      </td>
                      {amounts.map(({ key, label }) => (
                        <td key={key} className="flex justify-between whitespace-nowrap py-1 text-right tabular-nums lg:table-cell">
                          <span className="text-[#4E5D55] lg:hidden">{label}</span>
                          <span className={key === "remaining_amount" && sale[key] > 0 ? "font-bold text-red-700" : ""}>
                            {formatCurrency(sale[key])}
                          </span>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
              {sales.length > 1 && (
                <tfoot className="mt-3 block rounded-lg bg-emerald-50 font-bold lg:table-footer-group">
                  <tr className="block p-3 lg:table-row">
                    <th colSpan={3} className="block lg:table-cell lg:p-3">Toplam</th>
                    {amounts.map(({ key, label }) => (
                      <td key={key} className="flex justify-between whitespace-nowrap py-1 text-right tabular-nums lg:table-cell lg:p-3">
                        <span className="lg:hidden">{label}</span>
                        {formatCurrency(sales.reduce((sum, sale) => sum + sale[key], 0))}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          )}
          {sales.map((sale) => sale.payments.length > 0 && (
            <details key={sale.id} className="rounded-xl border border-[#DCE3DF] px-4 text-sm">
              <summary className="cursor-pointer py-3 font-semibold text-[#14532D]">
                Tahsilat geçmişi · {sale.sale_code} ({sale.payments.length})
              </summary>
              <ul className="divide-y divide-[#EDF2EF]">
                {sale.payments.map((payment) => (
                  <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-3">
                    <div>
                      {PAYMENT_TYPE_LABELS[payment.payment_type]} · {PAYMENT_METHOD_LABELS[payment.payment_method]}
                      <div className="text-xs text-[#4E5D55]">
                        {formatDateTR(payment.paid_at)} {payment.received_by && " · " + payment.received_by}
                      </div>
                    </div>
                    <strong>{formatCurrency(payment.amount)}</strong>
                    <PaymentActions payment={payment} sale={sale} />
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </div>
    </dialog>
  );
}
