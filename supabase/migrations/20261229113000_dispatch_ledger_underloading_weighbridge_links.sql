-- Enrich Dispatch Ledger from historical Under Loading and Weighbridge uploads.
-- Under Loading matches only by exact Pack Slip No.; Weighbridge Pass No. is populated
-- only when a vehicle/date pair resolves to exactly one distinct pass number.

create or replace function public.get_admin_dispatch_ledger(p_date_from date,p_date_to date,p_limit integer default 1000)
returns jsonb language plpgsql stable set search_path to ''
as $function$
declare v_rows jsonb; v_count integer; v_limit integer;
begin
  if not private.is_admin() then raise exception 'Active administrator access required' using errcode='42501'; end if;
  if p_date_from is null or p_date_to is null or p_date_from>p_date_to then raise exception 'Select a valid ledger date range'; end if;
  v_limit:=greatest(1,least(coalesce(p_limit,1000),1000));
  select count(*) into v_count from private.cement_dispatch_details d
    where not private.is_cancelled_dispatch_invoice(d.invoice_no) and d.dispatch_date between p_date_from and p_date_to;
  select coalesce(jsonb_agg(jsonb_build_object(
    'month',to_char(d.dispatch_date,'Mon-YYYY'),
    'bagbulk',case when upper(coalesce(d.product_code,'')) in ('OPC53B','PPCB') then 'Bulk' when upper(coalesce(d.product_code,''))='CLN' then 'Clinker' else 'Bag' end,
    'billtostatename',d.bill_to_state_name,'billtostatecode',d.bill_to_state_code,'invno',d.invoice_no,
    'dispatchdate',to_char(d.dispatch_date,'DD-MM-YYYY'),'customercode',d.customer_code,'customername',d.customer_name,
    'warehouse',d.warehouse,'itemcode',d.product_code,'qty',d.qty,'hsncode',d.hsn_code,'saleschannel',d.sales_channel,
    'ownregion',d.own_region,'owngstno',d.own_gst_no,'partyregion',d.party_region,'partygstno',d.party_gst_no,
    'taxablevalue',d.taxable_value,'cgst',d.cgst,'sgst',d.sgst,'igst',d.igst,'ugst',d.ugst,'totaltax',d.total_tax,
    'totalvalue',coalesce(d.total_value,d.invoice_amount),'transporter',coalesce(nullif(d.transporter,''),d.transporter_name,d.transporter_code),
    'vehicleno',d.vehicle_no,'shippingstate',coalesce(d.shipping_state,d.state_name),'truckno',u.truck_no,
    'district',coalesce(nullif(d.district_name,''),u.district_name),'oano',coalesce(nullif(d.oa_no,''),u.order_no),
    'date',to_char(d.dispatch_date,'DD-MM-YYYY'),'packslipno',d.packslip_no,
    'tradenontrade',case when upper(trim(coalesce(d.sales_channel,''))) in ('DLR','DTR','GODOWN') then 'Trade'
      when upper(trim(coalesce(d.sales_channel,''))) in ('INS','MSP') then 'Non-Trade' else null end,
    'pinno',case when upper(trim(coalesce(d.customer_code,'')))='A01573' then '522414' else e.destination_pin end,
    'distance',case when upper(trim(coalesce(d.customer_code,'')))='A01573' then '5 KM' else null end,
    'passno',wb.pass_no,'waybillno',e.ewaybill_no
  ) order by d.dispatch_date,d.invoice_no),'[]'::jsonb) into v_rows
  from (select d.* from private.cement_dispatch_details d
    where not private.is_cancelled_dispatch_invoice(d.invoice_no) and d.dispatch_date between p_date_from and p_date_to
    order by d.dispatch_date,d.invoice_no limit v_limit) d
  left join lateral (
    select e.destination_pin,e.ewaybill_no from private.dispatch_ewaybill_register e
    where upper(trim(e.invoice_no))=upper(trim(d.invoice_no))
    order by e.ewaybill_date desc nulls last,e.updated_at desc,e.ewaybill_no desc limit 1
  ) e on true
  left join lateral (
    select u.truck_no,nullif(u.source_payload->>'Districtname','') as district_name,
      nullif(u.source_payload->>'OrderNo','') as order_no
    from private.dispatch_under_loading_source_rows u
    where coalesce(trim(d.packslip_no),'')<>'' and upper(trim(u.packslip_no))=upper(trim(d.packslip_no))
    order by u.archived_at desc nulls last,u.source_row_number desc limit 1
  ) u on true
  left join lateral (
    select min(w.pass_no) as pass_no from (
      select pass_no from private.weighbridge_completed
      where upper(trim(vehicle_no))=upper(trim(d.vehicle_no)) and dc_date=d.dispatch_date and coalesce(trim(pass_no),'')<>''
      union all
      select pass_no from private.weighbridge_under_loading
      where upper(trim(vehicle_no))=upper(trim(d.vehicle_no)) and dc_date=d.dispatch_date and coalesce(trim(pass_no),'')<>''
    ) w having count(distinct w.pass_no)=1
  ) wb on true;
  return jsonb_build_object('total_count',v_count,'limit',v_limit,'rows',v_rows);
end
$function$;
