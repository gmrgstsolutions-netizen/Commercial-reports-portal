-- READ-ONLY Production dashboard source regression checks.
-- Safe SELECT-only diagnostics; do not use this file to apply any changes.
-- Expected on the audited 20-Dec-2026 snapshot:
-- * report_uploads timestamp is older than dedicated current dispatch sources.
-- * live banner function currently references report_uploads only for dispatch.
-- * live bag helper still references report_saved_lines.
-- * live clinker customer helper still references report_saved_lines.
-- * no pp_shifts row exists for 20-Dec-2026.

-- 1) Compare the upload-banner timestamp sources.
select 'report_uploads' as source,count(*) as row_count,max(uploaded_at) as latest_at
from public.report_uploads
union all
select 'cement_dispatch_details',count(*),max(updated_at)
from private.cement_dispatch_details
union all
select 'clinker_dispatch_invoices',count(*),max(imported_at)
from private.clinker_dispatch_invoices
union all
select 'dispatch_under_loading_current',count(*),max(uploaded_at)
from private.dispatch_under_loading_current;

-- 2) Inspect the currently installed read paths (true means the body contains the source).
select
  'get_latest_data_upload_details' as function_name,
  position('report_uploads' in pg_get_functiondef('public.get_latest_data_upload_details()'::regprocedure))>0 as reads_upload_log,
  position('cement_dispatch_details' in pg_get_functiondef('public.get_latest_data_upload_details()'::regprocedure))>0 as reads_current_cement,
  position('clinker_dispatch_invoices' in pg_get_functiondef('public.get_latest_data_upload_details()'::regprocedure))>0 as reads_current_clinker
union all
select
  'packing_bag_usage_daily',
  position('report_saved_lines' in pg_get_functiondef('private.packing_bag_usage_daily(date,date)'::regprocedure))>0,
  position('cement_dispatch_details' in pg_get_functiondef('private.packing_bag_usage_daily(date,date)'::regprocedure))>0,
  false
union all
select
  'clinker_customer_report_data',
  position('report_saved_lines' in pg_get_functiondef('private.clinker_customer_report_data(date)'::regprocedure))>0,
  false,
  position('clinker_dispatch_invoices' in pg_get_functiondef('private.clinker_customer_report_data(date)'::regprocedure))>0;

-- 3) Confirm the latest bag usage upload date and the latest cement dispatch date.
select
  (select max(usage_date) from public.packing_bag_usage_uploads) as latest_actual_usage_upload_date,
  (select max(dispatch_date) from private.cement_dispatch_details) as latest_cement_dispatch_date;

-- 4) Verify whether a shift record exists for the date whose packer-wise
-- production allocation is required. A zero-row result means no valid shift
-- record exists for that date; do not infer a packer-wise production split.
select business_date,shift_code,count(*) as shift_rows
from public.pp_shifts
where business_date between date '2026-12-17' and date '2026-12-20'
group by business_date,shift_code
order by business_date,shift_code;
