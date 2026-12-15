-- =============================================================================
-- Mandıra & Kurban Yönetim Sistemi — Supabase PostgreSQL Kurulum Şeması
-- =============================================================================

create extension if not exists pgcrypto;
create schema if not exists private;

-- 1) Yetkili Aile / Personel Profilleri
create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.staff_profiles enable row level security;

create or replace function private.is_active_staff()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_profiles
    where id = (select auth.uid())
      and is_active = true
  );
$$;

revoke execute on function private.is_active_staff() from public, anon, authenticated, service_role;
grant execute on function private.is_active_staff() to authenticated, service_role;

create policy staff_profiles_select_self_or_staff
  on public.staff_profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_active_staff()));

create policy staff_profiles_update_self
  on public.staff_profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- 2) Kurbanlık Hayvan Kayıtları
create table if not exists public.animals (
  id uuid primary key default gen_random_uuid(),
  ear_tag_no text not null unique,
  species text not null check (species in ('buyukbas', 'kucukbas')),
  breed text not null default '',
  gender text not null default 'erkek' check (gender in ('erkek', 'disi')),
  age_months integer check (age_months is null or age_months > 0),
  live_weight_kg numeric(8,2) check (live_weight_kg is null or live_weight_kg > 0),
  estimated_meat_kg numeric(8,2) check (estimated_meat_kg is null or estimated_meat_kg > 0),
  sale_mode text not null default 'hisseli' check (sale_mode in ('tekil', 'hisseli')),
  delivery_type text not null default 'kesim_ve_sokum'
    check (delivery_type in ('kesim_ve_sokum', 'sadece_kesim', 'canli_teslim')),
  total_shares integer not null default 7 check (total_shares between 1 and 7),
  total_price numeric(12,2) not null check (total_price >= 0),
  share_price numeric(12,2) not null check (share_price >= 0),
  photo_url text,
  pen_no text,
  slaughter_day integer not null default 1 check (slaughter_day between 1 and 4),
  slaughter_order_no integer check (slaughter_order_no is null or slaughter_order_no > 0),
  estimated_slaughter_time text,
  slaughter_status text not null default 'bekliyor'
    check (slaughter_status in ('bekliyor', 'kesimde', 'parcalaniyor', 'hazir', 'teslim_edildi')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint animals_tekil_share_check check (
    (sale_mode = 'tekil' and total_shares = 1) or
    (sale_mode = 'hisseli' and total_shares between 2 and 7 and delivery_type = 'kesim_ve_sokum')
  )
);

create index if not exists animals_slaughter_queue_idx
  on public.animals (slaughter_day, slaughter_order_no);

alter table public.animals enable row level security;

create policy animals_staff_select on public.animals
  for select to authenticated
  using ((select private.is_active_staff()));

create policy animals_staff_insert on public.animals
  for insert to authenticated
  with check ((select private.is_active_staff()));

create policy animals_staff_update on public.animals
  for update to authenticated
  using ((select private.is_active_staff()))
  with check ((select private.is_active_staff()));

-- 3) Müşteri Kayıtları
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  tc_no text check (tc_no is null or tc_no ~ '^[0-9]{11}$'),
  address text,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists customers_phone_idx on public.customers (phone);
create index if not exists customers_tc_no_idx on public.customers (tc_no) where tc_no is not null;

alter table public.customers enable row level security;

create policy customers_staff_select on public.customers
  for select to authenticated
  using ((select private.is_active_staff()));

create policy customers_staff_insert on public.customers
  for insert to authenticated
  with check ((select private.is_active_staff()));

create policy customers_staff_update on public.customers
  for update to authenticated
  using ((select private.is_active_staff()))
  with check ((select private.is_active_staff()));

