-- Read-only catalog audit for the Admin-only Ledgers review.
-- Run ONLY against an isolated review database with a read-only role.
-- Do not run against Production or the existing staging database.
-- This script reads PostgreSQL catalogs and information_schema only.
-- It does not create, alter, grant, revoke, update, or delete anything.

begin transaction read only;

-- A. Confirm role helper definitions and role predicates.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  pg_get_function_result(p.oid) as return_type,
  p.prosecdef as security_definer,
  pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where (n.nspname = 'private' and p.proname in ('is_admin','is_active_user'))
   or (n.nspname = 'public' and p.proname in (
     'get_invoice_wise_report_v2',
     'get_scrap_invoice_wise_report_v2',
     'get_weighbridge_transaction_report',
     'get_packing_bag_ledger',
     'get_packing_plant_stoppage_report',
     'get_packing_plant_performance_report',
     'get_packing_plant_daily_stoppage_report'
   ))
order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid);

-- B. Effective EXECUTE grants for relevant public functions.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  coalesce(grantee.rolname, 'PUBLIC') as grantee,
  x.privilege_type,
  x.is_grantable
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
left join pg_roles grantee on grantee.oid = x.grantee
where n.nspname = 'public'
  and p.proname in (
    'get_invoice_wise_report_v2',
    'get_scrap_invoice_wise_report_v2',
    'get_weighbridge_transaction_report',
    'get_packing_bag_ledger',
    'get_packing_plant_stoppage_report',
    'get_packing_plant_performance_report',
    'get_packing_plant_daily_stoppage_report'
  )
order by p.proname, arguments, grantee.rolname;

-- C. RLS status for every table directly read by the Ledgers workspace.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as force_rls,
  pg_get_userbyid(c.relowner) as table_owner
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r','p','v','m')
  and c.relname in (
    'pp_shifts',
    'pp_running_intervals',
    'pp_stoppages',
    'pp_daily_stoppage_reasons',
    'packing_plant_historical_stoppage_reason_daily',
    'packing_plant_grade_performance_daily',
    'packing_bag_types',
    'packing_bag_opening_balances',
    'packing_bag_receipts'
  )
order by c.relname;

-- D. All RLS policies on those tables, including USING and WITH CHECK.
select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'pp_shifts',
    'pp_running_intervals',
    'pp_stoppages',
    'pp_daily_stoppage_reasons',
    'packing_plant_historical_stoppage_reason_daily',
    'packing_plant_grade_performance_daily',
    'packing_bag_types',
    'packing_bag_opening_balances',
    'packing_bag_receipts'
  )
order by tablename, policyname;

-- E. Table privileges granted to API roles and PUBLIC.
select
  table_schema,
  table_name,
  grantee,
  privilege_type,
  is_grantable
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'pp_shifts',
    'pp_running_intervals',
    'pp_stoppages',
    'pp_daily_stoppage_reasons',
    'packing_plant_historical_stoppage_reason_daily',
    'packing_plant_grade_performance_daily',
    'packing_bag_types',
    'packing_bag_opening_balances',
    'packing_bag_receipts'
  )
order by table_name, grantee, privilege_type;

-- F. Table columns and types. Needed to build stable read-only ledger RPCs
-- without guessing column names or relationships.
select
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name in (
    'pp_shifts',
    'pp_running_intervals',
    'pp_stoppages',
    'pp_daily_stoppage_reasons',
    'packing_plant_historical_stoppage_reason_daily',
    'packing_plant_grade_performance_daily',
    'packing_bag_types',
    'packing_bag_opening_balances',
    'packing_bag_receipts'
  )
order by c.table_name, c.ordinal_position;

-- G. Foreign-key relationships for the Packing Plant ledger joins.
select
  con.conname as constraint_name,
  conrelid::regclass as source_table,
  pg_get_constraintdef(con.oid) as definition
from pg_constraint con
where con.contype = 'f'
  and con.conrelid in (
    'public.pp_shifts'::regclass,
    'public.pp_running_intervals'::regclass,
    'public.pp_stoppages'::regclass,
    'public.pp_daily_stoppage_reasons'::regclass,
    'public.packing_plant_historical_stoppage_reason_daily'::regclass,
    'public.packing_plant_grade_performance_daily'::regclass
  )
order by source_table::text, con.conname;

rollback;
