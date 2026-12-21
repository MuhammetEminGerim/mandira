import type { ArchivedSale, PanelActivity, Payment, SaleWithDetails } from "@/types/mandira";

type Entry = {
  sale: ArchivedSale;
  current?: SaleWithDetails;
  payment?: Payment;
  date: string;
  amount: number;
  excluded: string;
  changes: PanelActivity[];
  removal?: PanelActivity;
};

export function customerLedger(customerId: string, sales: SaleWithDetails[], activity: PanelActivity[]) {
  const entries: Entry[] = [];
  const changes = new Map<string, PanelActivity[]>();
  const deleted = new Map<string, Payment[]>();
  for (const event of activity) {
    const revision = event.payment_change;
    if (!revision) continue;
    const { id, sale_id } = revision.before;
    const events = changes.get(id) ?? [];
    events.push(event);
    changes.set(id, events);
    if (!revision.after) {
      const payments = deleted.get(sale_id) ?? [];
      payments.push(revision.before);
      deleted.set(sale_id, payments);
    }
  }

  function addSale(sale: ArchivedSale, current?: SaleWithDetails, removal?: PanelActivity) {
    if (sale.customer_id !== customerId) return;
    const excluded = removal ? "Satış silindi" : current?.sale_status === "iptal" ? "Satış iptal edildi" : "";
    entries.push({ sale, current, removal, date: sale.created_at, amount: sale.agreed_price, excluded, changes: [] });
    const addPayment = (payment: Payment, removed: boolean) => {
      entries.push({
        sale, current, payment, date: payment.paid_at, amount: payment.amount,
        excluded: removed ? "Silinen ödeme" : excluded,
        changes: (changes.get(payment.id) ?? []).sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
      });
    };
    sale.payments.forEach(p => addPayment(p, false));
    deleted.get(sale.id)?.forEach(p => addPayment(p, true));
  }

  sales.forEach(s => addSale(s, s));
  for (const event of activity) {
    if (event.removed_sale) addSale(event.removed_sale, undefined, event);
  }

  // Aynı anda oluşturulan satış, kaporadan önce bakiyeye girer.
  entries.sort((a,b) => Date.parse(a.date) - Date.parse(b.date) ||
    Number(!!a.payment) - Number(!!b.payment));
  let balance = 0;
  const rows = entries.map(entry => {
    if (!entry.excluded) balance += Math.round(entry.amount * 100) * (entry.payment ? -1 : 1);
    return { ...entry, balance: balance / 100 };
  });
  const active = sales.filter(s => s.customer_id === customerId && s.sale_status !== "iptal");
  const total = active.reduce((sum,s) => sum + s.agreed_price, 0);
  const paid = active.reduce((sum,s) => sum + s.paid_amount, 0);
  return { rows, total, paid, remaining: total - paid, reconciled: balance === Math.round((total-paid)*100) };
}
