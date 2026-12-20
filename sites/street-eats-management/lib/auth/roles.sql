-- The roles the users table allows. Safe to run again: it only changes the rule when it is missing a role.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'users'::regclass and conname = 'users_role_check' and pg_get_constraintdef(oid) like '%kitchen%'
  ) then
    alter table users drop constraint if exists users_role_check;
    alter table users add constraint users_role_check check (role in ('owner', 'admin', 'manager', 'accountant', 'cashier', 'kitchen', 'staff'));
  end if;
end $$;
