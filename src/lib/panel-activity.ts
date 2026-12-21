import { randomUUID } from "node:crypto";
import { appendFile, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { formatCurrency, PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/format";
import type { AdminSnapshot, PanelActivity, SaleWithDetails } from "@/types/mandira";

const file = path.join(process.cwd(), "data", "panel-activity.jsonl");

export async function recordActivity(actor: string, title: string, detail: string, source_id?: string) {
  const event = { id: randomUUID(), created_at: new Date().toISOString(), actor, title, detail, source_id };
  try {
    const db = createSupabaseAdminClient();
    if (db) {
      const { error } = await db.from("panel_activity").insert(event);
      if (error) throw error;
    } else {
      await mkdir(path.dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(event) + "\n");
    }
  } catch (error) {
    // İşlem zaten kaydedildi. Tekrar gönderilmesine neden olmayalım.
    console.error("Hareket günlüğüne yazılamadı", error);
  }
}

export function paymentEvent(sale: Pick<SaleWithDetails, "customer" | "sale_code">, p: SaleWithDetails["payments"][number]) {
  return {
    id: p.id, actor: p.received_by ?? "", created_at: p.paid_at,
    title: PAYMENT_TYPE_LABELS[p.payment_type] + " alındı · " + formatCurrency(p.amount),
    detail: [sale.customer.full_name, sale.sale_code, PAYMENT_METHOD_LABELS[p.payment_method]].join(" · "),
  };
}

export async function readActivity(snapshot: AdminSnapshot) {
  const events: PanelActivity[] = [];
  try {
    const db = createSupabaseAdminClient();
    if (db) {
      for (let start = 0; ; start += 500) {
        const { data, error } = await db.from("panel_activity").select("*")
          .order("created_at", { ascending: false }).order("id").range(start, start + 499);
        if (error) throw error;
        events.push(...data);
        if (data.length < 500) break;
      }
    } else {
      const lines = await readFile(file, "utf8");
      for (const line of lines.split("\n")) if (line) events.push(JSON.parse(line));
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("Hareketler okunamadı", error);
  }
  // Günlük devreye girmeden önce oluşturulmuş kayıtları da göster.
  const known = new Set(events.filter(e => e.title !== "Hayvan düzenlendi" && e.title !== "Tartım eklendi").map(e => e.source_id));
  for (const event of snapshot.activity ?? []) {
    // Yerel geçmişte yalnızca günlüğe daha önce yazılmamış ilk ödemeyi ekle.
    if (event.id === event.source_id && known.has(event.id)) continue;
    events.push(event);
  }
  for (const event of snapshot.activity ?? []) known.add(event.source_id);
  for (const a of snapshot.animals) if (!known.has(a.id))
    events.push({ id: a.id, created_at: a.created_at, actor: "", title: "Hayvan eklendi", detail: a.ear_tag_no });
  for (const c of [...snapshot.customers, ...(snapshot.archived_customers ?? [])]) if (!known.has(c.id))
    events.push({ id: c.id, created_at: c.created_at, actor: "", title: "Müşteri eklendi", detail: c.full_name });
  for (const s of snapshot.sales) {
    if (!known.has(s.id)) events.push({ id: s.id, created_at: s.created_at, actor: s.created_by_name ?? "",
      title: s.sale_type === "hisse" ? "Hisse satışı" : "Tam kurban satışı", detail: s.customer.full_name + " · " + s.sale_code });
    for (const p of s.payments) if (!known.has(p.id)) events.push(paymentEvent(s, p));
  }
  return events.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}
