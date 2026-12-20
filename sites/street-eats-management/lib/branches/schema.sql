-- The branches and what they are called. The id is what users, stock, products
-- and sales store, so renaming a branch changes only its name. Branches are
-- closed, never deleted. "All" is not a branch: it means every one of them.
create table if not exists branches (
  id text primary key default gen_random_uuid()::text check (id <> 'All'),
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid references users(id)
);
create unique index if not exists branches_name on branches (lower(name));
