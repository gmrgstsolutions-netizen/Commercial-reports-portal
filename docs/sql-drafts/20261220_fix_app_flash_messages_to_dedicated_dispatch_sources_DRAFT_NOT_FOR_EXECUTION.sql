-- STATUS UPDATE: This draft has now been applied to Production with explicit user approval.
-- Applied migration: 20261220162224_update_app_flash_messages_to_live_dispatch_sources
-- Versioned applied source: supabase/migrations/20261220162224_update_app_flash_messages_to_live_dispatch_sources.sql
-- Production change record: docs/production-changes/2026-12-20-app-flash-dispatch-source-rpc.md
-- Do not execute this draft again; use the applied migration as the canonical record.
-- DRAFT ONLY — DO NOT EXECUTE ON PRODUCTION WITHOUT EXPLICIT APPROVAL.
-- Corrects automatic Android flash banners to use dedicated live dispatch source tables.
-- Preserves the existing function signature, auth check, targets, priorities, styles,
-- manual-message behavior, SECURITY DEFINER setting, and fixed search_path.
-- Cement source: private.cement_dispatch_details (cancelled invoices excluded).
-- Clinker source: private.clinker_dispatch_invoices (cancelled invoices excluded).
-- This migration does not alter tables, data, grants, RLS, or Import Helper behavior.

CREATE OR REPLACE FUNCTION public.get_app_flash_messages()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  d date := (now() at time zone 'Asia/Kolkata')::date;
  month_start date := date_trunc('month',(now() at time zone 'Asia/Kolkata'))::date;
  fy_start date;
  fy_end date;
  automatic jsonb := '[]'::jsonb;
  manual jsonb := '[]'::jsonb;
  enabled boolean;
  cement_target numeric;
  clinker_target numeric;
  rec record;
  total numeric;
  target numeric;
  high_date date;
  high_qty numeric;
  low_date date;
  low_qty numeric;
  high_month date;
  high_month_qty numeric;
  low_month date;
  low_month_qty numeric;
  label text;
  class_filter text;
