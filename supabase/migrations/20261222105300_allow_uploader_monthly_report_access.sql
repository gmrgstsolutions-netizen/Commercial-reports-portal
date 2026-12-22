create or replace function private.assert_viewer_month_access(p_month date)
returns void
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  bounds record;
  month_start date;
  month_end date;
  v_role text;
begin
  select p.role into v_role
  from public.profiles p
  where p.id=(select auth.uid()) and p.is_active;

  if v_role is null or v_role not in ('admin','viewer','uploader') then
    raise exception 'Active viewer, uploader or administrator access required'
      using errcode='42501';
  end if;

  -- Active administrators and uploaders have unrestricted read-only report dates.
  if v_role in ('admin','uploader') then
    return;
  end if;

  if p_month is null then
    raise exception 'Select a valid report month';
  end if;

  select * into bounds from private.viewer_date_bounds();
  month_start:=date_trunc('month',p_month)::date;
  month_end:=(month_start+interval '1 month-1 day')::date;

  if (bounds.min_date is not null and month_start<bounds.min_date)
     or (bounds.max_date is not null and month_end>bounds.max_date) then
    raise exception 'This monthly report requires date access covering the full month';
  end if;
end
$function$;
