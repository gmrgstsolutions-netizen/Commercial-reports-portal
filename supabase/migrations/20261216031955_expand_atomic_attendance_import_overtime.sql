-- Atomic, insert-only attendance workbook import for the general uploader.
-- Administrator replacement/upsert remains on the existing administrator-only path.
create or replace function public.import_pp_attendance_batch(
  p_rows jsonb,
  p_expected_count integer
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_count integer;
  v_distinct integer;
  v_invalid integer;
  v_inserted integer;
begin
  if v_user_id is null or not exists (
    select 1 from public.profiles p
     where p.id = v_user_id and p.is_active = true
       and p.role in ('admin', 'uploader')
  ) then
    raise exception 'Active administrator or attendance uploader access required';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Attendance rows must be a JSON array';
  end if;
  if p_expected_count is null or p_expected_count < 1 then
    raise exception 'Expected attendance row count must be positive';
  end if;

  with parsed as (
    select * from jsonb_to_recordset(p_rows) as x(
      business_date date, shift_code text, employee_id uuid, overtime_hours numeric
    )
  )
  select count(*),
         count(distinct (business_date, shift_code, employee_id)),
         count(*) filter (where business_date is null
           or business_date > (pg_catalog.now() at time zone 'Asia/Kolkata')::date
           or shift_code is null
           or shift_code not in ('A', 'B', 'C', 'G')
           or employee_id is null
           or coalesce(overtime_hours,0) < 0)
    into v_count, v_distinct, v_invalid
    from parsed;

  if v_count <> p_expected_count or v_count <> v_distinct or v_count = 0 then
    raise exception 'Attendance count or duplicate-key validation failed (received %, distinct %, expected %)',
      v_count, v_distinct, p_expected_count;
  end if;
  if v_invalid > 0 then
    raise exception 'Attendance rows contain invalid dates, shifts or employee IDs';
  end if;
  if exists (
    with parsed as (
      select * from jsonb_to_recordset(p_rows) as x(
        business_date date, shift_code text, employee_id uuid, overtime_hours numeric
      )
    )
    select 1 from parsed r
    left join public.pp_employees e on e.id = r.employee_id and e.is_active = true
    where e.id is null
  ) then
    raise exception 'Attendance includes an inactive or unknown employee';
  end if;
  if exists (
    with parsed as (
      select * from jsonb_to_recordset(p_rows) as x(
        business_date date, shift_code text, employee_id uuid, overtime_hours numeric
      )
    )
    select 1 from parsed r
    join public.pp_attendance a
      on a.business_date = r.business_date
     and a.shift_code = r.shift_code
     and a.employee_id = r.employee_id
  ) then
    raise exception 'Attendance already exists for one or more employee/date/shift rows; only an administrator can replace records';
  end if;

  with parsed as (
    select * from jsonb_to_recordset(p_rows) as x(
      business_date date, shift_code text, employee_id uuid, overtime_hours numeric
    )
  ),
  classified as (
    select r.business_date, r.shift_code, r.employee_id, r.overtime_hours,
      case when exists (
        select 1 from public.pp_holidays h
         where h.holiday_date = r.business_date and h.is_active = true
      ) and (
        select count(distinct a.business_date)
          from public.pp_attendance a
         where a.employee_id = r.employee_id
           and a.business_date >= date_trunc('month', r.business_date)::date
           and a.business_date < r.business_date
           and a.attendance_status = 'present'
           and a.duty_classification = 'actual_duty'
      ) >= 7 then 'extra_duty' else 'actual_duty' end as duty_classification
    from parsed r
  )
  insert into public.pp_attendance (
    business_date, shift_code, employee_id, attendance_status,
    duty_classification, created_by, overtime_hours
  )
  select c.business_date, c.shift_code, c.employee_id, 'present',
         c.duty_classification, v_user_id, coalesce(c.overtime_hours,0)
    from classified c;

  get diagnostics v_inserted = row_count;
  if v_inserted <> p_expected_count then
    raise exception 'Attendance insert verification failed: expected %, inserted %',
      p_expected_count, v_inserted;
  end if;
  return v_inserted;
end;
$function$;

revoke all on function public.import_pp_attendance_batch(jsonb, integer) from public, anon;
grant execute on function public.import_pp_attendance_batch(jsonb, integer) to authenticated;
