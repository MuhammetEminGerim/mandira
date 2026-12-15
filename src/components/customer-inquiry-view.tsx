"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileText,
  ListOrdered,
  MapPin,
  Phone,
  Scissors,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  formatCurrency,
  getDeliveryTypeTone,
  SPECIES_LABELS,
} from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type {
  PublicInquiryResponse,
  PublicOverviewResponse,
  PublicSlaughterScheduleItem,
  SlaughterStatus,
} from "@/types/mandira";

interface CustomerInquiryViewProps {
  initialQuery?: string;
  showPanelLink?: boolean;
}

const DEMO_QUERIES = [
  { label: "Örnek Belge", value: "KRB-2026-101" },
  { label: "Sadece Kesim", value: "KRB-2026-103" },
  { label: "Hisseli Kayıt", value: "KRB-2026-104" },
];

const SLAUGHTER_STATUS_LABELS: Record<SlaughterStatus, string> = {
  bekliyor: "Bekliyor",
  kesimde: "Kesimde",
  parcalaniyor: "Parçalanıyor",
  hazir: "Hazır",
  teslim_edildi: "Teslim Edildi",
};

export function CustomerInquiryView({
  initialQuery = "",
  showPanelLink = false,
}: CustomerInquiryViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicInquiryResponse | null>(null);
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);

  const runLookup = useCallback(async (searchValue: string) => {
    const clean = searchValue.trim();
    if (!clean) return;
    setLoading(true);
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
      setHasSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bağlantı hatası.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/public/overview", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as PublicOverviewResponse;
      })
      .then((json) => {
        if (active && json) setOverview(json);
      })
      .catch(() => {
        // Genel bilgiler yüklenemezse varsayılan başlıklarla devam edilir.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const clean = initialQuery.trim();
    if (!clean) return;
    let active = true;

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
        setHasSearched(true);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Bağlantı hatası.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialQuery]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runLookup(query);
  }

  const settings = data?.settings ?? overview?.settings;
  const logoSrc = settings?.logo_url || "/farm-logo-default.svg";
  const schedule = overview?.schedule ?? [];
  const scheduledDays = Array.from(new Set(schedule.map((a) => a.slaughter_day)))
    .sort((a, b) => a - b);

  function itemsForDay(day: number): PublicSlaughterScheduleItem[] {
    return schedule.filter((item) => item.slaughter_day === day);
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07170E] text-white">
      {/* Arka plan görseli */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/animals/simental-tosun.jpg"
        alt=""
        className="fixed inset-0 h-full w-full object-cover"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#06140C]/90 via-[#0B2415]/80 to-[#06140C]/95" />

      <div className="relative z-10">
        <header className="border-b border-white/10 bg-black/15 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoSrc}
                alt={settings?.business_name || "Mandıra"}
                className="h-10 w-10 shrink-0 rounded-lg border border-white/20 bg-white object-contain p-0.5"
              />
              <span className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg">
                {settings?.business_name || "Mandıra Kurban Takip"}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {showPanelLink ? (
                <Link
                  href="/panel"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-sm font-semibold text-white shadow-sm shadow-emerald-950/30 transition-colors hover:bg-[#166534]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Yönetim Paneline Git</span>
                </Link>
              ) : null}

              {settings?.business_phone ? (
                <a
                  href={`tel:${settings.business_phone.replace(/\s+/g, "")}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                >
                  <Phone className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {settings.business_phone}
                  </span>
                </a>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          {/* Ana menü / karşılama */}
          <section className="py-12 text-center sm:py-16">
            <span className="inline-flex items-center rounded-full border border-emerald-200/30 bg-emerald-400/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-100">
              Kurban Bayramı Takip Sistemi
            </span>
            <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Kurban Kaydınızı ve Kesim Sıranızı Anında Sorgulayın
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg">
              Belge numaranız ile kurban bilgilerinizi, hizmet şeklinizi,
              tahmini kesim saatinizi ve kalan ödemenizi görüntüleyin.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href="#sorgulama"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-emerald-950/30 transition-colors hover:bg-[#166534] sm:w-auto"
              >
                <Search className="h-5 w-5" />
                Belge ile Sorgula
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#kesim-sirasi"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3.5 text-base font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 sm:w-auto"
              >
                <ListOrdered className="h-5 w-5" />
                Kesim Sırasını Gör
              </a>
            </div>

            <div className="mx-auto mt-10 grid max-w-4xl gap-3 sm:grid-cols-3">
              <a
                href="#sorgulama"
                className="group rounded-2xl border border-white/15 bg-white/10 p-4 text-left backdrop-blur-md transition-colors hover:bg-white/15"
              >
                <Search className="h-5 w-5 text-emerald-200" />
                <div className="mt-3 font-bold text-white">Belge Sorgulama</div>
                <div className="mt-1 text-xs leading-relaxed text-white/70">
                  Belge numaranızla kaydınızı ve ödeme durumunuzu görün.
                </div>
              </a>
              <a
                href="#kesim-sirasi"
                className="group rounded-2xl border border-white/15 bg-white/10 p-4 text-left backdrop-blur-md transition-colors hover:bg-white/15"
              >
                <ListOrdered className="h-5 w-5 text-emerald-200" />
                <div className="mt-3 font-bold text-white">Özet Kesim Listesi</div>
                <div className="mt-1 text-xs leading-relaxed text-white/70">
                  Günlere göre sıra numarası ve tahmini kesim saatleri.
                </div>
              </a>
              <a
                href="#iletisim"
                className="group rounded-2xl border border-white/15 bg-white/10 p-4 text-left backdrop-blur-md transition-colors hover:bg-white/15"
              >
                <Phone className="h-5 w-5 text-emerald-200" />
                <div className="mt-3 font-bold text-white">İletişim</div>
                <div className="mt-1 text-xs leading-relaxed text-white/70">
                  Çiftlik adresi ve bizlere ulaşabileceğiniz telefon numarası.
                </div>
              </a>
            </div>
          </section>

          {/* Belge No ile sorgulama */}
          <section
            id="sorgulama"
            className="scroll-mt-20 rounded-3xl bg-white p-6 text-[#111915] shadow-2xl sm:p-8"
          >
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Belge No ile Kurban Sorgula
              </h2>
              <p className="mt-2 text-base text-[#4E5D55]">
                Belgenizde yazan belge numarasını (örn. KRB-2026-101) girerek
                kurban bilgilerinizi, hizmet şeklinizi, tahmini kesim saatinizi
                ve kalan ödemenizi görüntüleyin.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="mt-6 flex flex-col gap-3 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#4E5D55]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Belge No (örn. KRB-2026-101)"
                  autoCapitalize="characters"
                  className="w-full rounded-xl border border-[#C6D2CB] bg-white py-3.5 pl-11 pr-4 text-base text-[#111915] placeholder:text-[#6B7A72] focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#14532D] px-6 py-3.5 text-base font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
              >
                {loading ? "Sorgulanıyor..." : "Kaydı Sorgula"}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#4E5D55]">
              <span>Hızlı deneme:</span>
              {DEMO_QUERIES.map((sample) => (
                <button
                  key={sample.value}
                  type="button"
                  onClick={() => {
                    setQuery(sample.value);
                    runLookup(sample.value);
                  }}
                  className="font-medium text-[#14532D] underline decoration-[#14532D]/35 underline-offset-4 transition-colors duration-150 hover:text-[#0F3F22]"
                >
                  {sample.label}: {sample.value}
                </button>
              ))}
            </div>

            {error ? (
              <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
                {error}
              </div>
            ) : null}

            {hasSearched && !loading && data && data.results.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#DCE3DF] bg-[#F6F8F7] p-8 text-center">
                <h3 className="text-lg font-bold text-[#111915]">
                  Girilen belge numarasıyla eşleşen aktif kayıt bulunamadı
                </h3>
                <p className="mt-1.5 text-sm text-[#4E5D55]">
                  Belge numaranızı (KRB-2026-...) doğru yazdığınızdan emin olup
                  tekrar deneyin.
                </p>
              </div>
            ) : null}
          </section>

          {/* Sorgulama sonuçları */}
          {data && data.results.length > 0 ? (
            <div className="mt-6 space-y-6">
              {data.results.map((rec) => {
                const shareText =
                  rec.sale_mode === "tekil"
                    ? "Tam Kurban"
                    : `${rec.share_count} / ${rec.total_shares} Hisse`;

                return (
                  <article
                    key={rec.sale_id}
                    className="overflow-hidden rounded-2xl bg-white text-[#111915] shadow-xl"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-[#DCE3DF] bg-[#F6F8F7]/70 px-6 py-4 sm:flex-row sm:items-center">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-xl font-bold text-[#111915]">
                          {rec.customer_name}
                        </h2>
                        <span className="text-sm font-semibold text-[#4E5D55] tabular-nums">
                          Belge: {rec.sale_code}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-semibold ${getDeliveryTypeTone(rec.delivery_type)}`}
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          {DELIVERY_TYPE_LABELS[rec.delivery_type]}
                        </span>
                        <a
                          href={`/belge/${rec.sale_id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#EDF2EF]"
                        >
                          <FileText className="h-4 w-4" />
                          PDF Belgeyi Aç
                        </a>
                      </div>
                    </div>

                    <div className="grid gap-6 p-6 lg:grid-cols-12">
                      <div className="lg:col-span-5">
                        <div className="overflow-hidden rounded-xl border border-[#DCE3DF] bg-[#EDF2EF]">
                          {rec.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={rec.photo_url}
                              alt={`Küpe No ${rec.ear_tag_no}`}
                              className="aspect-[4/3] w-full object-cover"
                            />
                          ) : (
                            <div className="flex aspect-[4/3] items-center justify-center text-sm text-[#4E5D55]">
                              Kurban fotoğrafı eklenmemiş
                            </div>
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                          <div className="border-t border-[#DCE3DF] pt-2">
                            <div className="text-[#4E5D55]">Küpe No</div>
                            <div className="font-bold text-[#111915] tabular-nums">
                              {rec.ear_tag_no}
                            </div>
                          </div>
                          <div className="border-t border-[#DCE3DF] pt-2">
                            <div className="text-[#4E5D55]">Tür / Irk</div>
                            <div className="font-semibold text-[#111915]">
                              {SPECIES_LABELS[rec.species]} · {rec.breed}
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
                              {rec.live_weight_kg
                                ? `${rec.live_weight_kg} kg`
                                : "-"}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
                        <div>
                          <h3 className="text-base font-bold text-[#111915]">
                            {rec.delivery_type === "canli_teslim"
                              ? "Teslim planı"
                              : "Kesim sırası ve tahmini kesim zamanı"}
                          </h3>

                          {rec.delivery_type === "canli_teslim" ? (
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
                          <div className="mt-3 grid grid-cols-3 gap-4 border-t border-[#DCE3DF] pt-4">
                            <div>
                              <div className="text-sm text-[#4E5D55]">
                                Toplam Tutar
                              </div>
                              <div className="mt-0.5 text-lg font-bold text-[#111915] tabular-nums">
                                {formatCurrency(rec.agreed_price)}
                              </div>
                            </div>
                            <div>
                              <div className="text-sm text-[#4E5D55]">
                                Ödenen
                              </div>
                              <div className="mt-0.5 text-lg font-bold text-[#15803D] tabular-nums">
                                {formatCurrency(rec.paid_amount)}
                              </div>
                            </div>
                            <div>
                              <div className="text-sm text-[#4E5D55]">
                                Kalan Miktar
                              </div>
                              <div
                                className={`mt-0.5 text-lg font-extrabold tabular-nums ${
                                  rec.remaining_amount > 0
                                    ? "text-[#B91C1C]"
                                    : "text-[#15803D]"
                                }`}
                              >
                                {formatCurrency(rec.remaining_amount)}
                              </div>
                            </div>
                          </div>

                          {settings?.business_phone ? (
                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE3DF] pt-4 text-sm text-[#4E5D55]">
                              <span>
                                Vekâlet işlemi kurban günü çiftliğimizde
                                alınmaktadır.
                              </span>
                              <a
                                href={`tel:${settings.business_phone.replace(/\s+/g, "")}`}
                                className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] hover:underline"
                              >
                                <Phone className="h-4 w-4" />
                                {settings.business_phone}
                              </a>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}

          {/* Özetsel kesim listesi */}
          <section
            id="kesim-sirasi"
            className="mt-10 scroll-mt-20 rounded-3xl bg-white/95 p-6 text-[#111915] shadow-2xl backdrop-blur-md sm:p-8"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Özet Kesim Listesi
                </h2>
                <p className="mt-2 text-sm text-[#4E5D55]">
                  Bayram günlerine göre sıra numarası, küpe numarası, ırk ve
                  tahmini kesim saati. Müşteri bilgileri gizli tutulur.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
                <Clock className="h-4 w-4" />
                Canlı teslim hayvanlar kesim sırasına dahil değildir
              </div>
            </div>

            {scheduledDays.length === 0 ? (
              <div className="mt-6 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-6 text-center text-sm text-[#4E5D55]">
                Henüz kesim sırasına kayıtlı kurbanlık bulunmuyor.
              </div>
            ) : (
              <div className="mt-6 space-y-6">
                {scheduledDays.map((day) => (
                  <div
                    key={day}
                    className="overflow-hidden rounded-2xl border border-[#DCE3DF]"
                  >
                    <div className="flex items-center justify-between bg-[#14532D] px-4 py-2.5 text-white">
                      <h3 className="text-sm font-bold">
                        Bayram {day}. Gün
                      </h3>
                      <span className="text-xs font-medium text-emerald-100 tabular-nums">
                        {itemsForDay(day).length} kurbanlık
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left text-sm">
                        <thead className="border-b border-[#DCE3DF] bg-[#F6F8F7] text-xs uppercase tracking-wide text-[#4E5D55]">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Sıra No</th>
                            <th className="px-4 py-3 font-semibold">Küpe No</th>
                            <th className="px-4 py-3 font-semibold">Tür / Irk</th>
                            <th className="px-4 py-3 font-semibold">
                              Tahmini Kesim Saati
                            </th>
                            <th className="px-4 py-3 font-semibold">Durum</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EDF2EF]">
                          {itemsForDay(day).map((item) => (
                            <tr key={item.animal_id} className="bg-white">
                              <td className="px-4 py-3 font-extrabold text-[#14532D] tabular-nums">
                                #{item.slaughter_order_no ?? "-"}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#111915] tabular-nums">
                                {item.ear_tag_no}
                              </td>
                              <td className="px-4 py-3 text-[#111915]">
                                {SPECIES_LABELS[item.species]} · {item.breed}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#111915] tabular-nums">
                                {item.computed_slaughter_time}
                              </td>
                              <td className="px-4 py-3">
                                <span className="inline-flex rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-2.5 py-1 text-xs font-semibold text-[#4E5D55]">
                                  {SLAUGHTER_STATUS_LABELS[item.slaughter_status]}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* İletişim */}
          <section
            id="iletisim"
            className="mt-10 scroll-mt-20 rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-md sm:p-8"
          >
            <h2 className="text-xl font-bold text-white">İletişim</h2>
            <div className="mt-4 grid gap-4 text-sm text-white/85 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-emerald-200" />
                <div>
                  <div className="font-semibold text-white">Telefon</div>
                  {settings?.business_phone ? (
                    <a
                      href={`tel:${settings.business_phone.replace(/\s+/g, "")}`}
                      className="hover:underline"
                    >
                      {settings.business_phone}
                    </a>
                  ) : (
                    <span>-</span>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-200" />
                <div>
                  <div className="font-semibold text-white">Adres</div>
                  <span>{settings?.business_address || "-"}</span>
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-white/10 bg-black/25 py-5 text-center text-xs text-white/60">
          {settings?.business_name || "Mandıra Kurban Takip"} · Kurban kayıt ve
          kesim sırası takip sistemi
        </footer>
      </div>
    </div>
  );
}
