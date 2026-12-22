"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Beef,
  ClipboardList,
  CornerDownLeft,
  ExternalLink,
  FileText,
  Home,
  ImageOff,
  ListOrdered,
  MessageCircle,
  MessageSquare,
  PieChart,
  Plus,
  Search,
  Settings,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { CustomerDetails } from "@/components/customer-details";
import { PaymentDialog } from "@/components/payment-dialog";
import {
  BorderBeamBox,
  EASE_OUT_EXPO,
  PulseDot,
  SPRING_SNAPPY,
} from "@/components/motion-primitives";
import {
  buildCustomerWhatsAppLink,
  formatCurrency,
  formatPhoneTR,
  getSaleShareLabel,
} from "@/lib/format";
import type { SaleWithDetails } from "@/types/mandira";

interface PaletteItem {
  id: string;
  group: "actions" | "sales" | "animals" | "customers" | "pages";
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: "brand" | "share" | "earth" | "pending" | "danger" | "neutral";
  photo?: string | null;
  pendingDot?: boolean;
  icon: React.ReactNode;
  keywords: string;
  onSelect: () => void;
  secondaryActions?: {
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
    tone?: "brand" | "neutral";
  }[];
}

const GROUP_LABELS: Record<PaletteItem["group"], string> = {
  actions: "Hızlı İşlemler",
  sales: "Satış & Belge",
  animals: "Kurbanlıklar",
  customers: "Müşteriler",
  pages: "Sayfalar",
};

const GROUP_ORDER: PaletteItem["group"][] = [
  "sales",
  "animals",
  "customers",
  "actions",
  "pages",
];

const BADGE_CLASSES: Record<NonNullable<PaletteItem["badgeTone"]>, string> = {
  brand: "bg-sage text-brand",
  share: "bg-share-soft text-share-ink",
  earth: "bg-earth-soft text-earth-ink",
  pending: "bg-pending-soft text-pending-ink",
  danger: "bg-red-50 text-danger",
  neutral: "bg-line-soft text-ink-muted",
};

const OPEN_PALETTE_EVENT = "mandira:open-palette";

/** Panelin herhangi bir ekranından (ör. mobil arama barı) komut paletini açar. */
export function openCommandPalette(initialQuery = "") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ query?: string }>(OPEN_PALETTE_EVENT, {
      detail: { query: initialQuery },
    })
  );
}

