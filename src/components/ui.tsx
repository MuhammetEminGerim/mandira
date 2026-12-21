"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Loader2 } from "lucide-react";

/* Yörükhan ortak arayüz parçaları. Renkler globals.css'teki @theme'den gelir. */

type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "danger";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand text-white hover:bg-brand-hover shadow-sm",
  secondary: "border border-line bg-white text-ink hover:border-[#c3d0c8] hover:bg-page",
  soft: "bg-sage text-brand hover:bg-sage-strong",
  ghost: "text-brand hover:bg-sage",
  danger: "border border-red-200 bg-white text-danger hover:bg-red-50",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: "sm" | "md" = "md") {
  return [
    "ui-press inline-flex items-center justify-center gap-2 rounded-xl font-semibold disabled:cursor-not-allowed disabled:opacity-60",
    size === "sm" ? "min-h-9 px-3 text-xs" : "min-h-11 px-4 text-sm",
    BUTTON_VARIANTS[variant],
  ].join(" ");
}

/** Yükleniyorken kendini kilitler; çift tıklamayla mükerrer kayıt açılmaz. */
export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className = "",
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size) + " " + className}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export type BadgeTone = "brand" | "solid" | "share" | "earth" | "pending" | "danger" | "neutral" | "success";

const BADGE_TONES: Record<BadgeTone, string> = {
  brand: "bg-sage text-brand",
  solid: "bg-brand text-white",
  success: "bg-white text-emerald-800 ring-1 ring-inset ring-emerald-600/40",
  share: "bg-share-soft text-share-ink",
  earth: "bg-earth-soft text-earth-ink",
  pending: "bg-pending-soft text-pending-ink",
  danger: "bg-red-50 text-red-800",
  neutral: "bg-line-soft text-ink-muted",
};

export function Badge({
  tone = "neutral",
  className = "",
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold " +
        BADGE_TONES[tone] +
        " " +
        className
      }
    >
      {children}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={"ui-skeleton " + className} />;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Değer değişince eski sayıdan yenisine akıcı geçer (ör. tahsilat sonrası bakiye). */
export function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString("tr-TR"),
  duration = 600,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || prefersReducedMotion()) {
      from.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = start + (value - start) * eased;
      from.current = next;
      setShown(next);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <span className="tabular-nums">{format(shown)}</span>;
}

/** Aktif seçeneğin arkasındaki zemin kayarak hareket eder. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = wrap.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (wrap.current) observer.observe(wrap.current);
    return () => observer.disconnect();
  }, [value]);
  return (
    <div
      ref={wrap}
      role="group"
      aria-label={label}
      className={"relative flex rounded-xl border border-line bg-white p-1 text-sm " + className}
    >
      {pill ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 rounded-lg bg-sage transition-[left,width] duration-200 ease-out-soft"
          style={{ left: pill.left, width: pill.width }}
        />
      ) : null}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="relative z-10 flex-1 rounded-lg px-3 py-1.5 font-semibold text-ink-muted transition-colors duration-150 aria-pressed:text-brand"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Açılıp kapanan alan; içerik yüksekliği ne olursa olsun akıcı açılır. */
export function Collapse({
  open,
  id,
  children,
  className = "",
}: {
  open: boolean;
  id?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div id={id} className={"ui-collapse " + className} data-open={open} aria-hidden={!open} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

/** Parmakla kaydırılabilen fotoğraf galerisi (scroll-snap; ek kütüphane yok). */
export function PhotoSlider({
  photos,
  alt,
  className = "h-48",
  overlay,
  onOpen,
}: {
  photos: string[];
  alt: string;
  className?: string;
  overlay?: React.ReactNode;
  onOpen?: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const go = (next: number) => {
    const el = track.current;
    if (!el) return;
    const target = Math.max(0, Math.min(photos.length - 1, next));
    el.scrollTo({ left: target * el.clientWidth, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
  if (!photos.length) {
    return (
      <div className={"relative flex flex-col items-center justify-center gap-1.5 bg-line-soft text-sm text-ink-muted " + className}>
        <ImageOff className="size-6" aria-hidden="true" />
        Fotoğraf eklenmedi
        {overlay}
      </div>
    );
  }
  return (
    <div className={"group relative overflow-hidden bg-line-soft " + className}>
      <div
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
        className="ui-scroll-x flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {photos.map((src, i) => (
          <button
            key={src.slice(-40) + i}
            type="button"
            onClick={onOpen}
            tabIndex={onOpen ? 0 : -1}
            aria-label={onOpen ? alt + " detayını aç" : undefined}
            className="h-full w-full shrink-0 snap-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt + " · fotoğraf " + (i + 1)}
              loading={i === 0 ? "eager" : "lazy"}
              draggable={false}
              className="h-full w-full object-cover"
            />
          </button>
        ))}
      </div>
      {overlay}
      {photos.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Önceki fotoğraf"
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="ui-press absolute left-2 top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 disabled:!opacity-0 sm:flex"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Sonraki fotoğraf"
            onClick={() => go(index + 1)}
            disabled={index === photos.length - 1}
            className="ui-press absolute right-2 top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 disabled:!opacity-0 sm:flex"
          >
            <ChevronRight className="size-5" />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5" aria-hidden="true">
            {photos.map((_, i) => (
              <span
                key={i}
                className={
                  "h-1.5 rounded-full bg-white shadow transition-all duration-200 " +
                  (i === index ? "w-4 opacity-100" : "w-1.5 opacity-60")
                }
              />
            ))}
          </div>
          <span className="absolute right-2.5 top-2.5 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums backdrop-blur-sm">
            {index + 1} / {photos.length}
          </span>
        </>
      ) : null}
    </div>
  );
}

/** Kart ve listelerde ortak boş durum. */
export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-sage text-brand">{icon}</span>
      <p className="font-bold text-ink">{title}</p>
      {text ? <p className="max-w-xs text-sm text-ink-muted">{text}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Liste ekranları için yüklenme iskeleti. */
export function ListSkeleton({ rows = 5, label = "Yükleniyor" }: { rows?: number; label?: string }) {
  return (
    <div className="ui-card space-y-3 p-4 sm:p-5" aria-busy="true" aria-label={label}>
      <Skeleton className="h-6 w-48" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-11 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

/** Numaralı adım başlığı (formlar ve adım adım ekranlar). */
export function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-sm font-bold text-ink">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sage text-xs font-extrabold text-brand tabular-nums">
        {n}
      </span>
      {children}
    </span>
  );
}
