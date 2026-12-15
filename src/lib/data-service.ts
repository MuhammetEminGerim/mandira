import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { extractDigits, maskTcNo } from "@/lib/format";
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
  PaymentType,
  PublicInquiryRecord,
  PublicInquiryResponse,
  PublicOverviewResponse,
  Sale,
  SaleMode,
  SaleStatus,
  SaleWithDetails,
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

function normalizeSettings(raw: Partial<MandiraSettings> | null | undefined): MandiraSettings {
  const defaults = createInitialSeedStore().settings;
  return {
    ...defaults,
    ...(raw ?? {}),
    id: 1,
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
    const animal = animalMap.get(s.animal_id);
    const saleMode: SaleMode = animal?.sale_mode ?? "hisseli";
    const deliveryType = normalizeDeliveryType(
      s.delivery_type ?? animal?.delivery_type,
      saleMode
    );
    return {
      id: s.id,
      sale_code: s.sale_code,
      animal_id: s.animal_id,
      customer_id: s.customer_id,
      share_count: Number(s.share_count),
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
  } catch {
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
    if (sale.sale_status === "iptal") continue;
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

  const animalMap = new Map<string, Animal>(store.animals.map((a) => [a.id, a]));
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
      const animal = animalMap.get(sale.animal_id);
      const customer = customerMap.get(sale.customer_id);
      if (!animal || !customer) return null;
      const salePayments = (paymentsBySale.get(sale.id) ?? []).sort(
        (a, b) =>
          new Date(b.paid_at).getTime() - new Date(a.paid_at).getTime()
      );
      const agreed = Number(sale.agreed_price);
      const paid = Number(sale.paid_amount);
      const effectiveDelivery = normalizeDeliveryType(
        sale.delivery_type,
        animal.sale_mode
      );
      const computedSlaughterTime = calculateEstimatedSlaughterTime({
        orderNo: animal.slaughter_order_no,
        deliveryType: effectiveDelivery,
        settings: store.settings,
        customOverride: animal.estimated_slaughter_time,
      });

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
  const soldAnimalIds = new Set(activeSales.map((s) => s.animal_id));

  const summary: DashboardSummary = {
    total_animals: animals.length,
    sold_animals_count: soldAnimalIds.size,
    buyukbas_count: animals.filter((a) => a.species === "buyukbas").length,
    kucukbas_count: animals.filter((a) => a.species === "kucukbas").length,
    total_shares_capacity: animals.reduce((acc, a) => acc + a.total_shares, 0),
    sold_shares_total: animals.reduce((acc, a) => acc + a.sold_shares, 0),
    available_shares_total: animals.reduce(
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
      (a) => a.delivery_type !== "canli_teslim"
    ).length,
    live_delivery_count: animals.filter(
      (a) => a.delivery_type === "canli_teslim"
    ).length,
  };

  const supabaseConnected = isSupabaseConfigured();
  const whatsappApiConnected = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );

  return {
    animals,
    customers: [...store.customers].sort(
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

export interface CreateAnimalInput {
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
  photo_url?: string | null;
  pen_no?: string | null;
  slaughter_day?: number;
  slaughter_order_no?: number | null;
  estimated_slaughter_time?: string | null;
  notes?: string | null;
}

export async function createAnimal(input: CreateAnimalInput): Promise<Animal> {
  const earTag = input.ear_tag_no.trim().toUpperCase();
  if (!earTag) {
    throw new Error("Küpe numarası zorunludur.");
  }

  const saleMode: SaleMode = input.sale_mode === "tekil" ? "tekil" : "hisseli";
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
          photo_url: input.photo_url || null,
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

export interface UpdateAnimalInput {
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
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data: existing } = await supabase
        .from("animals")
        .select("*")
        .eq("id", id)
        .single();
      if (!existing) throw new Error("Kurbanlık kaydı bulunamadı.");

      const nextSaleMode: SaleMode =
        (patch.sale_mode ?? existing.sale_mode) === "tekil" ? "tekil" : "hisseli";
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

      const { data, error } = await supabase
        .from("animals")
        .update({
          ...patch,
          sale_mode: nextSaleMode,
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
  const soldShares = store.sales
    .filter((s) => s.animal_id === id && s.sale_status !== "iptal")
    .reduce((acc, s) => acc + s.share_count, 0);

  const nextSaleMode: SaleMode = patch.sale_mode ?? current.sale_mode;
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

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const updateBody: Record<string, unknown> = {};
      if (patch.full_name !== undefined)
        updateBody.full_name = patch.full_name.trim();
      if (patch.phone !== undefined) updateBody.phone = extractDigits(patch.phone);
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
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as Customer;
    }
  }

  const store = await readLocalStore();
  const idx = store.customers.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error("Müşteri bulunamadı.");

  const current = store.customers[idx];
  const updated: Customer = {
    ...current,
    full_name:
      patch.full_name !== undefined ? patch.full_name.trim() : current.full_name,
    phone:
      patch.phone !== undefined ? extractDigits(patch.phone) : current.phone,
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

export interface CreateSaleInput {
  animal_id: string;
  customer_id?: string;
  new_customer?: CreateCustomerInput;
  share_count: number;
  delivery_type?: DeliveryType;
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
  if (!customerId && input.new_customer) {
    const createdCustomer = await createCustomer(input.new_customer);
    customerId = createdCustomer.id;
  }
  if (!customerId) {
    throw new Error("Lütfen bir müşteri seçin veya yeni müşteri bilgisi girin.");
  }

  const snapshot = await getAdminSnapshot();
  const animal = snapshot.animals.find((a) => a.id === input.animal_id);
  if (!animal) {
    throw new Error("Seçilen kurbanlık bulunamadı.");
  }
  if (shareCount > animal.available_shares) {
    throw new Error(
      `Bu kurbanda yalnızca ${animal.available_shares} boş hisse kaldı.`
    );
  }

  // Hisseli kurbanlarda otomatik Kesim ve Söküm Dahil; tekilde seçime göre (varsayılan kesim_ve_sokum)
  const effectiveDeliveryType = normalizeDeliveryType(
    input.delivery_type ?? animal.delivery_type,
    animal.sale_mode
  );

  const saleCode = generateSaleCode(snapshot.sales.map((s) => s.sale_code));
  const remainingAmount = Math.max(0, agreedPrice - depositAmount);
  const saleStatus: SaleStatus = remainingAmount === 0 ? "tamamlandi" : "aktif";

  // Tekil hayvanda teslim şekli değiştiyse hayvan kaydını ve kesim sırasını güncelle
  if (animal.sale_mode === "tekil") {
    await updateAnimal(animal.id, {
      delivery_type: effectiveDeliveryType,
      slaughter_order_no:
        effectiveDeliveryType === "canli_teslim"
          ? null
          : animal.slaughter_order_no,
    });
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data: createdSale, error } = await supabase
        .from("sales")
        .insert({
          sale_code: saleCode,
          animal_id: animal.id,
          customer_id: customerId,
          share_count: shareCount,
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
    animal_id: animal.id,
    customer_id: customerId,
    share_count: shareCount,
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
      paid_at: now,
    });
  }

  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const found = refreshed.sales.find((s) => s.id === newSaleId);
  if (!found) throw new Error("Satış kaydı okunamadı.");
  return found;
}

export interface UpdateSaleInput {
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
  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { error } = await supabase.from("sales").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      const refreshed = await getSaleById(id);
      if (!refreshed.sale) throw new Error("Satış bulunamadı.");
      return refreshed.sale;
    }
  }

  const store = await readLocalStore();
  const idx = store.sales.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error("Satış kaydı bulunamadı.");

  const current = store.sales[idx];
  const animal = store.animals.find((a) => a.id === current.animal_id);
  const nextDeliveryType =
    patch.delivery_type !== undefined
      ? normalizeDeliveryType(patch.delivery_type, animal?.sale_mode ?? "hisseli")
      : current.delivery_type;

  store.sales[idx] = {
    ...current,
    delivery_type: nextDeliveryType,
    sale_status: patch.sale_status ?? current.sale_status,
    customer_signature:
      patch.customer_signature !== undefined
        ? patch.customer_signature
        : current.customer_signature,
    seller_signature:
      patch.seller_signature !== undefined
        ? patch.seller_signature
        : current.seller_signature,
    notes: patch.notes !== undefined ? patch.notes : current.notes,
    updated_at: new Date().toISOString(),
  };

  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const found = refreshed.sales.find((s) => s.id === id);
  if (!found) throw new Error("Satış kaydı bulunamadı.");
  return found;
}

export interface AddPaymentInput {
  amount: number;
  payment_method: PaymentMethod;
  payment_type?: PaymentType;
  received_by?: string | null;
  note?: string | null;
}

export async function addPayment(
  saleId: string,
  input: AddPaymentInput
): Promise<SaleWithDetails> {
  const amount = Math.max(0, Number(input.amount) || 0);
  if (amount <= 0) {
    throw new Error("Tahsilat tutarı 0'dan büyük olmalıdır.");
  }

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { data: saleRow, error: fetchErr } = await supabase
        .from("sales")
        .select("*")
        .eq("id", saleId)
        .single();
      if (fetchErr || !saleRow) throw new Error("Satış kaydı bulunamadı.");

      const nextPaid = Number(saleRow.paid_amount) + amount;
      const nextRemaining = Math.max(0, Number(saleRow.agreed_price) - nextPaid);
      const nextStatus: SaleStatus =
        saleRow.sale_status === "iptal"
          ? "iptal"
          : nextRemaining === 0
            ? "tamamlandi"
            : "aktif";

      const { error: payErr } = await supabase.from("payments").insert({
        sale_id: saleId,
        amount,
        payment_method: input.payment_method,
        payment_type:
          input.payment_type ??
          (nextRemaining === 0 ? "kalan_tahsilat" : "ara_odeme"),
        received_by: input.received_by?.trim() || "Yetkili",
        note: input.note?.trim() || null,
      });
      if (payErr) throw new Error(payErr.message);

      const { error: updErr } = await supabase
        .from("sales")
        .update({
          paid_amount: nextPaid,
          sale_status: nextStatus,
        })
        .eq("id", saleId);
      if (updErr) throw new Error(updErr.message);

      const refreshed = await getSaleById(saleId);
      if (!refreshed.sale) throw new Error("Satış güncellenemedi.");
      return refreshed.sale;
    }
  }

  const store = await readLocalStore();
  const idx = store.sales.findIndex((s) => s.id === saleId);
  if (idx === -1) throw new Error("Satış kaydı bulunamadı.");

  const sale = store.sales[idx];
  const nextPaid = Number(sale.paid_amount) + amount;
  const nextRemaining = Math.max(0, Number(sale.agreed_price) - nextPaid);
  const now = new Date().toISOString();

  store.payments.push({
    id: `pay-${randomUUID().slice(0, 8)}`,
    sale_id: saleId,
    amount,
    payment_method: input.payment_method,
    payment_type:
      input.payment_type ??
      (nextRemaining === 0 ? "kalan_tahsilat" : "ara_odeme"),
    received_by: input.received_by?.trim() || "Yetkili",
    note: input.note?.trim() || null,
    paid_at: now,
  });

  store.sales[idx] = {
    ...sale,
    paid_amount: nextPaid,
    remaining_amount: nextRemaining,
    sale_status:
      sale.sale_status === "iptal"
        ? "iptal"
        : nextRemaining === 0
          ? "tamamlandi"
          : "aktif",
    updated_at: now,
  };

  await writeLocalStore(store);
  const refreshed = buildSnapshotFromStore(store);
  const found = refreshed.sales.find((s) => s.id === saleId);
  if (!found) throw new Error("Satış kaydı okunamadı.");
  return found;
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
    ear_tag_no: sale.animal.ear_tag_no,
    species: sale.animal.species,
    breed: sale.animal.breed,
    live_weight_kg: sale.animal.live_weight_kg,
    estimated_meat_kg: sale.animal.estimated_meat_kg,
    sale_mode: sale.animal.sale_mode,
    total_shares: sale.animal.total_shares,
    photo_url: sale.animal.photo_url,
    slaughter_day: sale.animal.slaughter_day,
    slaughter_order_no: sale.animal.slaughter_order_no,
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
    .filter((animal) => animal.delivery_type !== "canli_teslim")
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
