alter table public.pp_employees
  drop constraint if exists pp_employees_staff_category_check;

alter table public.pp_employees
  add constraint pp_employees_staff_category_check
  check (
    staff_category = any (
      array[
        'Packer Operator'::text,
        'Loading Operator'::text,
        'Bulk Loading Operator'::text,
        'Belt Helper'::text,
        'Packing PLC Operator'::text,
        'Truck Loading Supervisor'::text,
        'Shift Incharge'::text,
        'Housekeeping Helper'::text
      ]
    )
  );

comment on constraint pp_employees_staff_category_check on public.pp_employees
  is 'Allowed Packing Plant employee staff categories, including Housekeeping Helper.';
