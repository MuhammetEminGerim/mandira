"use client";

import { useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Edit3, ImageOff, Maximize2, Plus, Share2, X } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { AnimatedModal, EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/motion-primitives";
import { gaps, missing, photosOf, weightsOf } from "@/lib/animal-record";
import { dayInTurkey, formatCurrency, formatDateTimeTR, formatPhoneTR, SPECIES_LABELS } from "@/lib/format";
import { DELIVERY_TYPE_LABELS } from "@/lib/slaughter-schedule";
import type { AnimalWithOccupancy as Animal } from "@/types/mandira";

const primary = "inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-brand hover:bg-line-soft";
const input = "mt-1 block w-full min-w-0 rounded-lg border border-[#C6D2CB] bg-white p-2.5 text-sm font-normal focus:outline-emerald-800";

export function ShareMeter({ animal: a, large = false }: { animal: Animal; large?: boolean }) {
  const full = !a.available_shares;
  return <div className="min-w-24 space-y-1.5" role="img" aria-label={a.sold_shares + " / " + a.total_shares + " hisse dolu"}>
    {!large && <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
      <strong>{a.sold_shares} / {a.total_shares}</strong>
      <span className="text-ink-muted">{a.available_shares ? a.available_shares + " boş" : "Dolu"}</span>
    </div>}
    <div className="flex gap-1" aria-hidden="true">
      {Array.from({length:a.total_shares}, (_,i) => (
        <span key={i} className={"relative flex-1 overflow-hidden rounded-[3px] bg-line-soft " + (large ? "h-2.5" : "h-2")}>
          {i < a.sold_shares && (
            <motion.span
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.42, delay: i * 0.055, ease: EASE_OUT_EXPO }}
              style={{ transformOrigin: "left center" }}
              className={"absolute inset-0 " + (full ? "bg-brand" : "bg-share")}
            />
          )}
        </span>
      ))}
    </div>
    {large && <div className="flex items-center justify-between gap-2 text-sm tabular-nums">
      <strong>{a.sold_shares} / {a.total_shares} hisse dolu</strong>
      <span className={full ? "font-semibold text-brand" : "text-ink-muted"}>{a.available_shares ? a.available_shares + " boş hisse" : "Tamamı dolu"}</span>
    </div>}
  </div>;
}

export function AnimalWarnings({ animal }: { animal: Animal }) {
  const issues = missing(animal);
  return issues.length ? <p className="mt-1 whitespace-normal text-xs font-medium text-amber-800">
    Eksik bilgi · {issues.map(k => gaps[k]).join(", ")}
  </p> : null;
}

