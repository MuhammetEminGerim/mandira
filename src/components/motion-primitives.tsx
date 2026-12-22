"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import NumberFlow, { type Format } from "@number-flow/react";
import { Loader2 } from "lucide-react";

/** Ortak fizik ve easing profilleri — tüm uygulamada tutarlı hareket dili */
export const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

export const SPRING_SMOOTH = {
  type: "spring" as const,
  stiffness: 300,
  damping: 28,
  mass: 0.9,
};

/** Tüm uygulama için tutarlı Motion kökü (Windows performans modunda mikro-etkileşimler kapanmasın) */
export function AppMotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig
      reducedMotion="never"
      transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
    >
      {children}
    </MotionConfig>
  );
}

export type SpotlightTone = "brand" | "share" | "earth" | "pending" | "neutral";

const SPOTLIGHT_RGB: Record<SpotlightTone, string> = {
  brand: "20 83 45",
  share: "124 58 237",
  earth: "166 124 82",
  pending: "217 119 6",
  neutral: "20 83 45",
};

/**
 * Fareyi takip eden orman yeşili / anlam tonlu ışık hüzmeli kart.
 * Sıfır React re-render ile CSS değişkenlerini güncelleyerek 60fps çalışır.
 */
export function SpotlightCard({
  children,
  className = "",
  tone = "brand",
  interactive = true,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & {
  tone?: SpotlightTone;
  interactive?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    rest.onPointerMove?.(e);
    if (!interactive || e.pointerType === "touch") return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    el.style.setProperty("--spot-opacity", "1");
  }

  function handlePointerLeave(e: React.PointerEvent<HTMLDivElement>) {
    rest.onPointerLeave?.(e);
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--spot-opacity", "0");
  }

  return (
    <div
      ref={ref}
      {...rest}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        {
          "--spot-rgb": SPOTLIGHT_RGB[tone],
          ...rest.style,
        } as React.CSSProperties
      }
      className={`ui-spotlight relative overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Kenar çizgisinde akan zarif ışık hüzmesi (Border Beam).
 * Özellikle Belge No arama kutusu ve öne çıkan aksiyon alanları için.
 */
export function BorderBeamBox({
  children,
  className = "",
  innerClassName = "",
  focusedOnly = false,
}: {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  focusedOnly?: boolean;
}) {
  return (
    <div
      className={`ui-border-beam ${focusedOnly ? "ui-border-beam-focus" : ""} ${className}`}
    >
      <div className={`relative z-10 ${innerClassName}`}>{children}</div>
    </div>
  );
}

/**
 * Hafif bulanıklıktan netleşerek (blur → sharp) sahneye giren blok.
 * Animasyon bitiminde transform/filter sıfırlanır (fixed modal güvenliği).
 */
export function BlurReveal({
  children,
  delay = 0,
  y = 12,
  inView = false,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  inView?: boolean;
  className?: string;
}) {
  if (inView) {
    return (
      <motion.div
        initial={{ opacity: 0, y, filter: "blur(6px)" }}
        whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.45, delay, ease: EASE_OUT_EXPO }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }
  return (
    <motion.div
      initial={{ opacity: 0, y, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.45, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Sıralı (stagger) dalga açılış kabı.
 */
export function StaggerGroup({
  children,
  className = "",
  stagger = 0.045,
  delayChildren = 0.02,
}: {
  children: React.ReactNode;
  className?: string;
  stagger?: number;
  delayChildren?: number;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
            delayChildren,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10, filter: "blur(4px)" },
        visible: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: { duration: 0.36, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * @number-flow/react tabanlı, Apple Wallet / Stripe stili rakam rakam dönen (odometer) sayaç.
 * İlk açılışta 0'dan hedef değere akıcı tırmanır; değer değiştikçe dikey kayar.
 */
export function RollingNumber({
  value,
  currency = false,
  prefix,
  suffix,
  format,
  animateOnMount = true,
  className = "",
}: {
  value: number;
  currency?: boolean;
  prefix?: string;
  suffix?: string;
  format?: Format;
  animateOnMount?: boolean;
  className?: string;
}) {
  const safe = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!animateOnMount) return;
    const timer = window.setTimeout(() => {
      setMounted(true);
    }, 75);
    return () => window.clearTimeout(timer);
  }, [animateOnMount]);

  const displayed = animateOnMount && !mounted ? 0 : safe;

  return (
    <NumberFlow
      value={displayed}
      locales="tr-TR"
      format={format ?? { maximumFractionDigits: 0 }}
      prefix={prefix}
      suffix={suffix ?? (currency ? " ₺" : undefined)}
      respectMotionPreference={false}
      transformTiming={{ duration: 750, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      spinTiming={{ duration: 750, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      opacityTiming={{ duration: 300, easing: "ease-out" }}
      className={`tabular-nums ${className}`}
    />
  );
}

/**
 * Durum morflayan buton: idle → loading (spinner) → success (SVG çizilen onay tiki ✓).
 */
export function MorphingButton({
  status = "idle",
  idleLabel,
  loadingLabel = "Kaydediliyor…",
  successLabel = "Tamamlandı",
  idleIcon,
  className = "",
  disabled,
  type = "button",
  onClick,
  ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  status?: "idle" | "loading" | "success";
  idleLabel: React.ReactNode;
  loadingLabel?: React.ReactNode;
  successLabel?: React.ReactNode;
  idleIcon?: React.ReactNode;
}) {
  const isBusy = status === "loading" || status === "success";
  const isSuccess = status === "success";

  return (
    <motion.button
      type={type}
      disabled={disabled || isBusy}
      aria-busy={status === "loading" || undefined}
      whileTap={!disabled && !isBusy ? { scale: 0.97 } : undefined}
      transition={SPRING_SNAPPY}
      onClick={onClick}
      className={`relative inline-flex items-center justify-center overflow-hidden transition-colors duration-200 disabled:cursor-not-allowed ${
        isSuccess ? "!bg-emerald-600 !text-white !border-emerald-600" : ""
      } ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      <AnimatePresence mode="wait" initial={false}>
        {status === "idle" ? (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="inline-flex items-center justify-center gap-2"
          >
            {idleIcon}
            <span>{idleLabel}</span>
          </motion.span>
        ) : status === "loading" ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="inline-flex items-center justify-center gap-2"
          >
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            <span>{loadingLabel}</span>
          </motion.span>
        ) : (
          <motion.span
            key="success"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={SPRING_SNAPPY}
            className="inline-flex items-center justify-center gap-2"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <motion.path
                d="M5 13l4 4L19 7"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.34, ease: EASE_OUT_EXPO }}
              />
            </svg>
            <span>{successLabel}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

/**
 * Canlı durum pulse noktası (bekleyen atamalar, kesim durumu vb.).
 */
export function PulseDot({
  tone = "brand",
  className = "",
}: {
  tone?: "brand" | "pending" | "share" | "danger";
  className?: string;
}) {
  const colors = {
    brand: { dot: "bg-emerald-500", ring: "bg-emerald-400" },
    pending: { dot: "bg-amber-500", ring: "bg-amber-400" },
    share: { dot: "bg-violet-500", ring: "bg-violet-400" },
    danger: { dot: "bg-red-500", ring: "bg-red-400" },
  }[tone];

  return (
    <span className={`relative inline-flex size-2.5 shrink-0 ${className}`} aria-hidden="true">
      <span
        className={`ui-pulse-ring absolute inline-flex h-full w-full rounded-full opacity-75 ${colors.ring}`}
      />
      <span className={`relative inline-flex size-2.5 rounded-full ${colors.dot}`} />
    </span>
  );
}

/**
 * AnimatePresence ile hem açılış hem kapanışta spring animasyonlu modal / bottom-sheet.
 */
export function AnimatedModal({
  open,
  onClose,
  labelledBy,
  maxWidthClass = "sm:max-w-md",
  zIndexClass = "z-[80]",
  dismissDisabled = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  dismissDisabled?: boolean;
  children: React.ReactNode;
}) {
  const fallbackId = useId();
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !dismissDisabled) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, dismissDisabled]);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy || fallbackId}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !dismissDisabled) onClose();
          }}
          className={`fixed inset-0 ${zIndexClass} flex items-end justify-center bg-black/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4`}
        >
          <motion.div
            key="modal-panel"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            className={`max-h-[94dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-line bg-white text-ink shadow-2xl sm:max-h-[92dvh] sm:rounded-2xl ${maxWidthClass}`}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
