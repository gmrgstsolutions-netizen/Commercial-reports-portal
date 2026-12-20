-- DRAFT ONLY — DO NOT EXECUTE AGAINST PRODUCTION.
-- Production sync repairs identified by read-only audit on 20-Dec-2026.
-- This proposal does not alter table data, RLS, grants, or the Import Helper.
--
-- Included:
-- 1) Upload banner: compare report_uploads with the actual current-source
--    timestamps (cement, clinker, under-loading) before returning dispatch time;
--    also expose the latest Scrap Sales source timestamp for the APK ticker.
-- 2) Clinker customer report helper: current dedicated clinker rows plus
--    legacy-only unmatched rows; same JSON contract as Android 2.1.9.
-- 3) Packing-bag daily usage: derive post-18-Nov dispatch consumption directly
--    from cement_dispatch_details, preserving historical uploaded usage,
--    cancellation exclusions, sales-channel mapping, OPC white-to-grey fallback,
--    and existing damages reservation logic.
--
-- The daily stoppage RPC already reads cement_dispatch_details. Production
-- currently has no pp_shifts row for 20-Dec-2026, so there is no valid shift/run
-- basis for packer-wise allocation on that date. Do not fabricate allocation.
-- Record/verify the missing shift data separately before expecting per-packer
-- production rows for that date.
--
-- Preserve existing ownership, function attributes and ACLs by reviewing the
-- live definitions before applying. Test on isolated PostgreSQL first.

CREATE OR REPLACE FUNCTION public.get_latest_data_upload_details()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_dispatch_report timestamptz;
  v_cement_source timestamptz;
  v_clinker_source timestamptz;
  v_under_loading_source timestamptz;
  v_scrap_source timestamptz;
  v_dispatch timestamptz;
  v_weighbridge timestamptz;
  v_latest timestamptz;
  v_report_type text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND is_active
  ) THEN
    RAISE EXCEPTION 'Active report access required';
  END IF;

  SELECT max(uploaded_at) INTO v_dispatch_report
  FROM public.report_uploads;
  SELECT max(updated_at) INTO v_cement_source
  FROM private.cement_dispatch_details;
  SELECT max(imported_at) INTO v_clinker_source
  FROM private.clinker_dispatch_invoices;
  SELECT max(uploaded_at) INTO v_under_loading_source
  FROM private.dispatch_under_loading_current;
  SELECT max(uploaded_at) INTO v_scrap_source
  FROM private.scrap_sales;
  SELECT max(uploaded_at) INTO v_weighbridge
  FROM private.weighbridge_upload_log;

  -- The helper writes to the dedicated current-source tables. Do not let the
  -- older generic report_uploads log hide a newer successful source import.
  v_dispatch := greatest(
    v_dispatch_report,v_cement_source,v_clinker_source,v_under_loading_source
  );

  IF v_dispatch IS NULL AND v_weighbridge IS NULL THEN
    v_latest := NULL;
    v_report_type := '';
  ELSIF v_weighbridge IS NOT NULL AND (v_dispatch IS NULL OR v_weighbridge > v_dispatch) THEN
    v_latest := v_weighbridge;
    v_report_type := 'Weighbridge Report';
  ELSE
    v_latest := v_dispatch;
    v_report_type := 'Dispatch Report';
  END IF;

  RETURN jsonb_build_object(
    'uploaded_at',v_latest,
    'report_type',v_report_type,
    'dispatch_uploaded_at',v_dispatch,
    'scrap_uploaded_at',v_scrap_source,
    'weighbridge_uploaded_at',v_weighbridge
  );
END
$function$;

