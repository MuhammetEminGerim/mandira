import { animalRecordFields, type AnimalRecordInput } from "@/lib/animal-record";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { paymentEvent } from "@/lib/panel-activity";
import { getCustomerKind } from "@/lib/customer-segments";
import {
  extractDigits,
  dayInTurkey,
  formatDateTR,
  getSaleShareLabel,
  maskTcNo,
  PAYMENT_METHOD_LABELS,
  UNASSIGNED_ANIMAL_TEXT,
} from "@/lib/format";
import { createInitialSeedStore } from "@/lib/seed-data";
import {
  calculateEstimatedSlaughterTime,
  DEFAULT_SLAUGHTER_ALGORITHM,
} from "@/lib/slaughter-schedule";
import {
  createSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type {
  AdminSnapshot,
  Animal,
  AnimalGender,
  AnimalSpecies,
  AnimalWithOccupancy,
  Customer,
  DashboardSummary,
  DeliveryType,
  MandiraSettings,
  MandiraStore,
  Payment,
  PaymentMethod,
  PanelActivity,
  PublicInquiryRecord,
  PublicInquiryResponse,
  PublicOverviewResponse,
  Sale,
  SaleMode,
  SaleStatus,
  SaleType,
  SaleWithDetails,
  ShareTier,
  SlaughterStatus,
  WhatsAppLog,
} from "@/types/mandira";

const LOCAL_DB_DIR = path.join(process.cwd(), "data");
const LOCAL_DB_PATH = path.join(LOCAL_DB_DIR, "local-db.json");

function normalizeDeliveryType(
  raw: unknown,
  saleMode: SaleMode
): DeliveryType {
  if (saleMode === "hisseli") return "kesim_ve_sokum";
  if (
    raw === "kesim_ve_sokum" ||
    raw === "sadece_kesim" ||
    raw === "canli_teslim"
  ) {
    return raw;
  }
  return "kesim_ve_sokum";
}

function combineSaleNotes(
  ...notes: (string | null | undefined)[]
): string | null {
  const unique = [
    ...new Set(notes.map((note) => (note ?? "").trim()).filter(Boolean)),
  ];
  return unique.length > 0 ? unique.join(" · ") : null;
}

function normalizeShareTiers(raw: unknown, fallback: ShareTier[]): ShareTier[] {
  if (!Array.isArray(raw)) return fallback;
  const tiers = raw
    .map((t) => {
      const item = t as Partial<ShareTier> | null;
      const price = Number(item?.price);
      const kg = Number(item?.target_meat_kg);
      return {
        price: Number.isFinite(price) ? Math.round(price) : 0,
        target_meat_kg: Number.isFinite(kg) && kg > 0 ? kg : null,
      };
    })
    .filter((t) => t.price > 0)
    .sort((a, b) => b.price - a.price);
  return tiers.length > 0 ? tiers : fallback;
}

function normalizeSettings(raw: Partial<MandiraSettings> | null | undefined): MandiraSettings {
  const defaults = createInitialSeedStore().settings;
  return {
    ...defaults,
    ...(raw ?? {}),
    id: 1,
    business_name: !raw?.business_name?.trim() || raw.business_name.trim() === "Bereket Besi & Kurbanlık Çiftliği"
      ? defaults.business_name
      : raw.business_name,
    // Eski deneme hesabını gerçek bir tahsilat hesabı gibi belgede göstermeyin.
    iban_info: raw?.iban_info === "TR12 0001 0012 3456 7890 1234 56 (Ziraat Bankası - Bereket Besi)"
      ? "" : raw?.iban_info ?? "",
    share_tiers: normalizeShareTiers(raw?.share_tiers, defaults.share_tiers),
    logo_url: raw?.logo_url ?? null,
    slaughter_start_time:
      raw?.slaughter_start_time || DEFAULT_SLAUGHTER_ALGORITHM.slaughter_start_time,
    initial_batch_end_time:
      raw?.initial_batch_end_time || DEFAULT_SLAUGHTER_ALGORITHM.initial_batch_end_time,
    initial_batch_count:
      Number(raw?.initial_batch_count) > 0
        ? Math.round(Number(raw?.initial_batch_count))
        : DEFAULT_SLAUGHTER_ALGORITHM.initial_batch_count,
    batch_size:
      Number(raw?.batch_size) > 0
        ? Math.round(Number(raw?.batch_size))
        : DEFAULT_SLAUGHTER_ALGORITHM.batch_size,
    batch_duration_min:
      Number(raw?.batch_duration_min) >= 5
        ? Math.round(Number(raw?.batch_duration_min))
        : DEFAULT_SLAUGHTER_ALGORITHM.batch_duration_min,
  };
}

function normalizeStore(parsed: MandiraStore): MandiraStore {
  const settings = normalizeSettings(parsed.settings);
  const animals: Animal[] = (parsed.animals ?? []).map((a) => {
    const saleMode: SaleMode = a.sale_mode === "tekil" ? "tekil" : "hisseli";
    const deliveryType = normalizeDeliveryType(a.delivery_type, saleMode);
    return {
      ...a,
      sale_mode: saleMode,
      delivery_type: deliveryType,
      share_tier_price:
        a.share_tier_price != null ? Number(a.share_tier_price) : null,
      slaughter_order_no:
        deliveryType === "canli_teslim"
          ? null
          : a.slaughter_order_no != null
            ? Number(a.slaughter_order_no)
            : null,
    };
  });

  const animalMap = new Map<string, Animal>(animals.map((a) => [a.id, a]));
  const sales: Sale[] = (parsed.sales ?? []).map((s) => {
    const animal = s.animal_id ? animalMap.get(s.animal_id) : s.archived_animal;
    // 0003 öncesindeki satışlar türsüz veya varsayılan "tam" olarak gelir.
    // Hisseli hayvanda kapasitenin bir kısmını alan kayıt bir hisse satışıdır.
    const legacyShare = animal?.sale_mode === "hisseli" &&
      (!s.sale_type || Number(s.share_count) < Number(animal.total_shares));
    const saleType: SaleType = s.sale_type === "hisse" || legacyShare ? "hisse" : "tam";
    const saleMode: SaleMode =
      saleType === "hisse" ? "hisseli" : animal?.sale_mode ?? "hisseli";
    const deliveryType = normalizeDeliveryType(
      s.delivery_type ?? animal?.delivery_type,
      saleMode
    );
    return {
      id: s.id,
      sale_code: s.sale_code,
      sale_type: saleType,
      animal_id: s.animal_id ?? null,
      archived_animal: s.archived_animal ?? null,
      customer_id: s.customer_id,
      share_count: Number(s.share_count),
      share_unit_price:
        s.share_unit_price != null ? Number(s.share_unit_price) : null,
      delivery_type: deliveryType,
      agreed_price: Number(s.agreed_price),
      deposit_amount: Number(s.deposit_amount),
      paid_amount: Number(s.paid_amount),
      remaining_amount: Math.max(0, Number(s.agreed_price) - Number(s.paid_amount)),
      sale_status: s.sale_status,
      customer_signature: s.customer_signature ?? null,
      seller_signature: s.seller_signature ?? null,
      created_by_name: s.created_by_name ?? null,
      notes: s.notes ?? null,
      created_at: s.created_at,
      updated_at: s.updated_at,
    };
  });

  return {
    animals,
    customers: parsed.customers ?? [],
    sales,
    payments: parsed.payments ?? [],
    settings,
    whatsapp_logs: parsed.whatsapp_logs ?? [],
    activity: parsed.activity ?? [],
  };
}

async function readLocalStore(): Promise<MandiraStore> {
  try {
    const raw = await readFile(LOCAL_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as MandiraStore;
    if (!parsed.animals || !parsed.customers || !parsed.sales || !parsed.settings) {
      throw new Error("Invalid local DB shape");
    }
    return normalizeStore(parsed);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const seeded = createInitialSeedStore();
    await writeLocalStore(seeded);
    return seeded;
  }
}

async function writeLocalStore(store: MandiraStore): Promise<void> {
  await mkdir(LOCAL_DB_DIR, { recursive: true });
  await writeFile(LOCAL_DB_PATH, JSON.stringify(store, null, 2), "utf-8");
}

async function readStore(): Promise<MandiraStore> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const [
        animalsRes,
        customersRes,
        salesRes,
        paymentsRes,
        settingsRes,
        logsRes,
      ] = await Promise.all([
        supabase
          .from("animals")
          .select("*")
          .order("slaughter_day")
          .order("slaughter_order_no", { nullsFirst: false }),
        supabase.from("customers").select("*").order("created_at", { ascending: false }),
        supabase.from("sales").select("*").order("created_at", { ascending: false }),
        supabase.from("payments").select("*").order("paid_at", { ascending: false }),
        supabase.from("mandira_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("whatsapp_logs").select("*").order("created_at", { ascending: false }).limit(50),
      ]);

      if (
        animalsRes.error ||
        customersRes.error ||
        salesRes.error ||
        paymentsRes.error
      ) {
        const firstErr =
          animalsRes.error ||
          customersRes.error ||
          salesRes.error ||
          paymentsRes.error;
        throw new Error(
          `Supabase veritabanı okunamadı: ${firstErr?.message ?? "Bilinmeyen hata"}`
        );
      }

      return normalizeStore({
        animals: (animalsRes.data ?? []) as Animal[],
        customers: (customersRes.data ?? []) as Customer[],
        sales: (salesRes.data ?? []) as Sale[],
        payments: (paymentsRes.data ?? []) as Payment[],
        settings: normalizeSettings(settingsRes.data as Partial<MandiraSettings> | null),
        whatsapp_logs: (logsRes.data ?? []) as WhatsAppLog[],
      });
    }
  }
  return readLocalStore();
}

