import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mandıra Kurban & Müşteri Takip Sistemi",
    short_name: "Mandıra Kurban",
    description:
      "Kurbanlık kayıt, hisse ve müşteri atama, kapora takibi, PDF kesim belgesi ve canlı kesim sırası uygulaması.",
    start_url: "/panel",
    display: "standalone",
    background_color: "#F6F8F7",
    theme_color: "#14532D",
    lang: "tr",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
