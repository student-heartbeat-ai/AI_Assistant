-- Voice commands: one row for every spoken command, kept whether it was
-- confirmed or cancelled. The recording itself is never stored; only the
-- words it was turned into. Run after the sign-in, orders, purchasing and accounting schemas.
create table if not exists voice_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id),
  branch text,
  created_at timestamptz not null default now(),
  -- The language of the speech: en or ur.
  language text not null default 'en',
  -- How the recorder was set when the words were written down: auto or ur.
  heard_as text not null default 'auto',
  transcript text not null,
  -- order, purchase, sale, expense or unknown.
  action text not null default 'unknown',
  -- What the assistant understood, before any correction.
  understood jsonb,
  -- What the user confirmed, after any correction.
  confirmed jsonb,
  -- analyzed: waiting or left unconfirmed; confirmed; cancelled; denied: the role may not do it; failed.
  status text not null default 'analyzed' check (status in ('analyzed', 'confirmed', 'cancelled', 'denied', 'failed')),
  -- The record it created: order, purchase, sale or expense, with its id.
  result_kind text,
  result_id text,
  error text,
  analyses integer not null default 0,
  finished_at timestamptz
);
create index if not exists voice_commands_user on voice_commands (user_id, created_at desc);
