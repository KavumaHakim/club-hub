-- Only approved patrons change anyone's role or approval.
--
-- "Users can update their own profile" lets a member update every column of their own
-- row, role and status included, so any member could make themselves an approved
-- PATRON from the browser console and read what patrons read (hidden test cases among
-- it). Sign-ups also insert their own row, so a new account could start out approved.
--
-- This trigger keeps every other profile edit working (name, bio, avatar, badges,
-- streaks) and only stops a non-patron from changing role or status. Sign-ups still
-- insert themselves as PENDING members or PENDING patrons, as the app does now.
-- Statements run without a signed-in user (SQL editor, service role) are not affected.

create or replace function public.guard_user_role_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_approved_patron() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status is distinct from 'PENDING' then
      raise exception 'New accounts start as pending until a patron approves them.' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role or new.status is distinct from old.status then
    raise exception 'Only an approved patron can change a role or an approval.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_user_role_status() from public;
revoke all on function public.guard_user_role_status() from anon;
revoke all on function public.guard_user_role_status() from authenticated;

drop trigger if exists guard_user_role_status on public.users;
create trigger guard_user_role_status
  before insert or update on public.users
  for each row execute function public.guard_user_role_status();
