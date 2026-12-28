-- Product-wise monthly cement targets and achievement.
-- This migration is intentionally source-only until separately approved for Production.

create table if not exists private.cement_monthly_targets (
  month_start date not null,
  product_code text not null,
  target_qty numeric(14,2) not null default 0 check (target_qty >= 0),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint cement_monthly_targets_month_start_chk
    check (extract(day from month_start) = 1),
  constraint cement_monthly_targets_pkey primary key (month_start, product_code)
);

revoke all on private.cement_monthly_targets from anon, authenticated;

create or replace function public.get_cement_monthly_achievement(p_month_start date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_month_start date := coalesce(p_month_start, date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date);
  v_month_end date;
  v_achieved_to date;
  v_remaining_days integer;
  v_products jsonb;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active
  ) then
    raise exception 'Active account required';
  end if;

  if extract(day from v_month_start) <> 1 then
    raise exception 'Month start must be the first day of a month';
  end if;

  v_month_end := (v_month_start + interval '1 month - 1 day')::date;
  v_achieved_to := least(v_today, v_month_end);
  v_remaining_days := greatest(v_month_end - greatest(v_today, v_month_start - 1), 0);

  with product_list(product_code) as (
    values ('OPC53B'), ('OPC53H'), ('PPCB'), ('PPCH'), ('PPCL'), ('PPCSUPERL')
  ),
  achieved as (
    select upper(btrim(d.product_code)) product_code, sum(d.qty)::numeric(14,2) achieved_qty
    from private.cement_dispatch_details d
    where d.dispatch_date >= v_month_start
      and d.dispatch_date <= greatest(v_month_start - 1, v_achieved_to)
      and upper(btrim(d.product_code)) in ('OPC53B','OPC53H','PPCB','PPCH','PPCL','PPCSUPERL')
      and not exists (
        select 1
        from private.cancelled_dispatch_invoices x
        where upper(btrim(x.invoice_no)) = upper(btrim(d.invoice_no))
          and nullif(btrim(x.invoice_type), '') is not null
      )
    group by upper(btrim(d.product_code))
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'product_code', p.product_code,
      'target_qty', coalesce(t.target_qty, 0),
      'achieved_qty', coalesce(a.achieved_qty, 0),
      'achieved_percent', case when coalesce(t.target_qty,0) > 0
        then round(coalesce(a.achieved_qty,0) * 100 / t.target_qty, 2) else null end,
      'remaining_qty', greatest(coalesce(t.target_qty,0) - coalesce(a.achieved_qty,0), 0),
      'remaining_avg_per_day', case when v_remaining_days > 0
        then round(greatest(coalesce(t.target_qty,0) - coalesce(a.achieved_qty,0),0) / v_remaining_days, 2)
        else null end
    ) order by p.product_code
  ), '[]'::jsonb)
  into v_products
  from product_list p
  left join private.cement_monthly_targets t
    on t.month_start = v_month_start and t.product_code = p.product_code
  left join achieved a on a.product_code = p.product_code;

  return jsonb_build_object(
    'month_start', v_month_start,
    'month_end', v_month_end,
    'as_of_date', least(greatest(v_today, v_month_start), v_month_end),
    'remaining_calendar_days', v_remaining_days,
    'products', v_products
  );
end
$function$;

create or replace function public.admin_save_cement_monthly_targets(
  p_month_start date,
  p_targets jsonb
)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_item jsonb;
  v_code text;
  v_target numeric;
  v_count integer := 0;
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active and role = 'admin'
  ) then
    raise exception 'Administrator access required';
  end if;

  if p_month_start is null or extract(day from p_month_start) <> 1 then
    raise exception 'Month start must be the first day of a month';
  end if;
  if jsonb_typeof(p_targets) <> 'array' then
    raise exception 'Targets must be supplied as an array';
  end if;

  for v_item in select value from jsonb_array_elements(p_targets)
  loop
    v_code := upper(btrim(v_item->>'product_code'));
    if v_code not in ('OPC53B','OPC53H','PPCB','PPCH','PPCL','PPCSUPERL') then
      raise exception 'Unsupported cement product code: %', v_code;
    end if;
    begin
      v_target := (v_item->>'target_qty')::numeric;
    exception when others then
      raise exception 'Invalid monthly target for product %', v_code;
    end;
    if v_target is null or v_target < 0 then
      raise exception 'Monthly target cannot be negative or null for product %', v_code;
    end if;

    insert into private.cement_monthly_targets(month_start, product_code, target_qty, updated_by, updated_at)
    values (p_month_start, v_code, v_target, (select auth.uid()), now())
    on conflict (month_start, product_code)
    do update set target_qty = excluded.target_qty,
                  updated_by = excluded.updated_by,
                  updated_at = excluded.updated_at;
    v_count := v_count + 1;
  end loop;

  if v_count <> 6 or (
    select count(distinct upper(btrim(value->>'product_code')))
    from jsonb_array_elements(p_targets)
  ) <> 6 then
    raise exception 'Provide exactly one target for each of the six cement products';
  end if;
end
$function$;

revoke all on function public.get_cement_monthly_achievement(date) from public, anon;
grant execute on function public.get_cement_monthly_achievement(date) to authenticated;
revoke all on function public.admin_save_cement_monthly_targets(date, jsonb) from public, anon;
grant execute on function public.admin_save_cement_monthly_targets(date, jsonb) to authenticated;
