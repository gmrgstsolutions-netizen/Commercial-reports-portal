-- Internal/session/security tables are managed only by guarded SECURITY DEFINER RPCs.
-- They intentionally have no direct authenticated/anon RLS policies. Remove broad
-- Data API table grants as defense in depth; table owners and service_role retain
-- their existing privileges. No rows are changed.
begin;

revoke all privileges on table
  public.app_login_security,
  public.app_report_activity,
  public.app_user_sessions,
  public.pp_auto_packer_cleaning_adjustments
from public, anon, authenticated;

do $verify$
begin
  if has_table_privilege('anon','public.app_login_security','select,insert,update,delete')
     or has_table_privilege('authenticated','public.app_login_security','select,insert,update,delete')
     or has_table_privilege('anon','public.app_report_activity','select,insert,update,delete')
     or has_table_privilege('authenticated','public.app_report_activity','select,insert,update,delete')
     or has_table_privilege('anon','public.app_user_sessions','select,insert,update,delete')
     or has_table_privilege('authenticated','public.app_user_sessions','select,insert,update,delete')
     or has_table_privilege('anon','public.pp_auto_packer_cleaning_adjustments','select,insert,update,delete')
     or has_table_privilege('authenticated','public.pp_auto_packer_cleaning_adjustments','select,insert,update,delete') then
    raise exception 'Internal table direct privileges remain after revocation';
  end if;
end
$verify$;

commit;
