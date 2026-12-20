create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username = lower(username)),
  name text not null,
  password_hash text not null,
  -- The allowed roles are kept up to date by lib/auth/roles.sql.
  role text not null check (role in ('owner', 'admin', 'manager', 'staff')),
  -- "All" or a branches.id, checked by the app.
  branch text not null default 'All',
  active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references users(id)
);

-- There can only ever be one Owner.
create unique index if not exists users_one_owner on users (role) where role = 'owner';

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_user on sessions (user_id);

create table if not exists login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  ip text not null,
  success boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists login_attempts_recent on login_attempts (username, at);