function Gallery({ animal: a }: { animal: Animal }) {
  const photos = photosOf(a);
  const [index,setIndex] = useState(0);
  const [fallback,setFallback] = useState(false);
  const zoom = useRef<HTMLDialogElement>(null);
  const active = photos[index] ?? photos[0];
  const text = [a.ear_tag_no, a.breed, a.live_weight_kg && a.live_weight_kg + " kg canlı ağırlık",
    a.sale_mode === "hisseli" ? "Hisseli" : "Tam Kurban",
    a.share_tier_price && "Hisse bedeli " + formatCurrency(a.share_tier_price)].filter(Boolean).join(" · ");
  async function share() {
    try {
      if (navigator.share && active && (active.startsWith("data:image/") || new URL(active,location.href).origin === location.origin)) {
        const res = await fetch(active);
        const blob = await res.blob();
        if (!res.ok || !blob.type.startsWith("image/")) throw new Error();
        const files = [new File([blob], a.ear_tag_no + "." + blob.type.split("/")[1], {type:blob.type})];
        if (navigator.canShare?.({files,text})) {
          await navigator.share({files,text});
          return;
        }
      }
      setFallback(true);
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setFallback(true);
    }
  }
  return <div className="min-w-0 space-y-2">
    {active ? <>
      <button type="button" onClick={()=>zoom.current?.showModal()} className="ui-press relative block w-full overflow-hidden rounded-xl bg-line-soft" aria-label="Fotoğrafı büyüt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="h-52 w-full object-contain" alt={a.ear_tag_no} src={active}/>
        <Maximize2 className="absolute right-2 bottom-2 size-8 rounded-lg bg-white/90 p-2"/>
      </button>
      {photos.length > 1 && <div className="flex gap-2 overflow-x-auto p-1">{photos.map((p,i)=>
        <button type="button" key={i} aria-pressed={active===p} onClick={()=>setIndex(i)} className="ui-press shrink-0 rounded-lg aria-pressed:ring-2 aria-pressed:ring-emerald-700">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p} alt={"Fotoğraf "+(i+1)} className="h-12 w-16 rounded-lg object-cover"/>
        </button>)}</div>}
      <dialog ref={zoom} aria-label="Büyük fotoğraf" onClose={e=>e.stopPropagation()} className="m-auto rounded-xl bg-black backdrop:bg-black/80">
        <button type="button" className="ui-press absolute top-2 right-2 rounded-full bg-white p-2" aria-label="Fotoğrafı kapat" onClick={()=>zoom.current?.close()}><X/></button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="max-h-[88dvh] max-w-[92vw] object-contain" src={active} alt={a.ear_tag_no}/>
      </dialog>
    </> : <div className="grid h-36 place-content-center justify-items-center gap-2 rounded-xl bg-line-soft text-sm text-slate-600"><ImageOff/>Fotoğraf eklenmemiş</div>}
    <button type="button" className={secondary+" w-full"} onClick={share}><Share2 className="size-4"/>{active?"Fotoğraf ve bilgi paylaş":"Bilgileri paylaş"}</button>
    {fallback && <div className="space-y-2 rounded-lg bg-page p-3 text-xs">
      {active && <><p>Fotoğrafı indirip WhatsApp mesajına ekleyebilirsin.</p>
        <a download={a.ear_tag_no+".jpg"} href={active} target="_blank" rel="noreferrer" className="ui-press flex gap-1 font-semibold"><Download className="size-4"/>Fotoğrafı indir</a></>}
      <a className="ui-press block font-bold text-emerald-800" target="_blank" rel="noreferrer" href={"https://wa.me/?text="+encodeURIComponent(text)}>WhatsApp’ta bilgileri aç</a>
    </div>}
  </div>;
}

function WeightHistory({ animal: a }: { animal: Animal }) {
  const { refresh } = usePanel();
  const items = weightsOf(a);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const today = dayInTurkey.format(new Date());
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/animals/"+a.id, {method:"PATCH", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ measured_on:data.get("date"), live_weight_kg:Number(data.get("kg")) })});
      if (!res.ok) throw new Error((await res.json()).error);
      form.reset();
      await refresh();
      setNotice("Tartım kaydedildi.");
    } catch (err) {setNotice(err instanceof Error ? err.message : "Kayıt başarısız.");}
    finally {setBusy(false);}
  }
  const dated = items.filter(i=>i.date);
  const min = Math.min(...dated.map(i=>i.kg));
  const max = Math.max(...dated.map(i=>i.kg));
  const points = dated.map((m,i)=>[12+i*576/Math.max(1,dated.length-1),max===min?55:98-(m.kg-min)*86/(max-min)]);
  return <div className="space-y-4">
    <form onSubmit={save} className="grid gap-3 rounded-xl bg-page p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="min-w-0 text-xs font-medium">Tartım tarihi<input required name="date" type="date" max={today} defaultValue={today} className={input}/></label>
      <label className="min-w-0 text-xs font-medium">Canlı ağırlık (kg)<input required name="kg" type="number" step="0.1" min="0.1" placeholder="Örn. 680" className={input}/></label>
      <button disabled={busy} className={primary}><Plus className="size-4"/>Tartım ekle</button>
    </form>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {dated.length>1 && <figure className="rounded-xl border border-line p-3">
      <figcaption className="flex justify-between text-xs text-ink-muted"><span>Son {dated.length} tartım</span><strong>{min} – {max} kg</strong></figcaption>
      <svg viewBox="0 0 600 110" className="w-full" role="img" aria-label="Tartım sırasına göre ağırlık değişimi">
        {[12,55,98].map(y=><path key={y} d={"M12 "+y+" H588"} stroke="#EDF2EF"/>)}
        <polyline points={points.map(p=>p.join(",")).join(" ")} stroke="#147447" strokeWidth="3" fill="none"/>
        {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill="#147447"><title>{dated[i].date + " · " + dated[i].kg + " kg"}</title></circle>)}
      </svg>
    </figure>}
    {!items.length ? <p className="text-sm">Henüz tartım yok.</p> : <table className="w-full text-left text-sm tabular-nums">
      <thead className="text-xs text-ink-muted"><tr><th>Tartım tarihi</th><th>Ağırlık</th><th className="text-right">Değişim</th></tr></thead>
      <tbody>{items.map((m,i)=>{
        const delta = i ? Math.round((m.kg-items[i-1].kg)*10)/10 : 0;
        return <tr key={i} className="border-b border-line-soft"><td className="py-3">{m.date?.split("-").reverse().join(".") ?? "Tarihsiz ilk kayıt"}</td>
          <td className="font-semibold">{m.kg} kg</td><td className="text-right">{i ? (delta>0?"+":"")+delta.toLocaleString("tr")+" kg" : "—"}</td></tr>;
      }).reverse()}</tbody>
    </table>}
  </div>;
}

