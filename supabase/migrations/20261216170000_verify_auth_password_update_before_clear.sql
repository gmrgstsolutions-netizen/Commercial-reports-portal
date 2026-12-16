-- Require an actual Supabase Auth user update (the password-change request) before clearing the first-login flag.
begin;

alter table public.profiles
  add column if not exists password_change_required_at timestamptz;

update public.profiles
   set password_change_required_at = now()
 where must_change_password is true
   and password_change_required_at is null;

create or replace function public.track_required_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.must_change_password is true and
     (tg_op = 'INSERT' or old.must_change_password is distinct from true) then
    new.password_change_required_at := now();
  elsif new.must_change_password is false then
    new.password_change_required_at := null;
  end if;
  return new;
end;
$function$;

drop trigger if exists profiles_track_required_password_change on public.profiles;
create trigger profiles_track_required_password_change
before insert or update of must_change_password on public.profiles
for each row execute function public.track_required_password_change();

create or replace function public.complete_initial_password_change()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_required_at timestamptz;
  v_auth_updated_at timestamptz;
begin
  if v_user_id is null then
    raise insufficient_privilege using message = 'A signed-in user is required.';
  end if;

  select p.password_change_required_at, u.updated_at
    into v_required_at, v_auth_updated_at
  from public.profiles p
  join auth.users u on u.id=p.id
  where p.id=v_user_id and p.is_active is true
    and p.must_change_password is true;

  if not found then
    if exists (select 1 from public.profiles where id=v_user_id and is_active is true and must_change_password is false) then
      return jsonb_build_object('success',true);
    end if;
    raise insufficient_privilege using message = 'Active profile or initial password-change state not found.';
  end if;

  if v_required_at is null or v_auth_updated_at is null or v_auth_updated_at <= v_required_at then
    raise insufficient_privilege using message = 'Update your Supabase login password before completing first login.';
  end if;

  update public.profiles set must_change_password=false where id=v_user_id and is_active is true;
  return jsonb_build_object('success',true);
end;
$function$;

revoke all on function public.complete_initial_password_change() from public, anon;
grant execute on function public.complete_initial_password_change() to authenticated;

commit;
