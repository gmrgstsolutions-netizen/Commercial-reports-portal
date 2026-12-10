-- DRAFT ONLY — NOT APPLIED TO SUPABASE.
-- Purpose: additive storage for the new Commercial Reports portal.
-- Existing portal tables, RPCs, views, and data are not altered by this draft.
-- Review and approve before creating a real Supabase migration.

begin;

create table if not exists private.cement_dispatch_reconciliation_v1 (
  invoice_no text primary key,
  dispatch_date date not null,
  qty_mt numeric not null check (qty_mt >= 0),
  cement_source jsonb not null check (jsonb_typeof(cement_source) = 'object'),
  trade_non_trade_source jsonb not null check (jsonb_typeof(trade_non_trade_source) = 'object'),
  consolidated_source jsonb not null check (jsonb_typeof(consolidated_source) = 'object'),
  cement_source_file text,
  trade_non_trade_source_file text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid not null
);

alter table private.cement_dispatch_reconciliation_v1 enable row level security;
revoke all on table private.cement_dispatch_reconciliation_v1 from public, anon, authenticated;

create or replace function public.save_cement_dispatch_reconciliation_v1(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_count integer;
  v_saved integer;
begin
  if (select auth.uid()) is null
     or not exists (
       select 1
       from public.profiles
       where id = (select auth.uid())
         and is_active
         and role in ('admin', 'dispatch_uploader', 'uploader')
     ) then
    raise exception 'Dispatch uploader or administrator access required';
  end if;

  if jsonb_typeof(p_rows) <> 'array'
     or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload a batch of 1 to 500 reconciled Cement invoices';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as r(
      invoice_no text,
      dispatch_date date,
      qty_mt numeric,
      cement_source jsonb,
      trade_non_trade_source jsonb,
      consolidated_source jsonb
    )
    where length(coalesce(btrim(r.invoice_no), '')) not between 1 and 100
       or r.dispatch_date is null
       or r.qty_mt is null or r.qty_mt < 0
       or jsonb_typeof(r.cement_source) is distinct from 'object'
       or jsonb_typeof(r.trade_non_trade_source) is distinct from 'object'
       or jsonb_typeof(r.consolidated_source) is distinct from 'object'
  ) then
    raise exception 'Invalid reconciled invoice: invoice, date, non-negative MT quantity and all source objects are required';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as r(invoice_no text)
    group by upper(btrim(r.invoice_no))
    having count(*) > 1
  ) then
    raise exception 'Duplicate invoice number in reconciliation batch';
  end if;

  select count(*) into v_count from jsonb_to_recordset(p_rows) as r(invoice_no text);
  if v_count <> jsonb_array_length(p_rows) then
    raise exception 'Could not validate every invoice row';
  end if;

  insert into private.cement_dispatch_reconciliation_v1 (
    invoice_no, dispatch_date, qty_mt,
    cement_source, trade_non_trade_source, consolidated_source,
    cement_source_file, trade_non_trade_source_file, updated_by
  )
  select
    upper(btrim(r.invoice_no)), r.dispatch_date, r.qty_mt,
    r.cement_source, r.trade_non_trade_source, r.consolidated_source,
    nullif(btrim(r.cement_source_file), ''),
    nullif(btrim(r.trade_non_trade_source_file), ''),
    (select auth.uid())
  from jsonb_to_recordset(p_rows) as r(
    invoice_no text,
    dispatch_date date,
    qty_mt numeric,
    cement_source jsonb,
    trade_non_trade_source jsonb,
    consolidated_source jsonb,
    cement_source_file text,
    trade_non_trade_source_file text
  )
  on conflict (invoice_no) do update set
    dispatch_date = excluded.dispatch_date,
    qty_mt = excluded.qty_mt,
    cement_source = excluded.cement_source,
    trade_non_trade_source = excluded.trade_non_trade_source,
    consolidated_source = excluded.consolidated_source,
    cement_source_file = excluded.cement_source_file,
    trade_non_trade_source_file = excluded.trade_non_trade_source_file,
    updated_at = now(),
    updated_by = (select auth.uid());

  get diagnostics v_saved = row_count;
  return jsonb_build_object('submitted', v_count, 'saved_or_updated', v_saved);
end
$function$;

revoke all on function public.save_cement_dispatch_reconciliation_v1(jsonb) from public, anon;
grant execute on function public.save_cement_dispatch_reconciliation_v1(jsonb) to authenticated;

commit;

-- Important integration requirements before this draft can be promoted:
-- 1. Run through Supabase migration workflow and security review; do not apply this draft as-is.
-- 2. Add a separate authenticated read/report RPC that reads this v1 table and excludes
--    invoice_no values present in private.cancelled_dispatch_invoices.
-- 3. Ensure reports count qty_mt once per invoice and use dispatch_date for OD/MTD/YTD.
-- 4. Preserve original Cement and Trade/Non-Trade objects; consolidated_source is a
--    deterministic merge where Cement wins and Trade/Non-Trade fills only blanks.
-- 5. Validate actual file payload shape and JSONB numeric/date conversion against
--    real workbooks before any upload is enabled.
-- 6. Existing save_cement_dispatch_details and all old portal report RPCs remain unchanged.