function buildSnapshotFromStore(store: MandiraStore): AdminSnapshot {
  const soldSharesByAnimal = new Map<string, number>();
  const activeSalesCountByAnimal = new Map<string, number>();

  for (const sale of store.sales) {
    if (sale.sale_status === "iptal" || !sale.animal_id) continue;
    soldSharesByAnimal.set(
      sale.animal_id,
      (soldSharesByAnimal.get(sale.animal_id) ?? 0) + Number(sale.share_count)
    );
    activeSalesCountByAnimal.set(
      sale.animal_id,
      (activeSalesCountByAnimal.get(sale.animal_id) ?? 0) + 1
    );
  }

  const animals: AnimalWithOccupancy[] = [...store.animals]
    .sort((a, b) => {
      if (a.delivery_type === "canli_teslim" && b.delivery_type !== "canli_teslim") {
        return 1;
      }
      if (b.delivery_type === "canli_teslim" && a.delivery_type !== "canli_teslim") {
        return -1;
      }
      if (a.slaughter_day !== b.slaughter_day) {
        return a.slaughter_day - b.slaughter_day;
      }
      return (a.slaughter_order_no ?? 9999) - (b.slaughter_order_no ?? 9999);
    })
    .map((animal) => {
      const sold = soldSharesByAnimal.get(animal.id) ?? 0;
      const computedSlaughterTime = calculateEstimatedSlaughterTime({
        orderNo: animal.slaughter_order_no,
        deliveryType: animal.delivery_type,
        settings: store.settings,
        customOverride: animal.estimated_slaughter_time,
      });

      return {
        ...animal,
        total_price: Number(animal.total_price),
        share_price: Number(animal.share_price),
        share_tier_price:
          animal.share_tier_price != null
            ? Number(animal.share_tier_price)
            : null,
        live_weight_kg:
          animal.live_weight_kg != null ? Number(animal.live_weight_kg) : null,
        estimated_meat_kg:
          animal.estimated_meat_kg != null
            ? Number(animal.estimated_meat_kg)
            : null,
        sold_shares: sold,
        available_shares: Math.max(0, Number(animal.total_shares) - sold),
        active_sales_count: activeSalesCountByAnimal.get(animal.id) ?? 0,
        computed_slaughter_time: computedSlaughterTime,
      };
    });

  const animalMap = new Map<string, Animal>(store.animals.map((a) => [a.id, { ...a, extra_photos: undefined, weighings: undefined }]));
  const customerMap = new Map<string, Customer>(
    store.customers.map((c) => [c.id, c])
  );
  const paymentsBySale = new Map<string, Payment[]>();
  for (const payment of store.payments) {
    const arr = paymentsBySale.get(payment.sale_id) ?? [];
    arr.push({ ...payment, amount: Number(payment.amount) });
    paymentsBySale.set(payment.sale_id, arr);
  }

  const sales: SaleWithDetails[] = [...store.sales]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .map((sale) => {
      const animal = sale.animal_id ? animalMap.get(sale.animal_id) ?? null : sale.archived_animal ?? null;
      const customer = customerMap.get(sale.customer_id);
      if (!customer) return null;
      // Tam kurban satışında hayvan kaydı bulunamazsa satış gösterilmez
      if (sale.sale_type === "tam" && !animal) return null;
      const salePayments = (paymentsBySale.get(sale.id) ?? []).sort(
        (a, b) =>
          new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime()
      );
      const agreed = Number(sale.agreed_price);
      const paid = Number(sale.paid_amount);
      const effectiveDelivery = normalizeDeliveryType(
        sale.delivery_type,
        sale.sale_type === "hisse" ? "hisseli" : animal?.sale_mode ?? "hisseli"
      );
      const computedSlaughterTime = animal
        ? calculateEstimatedSlaughterTime({
            orderNo: animal.slaughter_order_no,
            deliveryType: effectiveDelivery,
            settings: store.settings,
            customOverride: animal.estimated_slaughter_time,
          })
        : UNASSIGNED_ANIMAL_TEXT;

      return {
        ...sale,
        delivery_type: effectiveDelivery,
        agreed_price: agreed,
        deposit_amount: Number(sale.deposit_amount),
        paid_amount: paid,
        remaining_amount: Math.max(0, agreed - paid),
        animal,
        customer,
        payments: salePayments,
        computed_slaughter_time: computedSlaughterTime,
      };
    })
    .filter((item): item is SaleWithDetails => item !== null);

  const activeSales = sales.filter((s) => s.sale_status !== "iptal");
  const soldAnimalIds = new Set(
    activeSales.map((s) => s.animal_id).filter((id): id is string => !!id)
  );
  // Hisse istatistikleri yalnızca hisseli kurbanlıkları ve hisse satışlarını kapsar;
  // tam kurban (tekil) hayvanlar/müşteriler hisse kapasitesine dahil edilmez.
  const hisseliAnimals = animals.filter((a) => a.sale_mode === "hisseli");

  const summary: DashboardSummary = {
    total_animals: animals.length,
    sold_animals_count: animals.filter((a) => a.available_shares === 0).length,
    buyukbas_count: animals.filter((a) => a.species === "buyukbas").length,
    kucukbas_count: animals.filter((a) => a.species === "kucukbas").length,
    total_shares_capacity: hisseliAnimals.reduce(
      (acc, a) => acc + a.total_shares,
      0
    ),
    sold_shares_total: hisseliAnimals.reduce(
      (acc, a) => acc + a.sold_shares,
      0
    ),
    available_shares_total: hisseliAnimals.reduce(
      (acc, a) => acc + a.available_shares,
      0
    ),
    active_sales_count: activeSales.length,
    total_agreed_revenue: activeSales.reduce((acc, s) => acc + s.agreed_price, 0),
    total_collected_amount: activeSales.reduce(
      (acc, s) => acc + s.paid_amount,
      0
    ),
    total_remaining_amount: activeSales.reduce(
      (acc, s) => acc + s.remaining_amount,
      0
    ),
    scheduled_slaughter_count: animals.filter(
      (a) => soldAnimalIds.has(a.id) && a.delivery_type !== "canli_teslim"
    ).length,
    live_delivery_count: animals.filter(
      (a) => soldAnimalIds.has(a.id) && a.delivery_type === "canli_teslim"
    ).length,
  };

  const supabaseConnected = isSupabaseConfigured();
  const whatsappApiConnected = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );

  return {
    animals,
    activity: store.activity,
    archived_customers: store.customers.filter(c => c.archived_at)
      .sort((a,b) => Date.parse(b.archived_at!) - Date.parse(a.archived_at!)),
    customers: store.customers.filter(c => !c.archived_at).sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
    sales,
    settings: store.settings,
    whatsapp_logs: [...store.whatsapp_logs].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ),
    summary,
    meta: {
      supabase_connected: supabaseConnected,
      whatsapp_api_connected: whatsappApiConnected,
      storage_mode: supabaseConnected ? "supabase" : "local_json",
    },
  };
}

export async function getAdminSnapshot(): Promise<AdminSnapshot> {
  const store = await readStore();
  return buildSnapshotFromStore(store);
}

export async function getSaleById(
  saleId: string
): Promise<{ sale: SaleWithDetails | null; settings: MandiraSettings }> {
  const snapshot = await getAdminSnapshot();
  const sale =
    snapshot.sales.find(
      (s) => s.id === saleId || s.sale_code.toUpperCase() === saleId.toUpperCase()
    ) ?? null;
  return { sale, settings: snapshot.settings };
}

export interface CreateAnimalInput extends AnimalRecordInput {
  ear_tag_no: string;
  species: AnimalSpecies;
  breed: string;
  gender?: AnimalGender;
  age_months?: number | null;
  live_weight_kg?: number | null;
  estimated_meat_kg?: number | null;
  sale_mode: SaleMode;
  delivery_type?: DeliveryType;
  total_shares: number;
  total_price: number;
  share_price?: number;
  share_tier_price?: number | null;
  photo_url?: string | null;
  pen_no?: string | null;
  slaughter_day?: number;
  slaughter_order_no?: number | null;
  estimated_slaughter_time?: string | null;
  notes?: string | null;
}

async function resolveAnimalTier(
  mode: SaleMode,
  requested: number | null | undefined,
  current?: Pick<Animal, "id" | "share_tier_price">,
  localStore?: MandiraStore
): Promise<number | null> {
  const previous = current?.share_tier_price ?? null;
  const tier = mode === "tekil" ? null : requested === undefined ? previous : requested;
  if (tier === previous) return tier;

  let tiers: ShareTier[];
  let assignedPrices: (number | null)[] = [];
  const supabase = createSupabaseAdminClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("mandira_settings").select("share_tiers").eq("id", 1).maybeSingle();
    if (error) throw new Error(error.message);
    tiers = normalizeSettings(data).share_tiers;
    if (current) {
      const result = await supabase
        .from("sales").select("share_unit_price")
        .eq("animal_id", current.id).eq("sale_type", "hisse").neq("sale_status", "iptal");
      if (result.error) throw new Error(result.error.message);
      assignedPrices = result.data.map((sale) => sale.share_unit_price);
    }
  } else {
    const store = localStore ?? await readLocalStore();
    tiers = store.settings.share_tiers;
    assignedPrices = store.sales
      .filter((sale) => sale.animal_id === current?.id &&
        sale.sale_status !== "iptal" && sale.sale_type === "hisse")
      .map((sale) => sale.share_unit_price);
  }
  if (tier != null && !tiers.some(({ price }) => price === tier)) {
    throw new Error("Geçerli bir hisse tipi seçin.");
  }
  if (assignedPrices.some((price) => price != null && Number(price) !== tier)) {
    throw new Error("Bu kurbanlığa atanmış hisselerle uyuşmayan bir tip seçilemez. Önce atamaları kaldırın.");
  }
  return tier;
}

export async function createAnimal(input: CreateAnimalInput): Promise<Animal> {
  const earTag = input.ear_tag_no.trim().toUpperCase();
  if (!earTag) {
    throw new Error("Küpe numarası zorunludur.");
  }

  const saleMode: SaleMode = input.sale_mode === "tekil" ? "tekil" : "hisseli";
  const tier = await resolveAnimalTier(saleMode, input.share_tier_price);
  const deliveryType = normalizeDeliveryType(input.delivery_type, saleMode);
  const totalShares =
    saleMode === "tekil"
      ? 1
      : Math.min(7, Math.max(2, Math.round(Number(input.total_shares) || 7)));

  const totalPrice = Math.max(0, Number(input.total_price) || 0);
  const sharePrice =
    input.share_price != null && Number(input.share_price) > 0
      ? Number(input.share_price)
      : Math.round(totalPrice / totalShares);

  const slaughterDay = Math.min(4, Math.max(1, Number(input.slaughter_day) || 1));

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      let orderNo: number | null =
        deliveryType === "canli_teslim"
          ? null
          : Number(input.slaughter_order_no) > 0
            ? Math.round(Number(input.slaughter_order_no))
            : null;

      if (deliveryType !== "canli_teslim" && orderNo === null) {
        const { data: existing } = await supabase
          .from("animals")
          .select("slaughter_order_no")
          .eq("slaughter_day", slaughterDay)
          .neq("delivery_type", "canli_teslim")
          .not("slaughter_order_no", "is", null)
          .order("slaughter_order_no", { ascending: false })
          .limit(1);
        orderNo =
          ((existing?.[0]?.slaughter_order_no as number | undefined) ?? 0) + 1;
      }

      const { data, error } = await supabase
        .from("animals")
        .insert({
          ear_tag_no: earTag,
          species: input.species,
          breed: (input.breed ?? "").trim(),
          gender: input.gender ?? "erkek",
          age_months: input.age_months ?? null,
          live_weight_kg: input.live_weight_kg ?? null,
          estimated_meat_kg: input.estimated_meat_kg ?? null,
          sale_mode: saleMode,
          delivery_type: deliveryType,
          total_shares: totalShares,
          total_price: totalPrice,
          share_price: sharePrice,
          share_tier_price: tier,
          photo_url: input.photo_url || null,
          ...animalRecordFields(input),
          pen_no: input.pen_no?.trim() || null,
          slaughter_day: slaughterDay,
          slaughter_order_no: orderNo,
          estimated_slaughter_time: input.estimated_slaughter_time?.trim() || null,
          slaughter_status: "bekliyor",
          notes: input.notes?.trim() || null,
        })
        .select("*")
        .single();

      if (error) {
        if (error.code === "23505") {
          throw new Error(`"${earTag}" küpe numarası zaten kayıtlı.`);
        }
        throw new Error(error.message);
      }
      return data as Animal;
    }
  }

  const store = await readLocalStore();
  if (store.animals.some((a) => a.ear_tag_no.toUpperCase() === earTag)) {
    throw new Error(`"${earTag}" küpe numarası zaten kayıtlı.`);
  }

  const maxOrderForDay = store.animals
    .filter(
      (a) =>
        a.slaughter_day === slaughterDay &&
        a.delivery_type !== "canli_teslim" &&
        a.slaughter_order_no != null
    )
    .reduce((max, a) => Math.max(max, a.slaughter_order_no ?? 0), 0);

  const orderNo: number | null =
    deliveryType === "canli_teslim"
      ? null
      : input.slaughter_order_no && Number(input.slaughter_order_no) > 0
        ? Math.round(Number(input.slaughter_order_no))
        : maxOrderForDay + 1;

  const now = new Date().toISOString();
  const created: Animal = {
    id: `ani-${randomUUID().slice(0, 8)}`,
    share_tier_price: tier,
    ear_tag_no: earTag,
    species: input.species,
    breed:
      (input.breed ?? "").trim() ||
      (input.species === "buyukbas" ? "Dana" : "Koç"),
    gender: input.gender ?? "erkek",
    age_months: input.age_months ?? null,
    live_weight_kg: input.live_weight_kg ?? null,
    estimated_meat_kg: input.estimated_meat_kg ?? null,
    sale_mode: saleMode,
    delivery_type: deliveryType,
    total_shares: totalShares,
    total_price: totalPrice,
    share_price: sharePrice,
    photo_url: input.photo_url || null,
    ...animalRecordFields(input),
    pen_no: input.pen_no?.trim() || null,
    slaughter_day: slaughterDay,
    slaughter_order_no: orderNo,
    estimated_slaughter_time: input.estimated_slaughter_time?.trim() || null,
    slaughter_status: "bekliyor",
    notes: input.notes?.trim() || null,
    created_at: now,
    updated_at: now,
  };

  store.animals.push(created);
  await writeLocalStore(store);
  return created;
}

