-- Production Dispatch Ledger source-field expansion.
-- Applied to Production project arimgpcocnbuumwfxkmp on 2026-12-29.
-- Adds nullable source columns so existing historical rows and upload behavior remain intact.

alter table private.cement_dispatch_details
  add column if not exists customer_code text,
  add column if not exists bill_to_state_name text,
  add column if not exists bill_to_state_code text,
  add column if not exists hsn_code text,
  add column if not exists own_region text,
  add column if not exists own_gst_no text,
  add column if not exists party_region text,
  add column if not exists party_gst_no text,
  add column if not exists ugst numeric,
  add column if not exists shipping_state text,
  add column if not exists transporter text,
  add column if not exists source_row_number integer,
  add column if not exists source_payload jsonb;

create or replace function public.save_cement_dispatch_details(p_rows jsonb)
returns integer language plpgsql security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare saved integer;
begin
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('admin','dispatch_uploader','uploader')) then
    raise exception 'Uploader or administrator access required';
  end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload a batch of 1 to 500 cement invoice details';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) as r(invoice_no text,qty numeric)
    where length(coalesce(trim(r.invoice_no),'')) not between 1 and 100 or r.qty is null or r.qty<0) then
    raise exception 'Invalid cement invoice details';
  end if;

  insert into private.cement_dispatch_details
    (invoice_no,dispatch_date,customer_name,warehouse,product_code,sales_channel,oa_no,packslip_no,
     vehicle_no,state_name,district_name,transporter_code,transporter_name,qty,invoice_amount,
     taxable_value,igst,cgst,sgst,total_tax,total_value,line_key,updated_by,
     customer_code,bill_to_state_name,bill_to_state_code,hsn_code,own_region,own_gst_no,
     party_region,party_gst_no,ugst,shipping_state,transporter,source_row_number,source_payload)
  select upper(trim(r.invoice_no)),r.dispatch_date,
    left(coalesce(nullif(trim(r.customer_name),''),nullif(trim(r.warehouse),''),''),250),
    left(coalesce(r.warehouse,''),100),left(coalesce(r.product_code,''),100),left(coalesce(r.sales_channel,''),100),
    left(coalesce(r.oa_no,''),100),left(coalesce(r.packslip_no,''),100),left(coalesce(r.vehicle_no,''),100),
    left(coalesce(r.state_name,''),100),left(coalesce(r.district_name,''),100),
    left(coalesce(r.transporter_code,''),100),left(coalesce(r.transporter_name,''),200),
    r.qty,coalesce(r.invoice_amount,r.total_value),r.taxable_value,r.igst,r.cgst,r.sgst,r.total_tax,
    coalesce(r.total_value,r.invoice_amount),left(coalesce(r.line_key,''),300),auth.uid(),
    nullif(left(trim(coalesce(r.customer_code,'')),100),''),
    nullif(left(trim(coalesce(r.bill_to_state_name,'')),150),''),
    nullif(left(trim(coalesce(r.bill_to_state_code,'')),30),''),
    nullif(left(trim(coalesce(r.hsn_code,'')),30),''),
    nullif(left(trim(coalesce(r.own_region,'')),150),''),
    nullif(left(trim(coalesce(r.own_gst_no,'')),30),''),
    nullif(left(trim(coalesce(r.party_region,'')),150),''),
    nullif(left(trim(coalesce(r.party_gst_no,'')),30),''),
    r.ugst,nullif(left(trim(coalesce(r.shipping_state,'')),150),''),
    nullif(left(trim(coalesce(r.transporter,'')),200),''),r.source_row_number,r.source_payload
  from jsonb_to_recordset(p_rows) as r(
    invoice_no text,dispatch_date date,customer_name text,warehouse text,product_code text,sales_channel text,
    oa_no text,packslip_no text,vehicle_no text,state_name text,district_name text,transporter_code text,
    transporter_name text,qty numeric,invoice_amount numeric,taxable_value numeric,igst numeric,cgst numeric,
    sgst numeric,total_tax numeric,total_value numeric,line_key text,customer_code text,
    bill_to_state_name text,bill_to_state_code text,hsn_code text,own_region text,own_gst_no text,
    party_region text,party_gst_no text,ugst numeric,shipping_state text,transporter text,
    source_row_number integer,source_payload jsonb
  )
  on conflict(invoice_no) do update set
    dispatch_date=excluded.dispatch_date,
    customer_name=coalesce(nullif(excluded.customer_name,''),private.cement_dispatch_details.customer_name),
    warehouse=coalesce(nullif(excluded.warehouse,''),private.cement_dispatch_details.warehouse),
    product_code=coalesce(nullif(excluded.product_code,''),private.cement_dispatch_details.product_code),
    sales_channel=coalesce(nullif(excluded.sales_channel,''),private.cement_dispatch_details.sales_channel),
    oa_no=coalesce(nullif(excluded.oa_no,''),private.cement_dispatch_details.oa_no),
    packslip_no=coalesce(nullif(excluded.packslip_no,''),private.cement_dispatch_details.packslip_no),
    vehicle_no=coalesce(nullif(excluded.vehicle_no,''),private.cement_dispatch_details.vehicle_no),
    state_name=coalesce(nullif(excluded.state_name,''),private.cement_dispatch_details.state_name),
    district_name=coalesce(nullif(excluded.district_name,''),private.cement_dispatch_details.district_name),
    transporter_code=coalesce(nullif(excluded.transporter_code,''),private.cement_dispatch_details.transporter_code),
    transporter_name=coalesce(nullif(excluded.transporter_name,''),private.cement_dispatch_details.transporter_name),
    qty=excluded.qty,invoice_amount=excluded.invoice_amount,
    taxable_value=coalesce(excluded.taxable_value,private.cement_dispatch_details.taxable_value),
    igst=coalesce(excluded.igst,private.cement_dispatch_details.igst),
    cgst=coalesce(excluded.cgst,private.cement_dispatch_details.cgst),
    sgst=coalesce(excluded.sgst,private.cement_dispatch_details.sgst),
    total_tax=coalesce(excluded.total_tax,private.cement_dispatch_details.total_tax),
    total_value=coalesce(excluded.total_value,private.cement_dispatch_details.total_value),
    line_key=coalesce(nullif(excluded.line_key,''),private.cement_dispatch_details.line_key),
    customer_code=coalesce(nullif(excluded.customer_code,''),private.cement_dispatch_details.customer_code),
    bill_to_state_name=coalesce(nullif(excluded.bill_to_state_name,''),private.cement_dispatch_details.bill_to_state_name),
    bill_to_state_code=coalesce(nullif(excluded.bill_to_state_code,''),private.cement_dispatch_details.bill_to_state_code),
    hsn_code=coalesce(nullif(excluded.hsn_code,''),private.cement_dispatch_details.hsn_code),
    own_region=coalesce(nullif(excluded.own_region,''),private.cement_dispatch_details.own_region),
    own_gst_no=coalesce(nullif(excluded.own_gst_no,''),private.cement_dispatch_details.own_gst_no),
    party_region=coalesce(nullif(excluded.party_region,''),private.cement_dispatch_details.party_region),
    party_gst_no=coalesce(nullif(excluded.party_gst_no,''),private.cement_dispatch_details.party_gst_no),
    ugst=coalesce(excluded.ugst,private.cement_dispatch_details.ugst),
    shipping_state=coalesce(nullif(excluded.shipping_state,''),private.cement_dispatch_details.shipping_state),
    transporter=coalesce(nullif(excluded.transporter,''),private.cement_dispatch_details.transporter),
    source_row_number=coalesce(excluded.source_row_number,private.cement_dispatch_details.source_row_number),
    source_payload=coalesce(excluded.source_payload,private.cement_dispatch_details.source_payload),
    updated_at=now(),updated_by=auth.uid();

  get diagnostics saved=row_count;
  return saved;
