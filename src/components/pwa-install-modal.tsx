"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registration) => {
          registration.update().catch(() => {});
        })
        .catch(() => {
          // Service worker optional in dev/non-https environments
        });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  async function handleDirectInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setOpen(false);
    }
    setDeferredPrompt(null);
  }

  if (installed) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Telefona Uygulama Olarak Kur"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DCE3DF] bg-white px-2.5 text-sm font-medium text-[#111915] transition-colors duration-150 hover:bg-[#EDF2EF] 2xl:px-3"
      >
        <Smartphone className="h-4 w-4 shrink-0 text-[#14532D]" />
        <span className="hidden 2xl:inline">Telefona Kur</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DCE3DF] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="pwa-modal-title"
                  className="text-lg font-bold text-[#111915]"
                >
                  iPhone ve Android telefona uygulama olarak kurun
                </h2>
                <p className="mt-1 text-sm text-[#4E5D55]">
                  App Store veya APK gerekmeden 3-4 kişinin telefonunda tam ekran
                  uygulama gibi çalışır ve aynı veritabanına bağlanır.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-[#4E5D55] transition-colors duration-150 hover:bg-[#EDF2EF]"
                aria-label="Kapat"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {deferredPrompt ? (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleDirectInstall}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#14532D] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
                >
                  <Download className="h-4 w-4" />
                  Uygulamayı şimdi bu cihaza yükle
                </button>
              </div>
            ) : null}

            <div className="mt-5 space-y-4 border-t border-[#DCE3DF] pt-4 text-sm">
              <div>
                <div className="flex items-center gap-2 font-semibold text-[#111915]">
                  <Share className="h-4 w-4 text-[#14532D]" />
                  iPhone (iOS Safari) kurulumu
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[#4E5D55]">
                  <li>Bu adresi Safari tarayıcısında açın.</li>
                  <li>Alt menüdeki Paylaş (yukarı ok) simgesine dokunun.</li>
                  <li>&quot;Ana Ekrana Ekle&quot; seçeneğine basıp onaylayın.</li>
                </ol>
              </div>

              <div className="border-t border-[#DCE3DF] pt-4">
                <div className="flex items-center gap-2 font-semibold text-[#111915]">
                  <Smartphone className="h-4 w-4 text-[#14532D]" />
                  Android (Chrome) kurulumu
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[#4E5D55]">
                  <li>Chrome sağ üstteki üç nokta menüsünü açın.</li>
                  <li>&quot;Ana ekrana ekle&quot; veya &quot;Uygulamayı yükle&quot;ye dokunun.</li>
                  <li>Ana ekranda Yörükhan simgesiyle tek dokunuşta açın.</li>
                </ol>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-[#14532D] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22]"
              >
                Anladım
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
