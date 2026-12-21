export type AnimalSpecies = "buyukbas" | "kucukbas";
export type AnimalGender = "erkek" | "disi";
export type SaleMode = "tekil" | "hisseli";
/** Satış türü: tam kurban (hayvan seçilir) veya hisse (hayvan sonradan atanır) */
export type SaleType = "tam" | "hisse";

export interface ShareTier {
  price: number;
  target_meat_kg: number | null;
}
export type DeliveryType = "kesim_ve_sokum" | "sadece_kesim" | "canli_teslim";
export type SlaughterStatus =
  | "bekliyor"
  | "kesimde"
  | "parcalaniyor"
  | "hazir"
  | "teslim_edildi";

export type SaleStatus = "aktif" | "tamamlandi" | "iptal";
export type PaymentMethod = "nakit" | "iban_havale" | "kredi_karti";
export type PaymentType = "kapora" | "ara_odeme" | "kalan_tahsilat";

export interface Weighing {
  date: string | null;
  kg: number;
}

export interface Animal {
  extra_photos?: string[];
  weighings?: Weighing[];
  id: string;
  ear_tag_no: string;
  species: AnimalSpecies;
  breed: string;
  gender: AnimalGender;
  age_months: number | null;
  live_weight_kg: number | null;
  estimated_meat_kg: number | null;
  sale_mode: SaleMode;
  delivery_type: DeliveryType;
  total_shares: number;
  total_price: number;
  share_price: number;
  /** Hisseli hayvanın hisse tipi (ör. 42000). Tam satış hayvanında null. */
  share_tier_price: number | null;
  photo_url: string | null;
  pen_no: string | null;
  slaughter_day: number;
  slaughter_order_no: number | null;
  estimated_slaughter_time: string | null;
  slaughter_status: SlaughterStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnimalWithOccupancy extends Animal {
  sold_shares: number;
  available_shares: number;
  active_sales_count: number;
  computed_slaughter_time: string;
}

export interface Customer {
  archived_at?: string | null;
  id: string;
  full_name: string;
  phone: string;
  tc_no: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
}

export interface Payment {
  recorded_at?: string | null;
  id: string;
  sale_id: string;
  amount: number;
  payment_method: PaymentMethod;
  payment_type: PaymentType;
  received_by: string | null;
  note: string | null;
  paid_at: string;
}

export interface Sale {
  archived_animal?: Animal | null;
  id: string;
  sale_code: string;
  sale_type: SaleType;
  /** Hisse satışında hayvan ataması yapılana kadar null */
  animal_id: string | null;
  customer_id: string;
  share_count: number;
  /** Hisse satışında tek hisse bedeli (ör. 42000) */
  share_unit_price: number | null;
  delivery_type: DeliveryType;
  agreed_price: number;
  deposit_amount: number;
  paid_amount: number;
  remaining_amount: number;
  sale_status: SaleStatus;
  customer_signature: string | null;
  seller_signature: string | null;
  created_by_name: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaleWithDetails extends Sale {
  animal: Animal | null;
  customer: Customer;
  payments: Payment[];
  computed_slaughter_time: string;
}

export interface SlaughterAlgorithmConfig {
  slaughter_start_time: string;
  initial_batch_end_time: string;
  initial_batch_count: number;
  batch_size: number;
  batch_duration_min: number;
}

export interface MandiraSettings extends SlaughterAlgorithmConfig {
  id: number;
  business_name: string;
  business_phone: string;
  business_address: string;
  logo_url: string | null;
  current_slaughter_day: number;
  current_slaughter_order_no: number;
  iban_info: string;
  receipt_footer_note: string;
  share_tiers: ShareTier[];
}

export interface WhatsAppLog {
  id: string;
  sender_phone: string;
  incoming_text: string;
  reply_text: string;
  matched_sale_code: string | null;
  source: "webhook" | "simulator";
  created_at: string;
}

export interface MandiraStore {
  activity?: PanelActivity[];
  animals: Animal[];
  customers: Customer[];
  sales: Sale[];
  payments: Payment[];
  settings: MandiraSettings;
  whatsapp_logs: WhatsAppLog[];
}

export type PanelUserRole = "admin" | "staff";

export interface PanelActor {
  id: string;
  display_name: string;
}

export interface PanelSessionUser extends PanelActor {
  role: PanelUserRole;
}

export interface DashboardSummary {
  total_animals: number;
  sold_animals_count: number;
  buyukbas_count: number;
  kucukbas_count: number;
  total_shares_capacity: number;
  sold_shares_total: number;
  available_shares_total: number;
  active_sales_count: number;
  total_agreed_revenue: number;
  total_collected_amount: number;
  total_remaining_amount: number;
  scheduled_slaughter_count: number;
  live_delivery_count: number;
}

export type ArchivedSale = Pick<Sale, "id" | "customer_id" | "sale_code" | "sale_type" |
  "share_count" | "agreed_price" | "created_at" | "created_by_name"> & { payments: Payment[] };

export interface PanelActivity {
  payment_change?: { before: Payment; after: Payment | null } | null;
  removed_sale?: ArchivedSale | null;
  id: string;
  created_at: string;
  actor: string;
  title: string;
  detail: string;
  source_id?: string | null;
}

export interface AdminSnapshot {
  archived_customers?: Customer[];
  activity?: PanelActivity[];
  animals: AnimalWithOccupancy[];
  customers: Customer[];
  sales: SaleWithDetails[];
  settings: MandiraSettings;
  whatsapp_logs: WhatsAppLog[];
  summary: DashboardSummary;
  meta: {
    supabase_connected: boolean;
    whatsapp_api_connected: boolean;
    storage_mode: "supabase" | "local_json";
  };
}

export interface PublicInquiryRecord {
  sale_id: string;
  sale_code: string;
  customer_name: string;
  masked_tc: string | null;
  share_count: number;
  delivery_type: DeliveryType;
  agreed_price: number;
  paid_amount: number;
  remaining_amount: number;
  sale_status: SaleStatus;
  sale_type: SaleType;
  /** Örn. "Tam Kurban" veya "2 Hisse (42.000 ₺)" */
  share_label: string;
  /** Hisse satışında hayvan ataması yapılmadıysa false; aşağıdaki hayvan alanları null olur */
  animal_assigned: boolean;
  ear_tag_no: string | null;
  species: AnimalSpecies | null;
  breed: string | null;
  live_weight_kg: number | null;
  photo_url: string | null;
  slaughter_day: number | null;
  slaughter_order_no: number | null;
  computed_slaughter_time: string;
}

export interface PublicInquiryResponse {
  query: string;
  settings: {
    business_name: string;
    business_phone: string;
    business_address: string;
    logo_url: string | null;
  };
  results: PublicInquiryRecord[];
}

export interface PublicSlaughterScheduleItem {
  animal_id: string;
  ear_tag_no: string;
  species: AnimalSpecies;
  breed: string;
  delivery_type: DeliveryType;
  slaughter_day: number;
  slaughter_order_no: number | null;
  computed_slaughter_time: string;
  slaughter_status: SlaughterStatus;
}

export interface PublicOverviewResponse {
  settings: {
    business_name: string;
    business_phone: string;
    business_address: string;
    logo_url: string | null;
  };
  schedule: PublicSlaughterScheduleItem[];
}
