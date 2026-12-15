"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import type { AdminSnapshot, PanelSessionUser } from "@/types/mandira";

interface PanelContextValue {
  snapshot: AdminSnapshot | null;
  user: PanelSessionUser | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  switchActor: (actorId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const PanelContext = createContext<PanelContextValue | null>(null);

class UnauthorizedError extends Error {
  constructor() {
    super("Oturum süresi doldu. Yeniden giriş yapın.");
  }
}

async function fetchStoreSnapshot(): Promise<AdminSnapshot> {
  const res = await fetch("/api/store", { cache: "no-store" });
  if (res.status === 401) {
    throw new UnauthorizedError();
  }
  const data = (await res.json()) as AdminSnapshot & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Panel verileri yüklenemedi.");
  }
  return data;
}

export function PanelProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [user, setUser] = useState<PanelSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchStoreSnapshot();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        router.replace("/panel/giris");
        return;
      }
      setError(err instanceof Error ? err.message : "Bağlantı hatası.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchStoreSnapshot(),
      fetch("/api/auth/me", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return null;
          const json = (await res.json()) as { user?: PanelSessionUser };
          return json.user ?? null;
        })
        .catch(() => null),
    ])
      .then(([data, me]) => {
        if (!active) return;
        setSnapshot(data);
        setUser(me);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof UnauthorizedError) {
          router.replace("/panel/giris");
          return;
        }
        setError(err instanceof Error ? err.message : "Bağlantı hatası.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const switchActor = useCallback(
    async (actorId: string) => {
      try {
        const res = await fetch("/api/auth/actor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actor_id: actorId }),
        });
        if (res.status === 401) {
          router.replace("/panel/giris");
          return;
        }
        const data = (await res.json()) as {
          user?: PanelSessionUser;
          error?: string;
        };
        if (!res.ok || !data.user) {
          throw new Error(data.error || "Kullanıcı değiştirilemedi.");
        }
        setUser(data.user);
        setError(null);
        try {
          window.localStorage.setItem("mandira_last_actor_id", data.user.id);
        } catch {
          // Ignore storage errors.
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Kullanıcı değiştirilemedi.");
      }
    },
    [router]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/panel/giris");
    router.refresh();
  }, [router]);

  return (
    <PanelContext.Provider
      value={{ snapshot, user, loading, error, refresh, switchActor, logout }}
    >
      {children}
    </PanelContext.Provider>
  );
}

export function usePanel() {
  const ctx = useContext(PanelContext);
  if (!ctx) {
    throw new Error("usePanel must be used inside PanelProvider");
  }
  return ctx;
}
