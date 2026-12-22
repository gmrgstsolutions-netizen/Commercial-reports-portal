-- Production migration version: 20261222134622
-- Reconciles transporter reports with the authoritative dispatch invoice tables.
-- No data rows, import RPCs, or unrelated report functions are modified.

CREATE OR REPLACE FUNCTION public.get_transporter_day_wise_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_products jsonb;
  v_rows jsonb;
  v_totals jsonb;
begin
  perform private.assert_viewer_date_access(p_date);
  if p_date is null then
    raise exception 'Select a valid report date';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active
      and (
        p.role = 'admin'
        or p.role = 'uploader'
        or exists (
          select 1
          from private.viewer_report_permissions v
          where v.user_id = p.id
            and v.report_key = 'transporter_day_wise'
            and v.allowed
        )
      )
  ) then
    raise exception 'Transporter day-wise report permission required';
  end if;

  with source_rows as (
    select
      upper(coalesce(nullif(btrim(d.product_code), ''), 'UNKNOWN')) as product_code,
      coalesce(
        (
          select max(nullif(btrim(s.product_name), ''))
          from private.report_saved_lines s
          where s.kind = 'invoiced'
            and s.source_ref = d.invoice_no
            and upper(btrim(s.product_code)) = upper(btrim(d.product_code))
        ),
        upper(coalesce(nullif(btrim(d.product_code), ''), 'UNKNOWN'))
      ) as product_name,
      coalesce(nullif(btrim(d.state_name), ''), 'Not Available') as state_name,
      coalesce(nullif(btrim(d.district_name), ''), 'Not Available') as district_name,
      coalesce(
        nullif(btrim(d.transporter_name), ''),
        nullif(btrim(d.transporter_code), ''),
        'Not Available'
      ) as raw_transporter,
      d.qty,
      'CEMENT'::text as category
    from private.cement_dispatch_details d
    where d.dispatch_date = p_date
      and not private.is_cancelled_dispatch_invoice(d.invoice_no)

    union all

    select
      upper(coalesce(nullif(btrim(d.product_code), ''), 'CLINKER')) as product_code,
      upper(coalesce(nullif(btrim(d.product_code), ''), 'CLINKER')) as product_name,
      coalesce(nullif(btrim(d.state_name), ''), 'Not Available') as state_name,
      coalesce(nullif(btrim(d.district_name), ''), 'Not Available') as district_name,
      coalesce(nullif(btrim(d.transporter_code), ''), 'Not Available') as raw_transporter,
      d.qty,
      'CLINKER'::text as category
    from private.clinker_dispatch_invoices d
    where d.dispatch_date = p_date
      and not private.is_cancelled_dispatch_invoice(d.invoice_no)
  ),
  normalized as (
    select
      product_code,
      product_name,
      state_name,
      district_name,
      qty,
      category,
      case
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') then 'OWN'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') then 'PST'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') then 'PSTPL'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') then 'RVT'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') then 'SBT-K'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') then 'SBTP'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('SRILALITHATRANSPORT','SLT') then 'SLT'
        else raw_transporter
      end as transporter
    from source_rows
  ),
  product_list as (
    select distinct product_code, product_name
    from normalized
    where category = 'CEMENT'
  ),
  row_matrix as (
    select
      state_name,
      district_name,
      transporter,
      coalesce(
        jsonb_object_agg(product_code, qty_sum) filter (where category = 'CEMENT'),
        '{}'::jsonb
      ) as cement_quantities,
      coalesce(sum(qty_sum) filter (where category = 'CEMENT'), 0) as cement_total,
      coalesce(sum(qty_sum) filter (where category = 'CLINKER'), 0) as clinker_qty
    from (
      select
        state_name,
        district_name,
        transporter,
        category,
        product_code,
        sum(qty) as qty_sum
      from normalized
      where upper(btrim(transporter)) <> 'NOT AVAILABLE'
      group by state_name, district_name, transporter, category, product_code
    ) x
    group by state_name, district_name, transporter
  )
  select
    (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'product_code', product_code,
            'product_name', product_name
          ) order by product_code
        ),
        '[]'::jsonb
      )
      from product_list
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'state', state_name,
            'district', district_name,
            'transporter', transporter,
            'cement_quantities', cement_quantities,
            'cement_total', cement_total,
            'clinker_qty', clinker_qty
          ) order by state_name, district_name, transporter
        )
        from row_matrix
      ),
      '[]'::jsonb
    ),
    (
      select jsonb_build_object(
        'cement_total', coalesce(sum(qty) filter (where category = 'CEMENT'), 0),
        'clinker_total', coalesce(sum(qty) filter (where category = 'CLINKER'), 0)
      )
      from normalized
    )
  into v_products, v_rows, v_totals;

  return jsonb_build_object(
    'report_date', p_date,
    'products', v_products,
    'rows', v_rows,
    'totals', v_totals
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.get_transporter_dispatch_report(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_fy_start date;
  v_cement jsonb;
  v_clinker jsonb;
  v_cement_total jsonb;
  v_clinker_total jsonb;
begin
  perform private.assert_viewer_date_access(p_date);
  if p_date is null then
    raise exception 'Select a valid report date';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.is_active
      and (
        p.role = 'admin'
        or p.role = 'uploader'
        or (
          p.role = 'viewer'
          and exists (
            select 1
            from private.viewer_report_permissions v
            where v.user_id = p.id
              and v.report_key = 'transporter_dispatch'
              and v.allowed
          )
        )
      )
  ) then
    raise exception 'Transporter-wise dispatch report permission required';
  end if;

  v_fy_start := make_date(
    case
      when extract(month from p_date) >= 4 then extract(year from p_date)::int
      else extract(year from p_date)::int - 1
    end,
    4, 1
  );

  with source_rows as (
    select
      d.dispatch_date as report_date,
      d.qty,
      coalesce(
        nullif(btrim(d.transporter_name), ''),
        nullif(btrim(d.transporter_code), ''),
        'Not Available'
      ) as raw_transporter
    from private.cement_dispatch_details d
    where d.dispatch_date between v_fy_start and p_date
      and not private.is_cancelled_dispatch_invoice(d.invoice_no)
  ),
  normalized as (
    select
      report_date,
      qty,
      case
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') then 'OWN'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') then 'PST'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') then 'PSTPL'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') then 'RVT'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') then 'SBT-K'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') then 'SBTP'
        when regexp_replace(upper(raw_transporter), '[^A-Z0-9]+', '', 'g')
          in ('SRILALITHATRANSPORT','SLT') then 'SLT'
        else raw_transporter
      end as transporter
    from source_rows
  ),
  grouped as (
    select
      transporter,
      coalesce(sum(qty) filter (where report_date = p_date), 0) as on_date_qty,
      coalesce(sum(qty) filter (
        where report_date >= date_trunc('month', p_date)::date
      ), 0) as mtd_qty,
      coalesce(sum(qty), 0) as ytd_qty
    from normalized
    group by transporter
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'transporter', transporter,
          'on_date_qty', on_date_qty,
          'mtd_qty', mtd_qty,
          'ytd_qty', ytd_qty
        ) order by transporter
      ) filter (where upper(btrim(transporter)) <> 'NOT AVAILABLE'),
      '[]'::jsonb
    ),
    jsonb_build_object(
      'on_date_qty', coalesce(sum(on_date_qty), 0),
      'mtd_qty', coalesce(sum(mtd_qty), 0),
      'ytd_qty', coalesce(sum(ytd_qty), 0)
    )
  into v_cement, v_cement_total
  from grouped;

  with source_rows as (
    select
      d.dispatch_date as report_date,
      d.qty,
      coalesce(nullif(btrim(d.transporter_code), ''), 'Not Available') as transporter_code
    from private.clinker_dispatch_invoices d
    where d.dispatch_date between v_fy_start and p_date
      and not private.is_cancelled_dispatch_invoice(d.invoice_no)
  ),
  grouped as (
    select
      transporter_code,
      coalesce(sum(qty) filter (where report_date = p_date), 0) as on_date_qty,
      coalesce(sum(qty) filter (
        where report_date >= date_trunc('month', p_date)::date
      ), 0) as mtd_qty,
      coalesce(sum(qty), 0) as ytd_qty
    from source_rows
    group by transporter_code
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'transporter_code', transporter_code,
          'on_date_qty', on_date_qty,
          'mtd_qty', mtd_qty,
          'ytd_qty', ytd_qty
        ) order by transporter_code
      ) filter (where upper(btrim(transporter_code)) <> 'NOT AVAILABLE'),
      '[]'::jsonb
    ),
    jsonb_build_object(
      'on_date_qty', coalesce(sum(on_date_qty), 0),
      'mtd_qty', coalesce(sum(mtd_qty), 0),
      'ytd_qty', coalesce(sum(ytd_qty), 0)
    )
  into v_clinker, v_clinker_total
  from grouped;

  return jsonb_build_object(
    'report_date', p_date,
    'fy_start', v_fy_start,
    'cement_rows', v_cement,
    'cement_totals', v_cement_total,
    'clinker_rows', v_clinker,
    'clinker_totals', v_clinker_total
  );
end
$function$;