end
$function$;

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
    'vehicleno',d.vehicle_no,'shippingstate',coalesce(d.shipping_state,d.state_name),'truckno',null,
    'district',d.district_name,'oano',d.oa_no,'date',to_char(d.dispatch_date,'DD-MM-YYYY'),'packslipno',d.packslip_no,
    'tradenontrade',case when upper(trim(coalesce(d.sales_channel,''))) in ('DLR','DTR','GODOWN') then 'Trade'
      when upper(trim(coalesce(d.sales_channel,''))) in ('INS','MSP') then 'Non-Trade' else null end,
    'pinno',case when upper(trim(coalesce(d.customer_code,'')))='A01573' then '522414' else null end,
    'distance',case when upper(trim(coalesce(d.customer_code,'')))='A01573' then '5 KM' else null end,
    'passno',null,'waybillno',null
  ) order by d.dispatch_date,d.invoice_no),'[]'::jsonb) into v_rows
  from (select d.* from private.cement_dispatch_details d
    where not private.is_cancelled_dispatch_invoice(d.invoice_no) and d.dispatch_date between p_date_from and p_date_to
    order by d.dispatch_date,d.invoice_no limit v_limit) d;
  return jsonb_build_object('total_count',v_count,'limit',v_limit,'rows',v_rows);
end
$function$;
