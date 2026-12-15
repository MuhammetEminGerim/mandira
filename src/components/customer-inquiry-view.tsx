"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileText,
  Phone,
  Search,
  Scissors,
} from "lucide-react";
import {
  formatCurrency,
  getDeliveryTypeTone,
  SPECIES_LABELS,
} from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { PublicInquiryResponse } from "@/types/mandira";

interface CustomerInquiryViewProps {
  initialQuery?: string;
}

const DEMO_QUERIES = [
  { label: "Ahmet Yılmaz (Sıra #3)", value: "10482910482" },
  { label: "Fatma Şahin (Sıra #14)", value: "KRB-2026-104" },
  { label: "Hasan Demir (Sadece Kesim)", value: "KRB-2026-103" },
];

export function CustomerInquiryView({
  initialQuery = "",
}: CustomerInquiryViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicInquiryResponse | null>(null);

  const runLookup = useCallback(async (searchValue: string) => {
    const clean = searchValue.trim();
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
      if (clean.length > 0) {
        setHasSearched(true);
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
  const logoSrc = settings?.logo_url || "/farm-logo-default.svg";

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#111915]">
      <header className="sticky top-0 z-30 border-b border-[#DCE3DF] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt={settings?.business_name || "Mandıra"}
              className="h-9 w-9 rounded-lg border border-[#DCE3DF] object-contain bg-white"
            />
            <span className="text-base font-bold tracking-tight text-[#111915] sm:text-lg">
              {settings?.business_name || "Mandıra Kurban Takip"}
            </span>
          </Link>

          <Link
            href="/panel"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
          >
            Yönetim Paneli
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-2xl border border-[#DCE3DF] bg-white p-6 sm:p-8">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#111915] sm:text-3xl">
              Kurban kaydınızı, kesim sıranızı ve tahmini kesim saatinizi
              sorgulayın
            </h1>
            <p className="mt-2 text-base text-[#4E5D55]">
              11 haneli TC Kimlik Numaranız, kayıtlı telefon numaranız veya
              belge kodunuz ile kurban bilgilerinizi, hizmet şeklinizi, sıraya
              göre tahmini kesim saatinizi ve kalan ödemenizi görüntüleyin.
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
                placeholder="TC Kimlik No (11 hane), Telefon veya Belge No (örn. KRB-2026-101)"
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
        </section>

        {error ? (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
            {error}
          </div>
        ) : null}

        {hasSearched && !loading && data && data.results.length === 0 ? (
          <section className="mt-6 rounded-2xl border border-[#DCE3DF] bg-white p-8 text-center">
            <h2 className="text-lg font-bold text-[#111915]">
              Girilen bilgiyle eşleşen aktif kayıt bulunamadı
            </h2>
            <p className="mt-1.5 text-sm text-[#4E5D55]">
              TC Kimlik Numaranızı 11 hane olarak, telefon numaranızı başında 0
              ile veya belge kodunuzu (KRB-2026-...) kontrol ederek tekrar
              deneyin.
            </p>
          </section>
        ) : null}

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
                  className="overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white"
                >
                  <div className="flex flex-col justify-between gap-4 border-b border-[#DCE3DF] bg-[#F6F8F7]/70 px-6 py-4 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-xl font-bold text-[#111915]">
                        {rec.customer_name}
                      </h2>
                      <span className="text-sm font-semibold text-[#4E5D55] tabular-nums">
                        Belge: {rec.sale_code}
                      </span>
                      {rec.masked_tc ? (
                        <span className="text-sm text-[#4E5D55] tabular-nums">
                          TC: {rec.masked_tc}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-semibold ${getDeliveryTypeTone(rec.delivery_type)}`}
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        {DELIVERY_TYPE_LABELS[rec.delivery_type]}
                      </span>
                      <Link
                        href={`/belge/${rec.sale_id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#EDF2EF]"
                      >
                        <FileText className="h-4 w-4" />
                        PDF Belgeyi Aç
                      </Link>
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
                            {rec.live_weight_kg ? `${rec.live_weight_kg} kg` : "-"}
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
                              Ödenen (Kapora)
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
      </main>
    </div>
  );
}
