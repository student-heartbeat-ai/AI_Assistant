-- Meetings, who is added to them, and who tried to join. Zoom holds the meeting
-- itself; zoom_meeting_id ties a row to it.
create table if not exists meetings (
  id uuid primary key default gen_random_uuid(), -- also the secret part of the join link
  zoom_meeting_id text unique,                   -- null only while Zoom is creating it
  title text not null,
  description text not null default '',
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 5 and 480),
  passcode_hash text not null,
  cancelled_at timestamptz,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists meeting_members (
  meeting_id uuid not null references meetings(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (meeting_id, user_id)
);
create index if not exists meeting_members_user on meeting_members (user_id);

create table if not exists meeting_join_attempts (
  id bigint generated always as identity primary key,
  meeting_id uuid not null references meetings(id) on delete cascade,
  name text not null,
  ip text not null,
  success boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists meeting_join_attempts_recent on meeting_join_attempts (meeting_id, at);

-- An encrypted copy of the passcode, so admins can read it again to send it on.
-- Joining is still checked against passcode_hash.
alter table meetings add column if not exists passcode_sealed text;
