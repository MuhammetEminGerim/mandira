"use client";

import { useState } from "react";
import Link from "next/link";
import { RefreshCw, Search, Settings } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { DELIVERY_TYPE_SHORT } from "@/lib/slaughter-schedule";

const DAYS = [1, 2, 3, 4];

export default function KesimSirasiPage() {
  const { snapshot, loading, error, refresh } = usePanel();
  const [day, setDay] = useState(1);
  const [search, setSearch] = useState("");
  const sold = (snapshot?.animals ?? []).filter((animal) => animal.active_sales_count > 0);
  const scheduled = sold.filter((a) => a.delivery_type !== "canli_teslim");
  const live = sold.filter((a) => a.delivery_type === "canli_teslim");
  const isLive = day === 0;
  const query = search.trim().toLocaleLowerCase("tr-TR");
  const rows = (isLive ? live : scheduled.filter((a) => a.slaughter_day === day))
    .filter((a) => [a.ear_tag_no, a.pen_no, a.breed].some((value) =>
      value?.toLocaleLowerCase("tr-TR").includes(query)))
    .sort((a, b) => (a.slaughter_order_no ?? Infinity) - (b.slaughter_order_no ?? Infinity)
      || a.ear_tag_no.localeCompare(b.ear_tag_no, "tr", { numeric: true }));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Kesim Sırası</h1>
        <div className="flex items-center gap-3 text-sm font-semibold text-[#14532D]">
          <button type="button" className="flex items-center gap-1 py-2" onClick={() => void refresh()}>
            <RefreshCw className="size-4" />Yenile
          </button>
          <Link href="/panel/ayarlar" className="flex items-center gap-1 py-2">
            <Settings className="size-4" />Saat Ayarları
          </Link>
        </div>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-[#E6EEE8] p-1">
          {[...DAYS, 0].map((d) => (
            <button type="button" key={d} aria-pressed={d === day} onClick={() => { setDay(d); setSearch(""); }}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${day === d ? "bg-[#14532D] text-white" : "text-[#46584C] hover:bg-white"}`}>
              {d ? d + ". Gün" : "Canlı teslim"} ({d ? scheduled.filter((a) => a.slaughter_day === d).length : live.length})
            </button>
          ))}
        </div>
        <label className="flex w-full items-center gap-2 rounded-xl border border-[#DCE3DF] bg-white px-3 py-2 sm:w-72">
          <Search className="size-4 text-[#4E5D55]" />
          <input type="search" aria-label="Hayvan bul" placeholder="Küpe, padok veya ırk ara" value={search}
            onChange={(e) => setSearch(e.target.value)} className="min-w-0 flex-1 text-sm" />
        </label>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {isLive && <p className="font-semibold text-amber-900">Bu hayvanlar kesime girmeyecek.</p>}
      <ol className="divide-y divide-[#DCE3DF] overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white">
        {rows.map((animal) => (
          <li key={animal.id} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 p-3 tabular-nums sm:p-4 md:grid-cols-[5rem_1.3fr_1fr_1.2fr]">
            <div aria-label={isLive ? "Canlı teslim" : "Sıra " + (animal.slaughter_order_no ?? "belirsiz")}
              className="grid min-h-14 min-w-14 place-items-center rounded-xl bg-[#14532D] px-2 text-xl font-extrabold text-white sm:text-2xl">
              {isLive ? "Canlı" : animal.slaughter_order_no ?? "–"}
            </div>
            <div className="min-w-0">
              <div className="break-words text-lg font-extrabold sm:text-xl">{animal.ear_tag_no}</div>
              <div className="text-sm text-[#4E5D55]">{animal.breed}{animal.live_weight_kg ? " · " + animal.live_weight_kg + " kg" : ""}</div>
            </div>
            <div className="col-span-2 flex items-center gap-2 md:col-span-1">
              <span className="text-sm text-[#4E5D55]">Padok</span>
              <strong className="text-lg">{animal.pen_no || "Belirtilmedi"}</strong>
            </div>
            {!isLive && (
              <div className="col-span-2 flex flex-wrap justify-between gap-x-2 md:col-span-1 md:block md:text-right">
                <strong className="block text-base text-[#14532D]">{animal.computed_slaughter_time}</strong>
                <span className="text-sm text-[#4E5D55]">{DELIVERY_TYPE_SHORT[animal.delivery_type]}</span>
              </div>
            )}
          </li>
        ))}
        {!rows.length && <li className="p-8 text-center text-[#4E5D55]">{loading ? "Yükleniyor…" : query ? "Eşleşen hayvan bulunamadı." : "Listede hayvan yok."}</li>}
      </ol>
    </div>
  );
}
