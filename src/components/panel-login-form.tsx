"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, KeyRound, Lock, Users } from "lucide-react";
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
  const [error, setError] = useState<string | null>(null);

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

      setTicket(data.ticket);
      setActors(data.actors ?? []);
      setLastActorId(rememberedActorId);
      setPassword("");
      setStep("actor");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş hatası.");
    } finally {
      setLoading(false);
    }
  }

  async function handleActorSelect(actorId: string) {
    if (!ticket || loading) return;
    setLoading(true);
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
      setLoading(false);
    }
  }

  function handleBackToPassword() {
    setStep("password");
    setTicket("");
    setActors([]);
    setError(null);
  }

  if (step === "actor") {
    return (
      <div className="mt-6 space-y-4">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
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
          {actors.map((actor) => {
            const isLastUsed = actor.id === lastActorId;
            return (
              <button
                key={actor.id}
                type="button"
                disabled={loading}
                onClick={() => handleActorSelect(actor.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-base font-semibold transition-colors duration-150 disabled:opacity-60 ${
                  isLastUsed
                    ? "border-[#14532D] bg-[#ECFDF3] text-[#14532D] hover:bg-[#DCFCE7]"
                    : "border-[#C6D2CB] bg-white text-[#111915] hover:bg-[#F6F8F7]"
                }`}
              >
                <span>
                  {actor.display_name}
                  {isLastUsed ? (
                    <span className="ml-2 rounded-md bg-[#14532D]/10 px-2 py-0.5 text-[11px] font-semibold text-[#14532D]">
                      Son kullanılan
                    </span>
                  ) : null}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleBackToPassword}
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#4E5D55] transition-colors hover:bg-[#F6F8F7] hover:text-[#111915] disabled:opacity-60"
        >
          <ArrowLeft className="h-4 w-4" />
          Şifre ekranına dön
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
          {error}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="panel-password"
          className="block text-sm font-semibold text-[#111915]"
        >
          Panel Şifresi
        </label>
        <div className="relative mt-1.5">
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
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-3 pl-10 pr-3.5 text-base text-[#111915] placeholder:text-[#8A9991] focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#14532D] px-5 py-3.5 text-base font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60"
      >
        <KeyRound className="h-4 w-4" />
        {loading ? "Kontrol ediliyor..." : "Şifreyi Kontrol Et"}
        <ArrowRight className="h-4 w-4" />
      </button>
    </form>
  );
}