export interface UpdateAnimalInput extends AnimalRecordInput {
  /** Hisseli hayvanın hisse tipi (ör. 42000) */
  share_tier_price?: number | null;
  ear_tag_no?: string;
  species?: AnimalSpecies;
  breed?: string;
  gender?: AnimalGender;
  age_months?: number | null;
  live_weight_kg?: number | null;
  estimated_meat_kg?: number | null;
  sale_mode?: SaleMode;
  delivery_type?: DeliveryType;
  total_shares?: number;
  total_price?: number;
  share_price?: number;
  photo_url?: string | null;
  pen_no?: string | null;
  slaughter_day?: number;
  slaughter_order_no?: number | null;
  estimated_slaughter_time?: string | null;
  slaughter_status?: SlaughterStatus;
  notes?: string | null;
}

export async function updateAnimal(
  id: string,
  patch: UpdateAnimalInput
): Promise<Animal> {
  const weighingOnly = !!patch.measured_on && patch.live_weight_kg != null &&
    Object.keys(patch).every(key => key === "measured_on" || key === "live_weight_kg");
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data: existing } = await supabase
        .from("animals")
        .select("*")
        .eq("id", id)
        .single();
      if (!existing) throw new Error("Kurbanlık kaydı bulunamadı.");
      if (weighingOnly) {
        const { data, error } = await supabase.from("animals")
          .update(animalRecordFields(patch, existing))
          .eq("id", id).eq("updated_at", existing.updated_at).select("*").maybeSingle();
        if (error) throw new Error(error.message);
        if (!data) throw new Error("Hayvan kaydı değişti. Listeyi yenileyip tekrar deneyin.");
        return data as Animal;
      }

      const nextSaleMode: SaleMode =
        (patch.sale_mode ?? existing.sale_mode) === "tekil" ? "tekil" : "hisseli";
      if (nextSaleMode !== existing.sale_mode || patch.total_shares != null) {
        const { data, error } = await supabase.from("sales").select("share_count")
          .eq("animal_id", id).neq("sale_status", "iptal");
        if (error) throw new Error(error.message);
        const occupied = data.reduce((sum, sale) => sum + Number(sale.share_count), 0);
        if (occupied && nextSaleMode !== existing.sale_mode) {
          throw new Error("Aktif satışı olan hayvanın satış modeli değiştirilemez.");
        }
        if (patch.total_shares != null && patch.total_shares < occupied) {
          throw new Error(`Bu hayvana zaten ${occupied} hisse atanmış.`);
        }
      }
      const nextDeliveryType = normalizeDeliveryType(
        patch.delivery_type ?? existing.delivery_type,
        nextSaleMode
      );

      let nextOrderNo: number | null =
        nextDeliveryType === "canli_teslim"
          ? null
          : patch.slaughter_order_no !== undefined
            ? patch.slaughter_order_no
            : existing.slaughter_order_no;

      const nextDay =
        patch.slaughter_day != null
          ? Math.min(4, Math.max(1, Number(patch.slaughter_day)))
          : existing.slaughter_day;

      if (nextDeliveryType !== "canli_teslim" && nextOrderNo === null) {
        const { data: maxRows } = await supabase
          .from("animals")
          .select("slaughter_order_no")
          .eq("slaughter_day", nextDay)
          .neq("delivery_type", "canli_teslim")
          .not("slaughter_order_no", "is", null)
          .order("slaughter_order_no", { ascending: false })
          .limit(1);
        nextOrderNo =
          ((maxRows?.[0]?.slaughter_order_no as number | undefined) ?? 0) + 1;
      }

      const animalPatch = { ...patch };
      delete animalPatch.measured_on;
      delete (animalPatch as Partial<Animal>).weighings;
      Object.assign(animalPatch, animalRecordFields(patch, existing));
      const { data, error } = await supabase
        .from("animals")
        .update({
          ...animalPatch,
          sale_mode: nextSaleMode,
          share_tier_price: await resolveAnimalTier(nextSaleMode, patch.share_tier_price, existing),
          delivery_type: nextDeliveryType,
          slaughter_day: nextDay,
          slaughter_order_no: nextOrderNo,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      if (nextSaleMode === "tekil") {
        await supabase
          .from("sales")
          .update({ delivery_type: nextDeliveryType })
          .eq("animal_id", id)
          .neq("sale_status", "iptal");
      }
      return data as Animal;
    }
  }

  const store = await readLocalStore();
  const idx = store.animals.findIndex((a) => a.id === id);
  if (idx === -1) throw new Error("Kurbanlık kaydı bulunamadı.");

  const current = store.animals[idx];
  if (weighingOnly) {
    const updated = { ...current, ...animalRecordFields(patch, current), updated_at: new Date().toISOString() };
    store.animals[idx] = updated;
    await writeLocalStore(store);
    return updated;
  }
  const soldShares = store.sales
    .filter((s) => s.animal_id === id && s.sale_status !== "iptal")
    .reduce((acc, s) => acc + s.share_count, 0);

  const nextSaleMode: SaleMode = patch.sale_mode ?? current.sale_mode;
  if (soldShares && nextSaleMode !== current.sale_mode) {
    throw new Error("Aktif satışı olan hayvanın satış modeli değiştirilemez.");
  }
  const nextDeliveryType = normalizeDeliveryType(
    patch.delivery_type ?? current.delivery_type,
    nextSaleMode
  );
  const nextTotalShares =
    nextSaleMode === "tekil"
      ? 1
      : Math.min(
          7,
          Math.max(2, Math.round(patch.total_shares ?? current.total_shares))
        );

  if (nextTotalShares < soldShares) {
    throw new Error(
      `Bu kurbanda zaten ${soldShares} hisse satılmış. Toplam hisse sayısı ${soldShares}'den az olamaz.`
    );
  }

  const nextEarTag = patch.ear_tag_no
    ? patch.ear_tag_no.trim().toUpperCase()
    : current.ear_tag_no;

  if (
    nextEarTag !== current.ear_tag_no &&
    store.animals.some(
      (a) => a.id !== id && a.ear_tag_no.toUpperCase() === nextEarTag
    )
  ) {
    throw new Error(`"${nextEarTag}" küpe numarası başka bir hayvanda kayıtlı.`);
  }

  const nextDay =
    patch.slaughter_day != null
      ? Math.min(4, Math.max(1, Number(patch.slaughter_day)))
      : current.slaughter_day;

  let nextOrderNo: number | null;
  if (nextDeliveryType === "canli_teslim") {
    nextOrderNo = null;
  } else if (patch.slaughter_order_no != null && Number(patch.slaughter_order_no) > 0) {
    nextOrderNo = Math.round(Number(patch.slaughter_order_no));
  } else if (current.slaughter_order_no != null) {
    nextOrderNo = current.slaughter_order_no;
  } else {
    const maxOrderForDay = store.animals
      .filter(
        (a) =>
          a.id !== id &&
          a.slaughter_day === nextDay &&
          a.delivery_type !== "canli_teslim" &&
          a.slaughter_order_no != null
      )
      .reduce((max, a) => Math.max(max, a.slaughter_order_no ?? 0), 0);
    nextOrderNo = maxOrderForDay + 1;
  }

  const nextTotalPrice =
    patch.total_price != null
      ? Math.max(0, Number(patch.total_price))
      : current.total_price;
  const nextSharePrice =
    patch.share_price != null
      ? Math.max(0, Number(patch.share_price))
      : patch.total_price != null || patch.total_shares != null
        ? Math.round(nextTotalPrice / nextTotalShares)
        : current.share_price;

  const updated: Animal = {
    ...current,
    ear_tag_no: nextEarTag,
    species: patch.species ?? current.species,
    breed: patch.breed !== undefined ? patch.breed.trim() : current.breed,
    gender: patch.gender ?? current.gender,
    age_months:
      patch.age_months !== undefined ? patch.age_months : current.age_months,
    live_weight_kg:
      patch.live_weight_kg !== undefined
        ? patch.live_weight_kg
        : current.live_weight_kg,
    estimated_meat_kg:
      patch.estimated_meat_kg !== undefined
        ? patch.estimated_meat_kg
        : current.estimated_meat_kg,
    sale_mode: nextSaleMode,
    delivery_type: nextDeliveryType,
    total_shares: nextTotalShares,
    total_price: nextTotalPrice,
    share_price: nextSharePrice,
    share_tier_price: await resolveAnimalTier(nextSaleMode, patch.share_tier_price, current, store),
    ...animalRecordFields(patch, current),
    photo_url:
      patch.photo_url !== undefined ? patch.photo_url : current.photo_url,
    pen_no: patch.pen_no !== undefined ? patch.pen_no : current.pen_no,
    slaughter_day: nextDay,
    slaughter_order_no: nextOrderNo,
    estimated_slaughter_time:
      patch.estimated_slaughter_time !== undefined
        ? patch.estimated_slaughter_time
        : current.estimated_slaughter_time,
    slaughter_status: patch.slaughter_status ?? current.slaughter_status,
    notes: patch.notes !== undefined ? patch.notes : current.notes,
    updated_at: new Date().toISOString(),
  };

  store.animals[idx] = updated;

  // Tekil hayvanın teslim tipi değiştiyse aktif satışının teslim tipini de senkronize et
  if (nextSaleMode === "tekil") {
    for (let i = 0; i < store.sales.length; i++) {
      if (store.sales[i].animal_id === id && store.sales[i].sale_status !== "iptal") {
        store.sales[i] = {
          ...store.sales[i],
          delivery_type: nextDeliveryType,
        };
      }
    }
  }

  await writeLocalStore(store);
  return updated;
}

