"use client";

import { Fragment, Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Beef,
  Camera,
  ChevronDown,
  Edit3,
  PieChart,
  Plus,
  ImageOff,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { useFeedback } from "@/components/feedback";
import {
  AnimatedModal,
  MorphingButton,
  SPRING_SNAPPY,
  SpotlightCard,
} from "@/components/motion-primitives";
import { Badge, Button, Collapse, EmptyState, ListSkeleton, PhotoSlider, SegmentedControl, Skeleton, buttonClass } from "@/components/ui";
import { AnimalSales, AnimalDetails, AnimalWarnings, ShareMeter } from "@/components/animal-details";
import { AnimalFilters, initialFilters, selectAnimals } from "@/components/animal-filters";
import { photosOf } from "@/lib/animal-record";
import { dayInTurkey, formatCurrency, SPECIES_LABELS } from "@/lib/format";
import { compressImageToDataUrl } from "@/lib/image-utils";
import type {
  AnimalGender,
  AnimalSpecies,
  AnimalWithOccupancy,
  DeliveryType,
  SaleMode,
} from "@/types/mandira";


const BREED_OPTIONS: Record<AnimalSpecies, string[]> = {
  buyukbas: [
    "Simental",
    "Angus",
    "Akbaş",
    "Holştayn",
    "Mandafon",
  ],
  kucukbas: [
    "Kıvırcık",
    "Sakız",
    "Akkaraman",
    "Morkaraman",
    "Dağlıç",
    "İvesi",
    "Merinos",
  ],
};

interface AnimalFormState {
  id: string | null;
  ear_tag_no: string;
  species: AnimalSpecies;
  breed: string;
  gender: AnimalGender;
  live_weight_kg: string;
  sale_mode: SaleMode;
  share_tier_price: number | null;
  delivery_type: DeliveryType;
  total_shares: string;
  pen_no: string;
  slaughter_day: string;
  slaughter_order_no: string;
  photos: string[];
  measured_on: string;
  notes: string;
}

function emptyAnimalForm(): AnimalFormState {
  return {
    id: null,
    ear_tag_no: "",
    species: "buyukbas",
    breed: "",
    gender: "erkek",
    live_weight_kg: "",
    sale_mode: "hisseli",
    share_tier_price: null,
    delivery_type: "kesim_ve_sokum",
    total_shares: "7",
    pen_no: "",
    slaughter_day: "1",
    slaughter_order_no: "",
    photos: [],
    measured_on: dayInTurkey.format(new Date()),
    notes: "",
  };
}

function animalStatus(a: AnimalWithOccupancy) {
  // Satıldı: koyu dolu yeşil (tamamlandı) · Kısmi: amber · Satışa açık: açık yeşil kenarlı
  if (!a.available_shares) return { label: "Satıldı", tone: "solid" as const };
  if (a.sold_shares) return { label: "Kısmi satıldı", tone: "pending" as const };
  return { label: "Satışa açık", tone: "success" as const };
}

function SaleModeBadge({ animal }: { animal: AnimalWithOccupancy }) {
  return animal.sale_mode === "hisseli"
    ? <Badge tone="share">Hisseli{animal.share_tier_price ? " · " + formatCurrency(animal.share_tier_price) : ""}</Badge>
    : <Badge tone="earth">Tam kurban</Badge>;
}

function KurbanliklarContent() {
  const searchParams = useSearchParams();
  const { snapshot, loading, refresh } = usePanel();
  const { toast, confirm, alert } = useFeedback();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [list, setList] = useState(true);
  const [filters, setFilters] = useState(initialFilters);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(
    () => searchParams.get("yeni") === "1"
  );
  const [form, setForm] = useState<AnimalFormState>(() => emptyAnimalForm());
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {rows:filteredAnimals, matches} = useMemo(
    () => selectAnimals(snapshot?.animals ?? [], filters), [snapshot?.animals, filters]);
  const detail = snapshot?.animals.find(a => a.id === detailId);
  const original = snapshot?.animals.find(a => a.id === form.id);
  const weightChanged = !!form.live_weight_kg && Number(form.live_weight_kg) !== original?.live_weight_kg;

  const effectiveDeliveryType: DeliveryType =
    form.sale_mode === "hisseli" ? "kesim_ve_sokum" : form.delivery_type;

  function salesToggle(animal: AnimalWithOccupancy) {
    const expanded = expandedId === animal.id;
    return (
      <button type="button" aria-expanded={expanded}
        aria-controls={expanded ? "animal-sales-" + animal.id : undefined}
        onClick={() => setExpandedId(expanded ? null : animal.id)}
        className="ui-press inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-brand hover:bg-sage aria-expanded:bg-sage">
        {expanded ? "Kapat" : animal.sale_mode === "hisseli" ? "Hissedarlar" : "Alıcı"}
        <ChevronDown aria-hidden="true" className={"size-4 transition-transform duration-200 " + (expanded ? "rotate-180" : "")}/>
      </button>
    );
  }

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
      live_weight_kg:
        animal.live_weight_kg != null ? String(animal.live_weight_kg) : "",
      sale_mode: animal.sale_mode,
      share_tier_price: animal.share_tier_price,
      delivery_type: animal.delivery_type,
      total_shares: String(animal.total_shares),
      pen_no: animal.pen_no ?? "",
      slaughter_day: String(animal.slaughter_day),
      slaughter_order_no:
        animal.slaughter_order_no != null
          ? String(animal.slaughter_order_no)
          : "",
      photos: photosOf(animal),
      measured_on: dayInTurkey.format(new Date()),
      notes: animal.notes ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleDeleteAnimal(animal: AnimalWithOccupancy) {
    const linked = (snapshot?.sales ?? []).filter(
      (s) => s.animal_id === animal.id && s.sale_status !== "iptal"
    );
    if (linked.length > 0) {
      await alert({
        title: "Bu hayvan silinemez",
        text: `Küpe ${animal.ear_tag_no} kurbanlığına bağlı ${linked.length} aktif satış var (${linked
          .map((s) => s.sale_code)
          .join(", ")}).\n\nÖnce satışın durumunu kontrol edin. Aktif satış varken hayvan silinemez.`,
      });
      return;
    }
    const ok = await confirm({
      title: `Küpe ${animal.ear_tag_no} silinsin mi?`,
      text: "Hayvan listesinden kalıcı olarak silinecek. İptal edilen satışların geçmişi korunacak.",
      confirmLabel: "Evet, sil",
      tone: "danger",
    });
    if (!ok || deletingId) return;
    setDeletingId(animal.id);
    try {
      const res = await fetch(`/api/animals/${animal.id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast(data.error || "Kurbanlık silinemedi.", "error");
        return;
      }
      if (form.id === animal.id) setModalOpen(false);
      await refresh();
      toast(`Küpe ${animal.ear_tag_no} silindi.`);
    } catch {
      toast("Bağlantı hatası. Kurbanlık silinemedi.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length || photoBusy) return;
    setPhotoBusy(true);
    setFormError(null);
    try {
      const added: string[] = [];
      for (const file of files) added.push(await compressImageToDataUrl(file));
      setForm(prev => ({ ...prev, photos: [...new Set([...prev.photos, ...added])] }));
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
    if (saving || photoBusy) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ear_tag_no: form.ear_tag_no,
        species: form.species,
        breed: form.breed,
        gender: form.gender,
        live_weight_kg: form.live_weight_kg ? Number(form.live_weight_kg) : null,

        sale_mode: form.sale_mode,
        share_tier_price: form.sale_mode === "hisseli" ? form.share_tier_price : null,
        delivery_type: effectiveDeliveryType,
        total_shares:
          form.sale_mode === "tekil" ? 1 : Number(form.total_shares) || 7,
        pen_no: form.pen_no || null,
        slaughter_day: Number(form.slaughter_day) || 1,
        slaughter_order_no:
          effectiveDeliveryType === "canli_teslim"
            ? null
            : form.slaughter_order_no
              ? Number(form.slaughter_order_no)
              : undefined,
        photo_url: form.photos[0] ?? null,
        extra_photos: form.photos.slice(1),
        measured_on: weightChanged ? form.measured_on : undefined,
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
      toast(form.id ? "Hayvan bilgileri güncellendi." : "Yeni hayvan kaydedildi.");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Kayıt hatası.");
    } finally {
      setSaving(false);
    }
  }

  const allAnimals = snapshot?.animals ?? [];

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            Hayvanlar
          </h1>
          <p className="mt-1 text-sm text-ink-muted tabular-nums">
            {filteredAnimals.length} / {allAnimals.length} hayvan · Detaylar için küpe numarasına dokun.
          </p>
        </div>

        <div className="flex gap-2">
          <SegmentedControl
            label="Görünüm"
            value={list ? "list" : "cards"}
            onChange={(v) => setList(v === "list")}
            options={[{ value: "list", label: "Liste" }, { value: "cards", label: "Kartlar" }]}
            className="max-sm:flex-1"
          />
          <Button variant="primary" onClick={openCreateModal} className="max-sm:flex-1">
            <Plus className="size-4" />
            Hayvan Ekle
          </Button>
        </div>
      </div>

      <AnimalFilters animals={allAnimals} filters={filters} change={next => { setFilters(next); setExpandedId(null); }}
        tiers={snapshot?.settings.share_tiers.map(t=>t.price) ?? []} matches={matches}/>
      {detail && <AnimalDetails animal={detail} close={()=>setDetailId(null)}
        edit={()=>{setDetailId(null);openEditModal(detail);}}/>}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Hayvanlar yükleniyor">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-96" />)}
        </div>
      ) : filteredAnimals.length === 0 ? (
        <div className="ui-card">
          {allAnimals.length === 0 ? (
            <EmptyState icon={<Beef className="size-6" />} title="Henüz kurbanlık eklenmedi."
              text="İlk hayvanı ekleyerek satış ve hisse takibine başlayın."
              action={<Button variant="primary" size="sm" onClick={openCreateModal}><Plus className="size-4" />Hayvan Ekle</Button>} />
          ) : (
            <EmptyState icon={<Beef className="size-6" />} title="Filtreye uyan kurbanlık kaydı bulunamadı."
              action={<Button size="sm" onClick={() => setFilters(initialFilters)}>Filtreleri temizle</Button>} />
          )}
        </div>
      ) : list ? (
        <div className="ui-card overflow-x-auto [container-type:inline-size]">
          <table className="animal-list w-full whitespace-nowrap text-left text-sm tabular-nums">
            <thead className="bg-page text-xs uppercase tracking-wide text-ink-muted">
              <tr>{["Küpe / Padok", "Tür / Irk", "Ağırlık", "Satış tipi", "Hisse", "Durum", "İşlemler"].map(h =>
                <th key={h} className="bg-page px-4 py-3 font-semibold first:sticky first:left-0 last:text-right">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {filteredAnimals.map(a => {
                const shared = a.sale_mode === "hisseli";
                const sold = !a.available_shares;
                const status = animalStatus(a);
                const expanded = expandedId === a.id && a.active_sales_count > 0;
                const href = (shared ? "/panel/hisse-atama?animalId=" : "/panel/satislar?yeni=1&animalId=") + a.id;
                return <Fragment key={a.id}><tr data-expanded={expanded} className="transition-colors hover:bg-page data-[expanded=true]:bg-page [&>td]:px-4 [&>td]:py-3">
                  <td className="sticky left-0 bg-white"><button type="button" className="flex items-center gap-2.5 text-left hover:text-brand" onClick={()=>setDetailId(a.id)}>
                    {a.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.photo_url} alt="" loading="lazy" className="size-11 rounded-xl object-cover"/>
                    ) : <ImageOff className="size-11 rounded-xl bg-line-soft p-2.5 text-ink-muted"/>}
                    <span><strong className="hover:underline">{a.ear_tag_no}</strong><span className="block text-xs text-ink-muted">{a.pen_no}</span></span>
                  </button><AnimalWarnings animal={a}/></td>
                  <td>{SPECIES_LABELS[a.species]}<p className="text-xs text-ink-muted">{a.breed}</p></td>
                  <td className="max-lg:text-right"><span className="lg:hidden">Canlı </span><strong className="font-semibold">{a.live_weight_kg ? a.live_weight_kg + " kg" : "—"}</strong></td>
                  <td><SaleModeBadge animal={a}/></td>
                  <td>{shared ? <ShareMeter animal={a}/> : "—"}</td>
                  <td className="max-lg:col-start-2 max-lg:row-start-1 max-lg:text-right"><Badge tone={status.tone}>{status.label}</Badge></td>
                  <td className="animal-actions"><div className="flex items-center justify-end gap-2">
                    <div className="flex flex-col items-end max-lg:mr-auto max-lg:flex-row max-lg:flex-wrap max-lg:items-center">
                      {a.active_sales_count > 0 && salesToggle(a)}
                      {!sold && <Link href={href} className="ui-press inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-bold text-brand hover:bg-sage">{shared ? "Hisse Ata" : "Satış yap"}</Link>}
                    </div>
                    <button type="button" aria-label={a.ear_tag_no + " düzenle"} onClick={() => openEditModal(a)} className="ui-press rounded-lg border border-line p-2 hover:bg-page"><Edit3 className="size-4" /></button>
                    <button type="button" aria-label={a.ear_tag_no + " sil"} disabled={deletingId === a.id} onClick={() => handleDeleteAnimal(a)} className="ui-press rounded-lg border border-red-100 p-2 text-danger hover:bg-red-50 disabled:opacity-50"><Trash2 className="size-4" /></button>
                  </div></td>
                </tr>
                {expanded && <tr><td colSpan={7} className="bg-page">
                  <div className="ui-enter sticky left-0 w-[100cqw] p-3"><AnimalSales animal={a}/></div>
                </td></tr>}
                </Fragment>;
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {filteredAnimals.map((animal, index) => {
              const shared = animal.sale_mode === "hisseli";
              const status = animalStatus(animal);
              const expanded = expandedId === animal.id && animal.active_sales_count > 0;
              return (
                <motion.div
                  key={animal.id}
                  layout
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ ...SPRING_SNAPPY, delay: Math.min(index, 6) * 0.025 }}
                >
                  <SpotlightCard
                    tone={shared ? "share" : "earth"}
                    className="ui-card ui-card-hover flex min-w-0 flex-col overflow-hidden"
                  >
                    <article className="flex min-w-0 flex-col">
                <PhotoSlider
                  photos={photosOf(animal)}
                  alt={"Küpe " + animal.ear_tag_no}
                  className="h-52 sm:h-56"
                  onOpen={() => setDetailId(animal.id)}
                  overlay={
                    <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                      <Badge tone={status.tone} className="shadow-sm">{status.label}</Badge>
                    </div>
                  }
                />

                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-lg font-extrabold text-ink tabular-nums">
                        <button type="button" onClick={()=>setDetailId(animal.id)} className="hover:underline">{animal.ear_tag_no}</button>
                      </h2>
                      <p className="text-sm text-ink-muted">
                        {[animal.breed, animal.live_weight_kg ? animal.live_weight_kg + " kg canlı" : "Kilo girilmedi", animal.pen_no].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <SaleModeBadge animal={animal}/>
                  </div>

                  <AnimalWarnings animal={animal}/>

                  <div className="mt-4">
                    {shared
                      ? <ShareMeter animal={animal} large/>
                      : <div className="flex items-center justify-between rounded-xl bg-earth-soft px-3 py-2.5 text-sm">
                          <span className="font-semibold text-earth-ink">Tam kurban</span>
                          <span className="text-earth-ink">{animal.available_shares ? "Satışa açık" : "Satıldı"}</span>
                        </div>}
                  </div>

                  {animal.notes ? (
                    <p className="mt-3 line-clamp-2 rounded-lg bg-page px-3 py-2 text-xs text-ink-muted">
                      <span className="font-semibold text-ink">Not:</span> {animal.notes}
                    </p>
                  ) : null}

                  <div className="mt-4 flex items-center gap-2 border-t border-line-soft pt-3">
                    {animal.available_shares > 0 ? (
                      <Link
                        href={shared ? `/panel/hisse-atama?animalId=${animal.id}` : `/panel/satislar?yeni=1&animalId=${animal.id}`}
                        className={buttonClass("primary") + " flex-1"}
                      >
                        {shared ? <PieChart className="size-4 shrink-0" /> : <UserPlus className="size-4 shrink-0" />}
                        {shared ? "Hisse Ata" : "Satış Yap"}
                      </Link>
                    ) : <div className="flex-1" />}
                    {animal.active_sales_count > 0 && salesToggle(animal)}
                    <button
                      type="button"
                      onClick={() => openEditModal(animal)}
                      aria-label={`Küpe ${animal.ear_tag_no} düzenle`}
                      className={buttonClass("secondary") + " !min-h-11 !px-3"}
                    >
                      <Edit3 className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnimal(animal)}
                      disabled={deletingId === animal.id}
                      title="Kurbanlığı sil"
                      aria-label={`Küpe ${animal.ear_tag_no} kurbanlığını sil`}
                      className={buttonClass("danger") + " !min-h-11 !px-3"}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
                {animal.active_sales_count > 0 && (
                  <Collapse open={expanded}>
                    <div className="px-3 pb-3"><AnimalSales animal={animal}/></div>
                  </Collapse>
                )}
                    </article>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <AnimatedModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        labelledBy="animal-form-title"
        dismissDisabled={photoBusy || saving}
        maxWidthClass="sm:max-w-2xl"
      >
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          <div aria-hidden="true" className="mx-auto -mt-1 mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 id="animal-form-title" className="text-lg font-extrabold text-[#111915]">
                {form.id ? "Hayvan Bilgilerini Düzenle" : "Yeni Hayvan Kaydı"}
              </h2>
              <button
                type="button"
                disabled={photoBusy || saving} onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#4E5D55] hover:bg-[#EDF2EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 sm:mt-5">
              {formError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">
                  {formError}
                </div>
              ) : null}

              <div className="space-y-2.5">
                <span className="text-sm font-semibold text-[#111915]">
                  Satış Modeli
                </span>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: "tekil",
                        title: "Tekil / Tam Kurban",
                        desc: "Hayvanın tamamı tek müşteriye satılır.",
                        icon: UserPlus,
                      },
                      {
                        id: "hisseli",
                        title: "Hisseli Kurban",
                        desc: "Hayvan 2-7 hisseye bölünür, müşterilere dağıtılır.",
                        icon: PieChart,
                      },
                    ] as const
                  ).map((opt) => {
                    const checked = form.sale_mode === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            sale_mode: opt.id,
                            delivery_type:
                              opt.id === "hisseli"
                                ? "kesim_ve_sokum"
                                : prev.delivery_type,
                            total_shares:
                              opt.id === "tekil"
                                ? "1"
                                : prev.sale_mode === "hisseli"
                                  ? prev.total_shares
                                  : "7",
                          }))
                        }
                        className={`flex items-start gap-2.5 rounded-2xl border-2 p-3 text-left transition-colors duration-150 sm:gap-3 sm:p-4 ${
                          checked
                            ? "border-[#14532D] bg-[#ECFDF3] ring-2 ring-[#BBF7D0]"
                            : "border-[#DCE3DF] bg-white hover:border-[#B7C7BE] hover:bg-[#F6F8F7]"
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            checked
                              ? "bg-[#14532D] text-white"
                              : "bg-[#EDF2EF] text-[#14532D]"
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-base font-extrabold text-[#111915]">
                            {opt.title}
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-[#4E5D55]">
                            {opt.desc}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {form.sale_mode === "hisseli" && (
                <div>
                  <label htmlFor="animal-tier" className="block text-sm font-semibold text-[#111915]">
                    Hisse Tipi
                  </label>
                  <select
                    id="animal-tier"
                    value={form.share_tier_price ?? ""}
                    onChange={(e) => {
                      const price = Number(e.target.value) || null;
                      setForm((prev) => ({ ...prev, share_tier_price: price }));
                    }}
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">İlk atamada belirle</option>
                    {snapshot?.settings.share_tiers.map(({ price }) => (
                      <option key={price} value={price}>
                        {price.toLocaleString("tr-TR")} TL
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-4">
                <div className="text-sm font-semibold text-[#111915]">
                  Fotoğraflar · Kapak görseli belgede de kullanılır
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {form.photos.map((photo,i)=><div className="relative" key={i}>
                    <button type="button" aria-pressed={i===0} disabled={photoBusy} className="overflow-hidden rounded-lg bg-white text-xs font-semibold aria-pressed:ring-2 aria-pressed:ring-emerald-700"
                      onClick={()=>setForm({...form,photos:[photo,...form.photos.filter(p=>p!==photo)]})}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo} alt={"Fotoğraf "+(i+1)} className="h-20 w-24 object-cover"/>
                      <span className="block py-1.5">{i===0?"Kapak":"Kapak yap"}</span>
                    </button>
                    <button type="button" disabled={photoBusy} className="absolute top-1 right-1 rounded-full bg-white p-1" aria-label={"Fotoğrafı kaldır "+(i+1)}
                      onClick={()=>setForm({...form,photos:form.photos.filter((_,j)=>j!==i)})}><X className="size-4"/></button>
                  </div>)}
                </div>
                <div className="mt-3">
                  <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]">
                      <Camera className="h-4 w-4" />
                      {photoBusy ? "Sıkıştırılıyor..." : "Kamerayla Çek"}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={photoBusy || saving}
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
                        multiple
                        disabled={photoBusy || saving}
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
                  <select
                    required
                    value={form.breed}
                    onChange={(e) =>
                      setForm({ ...form, breed: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-[#C6D2CB] bg-white px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                  >
                    <option value="">Irk / cins seçin...</option>
                    {BREED_OPTIONS[form.species].map((breed) => (
                      <option key={breed} value={breed}>
                        {breed}
                      </option>
                    ))}
                    {form.breed &&
                    !BREED_OPTIONS[form.species].includes(form.breed) ? (
                      <option value={form.breed}>{form.breed}</option>
                    ) : null}
                  </select>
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
                        breed:
                          BREED_OPTIONS[nextSpecies].includes(prev.breed)
                            ? prev.breed
                            : "",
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
                        setForm((prev) => ({
                          ...prev,
                          total_shares: String(shares),
                        }));
                      }}
                      className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-sm font-medium text-[#111915]">
                    Canlı Ağırlık (kg)
                  </label>
                  <input
                    type="number"
                    min="0.1" step="0.1" required={!!original?.live_weight_kg}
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
                {weightChanged && <label className="text-sm font-medium">Tartım tarihi
                  <input type="date" required max={dayInTurkey.format(new Date())} value={form.measured_on}
                    onChange={e=>setForm({...form,measured_on:e.target.value})} className="mt-1 block w-full rounded-xl border border-[#C6D2CB] px-3 py-2"/>
                </label>}
                <label className="text-sm font-medium">Cinsiyet
                  <select value={form.gender} onChange={e=>setForm({...form,gender:e.target.value as AnimalGender})} className="mt-1 block w-full rounded-xl border border-[#C6D2CB] px-3 py-2">
                    <option value="erkek">Erkek</option><option value="disi">Dişi</option>
                  </select>
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#111915]">
                  Açıklama / Notlar
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Kapak durumu, özel not..."
                  className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#DCE3DF] pt-4">
                <button
                  type="button"
                  disabled={photoBusy || saving} onClick={() => setModalOpen(false)}
                  className={buttonClass("secondary")}
                >
                  Vazgeç
                </button>
                <MorphingButton
                  type="submit"
                  disabled={photoBusy}
                  status={saving ? "loading" : "idle"}
                  idleLabel="Kurbanlığı Kaydet"
                  loadingLabel="Kaydediliyor..."
                  className={buttonClass("primary")}
                />
              </div>
            </form>
        </div>
      </AnimatedModal>
    </div>
  );
}

export default function KurbanliklarPage() {
  return (
    <Suspense
      fallback={
        <ListSkeleton label="Hayvanlar yükleniyor" />
      }
    >
      <KurbanliklarContent />
    </Suspense>
  );
}
