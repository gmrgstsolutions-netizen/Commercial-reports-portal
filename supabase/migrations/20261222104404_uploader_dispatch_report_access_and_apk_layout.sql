CREATE OR REPLACE FUNCTION public.get_clinker_customer_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
begin
 perform private.assert_viewer_date_access(p_date);
 if p_date is null then raise exception 'Select a valid report date'; end if;
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
   and (p.role='admin' or p.role='uploader' or (p.role='viewer' and exists(select 1 from private.viewer_report_permissions v
     where v.user_id=p.id and v.report_key='clinker_customer' and v.allowed))))
 then raise exception 'Clinker customer report permission required'; end if;
 return private.clinker_customer_report_data(p_date);
end $function$
;

CREATE OR REPLACE FUNCTION public.get_transporter_day_wise_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare v_products jsonb; v_rows jsonb; v_totals jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
 if p_date is null then raise exception 'Select a valid report date'; end if;
 if not exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
   and (p.role='admin' or p.role='uploader' or exists(select 1 from private.viewer_report_permissions v where v.user_id=p.id and v.report_key='transporter_day_wise' and v.allowed)))
 then raise exception 'Transporter day-wise report permission required'; end if;
 with source_rows as (
   select s.product_code,
     coalesce(nullif(trim(s.product_name),''),nullif(trim(s.product_code),''),'Unknown Product') product_name,
     coalesce(nullif(trim(s.state_name),''),nullif(trim(dl.state_name),''),nullif(trim(di.state_name),''),'Not Available') state_name,
     coalesce(nullif(trim(s.district_name),''),nullif(trim(dl.district_name),''),nullif(trim(di.district_name),''),'Not Available') district_name,
     case when upper(coalesce(s.product_code,'')) like 'CLN%'
       then coalesce(nullif(trim(s.carrier_code),''),'Not Available')
       else coalesce(nullif(trim(dl.transporter_name),''),nullif(trim(di.transporter_name),''),nullif(trim(s.carrier_code),''),'Not Available') end raw_transporter,
     s.qty, case when upper(coalesce(s.product_code,'')) like 'CLN%' then 'CLINKER' else 'CEMENT' end category
   from private.report_saved_lines s
   left join lateral (
     select d.invoice_no,d.transporter_name,d.state_name,d.district_name
     from private.cement_dispatch_details d
     where d.line_key=s.line_key and d.line_key <> ''
     order by d.updated_at desc nulls last limit 1
   ) dl on true
   left join lateral (
     select d.transporter_name,d.state_name,d.district_name
     from private.cement_dispatch_details d
     where dl.invoice_no is null and d.invoice_no=s.source_ref
     limit 1
   ) di on true
   where s.kind='invoiced' and s.report_date=p_date
     and not private.is_cancelled_report_line(s.source_ref,s.line_key)
 ), normalized as (
   select product_code,product_name,state_name,district_name,qty,category,
     case
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') then 'OWN'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') then 'PST'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') then 'PSTPL'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') then 'RVT'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') then 'SBT-K'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') then 'SBTP'
       when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SRILALITHATRANSPORT','SLT') then 'SLT'
       else raw_transporter end transporter
   from source_rows
 ), product_list as (
   select distinct product_code,product_name from normalized where category='CEMENT'
 ), row_matrix as (
   select state_name,district_name,transporter,
     coalesce(jsonb_object_agg(product_code,qty_sum) filter(where category='CEMENT'),'{}'::jsonb) cement_quantities,
     coalesce(sum(qty_sum) filter(where category='CEMENT'),0) cement_total,
     coalesce(sum(qty_sum) filter(where category='CLINKER'),0) clinker_qty
   from (select state_name,district_name,transporter,category,product_code,sum(qty) qty_sum
         from normalized where upper(btrim(transporter))<>'NOT AVAILABLE'
         group by state_name,district_name,transporter,category,product_code) x
   group by state_name,district_name,transporter
 )
 select
  (select coalesce(jsonb_agg(jsonb_build_object('product_code',product_code,'product_name',product_name) order by product_code),'[]'::jsonb) from product_list),
  coalesce((select jsonb_agg(jsonb_build_object('state',state_name,'district',district_name,'transporter',transporter,'cement_quantities',cement_quantities,'cement_total',cement_total,'clinker_qty',clinker_qty) order by state_name,district_name,transporter) from row_matrix),'[]'::jsonb),
  (select jsonb_build_object('cement_total',coalesce(sum(qty) filter(where category='CEMENT'),0),'clinker_total',coalesce(sum(qty) filter(where category='CLINKER'),0)) from normalized)
 into v_products,v_rows,v_totals;
 return jsonb_build_object('report_date',p_date,'products',v_products,'rows',v_rows,'totals',v_totals);
