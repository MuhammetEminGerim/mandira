import type { Animal, AnimalWithOccupancy, Weighing } from "@/types/mandira";
import { dayInTurkey } from "@/lib/format";

export function photosOf(a: Animal) {
  return a.photo_url ? [a.photo_url, ...(a.extra_photos ?? [])] : [];
}

export function weightsOf(a: Animal): Weighing[] {
  return a.weighings?.length ? a.weighings :
    a.live_weight_kg ? [{ date: null, kg: Number(a.live_weight_kg) }] : [];
}

export interface AnimalRecordInput {
  extra_photos?: string[];
  photo_url?: string | null;
  live_weight_kg?: number | null;
  measured_on?: string;
}

export function animalRecordFields(input: AnimalRecordInput, old?: Animal) {
  const fields: Pick<Animal, "weighings" | "extra_photos"> & {live_weight_kg?: number} = {};
  if (input.extra_photos !== undefined) {
    const photos = input.extra_photos;
    if (!Array.isArray(photos) || photos.some(p => typeof p !== "string" ||
        !/^(data:image\/(jpeg|png|webp);base64,|https?:\/\/|\/(?!\/))/.test(p))) {
      throw new Error("Fotoğraflar okunamadı.");
    }
    fields.extra_photos = [...new Set(photos)].filter(p => p !== input.photo_url);
  }
  const kg = input.live_weight_kg;
  if (kg == null) {
    if (kg === null && old?.live_weight_kg) throw new Error("Kayıtlı tartım boş bırakılamaz.");
    return fields;
  }
  if (!Number.isFinite(kg) || kg <= 0) throw new Error("Geçerli bir ağırlık girin.");
  if (!input.measured_on && old && kg === Number(old.live_weight_kg)) return fields;
  const today = dayInTurkey.format(new Date());
  const date = input.measured_on ?? today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date || date > today) {
    throw new Error("Bugün veya geçmiş bir tartım tarihi seçin.");
  }
  const entries = old ? weightsOf(old) : [];
  fields.weighings = [...entries, { date, kg }].sort((a,b) => (a.date ?? "").localeCompare(b.date ?? ""));
  fields.live_weight_kg = fields.weighings[fields.weighings.length - 1].kg;
  return fields;
}

export const gaps = {
  photo: "Fotoğraf", weight: "Canlı ağırlık", tier: "Hisse tipi", pen: "Padok", order: "Kesim sırası",
};

export function missing(a: AnimalWithOccupancy) {
  const result: (keyof typeof gaps)[] = [];
  if (!a.photo_url) result.push("photo");
  if (!a.live_weight_kg) result.push("weight");
  if (a.sale_mode === "hisseli" && !a.share_tier_price) result.push("tier");
  if (!a.pen_no?.trim()) result.push("pen");
  if (a.active_sales_count && a.delivery_type !== "canli_teslim" && !a.slaughter_order_no) result.push("order");
  return result;
}
