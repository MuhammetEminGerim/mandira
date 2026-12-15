"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Lock, User } from "lucide-react";

export function PanelLoginForm({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Giriş yapılamadı.");
      }

      const safeNext =
        nextPath && nextPath.startsWith("/panel") ? nextPath : "/panel";
      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş hatası.");
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 space-y-4"
    >
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
          {error}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="panel-username"
          className="block text-sm font-semibold text-[#111915]"
        >
          Kullanıcı Adı
        </label>
        <div className="relative mt-1.5">
          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5D55]" />
          <input
            id="panel-username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="adınız"
            className="w-full rounded-xl border border-[#C6D2CB] bg-white py-3 pl-10 pr-3.5 text-base text-[#111915] placeholder:text-[#8A9991] focus:border-[#14532D] focus:outline-none focus:ring-2 focus:ring-[#14532D]/15"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="panel-password"
          className="block text-sm font-semibold text-[#111915]"
        >
          Şifre
        </label>
        <div className="relative mt-1.5">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5D55]" />
          <input
            id="panel-password"
            type="password"
            autoComplete="current-password"
            required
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
        {loading ? "Kontrol ediliyor..." : "Panele Giriş Yap"}
        <ArrowRight className="h-4 w-4" />
      </button>
    </form>
  );
}
