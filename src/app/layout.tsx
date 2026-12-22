import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { AppMotionProvider } from "@/components/motion-primitives";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yörükhan Besi Çiftliği",
  description:
    "Kurbanlık kayıt, hisse ve müşteri atama, kapora takibi, PDF kesim belgesi, canlı kesim sırası ve WhatsApp sorgulama sistemi.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Yörükhan",
  },
};

export const viewport: Viewport = {
  themeColor: "#14532D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-[#F6F8F7] text-[#111915] font-sans antialiased selection:bg-[#14532D] selection:text-white">
        <AppMotionProvider>{children}</AppMotionProvider>
      </body>
    </html>
  );
}
