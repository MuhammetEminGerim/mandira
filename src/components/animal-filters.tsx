"use client";

import { useState } from "react";
import { AlertCircle, Search, SlidersHorizontal } from "lucide-react";
import { gaps, missing } from "@/lib/animal-record";
import { formatCurrency } from "@/lib/format";
import type { AnimalWithOccupancy as Animal } from "@/types/mandira";

export const initialFilters = {
  search: "", status: "", mode: "", tier: "", free: "", species: "", breed: "", pen: "",
  min: "", max: "", gap: "", sort: "tag",
};
type Filters = typeof initialFilters;
const statuses = [["", "Tümü"], ["open", "Satılmamış"], ["partial", "Kısmi"], ["sold", "Tamamı satılan"], ["free", "Boş hissesi olan"]];
function statusMatch(a: Animal, status: string) {
  switch (status) {
    case "open": return !a.sold_shares;
    case "partial": return a.sold_shares > 0 && a.available_shares > 0;
    case "sold": return !a.available_shares;
    case "free": return a.sale_mode === "hisseli" && a.available_shares > 0;
    default: return true;
  }
}

export function selectAnimals(animals: Animal[], f: Filters) {
  const q = f.search.trim().toLocaleLowerCase("tr");
  const matches = animals.filter(a =>
    (!q || [a.ear_tag_no, a.breed, a.pen_no].some(x => x?.toLocaleLowerCase("tr").includes(q))) &&
    (!f.mode || a.sale_mode === f.mode) &&
    (!f.tier || (a.sale_mode === "hisseli" && String(a.share_tier_price ?? "none") === f.tier)) &&
    (!f.free || (a.sale_mode === "hisseli" && a.available_shares >= Number(f.free))) &&
    (!f.species || a.species === f.species) && (!f.breed || a.breed === f.breed) &&
    (!f.pen || a.pen_no === f.pen) &&
    (!f.min || (a.live_weight_kg != null && a.live_weight_kg >= Number(f.min))) &&
    (!f.max || (a.live_weight_kg != null && a.live_weight_kg <= Number(f.max))) &&
    (!f.gap || (f.gap === "any" ? missing(a).length : missing(a).some(k => k === f.gap)))
  );
  const rows = matches.filter(a => statusMatch(a, f.status));
  const compare = new Intl.Collator("tr", { numeric: true });
  rows.sort((a,b) => {
    const order = f.sort === "weight" ? (b.live_weight_kg ?? 0) - (a.live_weight_kg ?? 0)
      : f.sort === "light" ? (a.live_weight_kg ?? Infinity) - (b.live_weight_kg ?? Infinity)
      : f.sort === "new" ? Date.parse(b.created_at) - Date.parse(a.created_at)
      : f.sort === "free" ? (b.sale_mode === "hisseli" ? b.available_shares : 0) - (a.sale_mode === "hisseli" ? a.available_shares : 0)
      : 0;
    return order || compare.compare(a.ear_tag_no,b.ear_tag_no);
  });
  return { rows, matches };
}

const control = "w-full min-w-0 rounded-lg border border-[#DCE3DF] bg-white px-3 py-2.5 text-sm font-medium text-[#111915] focus:outline-emerald-700";

