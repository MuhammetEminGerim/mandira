alter table public.sales add column if not exists archived_animal jsonb;
alter table public.sales drop constraint if exists sales_tam_requires_animal;
alter table public.sales add constraint sales_tam_requires_animal
  check (sale_type = 'hisse' or animal_id is not null or
    (sale_status = 'iptal' and archived_animal is not null));

create or replace function public.delete_unsold_animal(p_animal uuid)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  animal public.animals%rowtype;
begin
  select * into animal from public.animals where id = p_animal for update;
  if not found then raise exception 'Hayvan kaydı bulunamadı.'; end if;
  perform 1 from public.sales where animal_id = p_animal for update;
  if exists(select 1 from public.sales where animal_id = p_animal and sale_status <> 'iptal') then
    raise exception 'Aktif satış varken hayvan silinemez.';
  end if;
  update public.sales set archived_animal = to_jsonb(animal) - 'extra_photos' - 'weighings', animal_id = null
    where animal_id = p_animal and sale_status = 'iptal';
  delete from public.animals where id = p_animal;
end;
$$;
revoke execute on function public.delete_unsold_animal(uuid) from public, anon, authenticated;
grant execute on function public.delete_unsold_animal(uuid) to service_role;