export interface CreateCustomerInput {
  full_name: string;
  phone: string;
  tc_no?: string | null;
  address?: string | null;
  notes?: string | null;
}

export async function createCustomer(
  input: CreateCustomerInput
): Promise<Customer> {
  const fullName = input.full_name.trim();
  const phone = extractDigits(input.phone);
  const tcDigits = extractDigits(input.tc_no);

  if (!fullName) throw new Error("Müşteri adı soyadı zorunludur.");
  if (phone.length < 10) throw new Error("Geçerli bir telefon numarası girin.");
  if (tcDigits.length > 0 && tcDigits.length !== 11) {
    throw new Error("TC Kimlik Numarası 11 haneli olmalıdır.");
  }

  const normalizedPhone =
    phone.length === 10 && phone.startsWith("5") ? `0${phone}` : phone;

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("customers")
        .insert({
          full_name: fullName,
          phone: normalizedPhone,
          tc_no: tcDigits.length === 11 ? tcDigits : null,
          address: input.address?.trim() || null,
          notes: input.notes?.trim() || null,
        })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as Customer;
    }
  }

  const store = await readLocalStore();
  const created: Customer = {
    id: `cus-${randomUUID().slice(0, 8)}`,
    full_name: fullName,
    phone: normalizedPhone,
    tc_no: tcDigits.length === 11 ? tcDigits : null,
    address: input.address?.trim() || null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };
  store.customers.push(created);
  await writeLocalStore(store);
  return created;
}

export async function updateCustomer(
  id: string,
  patch: Partial<CreateCustomerInput>
): Promise<Customer> {
  const tcDigits =
    patch.tc_no !== undefined ? extractDigits(patch.tc_no) : undefined;
  if (tcDigits !== undefined && tcDigits.length > 0 && tcDigits.length !== 11) {
    throw new Error("TC Kimlik Numarası 11 haneli olmalıdır.");
  }
  if (patch.full_name !== undefined && !patch.full_name.trim()) {
    throw new Error("Müşteri adı soyadı zorunludur.");
  }
  let normalizedPhone: string | undefined;
  if (patch.phone !== undefined) {
    const digits = extractDigits(patch.phone);
    if (digits.length < 10) throw new Error("Geçerli bir telefon numarası girin.");
    normalizedPhone =
      digits.length === 10 && digits.startsWith("5") ? `0${digits}` : digits;
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const updateBody: Record<string, unknown> = {};
      if (patch.full_name !== undefined)
        updateBody.full_name = patch.full_name.trim();
      if (normalizedPhone !== undefined) updateBody.phone = normalizedPhone;
      if (tcDigits !== undefined)
        updateBody.tc_no = tcDigits.length === 11 ? tcDigits : null;
      if (patch.address !== undefined)
        updateBody.address = patch.address?.trim() || null;
      if (patch.notes !== undefined)
        updateBody.notes = patch.notes?.trim() || null;

      const { data, error } = await supabase
        .from("customers")
        .update(updateBody)
        .eq("id", id)
        .is("archived_at", null)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as Customer;
    }
  }

  const store = await readLocalStore();
  const idx = store.customers.findIndex((c) => c.id === id && !c.archived_at);
  if (idx === -1) throw new Error("Müşteri bulunamadı.");

  const current = store.customers[idx];
  const updated: Customer = {
    ...current,
    full_name:
      patch.full_name !== undefined ? patch.full_name.trim() : current.full_name,
    phone: normalizedPhone ?? current.phone,
    tc_no:
      tcDigits !== undefined
        ? tcDigits.length === 11
          ? tcDigits
          : null
        : current.tc_no,
    address:
      patch.address !== undefined
        ? patch.address?.trim() || null
        : current.address,
    notes:
      patch.notes !== undefined ? patch.notes?.trim() || null : current.notes,
  };
  store.customers[idx] = updated;
  await writeLocalStore(store);
  return updated;
}

/** İptal edilen satışlar ve tüm hesap hareketleri aynı müşteri kimliğinde kalır. */
export async function deleteCustomer(id: string): Promise<void> {
  const db = createSupabaseAdminClient();
  if (db) {
    const { error } = await db.rpc("archive_customer", { p_customer: id });
    if (error) throw new Error(error.message);
    return;
  }

  const store = await readLocalStore();
  const customer = store.customers.find(c => c.id === id && !c.archived_at);
  if (!customer) throw new Error("Müşteri bulunamadı.");
  if (store.sales.some(s => s.customer_id === id && s.sale_status !== "iptal")) {
    throw new Error("Aktif satışı olan müşteri silinemez.");
  }
  customer.archived_at = new Date().toISOString();
  await writeLocalStore(store);
}

/** İptal kayıtlarında hayvan bilgilerini sakla, aktif satışları koru. */
export async function deleteAnimal(id: string): Promise<void> {
  const db = createSupabaseAdminClient();
  if (db) {
    const { error } = await db.rpc("delete_unsold_animal", { p_animal: id });
    if (error) throw new Error(error.message);
    return;
  }
  const store = await readLocalStore();
  const animal = store.animals.find(a => a.id === id);
  if (!animal) throw new Error("Hayvan kaydı bulunamadı.");
  const linked = store.sales.filter(s => s.animal_id === id);
  if (linked.some(s => s.sale_status !== "iptal")) {
    throw new Error("Aktif satış varken hayvan silinemez.");
  }
  for (const sale of linked) {
    sale.archived_animal = { ...animal, extra_photos: undefined, weighings: undefined };
    sale.animal_id = null;
  }
  store.animals = store.animals.filter(a => a.id !== id);
  await writeLocalStore(store);
}

export interface CreateSaleInput {
  /** Varsayılan "tam". "hisse" satışında hayvan seçilmez, sonradan atanır. */
  sale_type?: SaleType;
  animal_id?: string | null;
  /** Hisse satışında tek hisse bedeli (ayarlardaki hisse tiplerinden biri) */
  share_unit_price?: number | null;
  customer_id?: string;
  new_customer?: CreateCustomerInput;
  share_count: number;
  delivery_type?: DeliveryType;
  /** Tam kurban satışında müşteriyle belirlenen kesim günü/sırası. */
  slaughter_day?: number;
  slaughter_order_no?: number | null;
  agreed_price: number;
  deposit_amount: number;
  payment_method?: PaymentMethod;
  customer_signature?: string | null;
  seller_signature?: string | null;
  created_by_name?: string | null;
  notes?: string | null;
}

