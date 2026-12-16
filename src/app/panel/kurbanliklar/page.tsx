"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  Clock,
  Edit3,
  PieChart,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import {
  formatCurrency,
  getDeliveryTypeTone,
  SPECIES_LABELS,
} from "@/lib/format";
import { compressImageToDataUrl } from "@/lib/image-utils";
import {
  calculateEstimatedSlaughterTime,
  DELIVERY_TYPE_LABELS,
  DELIVERY_TYPE_SHORT,
} from "@/lib/slaughter-schedule";
import type {
  AnimalGender,
  AnimalSpecies,
  AnimalWithOccupancy,
  DeliveryType,
  SaleMode,
} from "@/types/mandira";

type AnimalFilter = "tumu" | "bos" | "dolu" | "buyukbas" | "kucukbas";

interface AnimalFormState {
  id: string | null;
  ear_tag_no: string;
  species: AnimalSpecies;
  breed: string;
  gender: AnimalGender;
  age_months: string;
  live_weight_kg: string;
  estimated_meat_kg: string;
  sale_mode: SaleMode;
  delivery_type: DeliveryType;
  total_shares: string;
  total_price: string;
  share_price: string;
  pen_no: string;
  slaughter_day: string;
  slaughter_order_no: string;
  photo_url: string;
  notes: string;
}

function emptyAnimalForm(): AnimalFormState {
  return {
    id: null,
    ear_tag_no: "",
    species: "buyukbas",
    breed: "",
    gender: "erkek",
    age_months: "24",
    live_weight_kg: "",
    estimated_meat_kg: "",
    sale_mode: "hisseli",
    delivery_type: "kesim_ve_sokum",
    total_shares: "7",
    total_price: "",
    share_price: "",
    pen_no: "",
    slaughter_day: "1",
    slaughter_order_no: "",
    photo_url: "",
    notes: "",
  };
}

