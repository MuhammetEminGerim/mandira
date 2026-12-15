-- =============================================================================
-- Müşteri sorgulamasını yalnızca belge numarası (sale_code) ile sınırlar.
-- Önceki sürüm TC Kimlik No ve telefon eşleşmesini de kabul ediyordu.
-- =============================================================================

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
  v_clean text := upper(trim(coalesce(p_query, '')));
begin
  if length(v_clean) < 4 then
    return;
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
    and upper(s.sale_code) = v_clean
  order by s.created_at desc;
end;
$$;

grant execute on function public.inquire_kurban_status(text) to anon, authenticated, service_role;