function generateSaleCode(existingCodes: string[]): string {
  const year = new Date().getFullYear();
  let maxNum = 100;
  for (const code of existingCodes) {
    const match = code.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `KRB-${year}-${maxNum + 1}`;
}

export async function createSale(
  input: CreateSaleInput
): Promise<SaleWithDetails> {
  const shareCount = Math.max(1, Math.round(Number(input.share_count) || 1));
  const agreedPrice = Math.max(0, Number(input.agreed_price) || 0);
  const depositAmount = Math.max(0, Number(input.deposit_amount) || 0);

  if (depositAmount > agreedPrice && agreedPrice > 0) {
    throw new Error("Verilen kapora toplam tutardan büyük olamaz.");
  }

  let customerId = input.customer_id;
  const snapshot = await getAdminSnapshot();
  if (!customerId && !input.new_customer) {
    throw new Error("Lütfen bir müşteri seçin veya yeni müşteri bilgisi girin.");
  }
  if (
    customerId &&
    !snapshot.customers.some((c) => c.id === customerId)
  ) {
    throw new Error("Seçilen müşteri bulunamadı.");
  }
  const saleType: SaleType = input.sale_type === "hisse" ? "hisse" : "tam";

  // Müşteri kaydı satışla oluşur; aynı kişi hisse ve tam kurban müşterisi
  // olarak karıştırılmaz. Farklı türde satış için ayrı isimle yeni müşteri açılır.
  const customerKind = customerId
    ? getCustomerKind(
        snapshot.sales.filter((s) => s.customer_id === customerId)
      )
    : "yok";
  if (saleType === "tam" && customerKind === "hisse") {
    throw new Error(
      "Bu müşteri hisse müşterisi olarak kayıtlı. Tam kurban satışı için farklı isim/adla yeni müşteri oluşturun."
    );
  }
  if (saleType === "hisse" && customerKind === "tam") {
    throw new Error(
      "Bu müşteri tam kurban müşterisi olarak kayıtlı. Hisse satışı için farklı isim/adla yeni müşteri oluşturun."
    );
  }

  let shareUnitPrice: number | null = null;
  if (saleType === "hisse") {
    shareUnitPrice = Math.round(Number(input.share_unit_price) || 0);
    if (!snapshot.settings.share_tiers.some((t) => t.price === shareUnitPrice)) {
      throw new Error("Lütfen geçerli bir hisse tipi seçin.");
    }
    if (shareCount > 7) {
      throw new Error("Bir müşteri en fazla 7 hisse alabilir.");
    }
  }

  // Aynı müşterinin aynı hisse tipindeki bekleyen kaydı varsa yeni kod
  // açmadan hisseleri mevcut kayda ekle (kişi başına tek kayıt).
  if (saleType === "hisse" && shareUnitPrice != null) {
    const sameTier = snapshot.sales
      .filter(
        (s) =>
          s.sale_type === "hisse" &&
          s.customer_id === customerId &&
          s.sale_status !== "iptal" &&
          s.share_unit_price === shareUnitPrice
      )
      .sort((a, b) => {
        const diff =
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (diff !== 0) return diff;
        return b.sale_code.localeCompare(a.sale_code);
      });
    // Önce atama bekleyen kayda ekle; yoksa müşterinin zaten atandığı
    // hayvanda yeni hisselere yer varsa o kayda ekle (aynı belge, aynı hayvan).
    // Hayvan doluysa yeni hisseler ayrı kayıt olarak atama bekler.
    const existing =
      sameTier.find((s) => s.animal_id == null) ??
      sameTier.find((s) => {
        if (s.animal_id == null) return false;
        const assigned = snapshot.animals.find((a) => a.id === s.animal_id);
        return !!assigned && assigned.available_shares >= shareCount;
      });

    if (existing) {
      const mergedShares = Number(existing.share_count) + shareCount;
      if (mergedShares > 7) {
        throw new Error(
          `Bu müşterinin bu tipte ${existing.share_count} hissesi var; toplam ${mergedShares} hisse 7 sınırını aşıyor.`
        );
      }
      const mergedAgreed = Number(existing.agreed_price) + agreedPrice;
      const mergedDeposit = Number(existing.deposit_amount) + depositAmount;
      const mergedPaid = Number(existing.paid_amount) + depositAmount;
      const mergedRemaining = Math.max(0, mergedAgreed - mergedPaid);
      const mergedStatus: SaleStatus =
        mergedRemaining === 0 ? "tamamlandi" : "aktif";
      const now = new Date().toISOString();
      const mergedNotes = combineSaleNotes(existing.notes, input.notes);
      const mergedCustomerSignature =
        existing.customer_signature || input.customer_signature || null;
      const mergedSellerSignature =
        existing.seller_signature || input.seller_signature || null;

      if (isSupabaseConfigured()) {
        const supabase = createSupabaseAdminClient();
        if (supabase) {
          const { error: updErr } = await supabase
            .from("sales")
            .update({
              share_count: mergedShares,
              agreed_price: mergedAgreed,
              deposit_amount: mergedDeposit,
              paid_amount: mergedPaid,
              sale_status: mergedStatus,
              customer_signature: mergedCustomerSignature,
              seller_signature: mergedSellerSignature,
              notes: mergedNotes,
              updated_at: now,
            })
            .eq("id", existing.id);
          if (updErr) throw new Error(updErr.message);

          if (depositAmount > 0) {
            const { error: payErr } = await supabase.from("payments").insert({
              sale_id: existing.id,
              amount: depositAmount,
              payment_method: input.payment_method ?? "nakit",
              payment_type:
                mergedRemaining === 0 ? "kalan_tahsilat" : "kapora",
              received_by: input.created_by_name?.trim() || "Yetkili",
              note: "Satış kaydı kapora ödemesi",
            });
            if (payErr) throw new Error(payErr.message);
          }

          const full = await getSaleById(existing.id);
          if (!full.sale) {
            throw new Error("Satış kaydı güncellendi ancak okunamadı.");
          }
          return full.sale;
        }
      }

      const store = await readLocalStore();
      const idx = store.sales.findIndex((s) => s.id === existing.id);
      if (idx === -1) throw new Error("Satış kaydı bulunamadı.");
      store.sales[idx] = {
        ...store.sales[idx],
        share_count: mergedShares,
        agreed_price: mergedAgreed,
        deposit_amount: mergedDeposit,
        paid_amount: mergedPaid,
        remaining_amount: mergedRemaining,
        sale_status: mergedStatus,
        customer_signature: mergedCustomerSignature,
        seller_signature: mergedSellerSignature,
        notes: mergedNotes,
        updated_at: now,
      };
      if (depositAmount > 0) {
        store.payments.push({
          id: `pay-${randomUUID().slice(0, 8)}`,
          sale_id: existing.id,
          amount: depositAmount,
          payment_method: input.payment_method ?? "nakit",
          payment_type: mergedRemaining === 0 ? "kalan_tahsilat" : "kapora",
          received_by: input.created_by_name?.trim() || "Yetkili",
          note: "Satış kaydı kapora ödemesi",
          paid_at: now, recorded_at: now,
        });
      }
      await writeLocalStore(store);
      const refreshed = buildSnapshotFromStore(store);
      const found = refreshed.sales.find((s) => s.id === existing.id);
      if (!found) throw new Error("Satış kaydı okunamadı.");
      return found;
    }
  }

  // Hisse satışında hayvan satış anında seçilmez; Hisse Atama ekranından sonradan atanır.
  const animal =
    saleType === "tam"
      ? snapshot.animals.find((a) => a.id === input.animal_id)
      : undefined;
  if (saleType === "tam") {
    if (!animal) {
      throw new Error("Seçilen kurbanlık bulunamadı.");
    }
    if (animal.sale_mode !== "tekil") {
      throw new Error("Tam kurban satışı için tekil kurbanlık seçin.");
    }
    if (shareCount > animal.available_shares) {
      throw new Error(
        `Bu kurbanda yalnızca ${animal.available_shares} boş hisse kaldı.`
      );
    }
  }

  // Hisseli kurbanlarda otomatik Kesim ve Söküm Dahil; tekilde seçime göre (varsayılan kesim_ve_sokum)
  const effectiveDeliveryType = normalizeDeliveryType(
    input.delivery_type ?? animal?.delivery_type,
    animal?.sale_mode ?? "hisseli"
  );
  const slaughterDay = Math.min(
    4,
    Math.max(1, Math.round(Number(input.slaughter_day ?? animal?.slaughter_day) || 1))
  );
  let slaughterOrderNo: number | null = null;

  if (animal && effectiveDeliveryType !== "canli_teslim") {
    const soldAnimalIds = new Set(
      snapshot.sales
        .filter((sale) => sale.sale_status !== "iptal" && sale.animal_id)
        .map((sale) => sale.animal_id as string)
    );
    const assignedForDay = snapshot.animals.filter(
      (candidate) =>
        candidate.id !== animal.id &&
        soldAnimalIds.has(candidate.id) &&
        candidate.delivery_type !== "canli_teslim" &&
        candidate.slaughter_day === slaughterDay &&
        candidate.slaughter_order_no != null
    );
    const requestedOrder = Math.round(Number(input.slaughter_order_no) || 0);
    slaughterOrderNo =
      requestedOrder > 0
        ? requestedOrder
        : assignedForDay.reduce(
            (max, candidate) =>
              Math.max(max, candidate.slaughter_order_no ?? 0),
            0
          ) + 1;

    const conflict = assignedForDay.find(
      (candidate) => candidate.slaughter_order_no === slaughterOrderNo
    );
    if (conflict) {
      throw new Error(
        `Bayram ${slaughterDay}. gün, ${slaughterOrderNo}. sıra başka bir satılmış kurbanlığa (Küpe ${conflict.ear_tag_no}) verilmiş. Başka bir sıra seçin.`
      );
    }
  }

  // Yeni müşteri ancak satış koşulları doğrulandıktan sonra oluşturulur;
  // geçersiz kesim planı gibi hatalar satışsız müşteri kaydı bırakmasın.
  if (!customerId && input.new_customer) {
    const createdCustomer = await createCustomer(input.new_customer);
    customerId = createdCustomer.id;
  }
  if (!customerId) {
    throw new Error("Lütfen bir müşteri seçin veya yeni müşteri bilgisi girin.");
  }

  // Silinen satışın belge numarasını farklı bir müşteriye verme.
  const codes = snapshot.sales.map(s => s.sale_code);
  const archiveDb = createSupabaseAdminClient();
  if (archiveDb) {
    for (let start = 0; ; start += 500) {
      const { data, error } = await archiveDb.from("panel_activity").select("detail")
        .not("removed_sale", "is", null).order("id").range(start, start + 499);
      if (error) throw new Error(error.message);
      for (const row of data) codes.push(row.detail);
      if (data.length < 500) break;
    }
  } else {
    for (const event of snapshot.activity ?? []) {
      if (event.removed_sale) codes.push(event.removed_sale.sale_code);
    }
  }
  const saleCode = generateSaleCode(codes);
  const remainingAmount = Math.max(0, agreedPrice - depositAmount);
  const saleStatus: SaleStatus = remainingAmount === 0 ? "tamamlandi" : "aktif";

  // Kesim sırası müşteri satış anında belirlenir; hayvan kaydına ve belgeye işlenir.
  if (animal && animal.sale_mode === "tekil") {
    await updateAnimal(animal.id, {
      delivery_type: effectiveDeliveryType,
      slaughter_day: slaughterDay,
      slaughter_order_no:
        effectiveDeliveryType === "canli_teslim" ? null : slaughterOrderNo,
    });
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data: createdSale, error } = await supabase
        .from("sales")
        .insert({
          sale_code: saleCode,
          sale_type: saleType,
          animal_id: animal?.id ?? null,
          customer_id: customerId,
          share_count: shareCount,
          share_unit_price: shareUnitPrice,
          delivery_type: effectiveDeliveryType,
          agreed_price: agreedPrice,
          deposit_amount: depositAmount,
          paid_amount: depositAmount,
          sale_status: saleStatus,
          customer_signature: input.customer_signature || null,
          seller_signature: input.seller_signature || null,
          created_by_name: input.created_by_name?.trim() || "Yetkili",
          notes: input.notes?.trim() || null,
        })
        .select("*")
        .single();

      if (error) throw new Error(error.message);

      if (depositAmount > 0) {
        await supabase.from("payments").insert({
          sale_id: createdSale.id,
          amount: depositAmount,
          payment_method: input.payment_method ?? "nakit",
          payment_type: remainingAmount === 0 ? "kalan_tahsilat" : "kapora",
          received_by: input.created_by_name?.trim() || "Yetkili",
          note: "Satış kaydı kapora ödemesi",
        });
      }

      const full = await getSaleById(createdSale.id);
      if (!full.sale) throw new Error("Satış kaydı oluşturuldu ancak okunamadı.");
      return full.sale;
    }
  }

  const store = await readLocalStore();
  const now = new Date().toISOString();
  const newSaleId = `sal-${randomUUID().slice(0, 8)}`;

  const newSale: Sale = {
    id: newSaleId,
    sale_code: saleCode,
    sale_type: saleType,
    animal_id: animal?.id ?? null,
    customer_id: customerId,
    share_count: shareCount,
    share_unit_price: shareUnitPrice,
    delivery_type: effectiveDeliveryType,
    agreed_price: agreedPrice,
    deposit_amount: depositAmount,
    paid_amount: depositAmount,
    remaining_amount: remainingAmount,
    sale_status: saleStatus,
    customer_signature: input.customer_signature || null,
    seller_signature: input.seller_signature || null,
    created_by_name: input.created_by_name?.trim() || "Yetkili",
    notes: input.notes?.trim() || null,
    created_at: now,
    updated_at: now,
  };

  store.sales.push(newSale);

  if (depositAmount > 0) {
    store.payments.push({
      id: `pay-${randomUUID().slice(0, 8)}`,
      sale_id: newSaleId,
      amount: depositAmount,
      payment_method: input.payment_method ?? "nakit",
      payment_type: remainingAmount === 0 ? "kalan_tahsilat" : "kapora",
      received_by: input.created_by_name?.trim() || "Yetkili",
      note: "Satış kaydı kapora ödemesi",
      paid_at: now, recorded_at: now,
    });
  }

  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const found = refreshed.sales.find((s) => s.id === newSaleId);
  if (!found) throw new Error("Satış kaydı okunamadı.");
  return found;
}

export interface UpdateSaleInput {
  customer_id?: string;
  share_count?: number;
  agreed_price?: number;
  delivery_type?: DeliveryType;
  sale_status?: SaleStatus;
  customer_signature?: string | null;
  seller_signature?: string | null;
  notes?: string | null;
}

