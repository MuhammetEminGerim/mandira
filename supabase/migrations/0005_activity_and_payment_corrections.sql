create table if not exists public.panel_activity (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor text not null,
  title text not null,
  detail text not null,
  source_id text
);
alter table public.panel_activity enable row level security;
revoke all on public.panel_activity from public, anon, authenticated;
grant select, insert on public.panel_activity to service_role;

create or replace function public.correct_sale_payment(
  p_sale uuid, p_payment uuid, p_expected numeric, p_previous numeric,
  p_previous_method text, p_previous_note text, p_amount numeric, p_method text,
  p_note text, p_actor text
) returns void language plpgsql security invoker set search_path = ''
as $$
declare
  s public.sales%rowtype;
  p public.payments%rowtype;
  delta numeric;
  paid numeric;
  is_deposit boolean;
  latest uuid;
begin
  select * into s from public.sales where id = p_sale for update;
  if not found or s.sale_status = 'iptal' then raise exception 'Satış değiştirilemez.'; end if;
  select * into p from public.payments where id = p_payment and sale_id = p_sale for update;
  if not found or p.amount is distinct from p_previous or s.remaining_amount is distinct from p_expected
    or p.payment_method is distinct from p_previous_method or p.note is distinct from p_previous_note
    then raise exception 'Kayıt değişti. Listeyi yenileyin.'; end if;
  delta := coalesce(p_amount, 0) - p.amount;
  paid := s.paid_amount + delta;
  if paid < 0 or paid > s.agreed_price or p_amount <= 0 or p_amount <> trunc(p_amount)
    then raise exception 'Tahsilat tutarını kontrol edin.'; end if;
  is_deposit := p.payment_type = 'kapora' or p.note = 'Satış kaydı kapora ödemesi';
  if p_amount is null then
    delete from public.payments where id = p_payment;
  else
    update public.payments set amount = p_amount, payment_method = p_method, note = p_note,
      payment_type = case when is_deposit then 'kapora' else payment_type end where id = p_payment;
  end if;
  update public.sales set paid_amount = paid,
    deposit_amount = greatest(0, least(paid, s.deposit_amount + case when is_deposit then delta else 0 end)),
    sale_status = case when paid = s.agreed_price then 'tamamlandi' else 'aktif' end
    where id = p_sale;
  select id into latest from public.payments where sale_id = p_sale order by paid_at desc, id desc limit 1;
  update public.payments set payment_type = case
    when note = 'Satış kaydı kapora ödemesi' then 'kapora'
    when id = latest and paid = s.agreed_price then 'kalan_tahsilat' else 'ara_odeme' end
    where sale_id = p_sale and payment_type <> 'kapora';
  if not exists (select 1 from public.panel_activity where source_id = p_payment::text) then
    insert into public.panel_activity(actor, title, detail, source_id, created_at)
      select coalesce(p.received_by,''), 'Ödeme alındı · ' || replace(to_char(p.amount,'FM999,999,999,999,990'),',','.') || ' ₺',
        concat_ws(' · ', c.full_name, s.sale_code, case p.payment_method when 'nakit' then 'Nakit'
          when 'iban_havale' then 'Havale' else 'Kredi kartı' end), p_payment::text, p.paid_at
        from public.customers c where c.id = s.customer_id;
  end if;
  insert into public.panel_activity(actor, title, detail, source_id)
    select p_actor, case when p_amount is null then 'Tahsilat silindi' else 'Tahsilat düzeltildi' end,
      concat_ws(' · ', c.full_name, s.sale_code, replace(to_char(p.amount,'FM999,999,999,999,990'),',','.') || ' ₺' ||
        case when p_amount is null then '' else ' → ' || replace(to_char(p_amount,'FM999,999,999,999,990'),',','.') || ' ₺' end),
      p_payment::text from public.customers c where c.id = s.customer_id;
end;
$$;
revoke execute on function public.correct_sale_payment(uuid,uuid,numeric,numeric,text,text,numeric,text,text,text)
  from public, anon, authenticated;
grant execute on function public.correct_sale_payment(uuid,uuid,numeric,numeric,text,text,numeric,text,text,text)
  to service_role;
