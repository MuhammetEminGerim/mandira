"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { ArrowLeft, ArrowRight, KeyRound, Lock, Users } from "lucide-react";
import {
  BorderBeamBox,
  EASE_OUT_EXPO,
  MorphingButton,
  SPRING_SNAPPY,
} from "@/components/motion-primitives";
import type { PanelActor } from "@/types/mandira";

const LAST_ACTOR_STORAGE_KEY = "mandira_last_actor_id";

interface LoginResponse {
  ticket?: string;
  actors?: PanelActor[];
  error?: string;
}

interface SelectActorResponse {
  error?: string;
}

export function PanelLoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"password" | "actor">("password");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState("");
  const [actors, setActors] = useState<PanelActor[]>([]);
  const [lastActorId, setLastActorId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);
  const [selectingActorId, setSelectingActorId] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pwScope, animatePw] = useAnimate();

  function triggerShake() {
    setShakeKey((k) => k + 1);
    if (pwScope.current) {
      void animatePw(
        pwScope.current,
        { x: [0, -12, 12, -9, 9, -5, 5, 0] },
        { duration: 0.46, ease: "easeInOut" }
      );
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as LoginResponse;
      if (!res.ok || !data.ticket) {
        throw new Error(data.error || "Giriş yapılamadı.");
      }

      let rememberedActorId: string | null = null;
      try {
        rememberedActorId = window.localStorage.getItem(LAST_ACTOR_STORAGE_KEY);
      } catch {
        // Tarayıcı depolaması kapalıysa hatırlama özelliği olmadan devam edilir.
      }

      setVerified(true);
      await new Promise((r) => window.setTimeout(r, 380));
      setTicket(data.ticket);
      setActors(data.actors ?? []);
      setLastActorId(rememberedActorId);
      setPassword("");
      setVerified(false);
      setStep("actor");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş hatası.");
      triggerShake();
    } finally {
      setLoading(false);
    }
  }

  async function handleActorSelect(actorId: string) {
    if (!ticket || loading) return;
    setLoading(true);
    setSelectingActorId(actorId);
    setError(null);
    try {
      const res = await fetch("/api/auth/select-actor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket, actor_id: actorId }),
      });
      const data = (await res.json()) as SelectActorResponse;
      if (!res.ok) {
        throw new Error(data.error || "Kullanıcı seçilemedi.");
      }

      try {
        window.localStorage.setItem(LAST_ACTOR_STORAGE_KEY, actorId);
      } catch {
        // Depolama kapalıysa sorun değil.
      }

      const safeNext =
        nextPath &&
        (nextPath === "/panel" || nextPath.startsWith("/panel/"))
          ? nextPath
          : "/panel";
      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kullanıcı seçilemedi.");
      setShakeKey((k) => k + 1);
      setSelectingActorId(null);
      setLoading(false);
    }
  }

  function handleBackToPassword() {
    setStep("password");
    setTicket("");
    setActors([]);
    setSelectingActorId(null);
    setError(null);
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === "actor" ? (
        <motion.div
          key="step-actor"
          initial={{ opacity: 0, x: 24, filter: "blur(4px)" }}
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: -24, filter: "blur(4px)" }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          className="mt-6 space-y-4"
        >
          {error ? (
            <div
              key={shakeKey}
              className="ui-shake rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
            >
              {error}
            </div>
          ) : null}

          <div className="rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#111915]">
              <Users className="h-4 w-4 text-[#14532D]" />
              Kim olarak işlem yapacaksınız?
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#4E5D55]">
              Seçtiğiniz isim, bu oturumdaki satış ve tahsilat kayıtlarında
              görünecek.
            </p>
          </div>

          <div className="space-y-2.5">
            {actors.map((actor, idx) => {
              const isLastUsed = actor.id === lastActorId;
              const isPicking = selectingActorId === actor.id;
              return (
                <motion.button
                  key={actor.id}
                  type="button"
                  disabled={loading}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, ...SPRING_SNAPPY }}
                  whileHover={!loading ? { x: 4 } : undefined}
                  whileTap={!loading ? { scale: 0.98 } : undefined}
                  onClick={() => handleActorSelect(actor.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-base font-semibold transition-colors duration-150 disabled:opacity-60 ${
                    isLastUsed
                      ? "border-[#14532D] bg-[#ECFDF3] text-[#14532D] hover:bg-[#DCFCE7]"
                      : "border-[#C6D2CB] bg-white text-[#111915] hover:border-[#14532D]/40 hover:bg-[#F6F8F7]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                        isLastUsed
                          ? "bg-[#14532D] text-white"
                          : "bg-[#EDF2EF] text-[#14532D]"
                      }`}
                    >
                      {actor.display_name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      {actor.display_name}
                      {isLastUsed ? (
                        <span className="ml-2 rounded-md bg-[#14532D]/10 px-2 py-0.5 text-[11px] font-semibold text-[#14532D]">
                          Son kullanılan
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      isPicking ? "translate-x-1" : ""
                    }`}
                  />
                </motion.button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleBackToPassword}
            disabled={loading}
            className="ui-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#4E5D55] transition-colors hover:bg-[#F6F8F7] hover:text-[#111915] disabled:opacity-60"
          >
            <ArrowLeft className="h-4 w-4" />
            Şifre ekranına dön
          </button>
        </motion.div>
      ) : (
        <motion.form
          key="step-password"
          initial={{ opacity: 0, x: -24, filter: "blur(4px)" }}
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: 24, filter: "blur(4px)" }}
          transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
          onSubmit={handlePasswordSubmit}
          className="mt-6 space-y-4"
        >
          <AnimatePresence>
            {error ? (
              <motion.div
                key={`err-${shakeKey}`}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0, x: [0, -10, 10, -8, 8, -4, 4, 0] }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.45, ease: "easeInOut" }}
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
              >
                {error}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div ref={pwScope}>
            <label
              htmlFor="panel-password"
              className="block text-sm font-semibold text-[#111915]"
            >
              Panel Şifresi
            </label>
            <BorderBeamBox focusedOnly className="mt-1.5 !rounded-xl" innerClassName="rounded-[0.65rem] bg-white">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5D55]" />
                <input
                  id="panel-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-[0.65rem] bg-white py-3 pl-10 pr-3.5 text-base text-[#111915] placeholder:text-[#8A9991] focus:outline-none"
                />
              </div>
            </BorderBeamBox>
          </div>

          <MorphingButton
            type="submit"
            status={verified ? "success" : loading ? "loading" : "idle"}
            idleIcon={<KeyRound className="h-4 w-4" />}
            idleLabel={
              <span className="inline-flex items-center gap-2">
                Giriş Yap <ArrowRight className="h-4 w-4" />
              </span>
            }
            loadingLabel="Doğrulanıyor..."
            successLabel="Şifre Doğrulandı"
            className="w-full rounded-xl bg-[#14532D] px-5 py-3.5 text-base font-semibold text-white hover:bg-[#0F3F22] disabled:opacity-75"
          />
        </motion.form>
      )}
    </AnimatePresence>
  );
}