export async function updateSale(
  id: string,
  patch: UpdateSaleInput
): Promise<SaleWithDetails> {
  const snapshot = await getAdminSnapshot();
  const current = snapshot.sales.find((s) => s.id === id);
  if (!current) throw new Error("Satış kaydı bulunamadı.");
  const animal = snapshot.animals.find((a) => a.id === current.animal_id);

  if (current.customer.archived_at && patch.sale_status && patch.sale_status !== "iptal") {
    throw new Error("Silinen müşterinin satışı yeniden etkinleştirilemez.");
  }
  if (current.archived_animal && patch.sale_status && patch.sale_status !== "iptal") {
    throw new Error("Hayvanı silinmiş bir satış yeniden etkinleştirilemez.");
  }

  // Yalnızca izin verilen alanlar güncellenir
  const changes: Partial<Sale> = {};

  if (patch.customer_id !== undefined && patch.customer_id !== current.customer_id) {
    if (!snapshot.customers.some((c) => c.id === patch.customer_id)) {
      throw new Error("Seçilen müşteri bulunamadı.");
    }
    changes.customer_id = patch.customer_id;
  }

  if (patch.share_count !== undefined) {
    const shares = Math.round(Number(patch.share_count));
    if (!Number.isFinite(shares) || shares < 1) {
      throw new Error("Hisse adedi en az 1 olmalıdır.");
    }
    if (animal && shares !== current.share_count) {
      const ownShares = current.sale_status === "iptal" ? 0 : current.share_count;
      const maxShares = animal.available_shares + ownShares;
      if (shares > maxShares) {
        throw new Error(`Bu kurbanda bu satışa en fazla ${maxShares} hisse atanabilir.`);
      }
    }
    changes.share_count = shares;
  }

  let nextAgreed = current.agreed_price;
  if (patch.agreed_price !== undefined) {
    nextAgreed = Math.max(0, Number(patch.agreed_price) || 0);
    if (nextAgreed < current.paid_amount) {
      throw new Error(
        `Anlaşılan tutar, şimdiye kadar ödenen ${current.paid_amount.toLocaleString("tr-TR")} ₺'den az olamaz.`
      );
    }
    changes.agreed_price = nextAgreed;
  }

  if (patch.delivery_type !== undefined) {
    changes.delivery_type = normalizeDeliveryType(
      patch.delivery_type,
      animal?.sale_mode ?? "hisseli"
    );
  }

  if (patch.sale_status !== undefined) {
    changes.sale_status = patch.sale_status;
  } else if (current.sale_status !== "iptal" && patch.agreed_price !== undefined) {
    changes.sale_status =
      Math.max(0, nextAgreed - current.paid_amount) === 0 ? "tamamlandi" : "aktif";
  }

  if (patch.customer_signature !== undefined)
    changes.customer_signature = patch.customer_signature;
  if (patch.seller_signature !== undefined)
    changes.seller_signature = patch.seller_signature;
  if (patch.notes !== undefined) changes.notes = patch.notes?.trim() || null;

  // Tekil kurbanda teslim şekli hayvan kaydına da işlenir (kesim sırası buna göre ayarlanır)
  if (
    animal?.sale_mode === "tekil" &&
    changes.delivery_type !== undefined &&
    changes.delivery_type !== animal.delivery_type
  ) {
    await updateAnimal(animal.id, { delivery_type: changes.delivery_type });
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      if (Object.keys(changes).length > 0) {
        const { error } = await supabase.from("sales").update(changes).eq("id", id);
        if (error) throw new Error(error.message);
      }
      const refreshed = await getSaleById(id);
      if (!refreshed.sale) throw new Error("Satış bulunamadı.");
      return refreshed.sale;
    }
  }

  const store = await readLocalStore();
  const idx = store.sales.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error("Satış kaydı bulunamadı.");

  const base = store.sales[idx];
  const merged: Sale = { ...base, ...changes, updated_at: new Date().toISOString() };
  merged.remaining_amount = Math.max(0, merged.agreed_price - merged.paid_amount);
  store.sales[idx] = merged;

  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const found = refreshed.sales.find((s) => s.id === id);
  if (!found) throw new Error("Satış kaydı bulunamadı.");
  return found;
}

// Satış aktif listeden çıkarılırken hesap hareketleri tek işlemde korunur.
export async function deleteSale(id: string, actor: string): Promise<void> {
  const db = createSupabaseAdminClient();
  if (db) {
    const { error } = await db.rpc("archive_deleted_sale", { p_sale: id, p_actor: actor });
    if (error) throw new Error(error.message);
    return;
  }

  const result = localPaymentQueue.then(async () => {
    const store = await readLocalStore();
    const sale = store.sales.find(s => s.id === id);
    if (!sale) throw new Error("Satış kaydı bulunamadı.");
    const { customer_id, sale_code, sale_type, share_count, agreed_price, created_at, created_by_name } = sale;
    const payments = store.payments.filter(p => p.sale_id === id);
    store.activity = [{
      id: randomUUID(), created_at: new Date().toISOString(), actor,
      title: "Satış silindi", detail: sale_code,
      removed_sale: { id, customer_id, sale_code, sale_type, share_count, agreed_price,
        created_at, created_by_name, payments },
    }, ...(store.activity ?? [])];
    store.sales = store.sales.filter(s => s.id !== id);
    store.payments = store.payments.filter(p => p.sale_id !== id);
    await writeLocalStore(store);
  });
  localPaymentQueue = result.then(() => {}, () => {});
  return result;
}

export interface ConsolidateShareSalesResult {
  mergedGroups: number;
  removedSales: number;
}

/**
 * Aynı müşterinin aynı hisse tipindeki ve aynı atama durumundaki (hayvan_id)
 * iptal edilmemiş hisse satış kayıtlarını tek kayıtta birleştirir.
 * En yeni kayıt korunur; hisse adedi, tutarlar, tahsilatlar ve notlar aktarılır.
 */
export async function consolidateShareSales(): Promise<ConsolidateShareSalesResult> {
  const store = await readStore();
  const groups = new Map<string, Sale[]>();
  for (const sale of store.sales) {
    if (sale.sale_type !== "hisse" || sale.sale_status === "iptal") continue;
    const key = [
      sale.customer_id,
      sale.share_unit_price ?? "null",
      sale.animal_id ?? "null",
    ].join("|");
    const list = groups.get(key) ?? [];
    list.push(sale);
    groups.set(key, list);
  }

  const mergePlans: {
    survivorId: string;
    donorIds: string[];
    merged: Sale;
  }[] = [];

  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => {
      const diff =
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (diff !== 0) return diff;
      return a.sale_code.localeCompare(b.sale_code);
    });
    const survivor = sorted[sorted.length - 1];
    const donors = sorted.slice(0, -1);
    const shareCount = sorted.reduce(
      (sum, sale) => sum + Number(sale.share_count),
      0
    );
    const agreedPrice = sorted.reduce(
      (sum, sale) => sum + Number(sale.agreed_price),
      0
    );
    const depositAmount = sorted.reduce(
      (sum, sale) => sum + Number(sale.deposit_amount),
      0
    );
    const paidAmount = sorted.reduce(
      (sum, sale) => sum + Number(sale.paid_amount),
      0
    );
    const remainingAmount = Math.max(0, agreedPrice - paidAmount);
    const now = new Date().toISOString();

    const merged: Sale = {
      ...survivor,
      share_count: shareCount,
      agreed_price: agreedPrice,
      deposit_amount: depositAmount,
      paid_amount: paidAmount,
      remaining_amount: remainingAmount,
      sale_status: remainingAmount === 0 ? "tamamlandi" : "aktif",
      customer_signature:
        survivor.customer_signature ??
        sorted.find((sale) => sale.customer_signature)?.customer_signature ??
        null,
      seller_signature:
        survivor.seller_signature ??
        sorted.find((sale) => sale.seller_signature)?.seller_signature ??
        null,
      created_by_name:
        survivor.created_by_name ??
        sorted.find((sale) => sale.created_by_name)?.created_by_name ??
        null,
      notes: combineSaleNotes(...sorted.map((sale) => sale.notes)),
      updated_at: now,
    };

    mergePlans.push({
      survivorId: survivor.id,
      donorIds: donors.map((donor) => donor.id),
      merged,
    });
  }

  if (mergePlans.length === 0) {
    return { mergedGroups: 0, removedSales: 0 };
  }

  const removedSales = mergePlans.reduce(
    (sum, plan) => sum + plan.donorIds.length,
    0
  );

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      for (const plan of mergePlans) {
        const { error: saleErr } = await supabase
          .from("sales")
          .update({
            share_count: plan.merged.share_count,
            agreed_price: plan.merged.agreed_price,
            deposit_amount: plan.merged.deposit_amount,
            paid_amount: plan.merged.paid_amount,
            sale_status: plan.merged.sale_status,
            customer_signature: plan.merged.customer_signature,
            seller_signature: plan.merged.seller_signature,
            created_by_name: plan.merged.created_by_name,
            notes: plan.merged.notes,
            updated_at: plan.merged.updated_at,
          })
          .eq("id", plan.survivorId);
        if (saleErr) throw new Error(saleErr.message);

        const { error: payErr } = await supabase
          .from("payments")
          .update({ sale_id: plan.survivorId })
          .in("sale_id", plan.donorIds);
        if (payErr) throw new Error(payErr.message);

        const { error: delErr } = await supabase
          .from("sales")
          .delete()
          .in("id", plan.donorIds);
        if (delErr) throw new Error(delErr.message);
      }
      return { mergedGroups: mergePlans.length, removedSales };
    }
  }

  const donorToSurvivor = new Map<string, string>();
  const mergedById = new Map<string, Sale>(
    mergePlans.map((plan) => [plan.survivorId, plan.merged])
  );
  for (const plan of mergePlans) {
    for (const donorId of plan.donorIds) {
      donorToSurvivor.set(donorId, plan.survivorId);
    }
  }
  store.sales = store.sales
    .filter((sale) => !donorToSurvivor.has(sale.id))
    .map((sale) => mergedById.get(sale.id) ?? sale);
  store.payments = store.payments.map((payment) => {
    const survivorId = donorToSurvivor.get(payment.sale_id);
    return survivorId ? { ...payment, sale_id: survivorId } : payment;
  });
  await writeLocalStore(store);
  return { mergedGroups: mergePlans.length, removedSales };
}

async function prepareShareAssignment(
  animal: AnimalWithOccupancy,
  animals: AnimalWithOccupancy[],
  tier: number | null
) {
  const patch: UpdateAnimalInput = {};
  if (animal.share_tier_price == null && tier != null) patch.share_tier_price = tier;
  // Boş hayvanın arşivdeki sırası başka bir satışta kullanılmış olabilir.
  if (!animal.active_sales_count) {
    const occupied = animals.filter((other) =>
      other.active_sales_count > 0 && other.slaughter_day === animal.slaughter_day &&
      other.delivery_type !== "canli_teslim"
    );
    if (!animal.slaughter_order_no || occupied.some((other) =>
      other.slaughter_order_no === animal.slaughter_order_no
    )) {
      patch.slaughter_order_no = occupied.reduce(
        (max, other) => Math.max(max, other.slaughter_order_no ?? 0), 0
      ) + 1;
    }
  }
  if (Object.keys(patch).length) await updateAnimal(animal.id, patch);
}

