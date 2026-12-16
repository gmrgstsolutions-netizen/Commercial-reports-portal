-- The cancellation filter in get_transporter_day_wise_report resolves the
-- invoice through a fallback Cement lookup when line_key is unavailable.
-- Include invoice_no in that lateral projection for the filter to compile.
do $patch$
declare
  v_def text;
  v_old text := $old$select d.transporter_name,d.state_name,d.district_name
     from private.cement_dispatch_details d
     where dl.invoice_no is null and d.invoice_no=s.source_ref$old$;
  v_new text := $new$select d.invoice_no,d.transporter_name,d.state_name,d.district_name
     from private.cement_dispatch_details d
     where dl.invoice_no is null and d.invoice_no=s.source_ref$new$;
begin
  select pg_get_functiondef('public.get_transporter_day_wise_report(date)'::regprocedure) into v_def;
  if position(v_new in v_def)>0 then return; end if;
  if position(v_old in v_def)=0 then raise exception 'Expected transporter fallback invoice lookup not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;
end
$patch$;
