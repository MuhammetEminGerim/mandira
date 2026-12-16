import type { SaleStatus, SaleType } from "@/types/mandira";

/**
 * Müşteri türü, mevcut satış kayıtlarından otomatik türetilir:
 * - hisse: yalnızca hisse satışı olan müşteri
 * - tam: yalnızca tam kurban satışı olan müşteri
 * - karma: her iki türde de satışı olan (eski/istisnai) müşteri
 * - yok: iptal edilmemiş hiç satışı olmayan kayıt
 */
export type CustomerKind = "hisse" | "tam" | "karma" | "yok";

export const CUSTOMER_KIND_LABELS: Record<CustomerKind, string> = {
  hisse: "Hisse Müşterisi",
  tam: "Tam Kurban Müşterisi",
  karma: "Karma Müşteri",
  yok: "Satış Kaydı Yok",
};

export function getCustomerKind(
  sales: Array<{ sale_type: SaleType; sale_status?: SaleStatus }>
): CustomerKind {
  let hasHisse = false;
  let hasTam = false;
  for (const sale of sales) {
    if (sale.sale_status === "iptal") continue;
    if (sale.sale_type === "hisse") hasHisse = true;
    if (sale.sale_type === "tam") hasTam = true;
  }
  if (hasHisse && hasTam) return "karma";
  if (hasHisse) return "hisse";
  if (hasTam) return "tam";
  return "yok";
}

/** Hisse ve tam kurban müşterilerinin birbirine karışmasını engeller. */
export function isCustomerEligibleForSaleType(
  kind: CustomerKind,
  saleType: SaleType
): boolean {
  if (saleType === "tam") return kind !== "hisse";
  return kind !== "tam";
}