/**
 * Hisse satışını hisseli bir hayvana atar (animalId) veya atamayı kaldırır (null).
 * Kurallar:
 * - Yalnızca iptal edilmemiş hisse satışları atanabilir.
 * - Her satış kaydındaki hisseler aynı hayvana sığmalı.
 * - Hayvanın hisse tipi satışınkiyle aynı olmalı; hayvanın hisse tipi boşsa
 *   ilk atamada satışın hisse tipi hayvana yazılır.
 */
export async function assignShareSale(
  saleId: string,
  animalId: string | null
): Promise<SaleWithDetails> {
  const snapshot = await getAdminSnapshot();
  const sale = snapshot.sales.find((s) => s.id === saleId);
  if (!sale) throw new Error("Satış kaydı bulunamadı.");
  if (sale.sale_type !== "hisse") {
    throw new Error("Yalnızca hisse satışları bu ekrandan atanabilir.");
  }
  if (sale.sale_status === "iptal") {
    throw new Error("İptal edilmiş satış atanamaz.");
  }

  if (animalId) {
    if (sale.animal_id === animalId) return sale;
    const animal = snapshot.animals.find((a) => a.id === animalId);
    if (!animal) throw new Error("Seçilen kurbanlık bulunamadı.");
    if (animal.sale_mode !== "hisseli") {
      throw new Error("Hisse yalnızca hisseli kurbanlığa atanabilir.");
    }
    if (
      animal.share_tier_price != null &&
      sale.share_unit_price != null &&
      animal.share_tier_price !== sale.share_unit_price
    ) {
      throw new Error("Bu kurbanlık farklı bir hisse tipine ait.");
    }
    if (sale.share_count > animal.available_shares) {
      throw new Error(
        `Bu kurbanda ${animal.available_shares} boş hisse var; müşterinin ${sale.share_count} hissesi aynı hayvana sığmıyor.`
      );
    }
    await prepareShareAssignment(animal, snapshot.animals, sale.share_unit_price);
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { error } = await supabase
        .from("sales")
        .update({ sale_type: "hisse", animal_id: animalId, delivery_type: "kesim_ve_sokum" })
        .eq("id", saleId);
      if (error) throw new Error(error.message);
      const full = await getSaleById(saleId);
      if (!full.sale) throw new Error("Satış kaydı okunamadı.");
      return full.sale;
    }
  }

  const store = await readLocalStore();
  const idx = store.sales.findIndex((s) => s.id === saleId);
  if (idx === -1) throw new Error("Satış kaydı bulunamadı.");
  store.sales[idx] = {
    ...store.sales[idx],
    animal_id: animalId,
    delivery_type: "kesim_ve_sokum",
    updated_at: new Date().toISOString(),
  };
  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const found = refreshed.sales.find((s) => s.id === saleId);
  if (!found) throw new Error("Satış kaydı okunamadı.");
  return found;
}

/**
 * Aynı müşterinin hisse satış kayıtlarını tek seferde bir hayvana atar
 * (animalId) veya atamayı topluca kaldırır (null).
 * Kurallar:
 * - Yalnızca iptal edilmemiş hisse satışları işlenebilir.
 * - Aynı işlemdeki tüm kayıtlar aynı hisse tipinde olmalı.
 * - Atamada tüm kayıtlar atanmamış olmalı; toplam hisse hayvanın boş hissesine sığmalı.
 * - Hayvanın hisse tipi satışlarınkiyle aynı olmalı; boşsa ilk atamada yazılır.
 */
export async function assignShareSales(
  saleIds: string[],
  animalId: string | null
): Promise<SaleWithDetails[]> {
  const uniqueIds = [...new Set(saleIds.filter((id) => typeof id === "string" && id.length > 0))];
  if (uniqueIds.length === 0) {
    throw new Error("Atanacak hisse satışı seçilmedi.");
  }

  const snapshot = await getAdminSnapshot();
  const sales: SaleWithDetails[] = [];
  for (const id of uniqueIds) {
    const sale = snapshot.sales.find((s) => s.id === id);
    if (!sale) throw new Error("Seçilen satış kaydı bulunamadı.");
    if (sale.sale_type !== "hisse") {
      throw new Error("Yalnızca hisse satışları bu ekrandan atanabilir.");
    }
    if (sale.sale_status === "iptal") {
      throw new Error("İptal edilmiş satış atanamaz.");
    }
    sales.push(sale);
  }

  const tierSet = new Set(
    sales
      .map((s) => s.share_unit_price)
      .filter((price): price is number => price != null)
  );
  if (tierSet.size > 1) {
    throw new Error("Aynı atamada farklı hisse tipleri birlikte kullanılamaz.");
  }
  const groupTier = tierSet.size === 1 ? [...tierSet][0] : null;
  const totalShares = sales.reduce((total, s) => total + Number(s.share_count), 0);

  if (animalId) {
    if (sales.some((s) => s.animal_id != null)) {
      throw new Error("Seçilen kayıtlardan biri zaten bir kurbanlığa atanmış.");
    }
    const animal = snapshot.animals.find((a) => a.id === animalId);
    if (!animal) throw new Error("Seçilen kurbanlık bulunamadı.");
    if (animal.sale_mode !== "hisseli") {
      throw new Error("Hisse yalnızca hisseli kurbanlığa atanabilir.");
    }
    if (
      animal.share_tier_price != null &&
      groupTier != null &&
      animal.share_tier_price !== groupTier
    ) {
      throw new Error("Bu kurbanlık farklı bir hisse tipine ait.");
    }
    if (totalShares > animal.available_shares) {
      throw new Error(
        `Bu kurbanda ${animal.available_shares} boş hisse var; toplam ${totalShares} hisse aynı hayvana sığmıyor.`
      );
    }
    await prepareShareAssignment(animal, snapshot.animals, groupTier);
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { error } = await supabase
        .from("sales")
        .update({ sale_type: "hisse", animal_id: animalId, delivery_type: "kesim_ve_sokum" })
        .in("id", uniqueIds);
      if (error) throw new Error(error.message);
      const refreshed = await getAdminSnapshot();
      const updated = uniqueIds
        .map((id) => refreshed.sales.find((s) => s.id === id))
        .filter((s): s is SaleWithDetails => Boolean(s));
      if (updated.length !== uniqueIds.length) {
        throw new Error("Güncellenen satış kayıtları okunamadı.");
      }
      return updated;
    }
  }

  const store = await readLocalStore();
  const now = new Date().toISOString();
  const idSet = new Set(uniqueIds);
  let updatedCount = 0;
  store.sales = store.sales.map((sale) => {
    if (!idSet.has(sale.id)) return sale;
    updatedCount++;
    return {
      ...sale,
      animal_id: animalId,
      delivery_type: "kesim_ve_sokum",
      updated_at: now,
    };
  });
  if (updatedCount !== uniqueIds.length) {
    throw new Error("Seçilen satış kaydı bulunamadı.");
  }
  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const updated = uniqueIds
    .map((id) => refreshed.sales.find((s) => s.id === id))
    .filter((s): s is SaleWithDetails => Boolean(s));
  if (updated.length !== uniqueIds.length) {
    throw new Error("Satış kaydı okunamadı.");
  }
  return updated;
}

function updatePaymentTypes(store: MandiraStore, sale: Sale) {
  const history = store.payments.filter((p) => p.sale_id === sale.id)
    .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));
  for (const p of history) {
    if (p.payment_type === "kapora") continue;
    if (p.note === "Satış kaydı kapora ödemesi") p.payment_type = "kapora";
    else p.payment_type = !sale.remaining_amount && p === history[0] ? "kalan_tahsilat" : "ara_odeme";
  }
}

// Tarih değiştiğinde Türkiye'deki saat bilgisini koru.
function paymentTimestamp(day: string | undefined, original: string) {
  const current = dayInTurkey.format(new Date());
  if (day === undefined) return original;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new Error("Geçerli bir tahsilat tarihi seçin.");
  }
  if (day > current) throw new Error("Tahsilat tarihi bugünden sonra olamaz.");
  const instant = new Date(original);
  if (dayInTurkey.format(instant) === day) return original;
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul", hourCycle: "h23", hour: "2-digit", minute: "2-digit",
    second: "2-digit", fractionalSecondDigits: 3,
  }).format(instant);
  return new Date(day + "T" + time + "+03:00").toISOString();
}

export interface AddPaymentInput {
  paid_date?: string;
  amount: number;
  expected_remaining: number;
  payment_method: PaymentMethod;
  received_by: string;
  note?: string | null;
}

// Yerel önizlemede eşzamanlı iki tahsilat aynı bakiyeyi kullanmasın.
let localPaymentQueue = Promise.resolve();

export async function addPayment(
  saleId: string,
  input: AddPaymentInput
): Promise<SaleWithDetails> {
  const { amount, payment_method, expected_remaining } = input;
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Tutarı pozitif, tam TL olarak girin.");
  }
  if (!Number.isFinite(expected_remaining) || expected_remaining <= 0) {
    throw new Error("Güncel bakiye için listeyi yenileyin.");
  }
  if (!["nakit", "iban_havale", "kredi_karti"].includes(payment_method)) {
    throw new Error("Ödeme yöntemi seçin.");
  }
  const note = input.note?.trim() || null;
  if (note === "Satış kaydı kapora ödemesi") throw new Error("Bu not kapora kayıtlarına ayrılmıştır.");
  if (note && note.length > 250) throw new Error("Not en fazla 250 karakter olabilir.");
  const received_by = input.received_by.trim();
  const paidAt = paymentTimestamp(input.paid_date, new Date().toISOString());
  const supabase = createSupabaseAdminClient();
  if (supabase) {
    const { error } = await supabase.rpc("record_sale_payment", {
      p_sale_id: saleId,
      p_paid_at: paidAt,
      p_amount: amount,
      p_expected_remaining: expected_remaining,
      p_method: payment_method,
      p_received_by: received_by,
      p_note: note,
    });
    if (error) throw new Error(error.message);
    const { sale } = await getSaleById(saleId);
    if (!sale) throw new Error("Tahsilat kaydedildi. Güncel bakiye için listeyi yenileyin.");
    return sale;
  }

  const result = localPaymentQueue.then(async () => {
    const store = await readLocalStore();
    const sale = store.sales.find((row) => row.id === saleId);
    if (!sale) throw new Error("Satış kaydı bulunamadı.");
    if (sale.sale_status === "iptal") throw new Error("İptal edilen satışa ödeme girilemez.");
    const balance = sale.agreed_price - sale.paid_amount;
    if (balance <= 0) throw new Error("Bu satışın borcu kapandı.");
    if (expected_remaining !== balance) {
      throw new Error("Bakiye değişti. Listeyi yenileyip tahsilat geçmişini kontrol edin.");
    }
    if (amount > balance) throw new Error("Ödeme kalan borcu aşamaz.");
    const now = new Date().toISOString();
    const settled = amount === balance;
    const payment: Payment = {
      id: "pay-" + randomUUID(),
      sale_id: saleId,
      amount, payment_method, received_by, note,
      payment_type: settled ? "kalan_tahsilat" : "ara_odeme",
      paid_at: paidAt, recorded_at: now,
    };
    store.payments.push(payment);
    sale.paid_amount += amount;
    sale.remaining_amount = balance - amount;
    sale.sale_status = settled ? "tamamlandi" : "aktif";
    sale.updated_at = now;
    updatePaymentTypes(store, sale);
    const updated = buildSnapshotFromStore(store).sales.find((s) => s.id === saleId);
    if (!updated) throw new Error("Satış kaydı okunamadı.");
    const entry = paymentEvent(updated, payment);
    store.activity = [{
      ...entry, id: randomUUID(), source_id: payment.id, created_at: now,
      detail: entry.detail + " · Tahsilat " + formatDateTR(paidAt),
    }, ...(store.activity ?? [])];
    await writeLocalStore(store);
    return updated;
  });
  localPaymentQueue = result.then(() => {}, () => {});
  return result;
}

