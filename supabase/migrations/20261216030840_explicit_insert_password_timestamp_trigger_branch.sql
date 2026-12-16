-- Avoid referencing OLD in an INSERT trigger branch. Preserve the original
-- timestamp semantics while making INSERT and UPDATE evaluation explicit.
create or replace function public.track_required_password_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.must_change_password is true then
      new.password_change_required_at := now();
    elsif new.must_change_password is false then
      new.password_change_required_at := null;
    end if;
  else
    if new.must_change_password is true
       and old.must_change_password is distinct from true then
      new.password_change_required_at := now();
    elsif new.must_change_password is false then
      new.password_change_required_at := null;
    end if;
  end if;
  return new;
end;
$function$;
