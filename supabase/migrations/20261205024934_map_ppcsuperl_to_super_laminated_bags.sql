-- PPC Super Laminated bags: map PPCSUPERL dispatch to bag consumption.
-- Consumption = dispatched MT * 20 bags/MT; damages = round(consumption * 0.1%).
-- The shared packing_bag_usage_daily function applies actual-upload precedence
-- through 18-Nov-2026 and dispatch-derived fallback from 19-Nov-2026 onward.
-- No historical uploads, opening balances, receipts, or stored usage rows are changed.

do $$
declare
  v_rows integer;
begin
  update public.packing_bag_types
     set product_codes = array['PPCSUPERL']::text[],
         sales_channels = '{}'::text[],
         bags_per_mt = 20,
         damage_rate = 0.001,
         updated_at = now()
   where code = 'PPC_LAMINATED_SUPER';

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Expected exactly one PPC_LAMINATED_SUPER bag type; updated % rows', v_rows;
  end if;

  if exists (
    select 1
      from public.packing_bag_types
     where code <> 'PPC_LAMINATED_SUPER'
       and 'PPCSUPERL' = any(product_codes)
  ) then
    raise exception 'PPCSUPERL is already mapped to another packing bag type';
  end if;
end
$$;
