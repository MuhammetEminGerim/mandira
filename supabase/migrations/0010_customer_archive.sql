alter table public.customers add column if not exists archived_at timestamptz;

create or replace function public.archive_customer(p_customer uuid)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.customers where id = p_customer and archived_at is null for update;
  if not found then raise exception 'Müşteri bulunamadı.'; end if;
  if exists(select 1 from public.sales where customer_id = p_customer and sale_status <> 'iptal') then
    raise exception 'Aktif satışı olan müşteri silinemez.';
  end if;
  update public.customers set archived_at = now() where id = p_customer;
end;
$$;

revoke execute on function public.archive_customer(uuid) from public, anon, authenticated;
grant execute on function public.archive_customer(uuid) to service_role;

-- Eşzamanlı satış ve müşteri silme işlemlerini aynı müşteri üzerinde sırala.
create or replace function private.require_current_customer()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.sale_status <> 'iptal' then
    perform 1 from public.customers where id = new.customer_id and archived_at is null for share;
    if not found then raise exception 'Aktif müşteri bulunamadı.'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists sales_require_current_customer on public.sales;
create trigger sales_require_current_customer
before insert or update of customer_id, sale_status on public.sales
for each row execute function private.require_current_customer();