type PaymentChange = {
  paid_date?: string;
  previous_paid_at: string;
  previous_amount: number;
  expected_remaining: number;
  previous_method: PaymentMethod;
  previous_note: string | null;
  amount: number | null;
  payment_method: PaymentMethod;
  note: string | null;
};

export async function changePayment(
  saleId: string, paymentId: string, change: PaymentChange, actor: string
) {
  const { amount, payment_method, expected_remaining, previous_amount } = change;
  if (amount !== null && (!Number.isSafeInteger(amount) || amount <= 0)) {
    throw new Error("Tutarı pozitif, tam TL olarak girin.");
  }
  if (!Number.isFinite(expected_remaining) || !Number.isFinite(previous_amount)) {
    throw new Error("Tahsilat geçmişini yenileyin.");
  }
  if (amount !== null && !["nakit", "iban_havale", "kredi_karti"].includes(payment_method)) {
    throw new Error("Ödeme yöntemi seçin.");
  }
  if (typeof change.previous_paid_at !== "string" || !Number.isFinite(Date.parse(change.previous_paid_at))) {
    throw new Error("Tahsilat geçmişini yenileyin.");
  }
  const paidAt = amount === null ? null : paymentTimestamp(change.paid_date, change.previous_paid_at);
  const note = change.note?.trim() || null;
  if (note === "Satış kaydı kapora ödemesi" && change.previous_note !== note) throw new Error("Bu not kapora kayıtlarına ayrılmıştır.");
  if (note && note.length > 250) throw new Error("Not en fazla 250 karakter olabilir.");
  const supabase = createSupabaseAdminClient();
  if (supabase) {
    const { error } = await supabase.rpc("correct_sale_payment", {
      p_paid_at: paidAt, p_previous_paid_at: change.previous_paid_at,
      p_sale: saleId, p_payment: paymentId, p_expected: expected_remaining,
      p_previous: previous_amount, p_previous_method: change.previous_method,
      p_previous_note: change.previous_note ?? null, p_amount: amount,
      p_method: payment_method ?? null, p_note: note, p_actor: actor,
    });
    if (error) throw new Error(error.message);
    return (await getSaleById(saleId)).sale;
  }
  const result = localPaymentQueue.then(async () => {
    const store = await readLocalStore();
    const sale = store.sales.find((s) => s.id === saleId);
    const payment = store.payments.find((p) => p.sale_id === saleId && p.id === paymentId);
    if (!sale || !payment) throw new Error("Tahsilat bulunamadı. Listeyi yenileyin.");
    if (sale.sale_status === "iptal") throw new Error("İptal edilen satış değiştirilemez.");
    if (payment.paid_at !== change.previous_paid_at || payment.amount !== previous_amount || sale.remaining_amount !== expected_remaining ||
        payment.payment_method !== change.previous_method || (payment.note ?? null) !== (change.previous_note ?? null)) {
      throw new Error("Kayıt değişti. Listeyi yenileyip tekrar deneyin.");
    }
    const delta = (amount ?? 0) - payment.amount;
    const paid = sale.paid_amount + delta;
    if (paid < 0 || paid > sale.agreed_price) throw new Error("Tahsilat toplamı satış tutarını aşamaz veya negatif olamaz.");
    const original = { ...payment };
    const originalMethod = payment.payment_method;
    const deposit = payment.payment_type === "kapora" || payment.note === "Satış kaydı kapora ödemesi";
    if (amount === null) {
      store.payments = store.payments.filter((row) => row !== payment);
    } else {
      Object.assign(payment, { amount, payment_method, note, paid_at: paidAt });
      if (deposit) payment.payment_type = "kapora";
    }
    sale.paid_amount = paid;
    sale.deposit_amount = Math.max(0, Math.min(paid, sale.deposit_amount + (deposit ? delta : 0)));
    sale.remaining_amount = sale.agreed_price - paid;
    sale.sale_status = sale.remaining_amount === 0 ? "tamamlandi" : "aktif";
    sale.updated_at = new Date().toISOString();
    updatePaymentTypes(store, sale);
    const updated = buildSnapshotFromStore(store).sales.find((s) => s.id === saleId);
    if (!updated) throw new Error("Satış kaydı bulunamadı.");
    const event: PanelActivity = {
      id: randomUUID(), created_at: sale.updated_at, actor, source_id: paymentId,
      payment_change: { before: original, after: amount === null ? null : { ...payment } },
      title: amount === null ? "Tahsilat silindi" : "Tahsilat düzeltildi",
      detail: [updated.customer.full_name, sale.sale_code, previous_amount.toLocaleString("tr-TR") + " ₺" +
        (amount === null || delta === 0 ? "" : " → " + amount.toLocaleString("tr-TR") + " ₺")].join(" · "),
    };
    if (paidAt && original.paid_at !== paidAt) {
      event.detail += " · " + formatDateTR(original.paid_at) + " → " + formatDateTR(paidAt);
    }
    if (amount !== null && originalMethod !== payment_method) {
      event.detail += " · " + PAYMENT_METHOD_LABELS[originalMethod] + " → " + PAYMENT_METHOD_LABELS[payment_method];
    }
    const activity = store.activity ?? [];
    if (!activity.some(row => row.source_id === paymentId)) {
      activity.push({ ...paymentEvent(updated, original), source_id: paymentId });
    }
    store.activity = [event, ...activity];
    await writeLocalStore(store);
    return updated;
  });
  localPaymentQueue = result.then(() => {}, () => {});
  return result;
}

export async function updateSettings(
  patch: Partial<Omit<MandiraSettings, "id">>
): Promise<MandiraSettings> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("mandira_settings")
        .update(patch)
        .eq("id", 1)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return normalizeSettings(data as Partial<MandiraSettings>);
    }
  }

  const store = await readLocalStore();
  store.settings = normalizeSettings({
    ...store.settings,
    ...patch,
    id: 1,
  });
  await writeLocalStore(store);
  return store.settings;
}

export async function appendWhatsAppLog(entry: {
  sender_phone: string;
  incoming_text: string;
  reply_text: string;
  matched_sale_code: string | null;
  source: "webhook" | "simulator";
}): Promise<WhatsAppLog> {
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("whatsapp_logs")
        .insert(entry)
        .select("*")
        .single();
      if (!error && data) return data as WhatsAppLog;
    }
  }

  const store = await readLocalStore();
  const created: WhatsAppLog = {
    id: `wa-${randomUUID().slice(0, 8)}`,
    ...entry,
    created_at: new Date().toISOString(),
  };
  store.whatsapp_logs.unshift(created);
  store.whatsapp_logs = store.whatsapp_logs.slice(0, 100);
  await writeLocalStore(store);
  return created;
}

export async function inquireCustomerStatus(
  rawQuery: string
): Promise<PublicInquiryResponse> {
  const snapshot = await getAdminSnapshot();
  const clean = (rawQuery ?? "").trim().toUpperCase();

  const settingsSummary = {
    business_name: snapshot.settings.business_name,
    business_phone: snapshot.settings.business_phone,
    business_address: snapshot.settings.business_address,
    logo_url: snapshot.settings.logo_url,
  };

  if (clean.length < 4) {
    return { query: clean, settings: settingsSummary, results: [] };
  }

  // Müşteri sorgulama yalnızca belge numarası (örn. KRB-2026-101) ile yapılır.
  const matched = snapshot.sales.filter((sale) => {
    if (sale.sale_status === "iptal") return false;
    return sale.sale_code.toUpperCase() === clean;
  });

  const results: PublicInquiryRecord[] = matched.map((sale) => ({
    sale_id: sale.id,
    sale_code: sale.sale_code,
    customer_name: sale.customer.full_name,
    masked_tc: maskTcNo(sale.customer.tc_no),
    share_count: sale.share_count,
    delivery_type: sale.delivery_type,
    agreed_price: sale.agreed_price,
    paid_amount: sale.paid_amount,
    remaining_amount: sale.remaining_amount,
    sale_status: sale.sale_status,
    sale_type: sale.sale_type,
    share_label: getSaleShareLabel(sale),
    animal_assigned: sale.animal !== null,
    ear_tag_no: sale.animal?.ear_tag_no ?? null,
    species: sale.animal?.species ?? null,
    breed: sale.animal?.breed ?? null,
    live_weight_kg: sale.animal?.live_weight_kg ?? null,
    photo_url: sale.animal?.photo_url ?? null,
    slaughter_day: sale.animal?.slaughter_day ?? null,
    slaughter_order_no: sale.animal?.slaughter_order_no ?? null,
    computed_slaughter_time: sale.computed_slaughter_time,
  }));

  return {
    query: clean,
    settings: settingsSummary,
    results,
  };
}

export async function getPublicOverview(): Promise<PublicOverviewResponse> {
  const snapshot = await getAdminSnapshot();

  const schedule = snapshot.animals
    .filter((animal) => animal.active_sales_count > 0 && animal.delivery_type !== "canli_teslim")
    .map((animal) => ({
      animal_id: animal.id,
      ear_tag_no: animal.ear_tag_no,
      species: animal.species,
      breed: animal.breed,
      delivery_type: animal.delivery_type,
      slaughter_day: animal.slaughter_day,
      slaughter_order_no: animal.slaughter_order_no,
      computed_slaughter_time: animal.computed_slaughter_time,
      slaughter_status: animal.slaughter_status,
    }))
    .sort((a, b) => {
      if (a.slaughter_day !== b.slaughter_day) {
        return a.slaughter_day - b.slaughter_day;
      }
      return (a.slaughter_order_no ?? 9999) - (b.slaughter_order_no ?? 9999);
    });

  return {
    settings: {
      business_name: snapshot.settings.business_name,
      business_phone: snapshot.settings.business_phone,
      business_address: snapshot.settings.business_address,
      logo_url: snapshot.settings.logo_url,
    },
    schedule,
  };
}
