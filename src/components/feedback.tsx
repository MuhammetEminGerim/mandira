"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { Button } from "@/components/ui";
import { AnimatedModal, SPRING_SNAPPY } from "@/components/motion-primitives";

/* Kısa bildirimler (toast) ve tarayıcının alert/confirm pencereleri yerine
   özel tasarlanmış onay pencereleri. */

type ToastTone = "success" | "error" | "info";
interface Toast { id: number; tone: ToastTone; text: string }

interface ConfirmOptions {
  title: string;
  text?: string;
  confirmLabel?: string;
  cancelLabel?: string | null;
  tone?: "danger" | "brand";
}

interface FeedbackApi {
  toast: (text: string, tone?: ToastTone) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: Omit<ConfirmOptions, "cancelLabel">) => Promise<void>;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

export function useFeedback(): FeedbackApi {
  const api = useContext(FeedbackContext);
  if (!api) throw new Error("useFeedback, FeedbackProvider içinde kullanılmalı.");
  return api;
}

const TOAST_ICON = { success: CheckCircle2, error: XCircle, info: Info };
const TOAST_ICON_COLOR = { success: "text-emerald-400", error: "text-red-400", info: "text-sky-300" };

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const nextId = useRef(1);

  const toast = useCallback((text: string, tone: ToastTone = "success") => {
    const id = nextId.current++;
    setToasts((list) => [...list.slice(-2), { id, tone, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === "error" ? 5000 : 3000);
  }, []);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setDialog({ ...options, resolve })),
    []
  );
  const alert = useCallback(
    async (options: Omit<ConfirmOptions, "cancelLabel">) => {
      await confirm({ confirmLabel: "Tamam", ...options, cancelLabel: null });
    },
    [confirm]
  );

  return (
    <FeedbackContext.Provider value={{ toast, confirm, alert }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-3 lg:bottom-6 lg:left-auto lg:right-6 lg:items-end"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((t) => {
            const Icon = TOAST_ICON[t.tone];
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 18, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.92 }}
                transition={SPRING_SNAPPY}
                role={t.tone === "error" ? "alert" : "status"}
                className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl bg-ink/95 px-4 py-3 text-sm font-medium text-white shadow-xl backdrop-blur-md"
              >
                <Icon className={"size-5 shrink-0 " + TOAST_ICON_COLOR[t.tone]} aria-hidden="true" />
                <span>{t.text}</span>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <ConfirmDialog
        options={dialog}
        close={(ok) => {
          if (!dialog) return;
          dialog.resolve(ok);
          setDialog(null);
        }}
      />
    </FeedbackContext.Provider>
  );
}

function ConfirmDialog({
  options,
  close,
}: {
  options: ConfirmOptions | null;
  close: (ok: boolean) => void;
}) {
  const danger = options?.tone === "danger";
  const Icon = danger ? AlertTriangle : Info;
  return (
    <AnimatedModal
      open={!!options}
      onClose={() => close(false)}
      labelledBy="confirm-title"
      zIndexClass="z-[100]"
      maxWidthClass="sm:max-w-md"
    >
      {options ? (
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
          <div aria-hidden="true" className="mx-auto -mt-1 mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
          <div className="flex items-start gap-3">
            <span
              className={
                "flex size-10 shrink-0 items-center justify-center rounded-xl " +
                (danger ? "bg-red-50 text-danger" : "bg-sage text-brand")
              }
            >
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="confirm-title" className="text-base font-extrabold">
                {options.title}
              </h2>
              {options.text ? (
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-muted">{options.text}</p>
              ) : null}
            </div>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {options.cancelLabel !== null ? (
              <Button onClick={() => close(false)}>{options.cancelLabel ?? "Vazgeç"}</Button>
            ) : null}
            <Button
              autoFocus
              variant={danger ? "danger" : "primary"}
              className={danger ? "!border-transparent !bg-danger !text-white hover:!bg-red-800" : ""}
              onClick={() => close(true)}
            >
              {options.confirmLabel ?? "Onayla"}
            </Button>
          </div>
        </div>
      ) : null}
    </AnimatedModal>
  );
}
