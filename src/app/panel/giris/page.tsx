import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PanelLoginForm } from "@/components/panel-login-form";
import { getPanelSessionUser } from "@/lib/auth";

export default async function PanelLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const session = await getPanelSessionUser();
  if (session) {
    redirect("/panel");
  }

  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/panel") ? params.next : undefined;

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/animals/simental-tosun.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07170E]/85 via-[#0B2415]/80 to-[#07170E]/92" />

      <main className="relative w-full max-w-md">
        <div className="rounded-3xl border border-white/15 bg-white p-6 shadow-2xl sm:p-8">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/farm-logo-default.svg"
              alt="Mandıra logosu"
              className="h-12 w-12 rounded-xl border border-[#DCE3DF] bg-white object-contain p-1"
            />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#111915]">
                Yönetim Paneli Girişi
              </h1>
              <p className="mt-0.5 text-sm text-[#4E5D55]">
                Tek şifre ile yetkili aile ve personel erişimi
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] px-3.5 py-3 text-xs leading-relaxed text-[#4E5D55]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#14532D]" />
            <span>
              Panel şifresini girdikten sonra işlemi yapan kişiyi seçersiniz.
              Seçtiğiniz isim satış ve tahsilat kayıtlarında görünür; oturumunuz
              bu cihazda açık kalır.
            </span>
          </div>

          <PanelLoginForm nextPath={nextPath} />

          <div className="mt-5 border-t border-[#EDF2EF] pt-4 text-center text-sm">
            <Link
              href="/"
              className="font-semibold text-[#14532D] hover:underline"
            >
              ← Ana ekrana dön
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