export function AnimalFilters({ animals, matches, filters: f, change, tiers }: {
  animals: Animal[]; matches: Animal[]; filters: Filters; change: (next: Filters) => void; tiers: number[];
}) {
  const [open, setOpen] = useState(false);
  const incomplete = selectAnimals(animals, {...f,gap:""}).rows.filter(a => missing(a).length);
  const options = (values: (string | null)[]) => Array.from(new Set(values.filter(Boolean))).sort((a,b) => a!.localeCompare(b!, "tr", {numeric:true})).map(v => [v!,v!]);
  const count = Object.entries(f).filter(([k,v]) => !["search","status","sort"].includes(k) && v).length;
  function select(key: keyof Filters, label: string, choices: string[][]) {
    return <label className="grid min-w-0 gap-1 text-xs font-medium text-slate-600">{label}
      <select className={control} value={f[key]} onChange={e => {
        const value = e.target.value;
        const next = { ...f, [key]: value };
        if (key === "mode" && value === "tekil") {
          next.tier = next.free = "";
          if (next.status === "free") next.status = "";
        }
        if ((key === "tier" || key === "free") && value && next.mode === "tekil") next.mode = "";
        change(next);
      }}>
        <option value="">Tümü</option>
        {choices.map(([v,l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>;
  }
  return <section className="space-y-3 rounded-2xl border border-[#DCE3DF] bg-white p-3 sm:p-4">
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-40 flex-auto basis-full sm:basis-auto">
        <Search className="absolute left-3 top-3 size-4 text-slate-500" />
        <input type="search" aria-label="Hayvan ara" placeholder="Küpe, ırk veya padok ara…" className={control + " pl-9"}
          value={f.search} onChange={e => change({...f, search:e.target.value})}/>
      </label>
      <select aria-label="Sıralama" className={control + " sm:w-auto max-sm:flex-1"} value={f.sort} onChange={e => change({...f,sort:e.target.value})}>
        <option value="tag">Küpe no (A–Z)</option><option value="weight">En ağır önce</option><option value="light">En hafif önce</option>
        <option value="new">Yeni kayıtlar önce</option><option value="free">En çok boş hisse</option>
      </select>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-lg border border-[#DCE3DF] px-3 py-2.5 text-sm font-semibold aria-expanded:bg-[#EDF2EF]">
        <SlidersHorizontal className="size-4"/>Filtreler{count > 0 && " (" + count + ")"}
      </button>
      {(count > 0 || f.search || f.status || f.sort !== "tag") && <button type="button" className="px-2 py-2 text-xs font-bold text-emerald-800" onClick={() => change(initialFilters)}>Temizle</button>}
    </div>
    {open && <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F6F8F7] p-3 md:grid-cols-3 xl:grid-cols-5">
      {select("mode","Satış tipi",[["tekil","Tam Kurban"],["hisseli","Hisseli"]])}
      {select("tier","Hisse tipi",[...Array.from(new Set([...tiers,...animals.map(a => a.share_tier_price).filter((n): n is number => !!n)])).map(n => [String(n),formatCurrency(n)]),["none","Belirlenmemiş"]])}
      {select("free","En az boş hisse",Array.from({length:7},(_,i)=>[String(i+1),(i+1)+" hisse"]))}
      {select("species","Tür",[["buyukbas","Büyükbaş"],["kucukbas","Küçükbaş"]])}
      {select("breed","Irk",options(animals.map(a=>a.breed)))}
      {select("pen","Padok",options(animals.map(a=>a.pen_no)))}
      {(["min","max"] as const).map(key => <label key={key} className="grid min-w-0 gap-1 text-xs font-medium text-slate-600">
        {key==="min"?"En az (kg)":"En çok (kg)"}
        <input className={control} type="number" min="0" value={f[key]} onChange={e => change({...f,[key]:e.target.value})}/>
      </label>)}
      {select("gap","Eksik bilgi",[["any","Herhangi biri"],...Object.entries(gaps).map(([k,l])=>[k,l+" ("+incomplete.filter(a=>missing(a).some(x=>x===k)).length+")"])])}
      {f.min && f.max && Number(f.min)>Number(f.max) && <p className="text-xs text-red-700">Alt sınır üst sınırı aşamaz.</p>}
    </div>}
    <div className="flex flex-wrap items-center gap-1">
      {statuses.map(([id,label])=><button key={id} type="button" aria-pressed={f.status===id}
        onClick={()=>change({...f,status:id,mode:id==="free" && f.mode==="tekil"?"":f.mode})}
        className="rounded-lg px-3 py-2 text-xs font-semibold text-[#4E5D55] hover:bg-[#EDF2EF] aria-pressed:bg-[#14532D] aria-pressed:text-white">
        {label} ({matches.filter(a=>statusMatch(a,id)).length})
      </button>)}
      {(!!incomplete.length || !!f.gap) && <button type="button" aria-pressed={!!f.gap} onClick={()=>{change({...f,gap:f.gap?"":"any"});setOpen(!f.gap)}}
        className="ml-auto flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 aria-pressed:ring-1 aria-pressed:ring-amber-500">
        <AlertCircle className="size-4"/>Eksik bilgi ({incomplete.length})
      </button>}
    </div>
  </section>;
}
