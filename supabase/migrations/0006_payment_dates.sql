-- Önceki sürümlerdeki fonksiyonların imzaları değişiyor.
drop function if exists public.record_sale_payment(uuid,numeric,numeric,text,text,text);
drop function if exists public.correct_sale_payment(uuid,uuid,numeric,numeric,text,text,numeric,text,text,text);

-- Tahsilat geçmişi ve satış bakiyesi aynı işlemde kaydedilir.
create or replace function public.record_sale_payment(
  p_sale_id uuid,
  p_amount numeric,
  p_expected_remaining numeric,
  p_method text,
  p_received_by text,
  p_note text, p_paid_at timestamptz
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_sale public.sales%rowtype;
  settled boolean;
  payment_id uuid;
  latest uuid;
begin
  select * into current_sale from public.sales where id = p_sale_id for update;
  if not found then raise exception 'Satış kaydı bulunamadı.'; end if;
  if current_sale.sale_status = 'iptal' then
    raise exception 'İptal edilen satışa ödeme girilemez.';
  end if;
  if current_sale.remaining_amount <= 0 then
    raise exception 'Bu satışın borcu kapandı.';
  end if;
  if p_expected_remaining is distinct from current_sale.remaining_amount then
    raise exception 'Bakiye değişti. Listeyi yenileyip tahsilat geçmişini kontrol edin.';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> trunc(p_amount)
     or p_amount > current_sale.remaining_amount then
    raise exception 'Tutar pozitif, tam TL olmalı ve kalan borcu aşmamalıdır.';
  end if;
  if p_paid_at is null or (p_paid_at at time zone 'Europe/Istanbul')::date > (now() at time zone 'Europe/Istanbul')::date
    then raise exception 'Tahsilat tarihini kontrol edin.'; end if;
  settled := p_amount = current_sale.remaining_amount;
  insert into public.payments (sale_id, amount, payment_method, payment_type, received_by, note, paid_at)
  values (p_sale_id, p_amount, p_method,
    case when settled then 'kalan_tahsilat' else 'ara_odeme' end,
    p_received_by, p_note, p_paid_at) returning id into payment_id;
  update public.sales
  set paid_amount = paid_amount + p_amount,
      sale_status = case when settled then 'tamamlandi' else 'aktif' end
  where id = p_sale_id;
  select id into latest from public.payments where sale_id = p_sale_id order by paid_at desc, id desc limit 1;
  update public.payments set payment_type = case
    when note = 'Satış kaydı kapora ödemesi' then 'kapora'
    when id = latest and settled then 'kalan_tahsilat' else 'ara_odeme' end
    where sale_id = p_sale_id and payment_type <> 'kapora';
  insert into public.panel_activity(actor, title, detail, source_id)
    select p_received_by,
      (case when settled and latest = payment_id then 'Kalan Tahsilat' else 'Ara Ödeme' end) ||
      ' alındı · ' || replace(to_char(p_amount,'FM999,999,999,999,990'),',','.') || ' ₺',
      concat_ws(' · ', c.full_name, current_sale.sale_code,
        case p_method when 'nakit' then 'Nakit' when 'iban_havale' then 'IBAN / Havale' else 'Kredi Kartı' end,
        'Tahsilat ' || to_char(p_paid_at at time zone 'Europe/Istanbul','DD.MM.YYYY')),
      payment_id::text from public.customers c where c.id = current_sale.customer_id;
end;
$$;

revoke execute on function public.record_sale_payment(uuid,numeric,numeric,text,text,text,timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_sale_payment(uuid,numeric,numeric,text,text,text,timestamptz)
  to service_role;

create or replace function public.correct_sale_payment(
  p_sale uuid, p_payment uuid, p_expected numeric, p_previous numeric,
  p_previous_method text, p_previous_note text, p_amount numeric, p_method text,
  p_note text, p_actor text, p_paid_at timestamptz, p_previous_paid_at timestamptz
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
  if not found or p.paid_at is distinct from p_previous_paid_at or p.amount is distinct from p_previous or s.remaining_amount is distinct from p_expected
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
    if p_paid_at is null or (p_paid_at at time zone 'Europe/Istanbul')::date > (now() at time zone 'Europe/Istanbul')::date
      then raise exception 'Tahsilat tarihini kontrol edin.'; end if;
    update public.payments set paid_at = p_paid_at, amount = p_amount, payment_method = p_method, note = p_note,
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
        case when p_amount is null or delta = 0 then '' else ' → ' || replace(to_char(p_amount,'FM999,999,999,999,990'),',','.') || ' ₺' end,
        case when p_paid_at <> p.paid_at then to_char(p.paid_at at time zone 'Europe/Istanbul','DD.MM.YYYY')
          || ' → ' || to_char(p_paid_at at time zone 'Europe/Istanbul','DD.MM.YYYY') end),
      p_payment::text from public.customers c where c.id = s.customer_id;
end;
$$;
revoke execute on function public.correct_sale_payment(uuid,uuid,numeric,numeric,text,text,numeric,text,text,text,timestamptz,timestamptz)
  from public, anon, authenticated;
grant execute on function public.correct_sale_payment(uuid,uuid,numeric,numeric,text,text,numeric,text,text,text,timestamptz,timestamptz)
  to service_role;