CREATE OR REPLACE FUNCTION private.clinker_customer_report_data(p_date date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
WITH bounds AS (
  SELECT p_date AS report_date,
    date_trunc('month',p_date)::date AS month_start,
    make_date(extract(year FROM p_date)::integer -
      CASE WHEN extract(month FROM p_date)<4 THEN 1 ELSE 0 END,4,1) AS fy_start
),
lines AS (
  -- Current dedicated clinker invoice source for FY 2026-27 onward.
  SELECT d.dispatch_date AS sale_date,d.qty,
    coalesce(nullif(btrim(d.customer_name),''),'Customer unspecified') AS customer_name
  FROM private.clinker_dispatch_invoices d
  CROSS JOIN bounds b
  WHERE p_date>=DATE '2026-04-01'
    AND d.dispatch_date BETWEEN b.fy_start AND b.report_date
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))

  UNION ALL

  -- Retain the existing historical customer resolution for dates before
  -- the dedicated current clinker source began.
  SELECT s.report_date,s.qty,
    coalesce(nullif(btrim(s.customer_name),''),exact_match.customer_name,
      split_match.customer_name,'Customer unspecified')
  FROM private.report_saved_lines s
  CROSS JOIN bounds b
  -- Resolve against the dedicated source with scalar lateral aggregates.
  -- A direct row join here can multiply a legacy row when several current
  -- invoices share the same vehicle/date/quantity key.
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(DISTINCT upper(btrim(x.customer_name)))=1
      THEN min(btrim(x.customer_name)) ELSE NULL END AS customer_name
    FROM private.clinker_dispatch_invoices x
    WHERE x.dispatch_date=s.report_date AND x.qty=s.qty
      AND regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')
        =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
      AND nullif(btrim(x.customer_name),'') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cx
        WHERE upper(btrim(cx.invoice_no))=upper(btrim(x.invoice_no)))
  ) exact_match ON true
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(*)=1 THEN min(customer_name) ELSE NULL END AS customer_name
    FROM (
      SELECT min(btrim(x.customer_name)) AS customer_name
      FROM private.clinker_dispatch_invoices x
      WHERE x.dispatch_date=s.report_date
        AND regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')
          =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
        AND nullif(btrim(x.customer_name),'') IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cx
          WHERE upper(btrim(cx.invoice_no))=upper(btrim(x.invoice_no)))
      GROUP BY upper(btrim(x.customer_name))
      HAVING abs(sum(x.qty)-s.qty)<0.01
    ) matched_customers
  ) split_match ON true
  WHERE s.kind='invoiced'
    AND upper(btrim(s.product_code)) IN ('CLN','CLINKER')
    AND s.report_date BETWEEN b.fy_start AND b.report_date
    AND (
      p_date<DATE '2026-04-01'
      OR (
        NOT EXISTS (
          SELECT 1 FROM private.clinker_dispatch_invoices invoice_match
          WHERE upper(btrim(invoice_match.invoice_no))=
            upper(btrim(coalesce(s.source_ref,'')))
        )
        AND NOT EXISTS (
          SELECT 1 FROM private.clinker_dispatch_invoices current_row
          WHERE current_row.dispatch_date=s.report_date AND current_row.qty=s.qty
            AND nullif(regexp_replace(upper(coalesce(current_row.vehicle_no,'')),'[^A-Z0-9]','','g'),'') IS NOT NULL
            AND regexp_replace(upper(coalesce(current_row.vehicle_no,'')),'[^A-Z0-9]','','g')
              =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
            AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cc
              WHERE upper(btrim(cc.invoice_no))=upper(btrim(current_row.invoice_no)))
        )
        AND NOT EXISTS (
          SELECT 1
          FROM private.clinker_dispatch_invoices split_rows
          WHERE split_rows.dispatch_date=s.report_date
            AND nullif(regexp_replace(upper(coalesce(split_rows.vehicle_no,'')),'[^A-Z0-9]','','g'),'') IS NOT NULL
            AND regexp_replace(upper(coalesce(split_rows.vehicle_no,'')),'[^A-Z0-9]','','g')
              =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
            AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cs
              WHERE upper(btrim(cs.invoice_no))=upper(btrim(split_rows.invoice_no)))
          GROUP BY split_rows.dispatch_date,
            regexp_replace(upper(coalesce(split_rows.vehicle_no,'')),'[^A-Z0-9]','','g')
          HAVING abs(sum(split_rows.qty)-s.qty)<0.01
        )
      )
    )
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(s.source_ref,''))))
),
grouped AS (
  SELECT min(l.customer_name) AS customer_name,
    coalesce(sum(l.qty) FILTER (WHERE l.sale_date=b.report_date),0) on_date_qty,
    coalesce(sum(l.qty) FILTER (WHERE l.sale_date>=b.month_start),0) mtd_qty,
    coalesce(sum(l.qty),0) ytd_qty
  FROM lines l CROSS JOIN bounds b
  GROUP BY upper(btrim(l.customer_name))
)
SELECT jsonb_build_object(
  'report_date',p_date,'fy_start',(SELECT fy_start FROM bounds),'uom','MT',
  'rows',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY customer_name) FROM grouped g),'[]'::jsonb),
  'totals',jsonb_build_object(
    'on_date_qty',coalesce((SELECT sum(on_date_qty) FROM grouped),0),
    'mtd_qty',coalesce((SELECT sum(mtd_qty) FROM grouped),0),
    'ytd_qty',coalesce((SELECT sum(ytd_qty) FROM grouped),0)
  )
)
$function$;

