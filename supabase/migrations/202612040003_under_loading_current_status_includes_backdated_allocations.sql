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

  -- The requested/displayed report date remains today and is still subject
  -- to the viewer's date-access policy. Source allocations are intentionally
  -- read across all report dates because older allocated trucks may still
  -- be under loading.
  perform private.assert_viewer_date_access(p_date);

  if not exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active
      and role in ('viewer', 'admin')
  ) then
    raise exception 'Viewer or administrator access required';
  end if;

  select jsonb_build_object(
    'report_date', p_date,
    'rows', coalesce(
      jsonb_agg(
        to_jsonb(x)
        order by x.state_name, x.district_name, x.order_no, x.customer_name, x.truck_no
      ),
      '[]'::jsonb
    )
  )
  into result
  from (
    select
      coalesce(nullif(upper(btrim(state_name)), ''), 'STATE NOT AVAILABLE') as state_name,
      coalesce(nullif(upper(btrim(district_name)), ''), 'DISTRICT NOT AVAILABLE') as district_name,
      coalesce(nullif(btrim(order_no), ''), nullif(btrim(source_ref), ''), 'ORDER NOT AVAILABLE') as order_no,
      coalesce(nullif(upper(btrim(customer_name)), ''), 'CUSTOMER NOT AVAILABLE') as customer_name,
      coalesce(nullif(upper(btrim(truck)), ''), nullif(btrim(source_ref), ''), 'TRUCK NOT AVAILABLE') as truck_no,
      coalesce(sum(qty) filter (where upper(btrim(product_code)) in ('CLN', 'CLINKER')), 0) as clinker,
      coalesce(sum(qty) filter (where upper(btrim(product_code)) = 'OPC53B'), 0) as opc53b,
      coalesce(sum(qty) filter (where upper(btrim(product_code)) = 'OPC53H'), 0) as opc53h,
      coalesce(sum(qty) filter (where upper(btrim(product_code)) = 'PPCB'), 0) as ppcb,
      coalesce(sum(qty) filter (where upper(btrim(product_code)) = 'PPCH'), 0) as ppch,
      coalesce(sum(qty), 0) as total
    from private.report_saved_lines
    where kind = 'allocated'
    group by
      coalesce(nullif(upper(btrim(state_name)), ''), 'STATE NOT AVAILABLE'),
      coalesce(nullif(upper(btrim(district_name)), ''), 'DISTRICT NOT AVAILABLE'),
      coalesce(nullif(btrim(order_no), ''), nullif(btrim(source_ref), ''), 'ORDER NOT AVAILABLE'),
      coalesce(nullif(upper(btrim(customer_name)), ''), 'CUSTOMER NOT AVAILABLE'),
      coalesce(nullif(upper(btrim(truck)), ''), nullif(btrim(source_ref), ''), 'TRUCK NOT AVAILABLE')
  ) x;

  return result;
end
$function$;
