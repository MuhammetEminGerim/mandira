-- Tahsilat geçmişi ve satış bakiyesi aynı işlemde kaydedilir.
create or replace function public.record_sale_payment(
  p_sale_id uuid,
  p_amount numeric,
  p_expected_remaining numeric,
  p_method text,
  p_received_by text,
  p_note text
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_sale public.sales%rowtype;
  settled boolean;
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
  settled := p_amount = current_sale.remaining_amount;
  insert into public.payments (sale_id, amount, payment_method, payment_type, received_by, note)
  values (p_sale_id, p_amount, p_method,
    case when settled then 'kalan_tahsilat' else 'ara_odeme' end,
    p_received_by, p_note);
  update public.sales
  set paid_amount = paid_amount + p_amount,
      sale_status = case when settled then 'tamamlandi' else 'aktif' end
  where id = p_sale_id;
end;
$$;

revoke execute on function public.record_sale_payment(uuid,numeric,numeric,text,text,text)
  from public, anon, authenticated;
grant execute on function public.record_sale_payment(uuid,numeric,numeric,text,text,text)
  to service_role;