function KurbanliklarContent() {
  const searchParams = useSearchParams();
  const { snapshot, loading, refresh } = usePanel();
  const [filter, setFilter] = useState<AnimalFilter>("tumu");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(
    () => searchParams.get("yeni") === "1"
  );
  const [form, setForm] = useState<AnimalFormState>(() => emptyAnimalForm());
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredAnimals = useMemo(() => {
    const list = snapshot?.animals ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((a) => {
      if (filter === "bos" && a.available_shares <= 0) return false;
      if (filter === "dolu" && a.available_shares > 0) return false;
      if (filter === "buyukbas" && a.species !== "buyukbas") return false;
      if (filter === "kucukbas" && a.species !== "kucukbas") return false;
      if (
        q &&
        !a.ear_tag_no.toLowerCase().includes(q) &&
        !a.breed.toLowerCase().includes(q) &&
        !(a.pen_no ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot?.animals, filter, search]);

  const effectiveDeliveryType: DeliveryType =
    form.sale_mode === "hisseli" ? "kesim_ve_sokum" : form.delivery_type;

  const previewTime = useMemo(() => {
    const orderNum = form.slaughter_order_no
      ? Number(form.slaughter_order_no)
      : null;
    if (effectiveDeliveryType === "canli_teslim") {
      return "Canlı Teslim (Kesim sırasına girmez)";
    }
    if (!orderNum || orderNum <= 0) {
      return "Kaydedildiğinde sıradaki numaraya göre otomatik hesaplanır";
    }
    return calculateEstimatedSlaughterTime({
      orderNo: orderNum,
      deliveryType: effectiveDeliveryType,
      settings: snapshot?.settings,
    });
  }, [effectiveDeliveryType, form.slaughter_order_no, snapshot?.settings]);

  function openCreateModal() {
    setForm(emptyAnimalForm());
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(animal: AnimalWithOccupancy) {
    setForm({
      id: animal.id,
      ear_tag_no: animal.ear_tag_no,
      species: animal.species,
      breed: animal.breed,
      gender: animal.gender,
      age_months: animal.age_months != null ? String(animal.age_months) : "",
      live_weight_kg:
        animal.live_weight_kg != null ? String(animal.live_weight_kg) : "",
      estimated_meat_kg:
        animal.estimated_meat_kg != null ? String(animal.estimated_meat_kg) : "",
      sale_mode: animal.sale_mode,
      delivery_type: animal.delivery_type,
      total_shares: String(animal.total_shares),
      total_price: String(animal.total_price),
      share_price: String(animal.share_price),
      pen_no: animal.pen_no ?? "",
      slaughter_day: String(animal.slaughter_day),
      slaughter_order_no:
        animal.slaughter_order_no != null
          ? String(animal.slaughter_order_no)
          : "",
      photo_url: animal.photo_url ?? "",
      notes: animal.notes ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleDeleteAnimal(animal: AnimalWithOccupancy) {
    const linked = (snapshot?.sales ?? []).filter(
      (s) => s.animal_id === animal.id
    );
    if (linked.length > 0) {
      window.alert(
        `Küpe ${animal.ear_tag_no} kurbanlığına bağlı ${linked.length} satış var (${linked
          .map((s) => s.sale_code)
          .join(", ")}).\n\nKurbanlığı silmeden önce bu satışları silin, "Düzenle" ile başka hayvana aktarın veya Hisse Atama ekranından çıkarın.`
      );
      return;
    }
    const ok = window.confirm(
      `Küpe ${animal.ear_tag_no} kurbanlık kaydı KALICI olarak silinecek. Bu işlem geri alınamaz.\n\nSilmek istediğinize emin misiniz?`
    );
    if (!ok) return;
    const res = await fetch(`/api/animals/${animal.id}`, { method: "DELETE" });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      window.alert(data.error || "Kurbanlık silinemedi.");
      return;
    }
    if (form.id === animal.id) setModalOpen(false);
    await refresh();
  }

  function handleTotalPriceChange(val: string) {
    const num = Number(val);
    const shares =
      form.sale_mode === "tekil"
        ? 1
        : Math.max(1, Number(form.total_shares) || 7);
    setForm((prev) => ({
      ...prev,
      total_price: val,
      share_price:
        Number.isFinite(num) && num > 0
          ? String(Math.round(num / shares))
          : prev.share_price,
    }));
  }

  function handleSharePriceChange(val: string) {
    const num = Number(val);
    const shares =
      form.sale_mode === "tekil"
        ? 1
        : Math.max(1, Number(form.total_shares) || 7);
    setForm((prev) => ({
      ...prev,
      share_price: val,
      total_price:
        Number.isFinite(num) && num > 0
          ? String(Math.round(num * shares))
          : prev.total_price,
    }));
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setFormError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setForm((prev) => ({ ...prev, photo_url: compressed }));
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Fotoğraf yüklenemedi."
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ear_tag_no: form.ear_tag_no,
        species: form.species,
        breed: form.breed,
        gender: form.gender,
        age_months: form.age_months ? Number(form.age_months) : null,
        live_weight_kg: form.live_weight_kg ? Number(form.live_weight_kg) : null,
        estimated_meat_kg: form.estimated_meat_kg
          ? Number(form.estimated_meat_kg)
          : null,
        sale_mode: form.sale_mode,
        delivery_type: effectiveDeliveryType,
        total_shares:
          form.sale_mode === "tekil" ? 1 : Number(form.total_shares) || 7,
        total_price: Number(form.total_price) || 0,
        share_price: Number(form.share_price) || 0,
        pen_no: form.pen_no || null,
        slaughter_day: Number(form.slaughter_day) || 1,
        slaughter_order_no:
          effectiveDeliveryType === "canli_teslim"
            ? null
            : form.slaughter_order_no
              ? Number(form.slaughter_order_no)
              : undefined,
        photo_url: form.photo_url || null,
        notes: form.notes || null,
      };

      const url = form.id ? `/api/animals/${form.id}` : "/api/animals";
      const method = form.id ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Kurbanlık kaydedilemedi.");
      }

      await refresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Kayıt hatası.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
            Kurbanlık Kayıtları
          </h1>
          <p className="mt-1 text-sm text-[#4E5D55]">
            Küpe no, fotoğraf, canlı ağırlık, hisse kapasitesi ve sıraya göre
            tahmini kesim zamanı
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
        >
          <Plus className="h-4 w-4" />
          Yeni Kurbanlık Ekle
        </button>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DCE3DF] bg-white p-4 md:flex-row md:items-center">
        <div
          className="inline-flex flex-wrap rounded-xl bg-[#EDF2EF] p-1"
          role="tablist"
          aria-label="Kurbanlık filtresi"
        >
          {(
            [
              { id: "tumu", label: "Tümü" },
              { id: "bos", label: "Boş Hisseli" },
              { id: "dolu", label: "Tamamı Satılan" },
              { id: "buyukbas", label: "Büyükbaş" },
              { id: "kucukbas", label: "Küçükbaş" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                filter === tab.id
                  ? "bg-white font-semibold text-[#111915] shadow-xs"
                  : "text-[#4E5D55] hover:text-[#111915]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5D55]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Küpe no, ırk veya padok ara..."
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-2 pl-9 pr-3 text-sm text-[#111915] placeholder:text-[#6B7A72] focus:border-[#14532D] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
          Kurbanlıklar yükleniyor...
        </div>
      ) : filteredAnimals.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-center text-sm text-[#4E5D55]">
          Filtreye uyan kurbanlık kaydı bulunamadı.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredAnimals.map((animal) => {
            const pct = Math.round(
              (animal.sold_shares / animal.total_shares) * 100
            );
            const cardSharePrice =
              animal.sale_mode === "tekil"
                ? animal.share_price
                : animal.share_tier_price ?? animal.share_price;
            return (
              <article
                key={animal.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white"
              >
                <div className="aspect-[16/10] w-full bg-[#EDF2EF]">
                  {animal.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={animal.photo_url}
                      alt={animal.ear_tag_no}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-[#4E5D55]">
                      Fotoğraf eklenmedi
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-extrabold text-[#111915] tabular-nums">
                          {animal.ear_tag_no}
                        </h2>
                        <div className="text-sm text-[#4E5D55]">
                          {SPECIES_LABELS[animal.species]} · {animal.breed}
                          {animal.pen_no ? ` · ${animal.pen_no}` : ""}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg border px-2 py-0.5 text-xs font-semibold ${getDeliveryTypeTone(animal.delivery_type)}`}
                      >
                        {DELIVERY_TYPE_SHORT[animal.delivery_type]}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[#EDF2EF] py-3 text-sm tabular-nums">
                      <div>
                        <div className="text-xs text-[#4E5D55]">Canlı Kilo</div>
                        <div className="font-bold text-[#111915]">
                          {animal.live_weight_kg
                            ? `${animal.live_weight_kg} kg`
                            : "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#4E5D55]">Kesim Sırası</div>
                        <div className="font-bold text-[#14532D]">
                          {animal.delivery_type === "canli_teslim"
                            ? "Kesimsiz"
                            : `${animal.slaughter_day}. Gün #${animal.slaughter_order_no ?? "-"}`}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#4E5D55]">
                          {animal.sale_mode === "tekil"
                            ? "Satış Fiyatı"
                            : "Hisse Fiyatı"}
                        </div>
                        <div className="font-bold text-[#111915] tabular-nums">
                          {formatCurrency(cardSharePrice)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-[#4E5D55] tabular-nums">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[#14532D]" />
                      <span>{animal.computed_slaughter_time}</span>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-[#111915]">
                          {animal.sale_mode === "tekil"
                            ? animal.available_shares === 0
                              ? "Satıldı (Tekil)"
                              : "Satışa Uygun (Tekil)"
                            : `${animal.sold_shares} / ${animal.total_shares} Hisse Satıldı`}
                        </span>
                        <span className="text-[#4E5D55]">
                          {animal.available_shares > 0
                            ? `${animal.available_shares} boş`
                            : "Dolu"}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#EDF2EF]">
                        <div
                          className="h-full rounded-full bg-[#14532D]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-[#EDF2EF] pt-4">
                    {animal.available_shares > 0 ? (
                      animal.sale_mode === "hisseli" ? (
                        <Link
                          href={`/panel/hisse-atama?animalId=${animal.id}`}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#14532D] px-3 py-2 text-center text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
                        >
                          <PieChart className="h-4 w-4 shrink-0" />
                          Hisse Ata
                        </Link>
                      ) : (
                        <Link
                          href={`/panel/satislar?yeni=1&animalId=${animal.id}`}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#14532D] px-3 py-2 text-center text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
                        >
                          <UserPlus className="h-4 w-4 shrink-0" />
                          Müşteriye Ata
                        </Link>
                      )
                    ) : (
                      <Link
                        href="/panel/satislar"
                        className="inline-flex flex-1 items-center justify-center rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-3 py-2 text-center text-sm font-semibold text-[#4E5D55]"
                      >
                        {animal.sale_mode === "hisseli"
                          ? "Hissedarları Gör"
                          : "Satışı Gör"}
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(animal)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-sm font-semibold text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF]"
                    >
                      <Edit3 className="h-4 w-4" />
                      Düzenle
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteAnimal(animal)}
                      title="Kurbanlığı sil"
                      aria-label={`Küpe ${animal.ear_tag_no} kurbanlığını sil`}
                      className="inline-flex items-center justify-center rounded-xl border border-[#DCE3DF] bg-white px-2.5 py-2 text-red-700 transition-colors duration-150 hover:border-red-200 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DCE3DF] pb-4">
              <h2 className="text-lg font-extrabold text-[#111915]">
                {form.id ? "Kurbanlık Bilgilerini Düzenle" : "Yeni Kurbanlık Kaydı"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {formError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                  {formError}
                </div>
              ) : null}

              <div className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-4">
                <div className="text-sm font-semibold text-[#111915]">
                  Kurban Fotoğrafı (PDF belgede görünür)
                </div>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  {form.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.photo_url}
                      alt="Önizleme"
                      className="h-24 w-32 rounded-lg border border-[#DCE3DF] object-cover"
                    />
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]">
                      <Camera className="h-4 w-4" />
                      {photoBusy ? "Sıkıştırılıyor..." : "Kamerayla Çek"}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handlePhotoSelected}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C6D2CB] bg-white px-3.5 py-2 text-sm font-semibold text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF]">
                      <Upload className="h-4 w-4" />
                      Galeriden Seç
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoSelected}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Küpe No *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.ear_tag_no}
                    onChange={(e) =>
                      setForm({ ...form, ear_tag_no: e.target.value })
                    }
                    placeholder="Örn. TR-42-2026-0110"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Irk / Cins *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.breed}
                    onChange={(e) => setForm({ ...form, breed: e.target.value })}
                    placeholder="Simental Tosun, Angus, Kıvırcık Koç..."
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Tür
                  </label>
                  <select
                    value={form.species}
                    onChange={(e) => {
                      const nextSpecies = e.target.value as AnimalSpecies;
                      setForm((prev) => ({
                        ...prev,
                        species: nextSpecies,
                        sale_mode:
                          nextSpecies === "kucukbas" ? "tekil" : prev.sale_mode,
                        total_shares:
                          nextSpecies === "kucukbas" ? "1" : prev.total_shares,
                      }));
                    }}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="buyukbas">Büyükbaş</option>
                    <option value="kucukbas">Küçükbaş</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Satış Modeli
                  </label>
                  <select
                    value={form.sale_mode}
                    onChange={(e) => {
                      const mode = e.target.value as SaleMode;
                      const shares = mode === "tekil" ? 1 : 7;
                      const total = Number(form.total_price) || 0;
                      setForm((prev) => ({
                        ...prev,
                        sale_mode: mode,
                        delivery_type:
                          mode === "hisseli"
                            ? "kesim_ve_sokum"
                            : prev.delivery_type,
                        total_shares: String(shares),
                        share_price:
                          total > 0
                            ? String(Math.round(total / shares))
                            : prev.share_price,
                      }));
                    }}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="hisseli">Hisseli Satış (2-7 Hisse)</option>
                    <option value="tekil">Tekil / Bütün Satış (1 Müşteri)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-[#111915]">
                    Hizmet / Teslim Şekli
                  </label>
                  {form.sale_mode === "hisseli" ? (
                    <div className="mt-1 rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] px-3.5 py-2.5 text-sm font-semibold text-[#14532D]">
                      Kesim ve Söküm Dahil (Hisseli kurbanlarda otomatik uygulanır)
                    </div>
                  ) : (
                    <select
                      value={form.delivery_type}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          delivery_type: e.target.value as DeliveryType,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                    >
                      <option value="kesim_ve_sokum">
                        {DELIVERY_TYPE_LABELS.kesim_ve_sokum} (Varsayılan)
                      </option>
                      <option value="sadece_kesim">
                        {DELIVERY_TYPE_LABELS.sadece_kesim}
                      </option>
                      <option value="canli_teslim">
                        {DELIVERY_TYPE_LABELS.canli_teslim}
                      </option>
                    </select>
                  )}
                </div>

                {form.sale_mode === "hisseli" ? (
                  <div>
                    <label className="block text-sm font-medium text-[#111915]">
                      Toplam Hisse Sayısı (2-7)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={7}
                      value={form.total_shares}
                      onChange={(e) => {
                        const shares = Math.min(
                          7,
                          Math.max(2, Number(e.target.value) || 7)
                        );
                        const total = Number(form.total_price) || 0;
                        setForm((prev) => ({
                          ...prev,
                          total_shares: String(shares),
                          share_price:
                            total > 0
                              ? String(Math.round(total / shares))
                              : prev.share_price,
                        }));
                      }}
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Toplam Kurban Fiyatı (₺) *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={form.total_price}
                    onChange={(e) => handleTotalPriceChange(e.target.value)}
                    placeholder="Örn. 196000"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    {form.sale_mode === "tekil"
                      ? "Birim Satış Fiyatı (₺)"
                      : "1 Hisse Fiyatı (₺)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.share_price}
                    onChange={(e) => handleSharePriceChange(e.target.value)}
                    placeholder="Otomatik hesaplanır"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Canlı Ağırlık (kg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.live_weight_kg}
                    onChange={(e) =>
                      setForm({ ...form, live_weight_kg: e.target.value })
                    }
                    placeholder="Örn. 680"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Tahmini Karkas Et (kg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.estimated_meat_kg}
                    onChange={(e) =>
                      setForm({ ...form, estimated_meat_kg: e.target.value })
                    }
                    placeholder="Örn. 375"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                {effectiveDeliveryType !== "canli_teslim" ? (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-[#111915]">
                        Kesim Günü
                      </label>
                      <select
                        value={form.slaughter_day}
                        onChange={(e) =>
                          setForm({ ...form, slaughter_day: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                      >
                        <option value="1">Bayram 1. Gün</option>
                        <option value="2">Bayram 2. Gün</option>
                        <option value="3">Bayram 3. Gün</option>
                        <option value="4">Bayram 4. Gün</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#111915]">
                        Kesim Sıra No (boşsa sıradaki verilir)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={form.slaughter_order_no}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            slaughter_order_no: e.target.value,
                          })
                        }
                        placeholder="Otomatik"
                        className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                  </>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Padok / Bölme No
                  </label>
                  <input
                    type="text"
                    value={form.pen_no}
                    onChange={(e) =>
                      setForm({ ...form, pen_no: e.target.value })
                    }
                    placeholder="Örn. Padok A-3"
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  />
                </div>

                <div className="flex items-end">
                  <div className="w-full rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-3 py-2 text-xs">
                    <div className="text-[#4E5D55]">
                      Otomatik Tahmini Kesim Zamanı
                    </div>
                    <div className="mt-0.5 font-bold text-[#14532D] tabular-nums">
                      {previewTime}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Açıklama / Notlar
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Yaş, kapak durumu, özel not..."
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#DCE3DF] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#DCE3DF] px-4 py-2 text-sm font-semibold text-[#4E5D55] hover:bg-[#EDF2EF]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving || photoBusy}
                  className="rounded-xl bg-[#14532D] px-5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
                >
                  {saving ? "Kaydediliyor..." : "Kurbanlığı Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function KurbanliklarPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-8 text-sm text-[#4E5D55]">
          Kurbanlıklar yükleniyor...
        </div>
      }
    >
      <KurbanliklarContent />
    </Suspense>
  );
}
