-- =============================================================================
-- Hisse satışı desteği
-- - Hisse müşterisi satış anında hayvana atanmaz; hayvan ataması sonradan yapılır.
-- - Satışın türü (tam kurban / hisse) ve hisse bedeli satış kaydında tutulur.
-- - Hisseli hayvanların hangi hisse tipine (ör. 42.000 / 36.000) ait olduğu hayvanda tutulur.
-- - Hisse tipleri (fiyat + hedef et kilosu) ayarlarda tutulur.
-- Mevcut kayıtlar değişmez: eski satışların hepsi "tam" olarak işaretlenir.
-- =============================================================================

-- 1) Satış: hayvan ataması isteğe bağlı olur (hisse müşterisi için)
alter table public.sales
  alter column animal_id drop not null;

-- 2) Satış türü ve hisse bedeli
alter table public.sales
  add column if not exists sale_type text not null default 'tam'
    check (sale_type in ('tam', 'hisse'));

alter table public.sales
  add column if not exists share_unit_price numeric(12,2)
    check (share_unit_price is null or share_unit_price >= 0);

-- Tam kurban satışında hayvan zorunlu kalır
alter table public.sales
  drop constraint if exists sales_tam_requires_animal;
alter table public.sales
  add constraint sales_tam_requires_animal
    check (sale_type = 'hisse' or animal_id is not null);

-- 3) Hisseli hayvanın hisse tipi (ör. 42000 veya 36000)
alter table public.animals
  add column if not exists share_tier_price numeric(12,2)
    check (share_tier_price is null or share_tier_price >= 0);

-- 4) Hisse tipleri: fiyat ve hedeflenen et kilosu
alter table public.mandira_settings
  add column if not exists share_tiers jsonb not null
    default '[{"price": 42000, "target_meat_kg": 40}, {"price": 36000, "target_meat_kg": 35}]'::jsonb;
