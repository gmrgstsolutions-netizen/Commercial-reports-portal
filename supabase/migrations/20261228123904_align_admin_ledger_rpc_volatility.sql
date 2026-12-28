-- These wrappers call existing VOLATILE report RPCs (including the weighbridge
-- report's temporary-table reconciliation). Preserve their volatility semantics.
alter function public.get_admin_scrap_ledger(date,date,integer) volatile;
alter function public.get_admin_weighbridge_ledger(date,date) volatile;
