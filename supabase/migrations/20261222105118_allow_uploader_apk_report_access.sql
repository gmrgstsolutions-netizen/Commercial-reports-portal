create or replace function public.get_my_app_access()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  p public.profiles%rowtype;
  keys jsonb;
  app_perm record;
begin
  select * into p from public.profiles where id = (select auth.uid());

  if p.id is null or not p.is_active or p.role not in ('admin','viewer','uploader') then
    raise exception 'Active APK viewer, uploader or administrator access required'
      using errcode = '42501';
  end if;

  if p.role in ('admin','uploader') then
    keys='["product","under_loading","state","trade","invoice","monthly_yearly","weighbridge","scrap","scrap_invoice","weighbridge_transaction","clinker_customer","transporter_dispatch","transporter_day_wise","weighbridge_raw_material","attendance_register"]'::jsonb;

    return jsonb_build_object(
      'user_id',p.id,
      'name',coalesce(nullif(p.full_name,''),'Official User'),
      'role',p.role,
      'is_active',p.is_active,
      'must_change_password',p.must_change_password,
      'allowed_reports',keys,
      'date_access','all_dates',
      'allow_whatsapp',case when p.role='admin' then true else false end,
      'allow_csv',true
    );
  end if;

  select coalesce(jsonb_agg(report_key order by report_key),'[]'::jsonb)
  into keys
  from private.viewer_report_permissions
  where user_id = p.id and allowed;

  select date_access,allow_whatsapp,allow_csv,custom_from_date,custom_to_date
  into app_perm
  from private.viewer_app_permissions
  where user_id = p.id;

  return jsonb_build_object(
    'user_id',p.id,'name',coalesce(nullif(p.full_name,''),'Official User'),
    'role',p.role,'is_active',p.is_active,'must_change_password',p.must_change_password,
    'allowed_reports',keys,'date_access',coalesce(app_perm.date_access,'all_dates'),
    'allow_whatsapp',coalesce(app_perm.allow_whatsapp,true),'allow_csv',coalesce(app_perm.allow_csv,true),
    'custom_from_date',app_perm.custom_from_date,'custom_to_date',app_perm.custom_to_date
  );
end
$function$;
