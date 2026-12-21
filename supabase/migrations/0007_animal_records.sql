alter table public.animals
  add column if not exists extra_photos jsonb not null default '[]'::jsonb,
  add column if not exists weighings jsonb not null default '[]'::jsonb;