begin
  if not exists (
    select 1 from public.profiles
    where id=(select auth.uid()) and is_active
  ) then
    raise exception 'Active account required';
  end if;

  if extract(month from d) >= 4 then
    fy_start := make_date(extract(year from d)::int,4,1);
  else
    fy_start := make_date(extract(year from d)::int-1,4,1);
  end if;
  fy_end := (fy_start + interval '1 year - 1 day')::date;

  select automatic_enabled, cement_daily_target_qty, clinker_daily_target_qty
  into enabled, cement_target, clinker_target
  from private.app_flash_settings where id;

  if coalesce(enabled,false) then
    for rec in
      select * from (values
        ('Cement'::text,'cement'::text,coalesce(cement_target,0)::numeric,98::int),
        ('Clinker'::text,'clinker'::text,coalesce(clinker_target,0)::numeric,97::int)
      ) v(label,class_filter,target,base_priority)
    loop
      label := rec.label;
      class_filter := rec.class_filter;
      target := rec.target;

      with source_rows as (
        select d.dispatch_date report_date,d.qty,'cement'::text dispatch_class
        from private.cement_dispatch_details d
        where upper(btrim(d.product_code)) not in ('CLN','CLINKER')
          and not exists (
            select 1 from private.cancelled_dispatch_invoices x
            where upper(btrim(x.invoice_no))=upper(btrim(d.invoice_no))
              and nullif(btrim(x.invoice_type),'') is not null
          )
        union all
        select c.dispatch_date report_date,c.qty,'clinker'::text dispatch_class
        from private.clinker_dispatch_invoices c
        where not exists (
          select 1 from private.cancelled_dispatch_invoices x
          where upper(btrim(x.invoice_no))=upper(btrim(c.invoice_no))
            and nullif(btrim(x.invoice_type),'') is not null
        )
      )
      select coalesce(sum(s.qty),0) into total
      from source_rows s
      where s.report_date=d and s.dispatch_class=class_filter;

      automatic := automatic || jsonb_build_array(jsonb_build_object(
        'id','auto-'||class_filter||'-today',
        'message', label||' dispatch today: '||to_char(total,'FM999G999G990D00')||' MT'||
          case when target>0 then ' — Target: '||to_char(target,'FM999G999G990D00')||
            ' MT — '||to_char(total*100/target,'FM990D0')||'% achieved' else '' end,
        'priority',rec.base_priority,
        'style',case when target>0 and total>=target then 'success'
                     when target>0 then 'warning' else 'info' end,
        'source','automatic'
      ));

      with source_rows as (
        select d.dispatch_date report_date,d.qty,'cement'::text dispatch_class
        from private.cement_dispatch_details d
        where upper(btrim(d.product_code)) not in ('CLN','CLINKER')
          and not exists (
            select 1 from private.cancelled_dispatch_invoices x
            where upper(btrim(x.invoice_no))=upper(btrim(d.invoice_no))
              and nullif(btrim(x.invoice_type),'') is not null
          )
        union all
        select c.dispatch_date report_date,c.qty,'clinker'::text dispatch_class
        from private.clinker_dispatch_invoices c
        where not exists (
          select 1 from private.cancelled_dispatch_invoices x
          where upper(btrim(x.invoice_no))=upper(btrim(c.invoice_no))
            and nullif(btrim(x.invoice_type),'') is not null
        )
      ),
      daily as (
        select s.report_date,sum(s.qty) qty
        from source_rows s
        where s.report_date between month_start and d
          and s.dispatch_class=class_filter
        group by s.report_date
        having sum(s.qty)>0
      )
      select
        (select report_date from daily order by qty desc,report_date desc limit 1),
        (select qty from daily order by qty desc,report_date desc limit 1),
        (select report_date from daily order by qty asc,report_date asc limit 1),
        (select qty from daily order by qty asc,report_date asc limit 1)
      into high_date,high_qty,low_date,low_qty;

      if high_date is not null then
        automatic := automatic || jsonb_build_array(jsonb_build_object(
          'id','auto-'||class_filter||'-month-days',
          'message',label||' this month — Highest day: '||
            to_char(high_qty,'FM999G999G990D00')||' MT on '||to_char(high_date,'DD-MM-YYYY')||
            ' — Lowest day: '||to_char(low_qty,'FM999G999G990D00')||' MT on '||to_char(low_date,'DD-MM-YYYY'),
          'priority',rec.base_priority-10,'style','info','source','automatic'
        ));
      end if;

      with source_rows as (
        select d.dispatch_date report_date,d.qty,'cement'::text dispatch_class
        from private.cement_dispatch_details d
        where upper(btrim(d.product_code)) not in ('CLN','CLINKER')
          and not exists (
            select 1 from private.cancelled_dispatch_invoices x
            where upper(btrim(x.invoice_no))=upper(btrim(d.invoice_no))
              and nullif(btrim(x.invoice_type),'') is not null
          )
        union all
        select c.dispatch_date report_date,c.qty,'clinker'::text dispatch_class
        from private.clinker_dispatch_invoices c
        where not exists (
          select 1 from private.cancelled_dispatch_invoices x
          where upper(btrim(x.invoice_no))=upper(btrim(c.invoice_no))
            and nullif(btrim(x.invoice_type),'') is not null
        )
      ),
      monthly as (
        select date_trunc('month',s.report_date)::date report_month,sum(s.qty) qty
        from source_rows s
        where s.report_date between fy_start and least(d,fy_end)
          and s.dispatch_class=class_filter
        group by date_trunc('month',s.report_date)::date
        having sum(s.qty)>0
      )
      select
        (select report_month from monthly order by qty desc,report_month desc limit 1),
        (select qty from monthly order by qty desc,report_month desc limit 1),
        (select report_month from monthly order by qty asc,report_month asc limit 1),
        (select qty from monthly order by qty asc,report_month asc limit 1)
      into high_month,high_month_qty,low_month,low_month_qty;

      if high_month is not null then
        automatic := automatic || jsonb_build_array(jsonb_build_object(
          'id','auto-'||class_filter||'-fy-months',
          'message',label||' FY '||to_char(fy_start,'YYYY')||'-'||to_char(fy_end,'YY')||
            ' — Highest month: '||to_char(high_month,'Mon-YYYY')||' ('||
            to_char(high_month_qty,'FM999G999G990D00')||' MT)'||
            ' — Lowest month: '||to_char(low_month,'Mon-YYYY')||' ('||
            to_char(low_month_qty,'FM999G999G990D00')||' MT)',
          'priority',rec.base_priority-20,'style','info','source','automatic'
        ));
      end if;
    end loop;
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object('id',id,'message',message,'priority',priority,'style',style,'source','manual')
    order by priority desc,created_at desc
  ),'[]'::jsonb)
  into manual
  from private.app_flash_messages
  where is_active and starts_at<=now() and (ends_at is null or ends_at>=now());

  return automatic || manual;
end
$function$


-- Read-only expected-source regression for the current IST date:
-- Compare these values with the automatic banner's "dispatch today" values.
with bounds as (
  select (now() at time zone 'Asia/Kolkata')::date as d
)
select 'Cement' as category, coalesce(sum(x.qty),0) as actual_today_mt
from private.cement_dispatch_details x cross join bounds b
where x.dispatch_date=b.d
  and upper(btrim(x.product_code)) not in ('CLN','CLINKER')
  and not exists (
    select 1 from private.cancelled_dispatch_invoices c
    where upper(btrim(c.invoice_no))=upper(btrim(x.invoice_no))
      and nullif(btrim(c.invoice_type),'') is not null
  )
union all
select 'Clinker',coalesce(sum(x.qty),0)
from private.clinker_dispatch_invoices x cross join bounds b
where x.dispatch_date=b.d
  and not exists (
    select 1 from private.cancelled_dispatch_invoices c
    where upper(btrim(c.invoice_no))=upper(btrim(x.invoice_no))
      and nullif(btrim(c.invoice_type),'') is not null
  );
