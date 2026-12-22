"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Clock,
  FileText,
  MapPin,
  Phone,
  Scissors,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  BorderBeamBox,
  BlurReveal,
  EASE_OUT_EXPO,
  MorphingButton,
  PulseDot,
  RollingNumber,
  SPRING_SNAPPY,
  SpotlightCard,
} from "@/components/motion-primitives";
import {
  getDeliveryTypeTone,
  SPECIES_LABELS,
} from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { PublicInquiryResponse } from "@/types/mandira";

function InquiryStatusTimeline({
  rec,
}: {
  rec: PublicInquiryResponse["results"][number];
}) {
  const paidComplete = rec.remaining_amount <= 0;
  const scheduled =
    rec.animal_assigned &&
    (rec.delivery_type === "canli_teslim" || rec.slaughter_order_no != null);

  const steps = [
    {
      label: "Kayıt Alındı",
      sub: rec.sale_code,
      state: "done" as const,
    },
    {
      label: "Ödeme",
      sub: paidComplete ? "Tamamlandı" : "Kapora / Kısmi",
      state: paidComplete ? ("done" as const) : ("active" as const),
    },
    {
      label: "Kurban Ataması",
      sub: rec.animal_assigned
        ? rec.ear_tag_no ?? "Atandı"
        : "Atama bekleniyor",
      state: rec.animal_assigned
        ? ("done" as const)
        : paidComplete
          ? ("active" as const)
          : ("pending" as const),
    },
    {
      label: rec.delivery_type === "canli_teslim" ? "Teslimat" : "Kesim Sırası",
      sub: !rec.animal_assigned
        ? "Sıra bekleniyor"
        : rec.delivery_type === "canli_teslim"
          ? "Canlı teslim"
          : `${rec.slaughter_day}. Gün · #${rec.slaughter_order_no ?? "-"}`,
      state: scheduled ? ("active" as const) : ("pending" as const),
    },
  ];

  const doneCount = steps.filter((s) => s.state === "done").length;
  const progressPct = Math.min(100, Math.round((doneCount / (steps.length - 1)) * 100));

  return (
    <div className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7]/80 p-3.5 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2 text-xs font-bold text-[#111915]">
        <span className="inline-flex items-center gap-2">
          <PulseDot tone={rec.animal_assigned ? "brand" : "pending"} />
          Canlı Süreç Durumu
        </span>
        <span className="text-[#4E5D55] tabular-nums">
          {scheduled ? "Planlandı" : rec.animal_assigned ? "Atandı" : "Aktif Kayıt"}
        </span>
      </div>
      <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-4 right-4 top-3 hidden h-0.5 bg-[#DCE3DF] sm:block"
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progressPct / 100 }}
            transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
            style={{ transformOrigin: "left center" }}
            className="h-full w-full rounded-full bg-[#14532D]"
          />
        </div>
        {steps.map((step, idx) => (
          <motion.div
            key={step.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 + idx * 0.07, duration: 0.32, ease: EASE_OUT_EXPO }}
            className="relative flex items-start gap-2 sm:flex-col sm:items-start sm:gap-1.5"
          >
            <span
              className={`relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                step.state === "done"
                  ? "border-[#14532D] bg-[#14532D] text-white"
                  : step.state === "active"
                    ? "border-[#14532D] bg-white text-[#14532D] ring-4 ring-[#14532D]/15"
                    : "border-[#C6D2CB] bg-white text-[#6B7A72]"
              }`}
            >
              {step.state === "done" ? (
                <Check className="size-3.5" strokeWidth={3} />
              ) : step.state === "active" ? (
                <PulseDot tone="brand" className="!size-2" />
              ) : (
                idx + 1
              )}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#111915]">{step.label}</div>
              <div className="truncate text-[11px] text-[#4E5D55] tabular-nums">{step.sub}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

interface CustomerInquiryViewProps {
  initialQuery?: string;
}

export function CustomerInquiryView({
  initialQuery = "",
}: CustomerInquiryViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [lookupSuccess, setLookupSuccess] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicInquiryResponse | null>(null);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);

  const runLookup = useCallback(async (searchValue: string) => {
    const clean = searchValue.trim();
    setLoading(true);
    setLookupSuccess(false);
    setError(null);
    try {
      const res = await fetch(
        `/api/public/inquiry?q=${encodeURIComponent(clean)}`,
        { cache: "no-store" }
      );
      const json = (await res.json()) as PublicInquiryResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Sorgulama başarısız oldu.");
      }
      setData(json);
      if (clean.length > 0) {
        setHasSearched(true);
        if (json.results.length > 0) {
          setLookupSuccess(true);
          window.setTimeout(() => setLookupSuccess(false), 1400);
        }
        setTimeout(() => {
          resultSectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 60);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bağlantı hatası.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const clean = initialQuery.trim();
    fetch(`/api/public/inquiry?q=${encodeURIComponent(clean)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as PublicInquiryResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Sorgulama başarısız oldu.");
        }
        return json;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        setError(null);
        if (clean.length > 0) {
          setHasSearched(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Bağlantı hatası.");
      });
    return () => {
      active = false;
    };
  }, [initialQuery]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runLookup(query);
  }

  const settings = data?.settings;
  const businessName =
    settings?.business_name || "Yörükhan Besi Çiftliği";
  const logoSrc = settings?.logo_url || "/farm-logo-default.svg";

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#111915]">
      {/* Tam ekran açılış sahnesi — Ken Burns + CSS Scroll-Driven Parallax */}
      <section className="relative flex min-h-[82vh] flex-col justify-between overflow-hidden bg-[#0E1E15]">
        <div className="ui-scroll-parallax pointer-events-none absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/animals/simental-tosun.jpg"
            alt={businessName}
            className="ui-ken-burns h-full w-full object-cover object-center"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#09160F] via-[#09160F]/55 to-[#09160F]/50"
        />

        {/* Sınırsız şeffaf üst menü */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
          className="relative z-10 mx-auto flex h-20 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-8"
        >
          <Link href="/" className="group flex min-w-0 items-center gap-2 sm:gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt={businessName}
              className="h-9 w-9 shrink-0 rounded-xl border border-white/25 bg-white object-contain p-0.5 transition-transform duration-300 group-hover:scale-105 sm:h-10 sm:w-10"
            />
            <span className="truncate text-xs font-extrabold tracking-tight text-white min-[360px]:text-sm sm:text-xl">
              {businessName}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {settings?.business_phone ? (
              <a
                href={`tel:${settings.business_phone.replace(/\s+/g, "")}`}
                aria-label={`Telefon: ${settings.business_phone}`}
                className="ui-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-white backdrop-blur-sm transition-colors duration-150 hover:bg-white/20 sm:h-auto sm:w-auto sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm"
              >
                <Phone className="h-4 w-4 shrink-0 text-[#86EFAC]" />
                <span className="hidden md:inline">{settings.business_phone}</span>
              </a>
            ) : null}

            <Link
              href="/panel"
              className="ui-press inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-white px-2 text-[11px] font-bold text-[#14532D] shadow-sm transition-colors duration-150 hover:bg-[#ECFDF3] sm:gap-1.5 sm:px-4 sm:text-sm"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Panel</span>
              <span className="hidden sm:inline">Yönetim Paneli</span>
            </Link>
          </div>
        </motion.header>

        {/* Alt ufuk çizgisinde tipografik başlık ve Border-Beam Belge No sorgu çubuğu */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-12 pt-16 sm:px-8 sm:pb-16">
          <div className="max-w-3xl">
            <BlurReveal delay={0.05} y={14}>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/95 backdrop-blur-md">
                <PulseDot tone="brand" />
                Dijital Kurban Kayıt & Kesim Takip Sistemi
              </div>
            </BlurReveal>
            <BlurReveal delay={0.12} y={18}>
              <h1
                className="font-extrabold tracking-[-0.03em] text-white"
                style={{
                  fontSize: "clamp(2.35rem, 5.2vw, 4.5rem)",
                  lineHeight: 1.02,
                }}
              >
                Kurban kaydınıza ve kesim belgenize anında ulaşın
              </h1>
            </BlurReveal>
            <BlurReveal delay={0.2} y={14}>
              <p className="mt-4 max-w-xl text-base text-white/85 sm:text-lg">
                Size verilen belge numarasını girerek kurban bilgilerinizi,
                tahmini kesim saatinizi ve kalan ödemenizi görüntüleyin.
              </p>
            </BlurReveal>
          </div>

          <BlurReveal delay={0.28} y={16} className="mt-8 max-w-2xl">
            <BorderBeamBox>
              <form
                onSubmit={handleSubmit}
                className="flex flex-col gap-2.5 rounded-[0.95rem] bg-white p-2 sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#4E5D55]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Belge No (örn. KRB-2026-101)"
                    aria-label="Belge Numarası"
                    className="w-full rounded-xl bg-transparent py-3 pl-11 pr-3 text-base font-medium text-[#111915] uppercase placeholder:normal-case placeholder:text-[#6B7A72] focus:outline-none"
                  />
                </div>
                <MorphingButton
                  type="submit"
                  status={loading ? "loading" : lookupSuccess ? "success" : "idle"}
                  idleLabel="Belgeyi Sorgula"
                  loadingLabel="Sorgulanıyor..."
                  successLabel="Kayıt Bulundu"
                  className="shrink-0 rounded-xl bg-[#14532D] px-7 py-3.5 text-base font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-75"
                />
              </form>
            </BorderBeamBox>
          </BlurReveal>
        </div>
      </section>

      {/* Sorgu Sonucu veya Hata Alanı */}
      <div
        ref={resultSectionRef}
        className="mx-auto max-w-6xl px-4 sm:px-8"
      >
        <AnimatePresence mode="wait">
          {error ? (
            <motion.div
              key="inquiry-error"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="ui-shake mt-8 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800"
            >
              {error}
            </motion.div>
          ) : null}

          {hasSearched && !loading && data && data.results.length === 0 ? (
            <motion.section
              key="inquiry-empty"
              initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
              className="mt-8 rounded-2xl border border-[#DCE3DF] bg-white p-8 text-center shadow-xs"
            >
              <h2 className="text-lg font-bold text-[#111915]">
                Bu belge numarasıyla eşleşen aktif kayıt bulunamadı
              </h2>
              <p className="mt-1.5 text-sm text-[#4E5D55]">
                Belge numaranızı tam olarak (örneğin <code>KRB-2026-101</code>)
                kontrol edip tekrar deneyin.
              </p>
            </motion.section>
          ) : null}

          {data && data.results.length > 0 ? (
            <motion.div
              key={data.results.map((r) => r.sale_id).join(",")}
              initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.42, ease: EASE_OUT_EXPO }}
              className="mt-10 space-y-6"
            >
              {data.results.map((rec, idx) => {
                const shareText = rec.share_label;

                return (
                  <motion.div
                    key={rec.sale_id}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.08, ...SPRING_SNAPPY }}
                  >
                    <SpotlightCard
                      tone="brand"
                      className="rounded-2xl border border-[#DCE3DF] bg-white shadow-sm"
                    >
                      <article>
                        <div className="flex flex-col gap-4 border-b border-[#DCE3DF] bg-[#F6F8F7] p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-5">
                          <div className="flex flex-wrap items-center gap-3">
                            <h2 className="text-lg font-bold text-[#111915] sm:text-xl">
                              {rec.customer_name}
                            </h2>
                            <span className="text-sm font-semibold text-[#4E5D55] tabular-nums">
                              Belge: {rec.sale_code}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-semibold ${getDeliveryTypeTone(rec.delivery_type)}`}
                            >
                              <Scissors className="h-3.5 w-3.5" />
                              {DELIVERY_TYPE_LABELS[rec.delivery_type]}
                            </span>
                            <Link
                              href={`/belge/${rec.sale_id}`}
                              className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
                            >
                              <FileText className="h-4 w-4" />
                              PDF Belgeyi Aç
                            </Link>
                          </div>
                        </div>

                        <div className="px-4 pt-4 sm:px-6 sm:pt-5">
                          <InquiryStatusTimeline rec={rec} />
                        </div>

                        <div className="grid gap-4 p-4 sm:gap-6 sm:p-6 lg:grid-cols-12">
                          <div className="min-w-0 lg:col-span-5">
                            <div className="group overflow-hidden rounded-xl border border-[#DCE3DF] bg-[#EDF2EF]">
                              {rec.photo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={rec.photo_url}
                                  alt={`Küpe No ${rec.ear_tag_no ?? ""}`}
                                  className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                                />
                              ) : (
                                <div className="flex aspect-[4/3] items-center justify-center px-4 text-center text-sm text-[#4E5D55]">
                                  {rec.animal_assigned
                                    ? "Kurban fotoğrafı eklenmemiş"
                                    : "Hayvan ataması yapılınca fotoğraf burada görünecek"}
                                </div>
                              )}
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                              <div className="border-t border-[#DCE3DF] pt-2">
                                <div className="text-[#4E5D55]">Küpe No</div>
                                <div className="font-bold text-[#111915] tabular-nums">
                                  {rec.ear_tag_no ?? "Atanmadı"}
                                </div>
                              </div>
                              <div className="border-t border-[#DCE3DF] pt-2">
                                <div className="text-[#4E5D55]">Tür / Irk</div>
                                <div className="font-semibold text-[#111915]">
                                  {rec.species
                                    ? `${SPECIES_LABELS[rec.species]} · ${rec.breed ?? ""}`
                                    : "-"}
                                </div>
                              </div>
                              <div className="border-t border-[#DCE3DF] pt-2">
                                <div className="text-[#4E5D55]">Hisse / Satış</div>
                                <div className="font-semibold text-[#111915] tabular-nums">
                                  {shareText}
                                </div>
                              </div>
                              <div className="border-t border-[#DCE3DF] pt-2">
                                <div className="text-[#4E5D55]">Canlı Ağırlık</div>
                                <div className="font-semibold text-[#111915] tabular-nums">
                                  {rec.live_weight_kg ? `${rec.live_weight_kg} kg` : "-"}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex min-w-0 flex-col justify-between space-y-5 sm:space-y-6 lg:col-span-7">
                            <div>
                              <h3 className="text-base font-bold text-[#111915]">
                                {rec.delivery_type === "canli_teslim"
                                  ? "Teslim planı"
                                  : "Kesim sırası ve tahmini kesim zamanı"}
                              </h3>

                              {!rec.animal_assigned ? (
                                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                                  <div className="flex items-center gap-2 font-bold">
                                    <PulseDot tone="pending" />
                                    Hayvan ataması bekleniyor
                                  </div>
                                  <p className="mt-1 text-amber-900">
                                    Hisseniz kayda alındı. Hisse dağıtımı
                                    hayvanların kilosuna göre bayrama yakın yapılır;
                                    hayvanınız belirlenince kesim sırası ve tahmini
                                    saat burada görünecek.
                                  </p>
                                </div>
                              ) : rec.delivery_type === "canli_teslim" ? (
                                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                                  <div className="font-bold">
                                    Canlı Teslim (Kesimsiz)
                                  </div>
                                  <p className="mt-1 text-amber-900">
                                    Bu kurbanlık çiftlik kesim sırasına dahil
                                    değildir; canlı olarak teslim alınacaktır.
                                  </p>
                                </div>
                              ) : (
                                <div className="mt-3 grid gap-4 border-y border-[#DCE3DF] py-4 sm:grid-cols-2">
                                  <div>
                                    <div className="text-sm text-[#4E5D55]">
                                      Kesim Günü ve Sıra No
                                    </div>
                                    <div className="mt-0.5 text-xl font-extrabold text-[#14532D] tabular-nums">
                                      Bayram {rec.slaughter_day}. Gün · Sıra #
                                      {rec.slaughter_order_no ?? "-"}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-1.5 text-sm text-[#4E5D55]">
                                      <Clock className="h-4 w-4 text-[#14532D]" />
                                      Tahmini Kesim Zamanı
                                    </div>
                                    <div className="mt-0.5 text-lg font-extrabold text-[#111915] tabular-nums">
                                      {rec.computed_slaughter_time}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>

                            <div>
                              <h3 className="text-base font-bold text-[#111915]">
                                Ödeme ve kapora özeti
                              </h3>
                              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#DCE3DF] pt-4 sm:grid-cols-3 sm:gap-4">
                                <div className="min-w-0">
                                  <div className="text-xs text-[#4E5D55] sm:text-sm">
                                    Toplam Tutar
                                  </div>
                                  <div className="mt-0.5 break-words text-base font-bold text-[#111915] tabular-nums sm:text-lg">
                                    <RollingNumber value={rec.agreed_price} currency />
                                  </div>
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs text-[#4E5D55] sm:text-sm">
                                    Ödenen (Kapora)
                                  </div>
                                  <div className="mt-0.5 break-words text-base font-bold text-[#15803D] tabular-nums sm:text-lg">
                                    <RollingNumber value={rec.paid_amount} currency />
                                  </div>
                                </div>
                                <div className="col-span-2 min-w-0 sm:col-span-1">
                                  <div className="text-xs text-[#4E5D55] sm:text-sm">
                                    Kalan Miktar
                                  </div>
                                  <div
                                    className={`mt-0.5 break-words text-base font-extrabold tabular-nums sm:text-lg ${
                                      rec.remaining_amount > 0
                                        ? "text-[#B91C1C]"
                                        : "text-[#15803D]"
                                    }`}
                                  >
                                    <RollingNumber value={rec.remaining_amount} currency />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    </SpotlightCard>
                  </motion.div>
                );
              })}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Native CSS Scroll-Driven Reveal + BlurReveal alt bilgilendirme bandı */}
        <section className="py-14">
          <div className="grid gap-8 border-t border-[#DCE3DF] pt-10 md:grid-cols-3">
            {[
              {
                title: "Belge kodunuzla kişisel erişim",
                text: "Kayıt anında size verilen belge numarasıyla yalnızca kendi kurbanınıza ait küpe, hisse ve bakiye detaylarını görürsünüz.",
              },
              {
                title: "Sıraya göre net kesim saati",
                text: "Kesim gününüz, sıra numaranız ve kesim hattı kapasitesine göre hesaplanan tahmini kesim saatiniz belgenizde yer alır.",
              },
              {
                title: "Tek tıkla dijital PDF belge",
                text: "Sorgulama sonrası resmi PDF belgenizi telefonunuza veya bilgisayarınıza indirebilir, WhatsApp üzerinden paylaşabilirsiniz.",
              },
            ].map((item, idx) => (
              <BlurReveal
                key={item.title}
                inView
                delay={idx * 0.08}
                className="ui-scroll-reveal"
              >
                <SpotlightCard
                  tone="brand"
                  className="h-full rounded-2xl border border-transparent bg-white/70 p-5 transition-colors hover:border-[#DCE3DF] hover:bg-white"
                >
                  <h2 className="text-base font-bold text-[#111915]">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#4E5D55]">
                    {item.text}
                  </p>
                </SpotlightCard>
              </BlurReveal>
            ))}
          </div>
        </section>
      </div>

      <footer className="border-t border-[#DCE3DF] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-6 text-sm text-[#4E5D55] sm:flex-row sm:items-center sm:px-8">
          <span className="font-semibold text-[#111915]">{businessName}</span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {settings?.business_address ? (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(settings.business_address)}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Yol tarifi al"
                className="inline-flex items-center gap-1.5 hover:text-[#14532D] hover:underline"
              >
                <MapPin className="h-4 w-4 text-[#14532D]" />
                {settings.business_address}
              </a>
            ) : null}
            {settings?.business_phone ? (
              <a
                href={`tel:${settings.business_phone.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] hover:underline tabular-nums"
              >
                <Phone className="h-4 w-4" />
                {settings.business_phone}
              </a>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
