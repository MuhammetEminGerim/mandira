"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { AdminSnapshot } from "@/types/mandira";

interface PanelContextValue {
  snapshot: AdminSnapshot | null;
  loading: boolean;
  error: string | null;
  staffName: string;
  setStaffName: (name: string) => void;
  refresh: () => Promise<void>;
}

const PanelContext = createContext<PanelContextValue | null>(null);

const STAFF_STORAGE_KEY = "mandira_active_staff_name";

async function fetchStoreSnapshot(): Promise<AdminSnapshot> {
  const res = await fetch("/api/store", { cache: "no-store" });
  const data = (await res.json()) as AdminSnapshot & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Panel verileri yüklenemedi.");
  }
  return data;
}

const staffListeners = new Set<() => void>();

function subscribeStaff(listener: () => void) {
  staffListeners.add(listener);
  return () => {
    staffListeners.delete(listener);
  };
}

function getClientStaffName(): string {
  try {
    const saved = window.localStorage.getItem(STAFF_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : "Ahmet";
  } catch {
    return "Ahmet";
  }
}

export function PanelProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const staffName = useSyncExternalStore(
    subscribeStaff,
    getClientStaffName,
    () => "Ahmet"
  );

  const setStaffName = useCallback((name: string) => {
    try {
      window.localStorage.setItem(STAFF_STORAGE_KEY, name);
    } catch {
      // Ignore storage access errors
    }
    staffListeners.forEach((listener) => listener());
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchStoreSnapshot();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bağlantı hatası.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchStoreSnapshot()
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Bağlantı hatası.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PanelContext.Provider
      value={{ snapshot, loading, error, staffName, setStaffName, refresh }}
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