-- 4) Satış ve Kurban-Müşteri Atama Kayıtları (Vekâlet kurban günü alındığı için satış kaydında tutulmaz)
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  sale_code text not null unique,
  animal_id uuid not null references public.animals(id) on delete restrict,
  customer_id uuid not null references public.customers(id) on delete restrict,
  share_count integer not null default 1 check (share_count between 1 and 7),
  delivery_type text not null default 'kesim_ve_sokum'
    check (delivery_type in ('kesim_ve_sokum', 'sadece_kesim', 'canli_teslim')),
  agreed_price numeric(12,2) not null check (agreed_price >= 0),
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  remaining_amount numeric(12,2) generated always as (greatest(agreed_price - paid_amount, 0)) stored,
  sale_status text not null default 'aktif' check (sale_status in ('aktif', 'tamamlandi', 'iptal')),
  customer_signature text,
  seller_signature text,
  created_by_name text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sales_animal_id_idx on public.sales (animal_id);
create index if not exists sales_customer_id_idx on public.sales (customer_id);
create index if not exists sales_sale_code_idx on public.sales (sale_code);
create index if not exists sales_status_idx on public.sales (sale_status);

alter table public.sales enable row level security;

create policy sales_staff_select on public.sales
  for select to authenticated
  using ((select private.is_active_staff()));

create policy sales_staff_insert on public.sales
  for insert to authenticated
  with check ((select private.is_active_staff()));

create policy sales_staff_update on public.sales
  for update to authenticated
  using ((select private.is_active_staff()))
  with check ((select private.is_active_staff()));

-- 5) Kapora & Ara Ödeme Hareketleri
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'nakit' check (payment_method in ('nakit', 'iban_havale', 'kredi_karti')),
  payment_type text not null default 'kapora' check (payment_type in ('kapora', 'ara_odeme', 'kalan_tahsilat')),
  received_by text,
  note text,
  paid_at timestamptz not null default now()
);

create index if not exists payments_sale_id_idx on public.payments (sale_id);

alter table public.payments enable row level security;

create policy payments_staff_select on public.payments
  for select to authenticated
  using ((select private.is_active_staff()));

create policy payments_staff_insert on public.payments
  for insert to authenticated
  with check ((select private.is_active_staff()));

-- 6) İşletme, Çiftlik Logosu ve Kesim Süresi Algoritması Ayarları (Tek Satır)
create table if not exists public.mandira_settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null default 'Bereket Besi & Kurbanlık Çiftliği',
  business_phone text not null default '0532 000 00 00',
  business_address text not null default 'Merkez Besi Çiftliği, 1. Organize Yolu',
  logo_url text,
  current_slaughter_day integer not null default 1 check (current_slaughter_day between 1 and 4),
  current_slaughter_order_no integer not null default 1 check (current_slaughter_order_no > 0),
  slaughter_start_time text not null default '06:30',
  initial_batch_end_time text not null default '07:00',
  initial_batch_count integer not null default 10 check (initial_batch_count >= 1),
  batch_size integer not null default 7 check (batch_size >= 1),
  batch_duration_min integer not null default 20 check (batch_duration_min >= 5),
  iban_info text not null default '',
  receipt_footer_note text not null default 'Bu belge kurban satış, hisse ve kesim sırası teyidi için dijital olarak düzenlenmiştir. Tahmini kesim saati kesim sırasına göre hesaplanmıştır; vekâlet işlemi kurban günü çiftliğimizde alınacaktır.'
);

insert into public.mandira_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.mandira_settings enable row level security;

create policy mandira_settings_public_read on public.mandira_settings
  for select to anon, authenticated
  using (true);

create policy mandira_settings_staff_update on public.mandira_settings
  for update to authenticated
  using ((select private.is_active_staff()))
  with check ((select private.is_active_staff()));

-- 7) WhatsApp Bot Gelen/Giden Mesaj Kayıtları
create table if not exists public.whatsapp_logs (
  id uuid primary key default gen_random_uuid(),
  sender_phone text not null,
  incoming_text text not null,
  reply_text text not null,
  matched_sale_code text,
  source text not null default 'webhook' check (source in ('webhook', 'simulator')),
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_logs_created_at_idx on public.whatsapp_logs (created_at desc);

alter table public.whatsapp_logs enable row level security;

create policy whatsapp_logs_staff_select on public.whatsapp_logs
  for select to authenticated
  using ((select private.is_active_staff()));

create policy whatsapp_logs_staff_insert on public.whatsapp_logs
  for insert to authenticated
  with check ((select private.is_active_staff()));

-- 8) Otomatik updated_at tetikleyicisi
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists animals_touch_updated_at on public.animals;
create trigger animals_touch_updated_at
  before update on public.animals
  for each row execute function private.touch_updated_at();

