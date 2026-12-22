REVOKE EXECUTE ON FUNCTION public.get_clinker_customer_report(date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_transporter_dispatch_report(date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_transporter_day_wise_report(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_clinker_customer_report(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_transporter_dispatch_report(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_transporter_day_wise_report(date) TO authenticated, service_role;