end $function$
;

CREATE OR REPLACE FUNCTION public.get_transporter_dispatch_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_fy_start date; v_cement jsonb; v_clinker jsonb; v_cement_total jsonb; v_clinker_total jsonb;
begin
 perform private.assert_viewer_date_access(p_date);
  if p_date is null then raise exception 'Select a valid report date'; end if;
  if not exists (
    select 1 from public.profiles p where p.id=(select auth.uid()) and p.is_active
    and (p.role='admin' or p.role='uploader' or (p.role='viewer' and exists (
      select 1 from private.viewer_report_permissions v
      where v.user_id=p.id and v.report_key='transporter_dispatch' and v.allowed
    )))
  ) then raise exception 'Transporter-wise dispatch report permission required'; end if;
  v_fy_start := make_date(case when extract(month from p_date)>=4 then extract(year from p_date)::int else extract(year from p_date)::int-1 end,4,1);
  with transporter_lookup as materialized (
    select distinct on (d.line_key) d.line_key,d.transporter_name
    from private.cement_dispatch_details d
    where d.line_key is not null and d.line_key <> ''
    order by d.line_key,d.updated_at desc nulls last
  ), source_rows as (
    select s.report_date,s.qty,coalesce(nullif(trim(c.transporter_name),''),nullif(trim(s.carrier_code),''),'Not Available') raw_transporter
    from private.report_saved_lines s left join transporter_lookup c on c.line_key=s.line_key
    where s.kind='invoiced' and upper(coalesce(s.product_code,'')) not like 'CLN%'
      and not private.is_cancelled_report_line(s.source_ref,s.line_key)
      and s.report_date between v_fy_start and p_date
  ), normalized as (
    select report_date,qty,case
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') then 'OWN'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') then 'PST'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') then 'PSTPL'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') then 'RVT'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') then 'SBT-K'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') then 'SBTP'
      when regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') in ('SRILALITHATRANSPORT','SLT') then 'SLT'
      else raw_transporter end transporter
    from source_rows
  ), grouped as (
    select transporter,coalesce(sum(qty) filter(where report_date=p_date),0) on_date_qty,
      coalesce(sum(qty) filter(where report_date>=date_trunc('month',p_date)::date),0) mtd_qty,
      coalesce(sum(qty),0) ytd_qty
    from normalized group by transporter
  )
  select coalesce(jsonb_agg(jsonb_build_object('transporter',transporter,'on_date_qty',on_date_qty,'mtd_qty',mtd_qty,'ytd_qty',ytd_qty) order by transporter)
       filter (where upper(btrim(transporter)) <> 'NOT AVAILABLE'),'[]'::jsonb),
    jsonb_build_object('on_date_qty',coalesce(sum(on_date_qty),0),'mtd_qty',coalesce(sum(mtd_qty),0),'ytd_qty',coalesce(sum(ytd_qty),0))
  into v_cement,v_cement_total from grouped;
  with base as (
    select s.report_date,s.qty,coalesce(nullif(trim(s.carrier_code),''),'Not Available') transporter_code
    from private.report_saved_lines s
    where s.kind='invoiced' and upper(coalesce(s.product_code,'')) like 'CLN%'
      and not private.is_cancelled_report_line(s.source_ref,s.line_key)
      and s.report_date between v_fy_start and p_date
  ), grouped as (
    select transporter_code,coalesce(sum(qty) filter(where report_date=p_date),0) on_date_qty,
      coalesce(sum(qty) filter(where report_date>=date_trunc('month',p_date)::date),0) mtd_qty,
      coalesce(sum(qty),0) ytd_qty from base group by transporter_code
  )
  select coalesce(jsonb_agg(jsonb_build_object('transporter_code',transporter_code,'on_date_qty',on_date_qty,'mtd_qty',mtd_qty,'ytd_qty',ytd_qty) order by transporter_code)
       filter (where upper(btrim(transporter_code)) <> 'NOT AVAILABLE'),'[]'::jsonb),
    jsonb_build_object('on_date_qty',coalesce(sum(on_date_qty),0),'mtd_qty',coalesce(sum(mtd_qty),0),'ytd_qty',coalesce(sum(ytd_qty),0))
  into v_clinker,v_clinker_total from grouped;
  return jsonb_build_object('report_date',p_date,'fy_start',v_fy_start,'cement_rows',v_cement,'cement_totals',v_cement_total,'clinker_rows',v_clinker,'clinker_totals',v_clinker_total);
end
$function$
;

