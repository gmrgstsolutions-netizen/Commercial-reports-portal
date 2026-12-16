-- Reject duplicate line keys inside one Scrap batch before INSERT .. ON CONFLICT.
-- This prevents PostgreSQL's "cannot affect row a second time" failure and
-- ensures a workbook cannot silently submit two competing versions of one line.
create or replace function public.save_scrap_sales(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  saved integer;
begin
  if not private.is_admin() then
    raise exception 'Administrator access required';
  end if;

  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Upload 1 to 500 scrap lines per batch';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as x(line_key text, invoice_no text, invoice_date date, item_code text, quantity numeric)
    where nullif(btrim(x.line_key), '') is null
       or nullif(btrim(x.invoice_no), '') is null
       or x.invoice_date is null
       or nullif(btrim(x.item_code), '') is null
       or x.quantity is null
       or x.quantity < 0
  ) then
    raise exception 'Each scrap row requires a line key, invoice number, date, item code and non-negative quantity';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_rows) as x(line_key text)
    group by btrim(line_key)
    having count(*) > 1
  ) then
    raise exception 'Duplicate Scrap line keys found in this workbook. Review repeated invoice/item rows before upload';
  end if;

  insert into private.scrap_sales(
    line_key, invoice_no, invoice_date, item_code, customer_code, customer_name,
    vehicle_no, destination_name, mandal_name, district_name, state_name,
    sales_channel, warehouse, quantity, basic_value, cgst, sgst, igst, tax,
    total_value, uploaded_at, uploaded_by
  )
  select
    btrim(x.line_key), upper(btrim(x.invoice_no)), x.invoice_date, upper(btrim(x.item_code)),
    coalesce(x.customer_code, ''), coalesce(x.customer_name, ''),
    coalesce(x.vehicle_no, ''), coalesce(x.destination_name, ''),
    coalesce(x.mandal_name, ''), coalesce(x.district_name, ''),
    coalesce(x.state_name, ''), coalesce(x.sales_channel, ''),
    coalesce(x.warehouse, ''), x.quantity,
    coalesce(x.basic_value, 0), coalesce(x.cgst, 0), coalesce(x.sgst, 0),
    coalesce(x.igst, 0), coalesce(x.tax, 0), coalesce(x.total_value, 0),
    now(), auth.uid()
  from jsonb_to_recordset(p_rows) as x(
    line_key text, invoice_no text, invoice_date date, item_code text,
    customer_code text, customer_name text, vehicle_no text,
    destination_name text, mandal_name text, district_name text,
    state_name text, sales_channel text, warehouse text, quantity numeric,
    basic_value numeric, cgst numeric, sgst numeric, igst numeric,
    tax numeric, total_value numeric
  )
  on conflict(line_key) do update set
    invoice_no=excluded.invoice_no, invoice_date=excluded.invoice_date,
    item_code=excluded.item_code, customer_code=excluded.customer_code,
    customer_name=excluded.customer_name, vehicle_no=excluded.vehicle_no,
    destination_name=excluded.destination_name, mandal_name=excluded.mandal_name,
    district_name=excluded.district_name, state_name=excluded.state_name,
    sales_channel=excluded.sales_channel, warehouse=excluded.warehouse,
    quantity=excluded.quantity, basic_value=excluded.basic_value,
    cgst=excluded.cgst, sgst=excluded.sgst, igst=excluded.igst,
    tax=excluded.tax, total_value=excluded.total_value,
    uploaded_at=now(), uploaded_by=auth.uid();

  get diagnostics saved = row_count;
  return jsonb_build_object('saved', saved);
end
$function$;

revoke all on function public.save_scrap_sales(jsonb) from public, anon;
grant execute on function public.save_scrap_sales(jsonb) to authenticated;