drop trigger if exists sales_touch_updated_at on public.sales;
create trigger sales_touch_updated_at
  before update on public.sales
  for each row execute function private.touch_updated_at();

-- 9) Kontrollü Müşteri Kayıt ve Kesim Sırası Sorgulama Fonksiyonu
create or replace function public.inquire_kurban_status(p_query text)
returns table (
  sale_id uuid,
  sale_code text,
  customer_name text,
  masked_tc text,
  share_count integer,
  delivery_type text,
  agreed_price numeric,
  paid_amount numeric,
  remaining_amount numeric,
  sale_status text,
  ear_tag_no text,
  species text,
  breed text,
  live_weight_kg numeric,
  sale_mode text,
  total_shares integer,
  photo_url text,
  slaughter_day integer,
  slaughter_order_no integer,
  estimated_slaughter_time text,
  business_name text,
  business_phone text,
  logo_url text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clean text := trim(coalesce(p_query, ''));
  v_digits text := regexp_replace(v_clean, '[^0-9]', '', 'g');
  v_phone10 text;
begin
  if length(v_clean) < 5 then
    return;
  end if;

  if length(v_digits) = 12 and left(v_digits, 2) = '90' then
    v_phone10 := right(v_digits, 10);
  elsif length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_phone10 := right(v_digits, 10);
  elsif length(v_digits) = 10 then
    v_phone10 := v_digits;
  else
    v_phone10 := '';
  end if;

  return query
  select
    s.id,
    s.sale_code,
    c.full_name,
    case
      when c.tc_no is not null and length(c.tc_no) = 11 then '*******' || right(c.tc_no, 4)
      else null
    end,
    s.share_count,
    s.delivery_type,
    s.agreed_price,
    s.paid_amount,
    s.remaining_amount,
    s.sale_status,
    a.ear_tag_no,
    a.species,
    a.breed,
    a.live_weight_kg,
    a.sale_mode,
    a.total_shares,
    a.photo_url,
    a.slaughter_day,
    a.slaughter_order_no,
    a.estimated_slaughter_time,
    st.business_name,
    st.business_phone,
    st.logo_url
  from public.sales s
  join public.customers c on c.id = s.customer_id
  join public.animals a on a.id = s.animal_id
  cross join public.mandira_settings st
  where s.sale_status <> 'iptal'
    and (
      upper(s.sale_code) = upper(v_clean)
      or (length(v_digits) = 11 and c.tc_no = v_digits)
      or (
        length(v_phone10) = 10
        and right(regexp_replace(c.phone, '[^0-9]', '', 'g'), 10) = v_phone10
      )
    )
  order by s.created_at desc;
end;
$$;

grant execute on function public.inquire_kurban_status(text) to anon, authenticated, service_role;

-- 9b) Data API / Role İzinleri (Yeni Supabase projelerinde 42501 permission denied önlemi)
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

grant select, insert, update on public.animals, public.customers, public.sales, public.payments, public.whatsapp_logs to authenticated;
grant select, update on public.staff_profiles, public.mandira_settings to authenticated;
grant select on public.mandira_settings to anon;

-- 10) Kurban Fotoğrafları ve Çiftlik Logosu için Storage Bucket ve Politikaları
insert into storage.buckets (id, name, public)
values ('animal-photos', 'animal-photos', true)
on conflict (id) do nothing;

create policy animal_photos_public_select
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'animal-photos');

create policy animal_photos_staff_insert
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'animal-photos' and (select private.is_active_staff()));

create policy animal_photos_staff_update
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'animal-photos' and (select private.is_active_staff()))
  with check (bucket_id = 'animal-photos' and (select private.is_active_staff()));
