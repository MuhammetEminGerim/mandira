"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Database,
  RotateCcw,
  Save,
  Upload,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { compressImageToDataUrl } from "@/lib/image-utils";
import { buildSchedulePreviewBands } from "@/lib/slaughter-schedule";
import type { MandiraSettings } from "@/types/mandira";

function SettingsForm({
  initial,
  onSaved,
}: {
  initial: MandiraSettings;
  onSaved: () => Promise<void>;
}) {
  const [businessName, setBusinessName] = useState(initial.business_name);
  const [businessPhone, setBusinessPhone] = useState(initial.business_phone);
  const [businessAddress, setBusinessAddress] = useState(
    initial.business_address
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(initial.logo_url);
  const [ibanInfo, setIbanInfo] = useState(initial.iban_info);
  const [footerNote, setFooterNote] = useState(initial.receipt_footer_note);

  // Tahmini Kesim Saati Algoritması parametreleri
  const [startTime, setStartTime] = useState(initial.slaughter_start_time);
  const [initialEndTime, setInitialEndTime] = useState(
    initial.initial_batch_end_time
  );
  const [initialBatchCount, setInitialBatchCount] = useState(
    String(initial.initial_batch_count)
  );
  const [batchSize, setBatchSize] = useState(String(initial.batch_size));
  const [batchDurationMin, setBatchDurationMin] = useState(
    String(initial.batch_duration_min)
  );

  const [logoBusy, setLogoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const previewBands = useMemo(
    () =>
      buildSchedulePreviewBands({
        slaughter_start_time: startTime,
        initial_batch_end_time: initialEndTime,
        initial_batch_count: Number(initialBatchCount) || 10,
        batch_size: Number(batchSize) || 7,
        batch_duration_min: Number(batchDurationMin) || 20,
      }),
    [startTime, initialEndTime, initialBatchCount, batchSize, batchDurationMin]
  );

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoBusy(true);
    try {
      const compressed = await compressImageToDataUrl(file, 480, 0.9);
      setLogoUrl(compressed);
    } finally {
      setLogoBusy(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: businessName,
          business_phone: businessPhone,
          business_address: businessAddress,
          logo_url: logoUrl,
          iban_info: ibanInfo,
          receipt_footer_note: footerNote,
          slaughter_start_time: startTime,
          initial_batch_end_time: initialEndTime,
          initial_batch_count: Number(initialBatchCount) || 10,
          batch_size: Number(batchSize) || 7,
          batch_duration_min: Number(batchDurationMin) || 20,
        }),
      });
      if (res.ok) {
        await onSaved();
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 3000);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSave}
        className="min-w-0 space-y-6 rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6 lg:col-span-7"
      >
        {savedNotice ? (
          <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] p-3 text-sm font-semibold text-[#14532D]">
            <CheckCircle2 className="h-4 w-4" />
            Ayarlar, logo ve kesim saati algoritması kaydedildi.
          </div>
        ) : null}

        {/* Çiftlik Logosu Bölümü */}
        <div className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-4">
          <div className="text-sm font-bold text-[#111915]">
            Çiftlik Logosu (PDF belge başlığı ve dijital onay mühründe görünür)
          </div>
          <p className="mt-1 text-xs text-[#4E5D55]">
            Henüz logonuz yoksa varsayılan çiftlik amblemi kullanılır; logonuz
            hazır olunca buradan tek tıkla yükleyebilirsiniz.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoUrl || "/farm-logo-default.svg"}
              alt="Çiftlik logosu önizleme"
              className="h-16 w-16 rounded-xl border border-[#C6D2CB] bg-white object-contain p-1"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]">
                <Upload className="h-3.5 w-3.5" />
                {logoBusy ? "Yükleniyor..." : "Logo Yükle (PNG / JPG)"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
              {logoUrl ? (
                <button
                  type="button"
                  onClick={() => setLogoUrl(null)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 text-xs font-semibold text-[#4E5D55] hover:bg-[#EDF2EF]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Varsayılana Dön
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* İşletme Bilgileri */}
        <div className="space-y-4">
          <h2 className="text-base font-bold text-[#111915]">
            İşletme ve Belge Bilgileri
          </h2>

          <div>
            <label className="block text-sm font-medium text-[#111915]">
              Mandıra / Çiftlik Adı
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-[#111915]">
                İletişim Telefonu
              </label>
              <input
                type="text"
                value={businessPhone}
                onChange={(e) => setBusinessPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111915]">
                IBAN / Banka Bilgisi
              </label>
              <input
                type="text"
                value={ibanInfo}
                onChange={(e) => setIbanInfo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111915]">
              Kesim Yeri Adresi
            </label>
            <input
              type="text"
              value={businessAddress}
              onChange={(e) => setBusinessAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
            />
          </div>
        </div>

        {/* Tahmini Kesim Süresi Algoritması */}
        <div className="space-y-4 border-t border-[#EDF2EF] pt-5">
          <div>
            <h2 className="text-base font-bold text-[#111915]">
              Tahmini Kesim Saati Algoritması
            </h2>
            <p className="mt-0.5 text-xs text-[#4E5D55]">
              Sıra numarasına göre PDF belgelere yazılacak tahmini kesim saatini
              belirler (sadece kesim hattı hesaplanır, söküm dahil edilmez).
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#111915]">
                Kesim Başlangıcı
              </label>
              <input
                type="text"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="06:30"
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111915]">
                İlk Grup Bitiş Saati
              </label>
              <input
                type="text"
                value={initialEndTime}
                onChange={(e) => setInitialEndTime(e.target.value)}
                placeholder="07:00"
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111915]">
                İlk Grup Hayvan Sayısı
              </label>
              <input
                type="number"
                min={1}
                value={initialBatchCount}
                onChange={(e) => setInitialBatchCount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#111915]">
                Her Dalga / Grup Çıkan Hayvan (6-8 arası)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={batchSize}
                onChange={(e) => setBatchSize(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111915]">
                Bir Grubun Ortalama Kesim Süresi (dk)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                value={batchDurationMin}
                onChange={(e) => setBatchDurationMin(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm tabular-nums focus:border-[#14532D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111915]">
              PDF Belge Alt Notu
            </label>
            <textarea
              rows={3}
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#C6D2CB] px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || logoBusy}
          className="inline-flex items-center gap-2 rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? "Kaydediliyor..." : "Ayarları Kaydet"}
        </button>
      </form>

      <div className="min-w-0 space-y-6 lg:col-span-5">
        <section className="min-w-0 rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 text-base font-bold text-[#111915]">
            <Clock className="h-5 w-5 text-[#14532D]" />
            Sıra → Tahmini Kesim Saati Önizleme
          </div>
          <p className="mt-1 text-xs text-[#4E5D55]">
            Belgelere otomatik basılacak saat aralıkları (değerleri
            değiştirdiğinizde anında güncellenir):
          </p>

          <table className="mt-4 w-full text-left text-xs tabular-nums">
            <thead className="border-b border-[#DCE3DF] text-[#4E5D55]">
              <tr>
                <th className="py-2 font-semibold">Kesim Sırası</th>
                <th className="py-2 font-semibold">Tahmini Zaman</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF]">
              {previewBands.map((band) => (
                <tr key={band.rangeLabel}>
                  <td className="py-2.5 font-bold text-[#111915]">
                    {band.rangeLabel}
                  </td>
                  <td className="py-2.5 font-semibold text-[#14532D]">
                    {band.timeWindow}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="min-w-0 space-y-3 rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2 text-base font-bold text-[#111915]">
            <Database className="h-5 w-5 shrink-0 text-[#14532D]" />
            Supabase Bulut Veritabanı Geçişi
          </div>
          <ol className="list-decimal space-y-2 break-words pl-5 text-xs text-[#4E5D55]">
            <li>
              Arkadaşınız için ücretsiz bir <strong>Supabase</strong> projesi
              oluşturun.
            </li>
            <li>
              <code className="break-all font-semibold text-[#111915]">
                supabase/migrations/0001_mandira_schema.sql
              </code>{" "}
              ve{" "}
              <code className="break-all font-semibold text-[#111915]">
                supabase/migrations/0002_inquiry_by_sale_code.sql
              </code>{" "}
              dosyalarını SQL Editor&apos;de çalıştırın.
            </li>
            <li>
              <code className="break-all">.env.example</code> içindeki Supabase
              ve Meta WhatsApp değişkenlerini Vercel /{" "}
              <code className="break-all">.env.local</code> içine ekleyin.
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}

export default function AyarlarPage() {
  const { snapshot, loading, refresh } = usePanel();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
          Mandıra Ayarları, Çiftlik Logosu ve Kesim Algoritması
        </h1>
        <p className="mt-1 text-sm text-[#4E5D55]">
          Dijital PDF belgelerde görünen çiftlik logosunu, işletme bilgilerini
          ve sıraya göre tahmini kesim süresi kurallarını yönetin
        </p>
      </div>

      {loading || !snapshot ? (
        <div className="rounded-2xl border border-[#DCE3DF] bg-white p-6 text-sm text-[#4E5D55]">
          Ayarlar yükleniyor...
        </div>
      ) : (
        <SettingsForm
          key={`${snapshot.settings.business_name}-${snapshot.settings.batch_size}-${snapshot.settings.batch_duration_min}-${snapshot.settings.logo_url ? "logo" : "default"}`}
          initial={snapshot.settings}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
