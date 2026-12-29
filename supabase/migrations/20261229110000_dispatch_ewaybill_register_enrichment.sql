-- E-waybill Register import and invoice-wise PIN / Waybill enrichment.
-- Applied to Production project arimgpcocnbuumwfxkmp on 2026-12-29.

create table if not exists private.dispatch_ewaybill_register (
  ewaybill_no text primary key,
  invoice_no text not null,
  ewaybill_date date,
  doc_date date,
  destination_pin text,
  to_gstin_info text,
  source_row_number integer,
  source_payload jsonb,
  source_file_name text,
  source_file_sha256 text,
  created_by uuid,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  constraint dispatch_ewaybill_destination_pin_chk check (destination_pin is null or destination_pin ~ '^[1-9][0-9]{5}$')
);
create index if not exists dispatch_ewaybill_invoice_lookup_idx
  on private.dispatch_ewaybill_register (upper(trim(invoice_no)), ewaybill_date desc, updated_at desc);
revoke all on table private.dispatch_ewaybill_register from public,anon;
grant select on table private.dispatch_ewaybill_register to authenticated;

create or replace function public.save_dispatch_ewaybill_register(p_rows jsonb,p_file_name text default null,p_file_sha256 text default null)
returns integer language plpgsql security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare saved integer;
begin
  if not exists(select 1 from public.profiles where id=(select auth.uid()) and is_active and role in ('admin','dispatch_uploader','uploader')) then
    raise exception 'Uploader or administrator access required';
  end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload a batch of 1 to 500 E-waybill records';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) as r(ewaybill_no text,invoice_no text,destination_pin text)
    where length(coalesce(trim(r.ewaybill_no),'')) not between 1 and 100
       or length(coalesce(trim(r.invoice_no),'')) not between 1 and 100
       or (nullif(trim(r.destination_pin),'') is not null and trim(r.destination_pin) !~ '^[1-9][0-9]{5}$')) then
    raise exception 'Invalid E-waybill register details';
  end if;
  insert into private.dispatch_ewaybill_register
    (ewaybill_no,invoice_no,ewaybill_date,doc_date,destination_pin,to_gstin_info,source_row_number,
     source_payload,source_file_name,source_file_sha256,created_by,updated_by,updated_at)
  select trim(r.ewaybill_no),upper(trim(r.invoice_no)),r.ewaybill_date,r.doc_date,
    nullif(trim(r.destination_pin),''),nullif(r.to_gstin_info,''),r.source_row_number,r.source_payload,
    left(coalesce(p_file_name,''),255),nullif(p_file_sha256,''),auth.uid(),auth.uid(),now()
  from jsonb_to_recordset(p_rows) as r(
    ewaybill_no text,invoice_no text,ewaybill_date date,doc_date date,destination_pin text,
    to_gstin_info text,source_row_number integer,source_payload jsonb
  )
  on conflict(ewaybill_no) do update set
    invoice_no=excluded.invoice_no,
    ewaybill_date=coalesce(excluded.ewaybill_date,private.dispatch_ewaybill_register.ewaybill_date),
    doc_date=coalesce(excluded.doc_date,private.dispatch_ewaybill_register.doc_date),
    destination_pin=coalesce(excluded.destination_pin,private.dispatch_ewaybill_register.destination_pin),
    to_gstin_info=coalesce(excluded.to_gstin_info,private.dispatch_ewaybill_register.to_gstin_info),
    source_row_number=coalesce(excluded.source_row_number,private.dispatch_ewaybill_register.source_row_number),
    source_payload=coalesce(excluded.source_payload,private.dispatch_ewaybill_register.source_payload),
    source_file_name=coalesce(nullif(excluded.source_file_name,''),private.dispatch_ewaybill_register.source_file_name),
    source_file_sha256=coalesce(excluded.source_file_sha256,private.dispatch_ewaybill_register.source_file_sha256),
    updated_by=auth.uid(),updated_at=now();
  get diagnostics saved=row_count;
  return saved;
end
$function$;
revoke all on function public.save_dispatch_ewaybill_register(jsonb,text,text) from public,anon;
grant execute on function public.save_dispatch_ewaybill_register(jsonb,text,text) to authenticated;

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
    'pinno',case when upper(trim(coalesce(d.customer_code,'')))='A01573' then '522414' else e.destination_pin end,
    'distance',case when upper(trim(coalesce(d.customer_code,'')))='A01573' then '5 KM' else null end,
    'passno',null,'waybillno',e.ewaybill_no
  ) order by d.dispatch_date,d.invoice_no),'[]'::jsonb) into v_rows
  from (select d.* from private.cement_dispatch_details d
    where not private.is_cancelled_dispatch_invoice(d.invoice_no) and d.dispatch_date between p_date_from and p_date_to
    order by d.dispatch_date,d.invoice_no limit v_limit) d
  left join lateral (
    select e.destination_pin,e.ewaybill_no from private.dispatch_ewaybill_register e
    where upper(trim(e.invoice_no))=upper(trim(d.invoice_no))
    order by e.ewaybill_date desc nulls last,e.updated_at desc,e.ewaybill_no desc limit 1
  ) e on true;
  return jsonb_build_object('total_count',v_count,'limit',v_limit,'rows',v_rows);
end
$function$;