export function AnimalSales({ animal: a }: { animal: Animal }) {
  const { snapshot } = usePanel();
  const shared = a.sale_mode === "hisseli";
  const status = {bekliyor:"Bekliyor",kesimde:"Kesimde",parcalaniyor:"Parçalanıyor",hazir:"Hazır",teslim_edildi:"Teslim edildi"};
  const customers = new Map<string, {name: string; phone: string; shares: number}>();
  for (const sale of snapshot?.sales ?? []) {
    if (sale.animal_id !== a.id || sale.sale_status === "iptal") continue;
    const previous = customers.get(sale.customer_id);
    customers.set(sale.customer_id, {
      name: sale.customer.full_name,
      phone: sale.customer.phone,
      shares: (previous?.shares ?? 0) + sale.share_count,
    });
  }
  const heading = shared ? "Hissedarlar (" + customers.size + ")" : "Alıcı";
  return (
    <section id={"animal-sales-" + a.id} aria-label={a.ear_tag_no + " " + heading}
      className="@container rounded-xl border border-line bg-white text-left text-sm whitespace-normal">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-[#EDF5F0] px-4 py-3">
        <div>
          <h3 className="font-bold text-brand">{a.ear_tag_no} · {shared ? "Hisseli" : "Tam Kurban"}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {[a.breed, a.pen_no, a.live_weight_kg && a.live_weight_kg + " kg canlı ağırlık"].filter(Boolean).join(" · ")}
          </p>
        </div>
        {shared && <ShareMeter animal={a}/>}
      </header>
      <div className="grid gap-3 p-4 @2xl:grid-cols-[1fr_2fr]">
        <div className="space-y-1">
          <h4 className="text-xs font-semibold text-ink-muted">Teslim ve kesim</h4>
          <p className="font-semibold">{DELIVERY_TYPE_LABELS[a.delivery_type]}</p>
          {a.delivery_type !== "canli_teslim" && (
            <p>{a.slaughter_day}. gün · {a.slaughter_order_no ? "Sıra #" + a.slaughter_order_no + " · " + a.computed_slaughter_time : "Sıra bekleniyor"}</p>
          )}
          <p className="text-xs text-ink-muted">{status[a.slaughter_status]}</p>
        </div>
        <div className="border-t border-line-soft pt-3 @2xl:border-t-0 @2xl:border-l @2xl:pt-0 @2xl:pl-4">
          <h4 className="text-xs font-semibold text-ink-muted">{heading}</h4>
          {!customers.size && <p className="mt-2">Henüz müşteri atanmamış.</p>}
          <ul className="divide-y divide-line-soft">
            {Array.from(customers, ([id, customer]) => (
              <li key={id} className="flex items-center justify-between gap-3 py-2 last:pb-0">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-3">
                  <strong className="break-words">{customer.name}</strong>
                  <a className="ui-press shrink-0 text-emerald-800 tabular-nums hover:underline" href={"tel:" + customer.phone}>{formatPhoneTR(customer.phone)}</a>
                </div>
                {shared && <span className="shrink-0 rounded-lg bg-share-soft px-2 py-1 text-xs font-semibold text-share-ink">{customer.shares} hisse</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function AnimalDetails({ animal:a, close, edit }: {animal: Animal; close:()=>void; edit:()=>void}) {
  const {snapshot} = usePanel();
  const tabScope = useId();
  const [tab,setTab] = useState(0);
  const sales = snapshot?.sales.filter(s=>s.animal_id===a.id && s.sale_status!=="iptal") ?? [];
  const ids = new Set([a.id,...sales.flatMap(s=>[s.id,...s.payments.map(p=>p.id)])]);
  const events = snapshot?.activity?.filter(e=> ids.has(e.source_id ?? e.id) ||
    e.detail.split(" · ").includes(a.ear_tag_no)) ?? [];
  const shared = a.sale_mode==="hisseli";
  return (
    <AnimatedModal open onClose={close} labelledBy="animal-name" maxWidthClass="sm:w-[95vw] sm:max-w-3xl">
      <div className="flex max-h-[92dvh] flex-col">
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <header className="flex items-center gap-2 px-4 py-4 sm:px-6">
          <div className="min-w-0 flex-1"><h2 id="animal-name" className="break-words text-lg font-extrabold">{a.ear_tag_no}</h2>
            <p className="text-xs text-ink-muted">{SPECIES_LABELS[a.species]} · {a.breed} · {a.pen_no || "Padok girilmedi"}</p>
          </div>
          <button type="button" className={secondary} onClick={edit}><Edit3 className="size-4"/>Düzenle</button>
          <button type="button" aria-label="Detayı kapat" onClick={close} className="ui-press p-2"><X className="size-5"/></button>
        </header>
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-3" aria-label="Hayvan bilgileri">
          {["Genel","Tartımlar","Satış ve kesim","Hareketler"].map((t,i)=> (
            <button
              type="button"
              key={t}
              aria-pressed={tab===i}
              onClick={()=>setTab(i)}
              className="ui-press relative whitespace-nowrap px-2 py-3 text-xs font-semibold text-ink-muted transition-colors duration-200 hover:text-ink aria-pressed:text-brand sm:px-4 sm:text-sm"
            >
              {t}
              {tab === i ? (
                <motion.span
                  layoutId={`animal-detail-tab-${tabScope}`}
                  transition={SPRING_SNAPPY}
                  className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-brand"
                />
              ) : null}
            </button>
          ))}
        </nav>
        <div className="overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            >
              {tab===0 && <div className="grid gap-5 sm:grid-cols-[0.95fr_1.05fr]">
                <Gallery animal={a}/>
                <div className="space-y-4">
                  <dl className="grid grid-cols-2 gap-4 text-sm">
                    {[
                      ["Cinsiyet",a.gender==="disi"?"Dişi":"Erkek"],
                      ["Canlı ağırlık",a.live_weight_kg?a.live_weight_kg+" kg":"—"],
                      ["Satış tipi",shared?"Hisseli":"Tam Kurban"],
                      ...(shared?[["Hisse tipi",a.share_tier_price?formatCurrency(a.share_tier_price):"Belirlenmedi"]]:[])
                    ].map(([name,value])=><div key={name}><dt className="text-xs text-ink-muted">{name}</dt><dd className="mt-1 font-semibold">{value}</dd></div>)}
                  </dl>
                  {shared && <ShareMeter animal={a}/>}
                  <AnimalWarnings animal={a}/>
                  {a.notes && <p className="whitespace-pre-wrap rounded-xl bg-page p-3 text-sm">{a.notes}</p>}
                </div>
              </div>}
              {tab===1 && <WeightHistory animal={a}/>}
              {tab===2 && <AnimalSales animal={a}/>}
              {tab===3 && <ul className="divide-y divide-line-soft text-sm">
                {!events.length && <li>Kayıtlı hareket yok.</li>}
                {events.map(e=><li key={e.id} className="py-3"><strong>{e.title}</strong>
                  <p>{e.detail}</p><p className="mt-1 text-xs text-ink-muted">{formatDateTimeTR(e.created_at)} {e.actor && " · "+e.actor}</p></li>)}
              </ul>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </AnimatedModal>
  );
}
