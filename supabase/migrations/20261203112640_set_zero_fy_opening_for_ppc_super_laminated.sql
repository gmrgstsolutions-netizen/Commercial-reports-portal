-- PPC Super Laminated bags were introduced after the FY opening date and had no stock before their first receipt.
-- Set an explicit zero opening balance so historical reports do not show "Not Set" or null grand totals.
insert into public.packing_bag_opening_balances
  (bag_type_id, financial_year_start, quantity, created_by)
select b.id, date '2026-04-01', 0,
       (select o.created_by from public.packing_bag_opening_balances o
        where o.financial_year_start=date '2026-04-01'
        order by o.created_at limit 1)
from public.packing_bag_types b
where b.code='PPC_LAMINATED_SUPER'
on conflict (bag_type_id, financial_year_start) do nothing;
