-- Current-status Under Loading report: retain back-dated trucks, but do not
-- double-count an older version of the same truck/order/product allocation.
CREATE OR REPLACE FUNCTION public.get_under_loading_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  result jsonb;
begin
  if p_date is null then
    raise exception 'Select a report date';
  end if;
  perform private.assert_viewer_date_access(p_date);

  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active and role in ('viewer', 'admin')
  ) then
    raise exception 'Viewer or administrator access required';
  end if;

  with normalized as (
    select
      report_date,
      coalesce(nullif(upper(btrim(state_name)), ''), 'STATE NOT AVAILABLE') as state_name,
      coalesce(nullif(upper(btrim(district_name)), ''), 'DISTRICT NOT AVAILABLE') as district_name,
      coalesce(nullif(btrim(order_no), ''), nullif(btrim(source_ref), ''), 'ORDER NOT AVAILABLE') as order_no,
      coalesce(nullif(upper(btrim(customer_name)), ''), 'CUSTOMER NOT AVAILABLE') as customer_name,
      coalesce(nullif(upper(btrim(truck)), ''), nullif(btrim(source_ref), ''), 'TRUCK NOT AVAILABLE') as truck_no,
      upper(btrim(product_code)) as product_code,
      qty
    from private.report_saved_lines
    where kind = 'allocated'
  ),
  latest_dates as (
    select state_name, district_name, order_no, customer_name, truck_no, product_code,
           max(report_date) as latest_report_date
    from normalized
    group by state_name, district_name, order_no, customer_name, truck_no, product_code
  ),
  latest_allocations as (
    select n.state_name, n.district_name, n.order_no, n.customer_name, n.truck_no,
           n.product_code, sum(n.qty) as qty
    from normalized n
    join latest_dates d
      on d.state_name = n.state_name
     and d.district_name = n.district_name
     and d.order_no = n.order_no
     and d.customer_name = n.customer_name
     and d.truck_no = n.truck_no
     and d.product_code = n.product_code
     and d.latest_report_date = n.report_date
    group by n.state_name, n.district_name, n.order_no, n.customer_name, n.truck_no, n.product_code
  )
  select jsonb_build_object(
    'report_date', p_date,
    'rows', coalesce(jsonb_agg(to_jsonb(x) order by x.state_name, x.district_name, x.order_no, x.customer_name, x.truck_no), '[]'::jsonb)
  )
  into result
  from (
    select state_name, district_name, order_no, customer_name, truck_no,
      coalesce(sum(qty) filter (where product_code in ('CLN', 'CLINKER')), 0) as clinker,
      coalesce(sum(qty) filter (where product_code = 'OPC53B'), 0) as opc53b,
      coalesce(sum(qty) filter (where product_code = 'OPC53H'), 0) as opc53h,
      coalesce(sum(qty) filter (where product_code = 'PPCB'), 0) as ppcb,
      coalesce(sum(qty) filter (where product_code = 'PPCH'), 0) as ppch,
      coalesce(sum(qty), 0) as total
    from latest_allocations
    group by state_name, district_name, order_no, customer_name, truck_no
  ) x;
  return result;
end
$function$;