-- Correct OPC fallback allocation so the final available White bags also cover
-- the 0.04% damage allowance; consumption plus damages can never exceed stock.

create or replace function private.packing_bag_usage_daily(p_from date,p_to date)
returns table(bag_type_id uuid,usage_date date,dispatch_consumption numeric,dispatch_damages numeric,consumption_qty numeric,damages_qty numeric,has_upload boolean)
language sql stable security definer set search_path to ''
as $function$
with recursive
bags as(select b.id,b.code,b.bags_per_mt,b.damage_rate,b.product_codes,b.sales_channels from public.packing_bag_types b where b.is_active),
anchor as(
 select min(s.as_of_date) as as_of_date,
  coalesce(max(s.closing_balance) filter(where b.code='OPC_WHITE'),0)::numeric white_closing,
  coalesce(max(s.closing_balance) filter(where b.code='OPC_GREY'),0)::numeric grey_closing
 from private.packing_bag_stock_baselines s join public.packing_bag_types b on b.id=s.bag_type_id
 where s.as_of_date=(select min(as_of_date) from private.packing_bag_stock_baselines)
),
dates as(
 select make_date(extract(year from p_to)::integer-case when extract(month from p_to)<4 then 1 else 0 end,4,1) usage_date
 union all select d.usage_date+1 from dates d where d.usage_date<p_to
),
dispatch_daily as(
 select b.id bag_type_id,s.dispatch_date usage_date,sum(s.qty*b.bags_per_mt)::numeric dispatch_consumption,
  round(sum(s.qty*b.bags_per_mt)*b.damage_rate)::numeric dispatch_damages
 from bags b join private.cement_dispatch_details s
  on s.dispatch_date between (select min(usage_date) from dates) and p_to
  and upper(btrim(s.product_code))=any(b.product_codes)
 left join private.cancelled_dispatch_invoices c
  on upper(btrim(replace(c.invoice_no,chr(160),' ')))=upper(btrim(replace(s.invoice_no,chr(160),' ')))
 where nullif(btrim(s.invoice_no),'') is not null
   and c.invoice_no is null
   and (cardinality(b.sales_channels)=0 or upper(btrim(coalesce(s.sales_channel,'')))=any(b.sales_channels))
 group by b.id,s.dispatch_date,b.damage_rate
),
combined as(
 select coalesce(d.bag_type_id,u.bag_type_id) bag_type_id,coalesce(d.usage_date,u.usage_date) usage_date,
  d.dispatch_consumption,d.dispatch_damages,u.consumption_qty uploaded_consumption,u.damages_qty uploaded_damages,
  (u.id is not null) has_upload
 from dispatch_daily d full outer join public.packing_bag_usage_uploads u
  on u.bag_type_id=d.bag_type_id and u.usage_date=d.usage_date
),
base as(
 select b.id bag_type_id,b.code,d.usage_date,b.damage_rate,
  coalesce(c.dispatch_consumption,0)::numeric dispatch_consumption,coalesce(c.dispatch_damages,0)::numeric dispatch_damages,
  case when d.usage_date<=date '2026-11-18' then coalesce(c.uploaded_consumption,0)
       else coalesce(c.uploaded_consumption,c.dispatch_consumption,0) end::numeric consumption_qty,
  case when d.usage_date<=date '2026-11-18' then coalesce(c.uploaded_damages,0)
       else coalesce(c.uploaded_damages,c.dispatch_damages,0) end::numeric damages_qty,
  coalesce(c.has_upload,false) has_upload
 from dates d cross join bags b left join combined c on c.bag_type_id=b.id and c.usage_date=d.usage_date
),
receipts as(
 select r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric qty from public.packing_bag_receipts r
 where r.receipt_date between (select min(usage_date) from dates) and p_to group by r.bag_type_id,r.receipt_date
),
inputs as(
 select d.usage_date,w.consumption_qty white_demand,w.damages_qty white_raw_damage,w.damage_rate white_rate,
  g.consumption_qty grey_base_demand,g.damages_qty grey_raw_damage,g.damage_rate grey_rate,
  coalesce(wr.qty,0)::numeric white_receipts,coalesce(gr.qty,0)::numeric grey_receipts
 from dates d cross join anchor a
 join bags wb on wb.code='OPC_WHITE' join bags gb on gb.code='OPC_GREY'
 join base w on w.bag_type_id=wb.id and w.usage_date=d.usage_date
 join base g on g.bag_type_id=gb.id and g.usage_date=d.usage_date
 left join receipts wr on wr.bag_type_id=wb.id and wr.receipt_date=d.usage_date
 left join receipts gr on gr.bag_type_id=gb.id and gr.receipt_date=d.usage_date
 where d.usage_date>a.as_of_date
),
walk(usage_date,white_consumption,white_damage,white_close,white_overflow,grey_base_consumption,grey_base_damage,
 grey_fallback_consumption,grey_fallback_damage,grey_close,grey_shortage) as(
 select i.usage_date,wa.white_consumption,wd.white_damage,
  greatest(av.white_available-wa.white_consumption-wd.white_damage,0)::numeric,
  greatest(i.white_demand-wa.white_consumption,0)::numeric,
  ga.grey_base_consumption,gd.grey_base_damage,gf.grey_fallback_consumption,gfd.grey_fallback_damage,
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption-gfd.grey_fallback_damage,0)::numeric,
  greatest(greatest(i.white_demand-wa.white_consumption,0)-gf.grey_fallback_consumption,0)::numeric
 from inputs i cross join anchor a
 cross join lateral(select greatest(a.white_closing+i.white_receipts,0)::numeric white_available,
  greatest(a.grey_closing+i.grey_receipts,0)::numeric grey_available) av
 cross join lateral(select least(i.white_demand,greatest(av.white_available-
  case when i.white_demand>av.white_available then round(least(i.white_demand,av.white_available)*i.white_rate)
       else i.white_raw_damage end,0))::numeric white_consumption) wa
 cross join lateral(select least(case when i.white_demand-wa.white_consumption>0
  then round(wa.white_consumption*i.white_rate) else i.white_raw_damage end,
  greatest(av.white_available-wa.white_consumption,0))::numeric white_damage) wd
 cross join lateral(select least(i.grey_base_demand,av.grey_available)::numeric grey_base_consumption) ga
 cross join lateral(select least(i.grey_raw_damage,greatest(av.grey_available-ga.grey_base_consumption,0))::numeric grey_base_damage) gd
 cross join lateral(select least(greatest(i.white_demand-wa.white_consumption,0),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage,0))::numeric grey_fallback_consumption) gf
 cross join lateral(select least(round(gf.grey_fallback_consumption*i.grey_rate),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption,0))::numeric grey_fallback_damage) gfd
 where i.usage_date=a.as_of_date+1
 union all
 select i.usage_date,wa.white_consumption,wd.white_damage,
  greatest(av.white_available-wa.white_consumption-wd.white_damage,0)::numeric,
  greatest(i.white_demand-wa.white_consumption,0)::numeric,
  ga.grey_base_consumption,gd.grey_base_damage,gf.grey_fallback_consumption,gfd.grey_fallback_damage,
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption-gfd.grey_fallback_damage,0)::numeric,
  greatest(greatest(i.white_demand-wa.white_consumption,0)-gf.grey_fallback_consumption,0)::numeric
 from walk prev join inputs i on i.usage_date=prev.usage_date+1
 cross join lateral(select greatest(prev.white_close+i.white_receipts,0)::numeric white_available,
  greatest(prev.grey_close+i.grey_receipts,0)::numeric grey_available) av
 cross join lateral(select least(i.white_demand,greatest(av.white_available-
  case when i.white_demand>av.white_available then round(least(i.white_demand,av.white_available)*i.white_rate)
       else i.white_raw_damage end,0))::numeric white_consumption) wa
 cross join lateral(select least(case when i.white_demand-wa.white_consumption>0
  then round(wa.white_consumption*i.white_rate) else i.white_raw_damage end,
  greatest(av.white_available-wa.white_consumption,0))::numeric white_damage) wd
 cross join lateral(select least(i.grey_base_demand,av.grey_available)::numeric grey_base_consumption) ga
 cross join lateral(select least(i.grey_raw_damage,greatest(av.grey_available-ga.grey_base_consumption,0))::numeric grey_base_damage) gd
 cross join lateral(select least(greatest(i.white_demand-wa.white_consumption,0),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage,0))::numeric grey_fallback_consumption) gf
 cross join lateral(select least(round(gf.grey_fallback_consumption*i.grey_rate),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption,0))::numeric grey_fallback_damage) gfd
),
adjusted as(
 select b.*,w.white_consumption,w.white_damage,w.white_overflow,w.grey_base_consumption,w.grey_base_damage,
  w.grey_fallback_consumption,w.grey_fallback_damage,w.grey_shortage
 from base b left join walk w on w.usage_date=b.usage_date
)
select a.bag_type_id,a.usage_date,
 case when a.code='OPC_WHITE' and a.white_overflow>0 then a.white_consumption+a.white_overflow
      when a.code='OPC_GREY' and a.white_overflow is not null then a.white_overflow
      else a.dispatch_consumption end::numeric,
 case when a.code='OPC_GREY' and a.white_overflow is not null then a.grey_fallback_damage
      else a.dispatch_damages end::numeric,
 case when a.code='OPC_WHITE' and a.white_consumption is not null then a.white_consumption
      when a.code='OPC_GREY' and a.grey_base_consumption is not null then a.grey_base_consumption+a.grey_fallback_consumption
      else a.consumption_qty end::numeric,
 case when a.code='OPC_WHITE' and a.white_damage is not null then a.white_damage
      when a.code='OPC_GREY' and a.grey_base_damage is not null then a.grey_base_damage+a.grey_fallback_damage
      else a.damages_qty end::numeric,
 a.has_upload
from adjusted a where a.usage_date between p_from and p_to;
$function$;


-- END DRAFT. Required gates before any Production approval:
-- * Execute in isolated PostgreSQL with the existing source schema and fixtures.
-- * Compare banner dispatch_uploaded_at to all four source timestamps.
-- * Reconcile clinker totals by date, invoice, quantity and normalized vehicle.
-- * Compare bag usage for 18-Nov baseline and post-baseline dates; test OPC
--   white exhaustion, grey fallback, damages, receipts, cancellations and channels.
-- * Recheck function owner, volatility, security mode, search_path and ACLs.
-- * Confirm daily stoppage has actual shift/run rows before expecting packer allocation.