function normTR(value: string | null | undefined): string {
  return (value ?? "").toLocaleLowerCase("tr-TR").trim();
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const router = useRouter();
  const { snapshot, refresh } = usePanel();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [paymentSale, setPaymentSale] = useState<SaleWithDetails | null>(null);
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const baseUrl = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  );

  const close = useCallback(() => {
    onOpenChange(false);
    setQuery("");
    setActiveIndex(0);
  }, [onOpenChange]);

  const navigate = useCallback(
    (href: string) => {
      close();
      router.push(href);
    },
    [close, router]
  );

  const openPayment = useCallback(
    (sale: SaleWithDetails) => {
      close();
      setPaymentSale(sale);
    },
    [close]
  );

  const openCustomerDetail = useCallback(
    (customerId: string) => {
      close();
      setDetailCustomerId(customerId);
    },
    [close]
  );

  // Global Ctrl+K / Cmd+K kısayolu
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) {
          close();
        } else {
          setQuery("");
          setActiveIndex(0);
          onOpenChange(true);
        }
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        close();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange, close]);

  // Mobil veya sayfa içi tetikleyicilerden açma olayı
  useEffect(() => {
    function handleOpenEvent(e: Event) {
      const custom = e as CustomEvent<{ query?: string }>;
      setQuery(custom.detail?.query ?? "");
      setActiveIndex(0);
      onOpenChange(true);
    }
    window.addEventListener(OPEN_PALETTE_EVENT, handleOpenEvent);
    return () =>
      window.removeEventListener(OPEN_PALETTE_EVENT, handleOpenEvent);
  }, [onOpenChange]);

  // Açılınca input'a odaklan ve arka plan kaydırmasını kilitle
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(t);
    };
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = normTR(query);
    const digitsOnly = q.replace(/\D/g, "");
    const results: PaletteItem[] = [];

    const matches = (keywords: string) => {
      if (!q) return true;
      const hay = normTR(keywords);
      if (hay.includes(q)) return true;
      if (digitsOnly.length >= 3 && hay.replace(/\D/g, "").includes(digitsOnly)) {
        return true;
      }
      return false;
    };

    const actions: PaletteItem[] = [
      {
        id: "act-new-sale",
        group: "actions",
        title: "Yeni Satış Oluştur",
        subtitle: "Tam kurban veya hisse kaydı aç",
        icon: <UserPlus className="size-4" />,
        keywords: "yeni satış oluştur tam hisse müşteri ekle kayıt",
        onSelect: () => navigate("/panel/satislar?yeni=1"),
      },
      {
        id: "act-new-animal",
        group: "actions",
        title: "Yeni Hayvan Ekle",
        subtitle: "Küpe, fotoğraf ve tartım kaydı",
        icon: <Plus className="size-4" />,
        keywords: "yeni hayvan kurbanlık ekle küpe büyükbaş küçükbaş",
        onSelect: () => navigate("/panel/kurbanliklar?yeni=1"),
      },
      {
        id: "act-share-assign",
        group: "actions",
        title: "Hisse Atama",
        subtitle: "Bekleyen hisseleri kurbanlıklara dağıt",
        icon: <PieChart className="size-4" />,
        keywords: "hisse atama dağıt bekleyen kurbanlık",
        onSelect: () => navigate("/panel/hisse-atama"),
      },
      {
        id: "act-payments",
        group: "actions",
        title: "Ödeme Al / Tahsilatlar",
        subtitle: "Kalan bakiyeler ve tahsilat geçmişi",
        icon: <Wallet className="size-4" />,
        keywords: "ödeme al tahsilat kapora bakiye kalan borç",
        onSelect: () => navigate("/panel/odemeler"),
      },
    ];

    for (const item of actions) {
      if (matches(`${item.title} ${item.subtitle ?? ""} ${item.keywords}`)) {
        results.push(item);
      }
    }

    // Canlı veriler: Satışlar & Belgeler
    const activeSales = (snapshot?.sales ?? []).filter(
      (s) => s.sale_status !== "iptal"
    );
    const salesLimit = q ? 8 : 4;
    let addedSales = 0;

    for (const sale of activeSales) {
      if (addedSales >= salesLimit) break;
      const kw = [
        sale.sale_code,
        sale.customer.full_name,
        sale.customer.phone,
        formatPhoneTR(sale.customer.phone),
        sale.animal?.ear_tag_no,
        sale.animal?.breed,
        sale.created_by_name,
      ]
        .filter(Boolean)
        .join(" ");

      if (!q || !matches(kw)) {
        if (!q) {
          // Arama yokken en güncel 4 satıştan kalan borcu olanlar ve atama bekleyenler öncelikli
        } else {
          continue;
        }
      }

      const businessName =
        snapshot?.settings.business_name || "Yörükhan Besi Çiftliği";
      const waHref = buildCustomerWhatsAppLink({
        phone: sale.customer.phone,
        businessName,
        customerName: sale.customer.full_name,
        saleCode: sale.sale_code,
        earTagNo: sale.animal?.ear_tag_no ?? null,
        shareLabel: getSaleShareLabel(sale),
        deliveryType: sale.delivery_type,
        slaughterDay: sale.animal?.slaughter_day ?? null,
        slaughterOrderNo: sale.animal?.slaughter_order_no ?? null,
        computedSlaughterTime: sale.computed_slaughter_time,
        agreedPrice: sale.agreed_price,
        paidAmount: sale.paid_amount,
        remainingAmount: sale.remaining_amount,
        baseUrl,
      });

      const isUnassigned = sale.sale_type === "hisse" && !sale.animal_id;
      const secondaryActions: PaletteItem["secondaryActions"] = [];
      if (sale.remaining_amount > 0) {
        secondaryActions.push({
          label: "Ödeme",
          icon: <Wallet className="size-3.5" />,
          tone: "brand",
          onClick: () => openPayment(sale),
        });
      }
      secondaryActions.push({
        label: "Detay",
        icon: <Users className="size-3.5" />,
        onClick: () => openCustomerDetail(sale.customer_id),
      });
      secondaryActions.push({
        label: "WA",
        icon: <MessageCircle className="size-3.5" />,
        onClick: () => {
          close();
          window.open(waHref, "_blank", "noopener,noreferrer");
        },
      });
      secondaryActions.push({
        label: "PDF",
        icon: <FileText className="size-3.5" />,
        onClick: () => navigate(`/belge/${sale.id}`),
      });

      results.push({
        id: `sale-${sale.id}`,
        group: "sales",
        title: sale.customer.full_name,
        subtitle: `${sale.sale_code} · ${
          sale.animal ? `Küpe ${sale.animal.ear_tag_no}` : "Atama bekliyor"
        }`,
        badge:
          sale.remaining_amount > 0
            ? `Kalan ${formatCurrency(sale.remaining_amount)}`
            : "Ödendi",
        badgeTone: sale.remaining_amount > 0 ? "danger" : "brand",
        pendingDot: isUnassigned,
        icon: <FileText className="size-4" />,
        keywords: kw,
        onSelect: () => navigate(`/belge/${sale.id}`),
        secondaryActions,
      });
      addedSales += 1;
    }

    // Canlı veriler: Kurbanlıklar
    if (q) {
      let addedAnimals = 0;
      for (const animal of snapshot?.animals ?? []) {
        if (addedAnimals >= 6) break;
        const kw = [
          animal.ear_tag_no,
          animal.breed,
          animal.pen_no,
          animal.sale_mode === "hisseli" ? "hisseli" : "tam kurban",
        ]
          .filter(Boolean)
          .join(" ");
        if (!matches(kw)) continue;
        const isHisseli = animal.sale_mode === "hisseli";
        const href =
          animal.available_shares > 0
            ? isHisseli
              ? `/panel/hisse-atama?animalId=${animal.id}`
              : `/panel/satislar?yeni=1&animalId=${animal.id}`
            : `/panel/kurbanliklar`;

        results.push({
          id: `animal-${animal.id}`,
          group: "animals",
          title: `Küpe ${animal.ear_tag_no}`,
          subtitle: [
            animal.breed,
            animal.live_weight_kg ? `${animal.live_weight_kg} kg` : null,
            animal.pen_no || null,
          ]
            .filter(Boolean)
            .join(" · "),
          badge:
            animal.available_shares === 0
              ? "Dolu"
              : isHisseli
                ? `${animal.available_shares}/${animal.total_shares} boş`
                : "Müsait",
          badgeTone:
            animal.available_shares === 0
              ? "neutral"
              : isHisseli
                ? "share"
                : "earth",
          photo: animal.photo_url,
          icon: <Beef className="size-4" />,
          keywords: kw,
          onSelect: () => navigate(href),
        });
        addedAnimals += 1;
      }

      // Canlı veriler: Müşteriler
      let addedCustomers = 0;
      for (const customer of snapshot?.customers ?? []) {
        if (addedCustomers >= 5) break;
        const kw = [
          customer.full_name,
          customer.phone,
          formatPhoneTR(customer.phone),
          customer.notes,
        ]
          .filter(Boolean)
          .join(" ");
        if (!matches(kw)) continue;

        const custSales = activeSales.filter(
          (s) => s.customer_id === customer.id
        );
        const remaining = custSales.reduce(
          (sum, s) => sum + s.remaining_amount,
          0
        );
        const unpaidSale = custSales.find((s) => s.remaining_amount > 0);

        const animalTags = custSales
          .map((s) => (s.animal ? `Küpe ${s.animal.ear_tag_no}` : "Atama bekliyor"))
          .slice(0, 2)
          .join(", ");

        results.push({
          id: `customer-${customer.id}`,
          group: "customers",
          title: customer.full_name,
          subtitle: [formatPhoneTR(customer.phone), animalTags]
            .filter(Boolean)
            .join(" · "),
          badge: custSales.length
            ? remaining > 0
              ? `Borç ${formatCurrency(remaining)}`
              : "Ödeme tam"
            : "Satış yok",
          badgeTone: custSales.length
            ? remaining > 0
              ? "danger"
              : "brand"
            : "neutral",
          icon: <Users className="size-4" />,
          keywords: kw,
          onSelect: () => openCustomerDetail(customer.id),
          secondaryActions: unpaidSale
            ? [
                {
                  label: "Ödeme Al",
                  icon: <Wallet className="size-3.5" />,
                  tone: "brand",
                  onClick: () => openPayment(unpaidSale),
                },
              ]
            : undefined,
        });
        addedCustomers += 1;
      }
    }

    const pages: PaletteItem[] = [
      {
        id: "pg-home",
        group: "pages",
        title: "Anasayfa (Özet)",
        icon: <Home className="size-4" />,
        keywords: "anasayfa özet dashboard panel",
        onSelect: () => navigate("/panel"),
      },
      {
        id: "pg-animals",
        group: "pages",
        title: "Hayvanlar",
        icon: <Beef className="size-4" />,
        keywords: "hayvanlar kurbanlıklar liste kart",
        onSelect: () => navigate("/panel/kurbanliklar"),
      },
      {
        id: "pg-customers",
        group: "pages",
        title: "Müşteriler",
        icon: <Users className="size-4" />,
        keywords: "müşteriler rehber borçlu",
        onSelect: () => navigate("/panel/musteriler"),
      },
      {
        id: "pg-sales",
        group: "pages",
        title: "Satış İşlemleri",
        icon: <ClipboardList className="size-4" />,
        keywords: "satış işlemleri belgeler kayıtlar",
        onSelect: () => navigate("/panel/satislar"),
      },
      {
        id: "pg-queue",
        group: "pages",
        title: "Kesim Sırası",
        icon: <ListOrdered className="size-4" />,
        keywords: "kesim sırası saatleri bayram gün",
        onSelect: () => navigate("/panel/kesim-sirasi"),
      },
      {
        id: "pg-wa",
        group: "pages",
        title: "WhatsApp Bot",
        icon: <MessageSquare className="size-4" />,
        keywords: "whatsapp bot simülatör webhook",
        onSelect: () => navigate("/panel/whatsapp-bot"),
      },
      {
        id: "pg-settings",
        group: "pages",
        title: "Ayarlar",
        icon: <Settings className="size-4" />,
        keywords: "ayarlar logo iban saat algoritma",
        onSelect: () => navigate("/panel/ayarlar"),
      },
      {
        id: "pg-public",
        group: "pages",
        title: "Müşteri Sorgulama Ekranı",
        subtitle: "Herkese açık /sorgula sayfasını aç",
        icon: <ExternalLink className="size-4" />,
        keywords: "müşteri ekranı sorgula vitrin ana sayfa",
        onSelect: () => navigate("/sorgula"),
      },
    ];

    for (const item of pages) {
      if (q && matches(`${item.title} ${item.subtitle ?? ""} ${item.keywords}`)) {
        results.push(item);
      } else if (!q && (item.id === "pg-queue" || item.id === "pg-public")) {
        results.push(item);
      }
    }

    // Gruplara göre sıralı düz liste
    return GROUP_ORDER.flatMap((group) =>
      results.filter((item) => item.group === group)
    );
  }, [query, snapshot, baseUrl, navigate, openPayment, openCustomerDetail, close]);

  const detailCustomer = detailCustomerId
    ? [...(snapshot?.customers ?? []), ...(snapshot?.archived_customers ?? [])].find(
        (c) => c.id === detailCustomerId
      ) ?? null
    : null;

  const safeActiveIndex = items.length
    ? Math.min(activeIndex, items.length - 1)
    : 0;

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-palette-idx="${safeActiveIndex}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIndex, open]);

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!items.length) return;
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!items.length) return;
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = items[safeActiveIndex];
      target?.onSelect();
    }
  }

  // Gruplanmış render yapısı
  const grouped = useMemo(() => {
    const groups: { key: PaletteItem["group"]; label: string; rows: { item: PaletteItem; flatIndex: number }[] }[] = [];
    let flatIndex = 0;
    for (const key of GROUP_ORDER) {
      const matched = items.filter((it) => it.group === key);
      if (!matched.length) continue;
      groups.push({
        key,
        label: GROUP_LABELS[key],
        rows: matched.map((item) => ({ item, flatIndex: flatIndex++ })),
      });
    }
    return groups;
  }, [items]);

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.div
            key="cmd-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            onClick={(e) => {
              if (e.target === e.currentTarget) close();
            }}
            className="fixed inset-0 z-[90] flex items-start justify-center bg-[#09160F]/55 px-3 pt-3 backdrop-blur-[4px] sm:px-6 sm:pt-[12vh]"
            role="dialog"
            aria-modal="true"
            aria-label="Hızlı arama ve komut paleti"
          >
            <motion.div
              key="cmd-panel"
              initial={{ opacity: 0, y: -16, scale: 0.96, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, scale: 0.97, filter: "blur(4px)" }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/60 bg-white/98 shadow-[0_32px_90px_-20px_rgba(9,22,15,0.45)] backdrop-blur-xl"
            >
              {/* Border-Beam Arama Başlığı */}
              <div className="border-b border-line-soft p-3">
                <BorderBeamBox
                  focusedOnly
                  className="!rounded-xl"
                  innerClassName="rounded-[0.65rem] bg-page/90"
                >
                  <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                    <Search className="size-5 shrink-0 text-brand" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setActiveIndex(0);
                      }}
                      onKeyDown={handleInputKeyDown}
                      placeholder="Müşteri, telefon, küpe no, KRB belge veya işlem ara…"
                      className="min-w-0 flex-1 bg-transparent text-base font-medium text-ink placeholder:text-ink-muted/80 focus:outline-none"
                    />
                    {query ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setActiveIndex(0);
                          inputRef.current?.focus();
                        }}
                        aria-label="Aramayı temizle"
                        className="ui-press rounded-lg p-1 text-ink-muted hover:bg-line-soft hover:text-ink"
                      >
                        <X className="size-4" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={close}
                      className="ui-press hidden rounded-md border border-line bg-white px-2 py-0.5 text-[11px] font-bold text-ink-muted sm:inline-block"
                    >
                      Esc
                    </button>
                  </div>
                </BorderBeamBox>
              </div>

              {/* Sonuç Listesi */}
              <div
                ref={listRef}
                className="max-h-[calc(100dvh-10.5rem)] overflow-y-auto overscroll-contain p-2 sm:max-h-[min(56vh,28rem)]"
              >
                {grouped.length === 0 ? (
                  <div className="px-4 py-12 text-center">
                    <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-sage text-brand">
                      <Search className="size-5" />
                    </div>
                    <p className="mt-3 text-sm font-bold text-ink">
                      &ldquo;{query}&rdquo; için sonuç bulunamadı
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Ad, telefon numarası, küpe no veya <code>KRB-</code> belge
                      kodu deneyin.
                    </p>
                  </div>
                ) : (
                  grouped.map((group) => (
                    <div key={group.key} className="mb-2 last:mb-0">
                      <div className="px-3 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                        {group.label}
                      </div>
                      <div className="space-y-0.5">
                        {group.rows.map(({ item, flatIndex }) => {
                          const active = flatIndex === safeActiveIndex;
                          return (
                            <div
                              key={item.id}
                              data-palette-idx={flatIndex}
                              onMouseMove={() => {
                                if (activeIndex !== flatIndex) {
                                  setActiveIndex(flatIndex);
                                }
                              }}
                              className="relative flex items-center gap-2 rounded-xl px-2.5 py-2"
                            >
                              {active ? (
                                <motion.div
                                  layoutId="cmd-active-pill"
                                  transition={SPRING_SNAPPY}
                                  aria-hidden="true"
                                  className="absolute inset-0 rounded-xl bg-sage/90 ring-1 ring-inset ring-brand/15"
                                />
                              ) : null}

                              <button
                                type="button"
                                onClick={item.onSelect}
                                className="relative z-10 flex min-w-0 flex-1 items-center gap-3 text-left"
                              >
                                {item.photo !== undefined ? (
                                  item.photo ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={item.photo}
                                      alt=""
                                      className="size-9 shrink-0 rounded-lg object-cover ring-1 ring-black/5"
                                    />
                                  ) : (
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-line-soft text-ink-muted">
                                      <ImageOff className="size-4" />
                                    </span>
                                  )
                                ) : (
                                  <span
                                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                                      active
                                        ? "bg-brand text-white"
                                        : "bg-line-soft text-brand"
                                    }`}
                                  >
                                    {item.icon}
                                  </span>
                                )}

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-sm font-bold text-ink">
                                      {item.title}
                                    </span>
                                    {item.pendingDot ? (
                                      <PulseDot tone="pending" className="!size-2" />
                                    ) : null}
                                  </div>
                                  {item.subtitle ? (
                                    <div className="truncate text-xs text-ink-muted tabular-nums">
                                      {item.subtitle}
                                    </div>
                                  ) : null}
                                  {item.badge ? (
                                    <span
                                      className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums sm:hidden ${
                                        BADGE_CLASSES[item.badgeTone ?? "neutral"]
                                      }`}
                                    >
                                      {item.badge}
                                    </span>
                                  ) : null}
                                </div>

                                {item.badge ? (
                                  <span
                                    className={`hidden shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums sm:inline-flex ${
                                      BADGE_CLASSES[item.badgeTone ?? "neutral"]
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                ) : null}
                              </button>

                              {item.secondaryActions &&
                              item.secondaryActions.length > 0 ? (
                                <div className="relative z-10 flex shrink-0 items-center gap-1">
                                  {item.secondaryActions.map((act) => (
                                    <button
                                      key={act.label}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        act.onClick();
                                      }}
                                      className={`ui-press inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                                        act.tone === "brand"
                                          ? "bg-brand text-white hover:bg-brand-hover"
                                          : "border border-line bg-white text-ink hover:bg-page"
                                      }`}
                                    >
                                      {act.icon}
                                      <span className="hidden min-[440px]:inline">
                                        {act.label}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              ) : active ? (
                                <CornerDownLeft
                                  className="relative z-10 size-4 shrink-0 text-brand"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Alt Kısayol Çubuğu */}
              <div className="flex items-center justify-between gap-2 border-t border-line-soft bg-page/75 px-4 py-2 text-[11px] font-medium text-ink-muted">
                <div className="flex items-center gap-3">
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-sans font-bold text-ink">
                      ↑
                    </kbd>
                    <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-sans font-bold text-ink">
                      ↓
                    </kbd>
                    gezin
                  </span>
                  <span className="hidden items-center gap-1 sm:inline-flex">
                    <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-sans font-bold text-ink">
                      ↵
                    </kbd>
                    aç
                  </span>
                  <span className="inline-flex items-center gap-1 sm:hidden">
                    Dokunarak hızlıca işlem yapın
                  </span>
                </div>
                <span className="tabular-nums">
                  {items.length} sonuç
                </span>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Komut paletinden doğrudan açılan Ödeme Alma modalı */}
      {paymentSale ? (
        <PaymentDialog
          sale={paymentSale}
          onClose={() => setPaymentSale(null)}
          onSaved={() => {
            setPaymentSale(null);
            void refresh();
          }}
        />
      ) : null}

      {/* Komut paletinden doğrudan açılan Müşteri Detay & Kurbanlık Kartı */}
      {detailCustomer ? (
        <CustomerDetails
          customer={detailCustomer}
          sales={snapshot?.sales ?? []}
          activity={snapshot?.activity ?? []}
          onClose={() => setDetailCustomerId(null)}
        />
      ) : null}
    </>
  );
}
