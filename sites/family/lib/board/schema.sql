create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  plan_date date not null,
  plan_time time not null,
  everyone boolean not null default false,
  done boolean not null default false,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);
create index if not exists plans_date on plans (plan_date);

create table if not exists plan_people (
  plan_id uuid not null references plans(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  primary key (plan_id, user_id)
);

create table if not exists chores (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  user_id uuid not null references users(id) on delete cascade,
  chore_date date not null,
  daily boolean not null default false,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now()
);

-- One row for each day a chore was ticked.
create table if not exists chore_done (
  chore_id uuid not null references chores(id) on delete cascade,
  done_date date not null,
  marked_by uuid not null references users(id),
  primary key (chore_id, done_date)
);

-- Stars a parent gave a child. Weeks are worked out from awarded_on.
create table if not exists star_awards (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references users(id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  note text not null default '' check (char_length(note) <= 80),
  awarded_on date not null,
  given_by uuid not null references users(id),
  created_at timestamptz not null default now()
);
create index if not exists star_awards_date on star_awards (awarded_on);

-- One row: the reward the family is working towards.
create table if not exists star_goal (
  only_row boolean primary key default true check (only_row),
  stars integer not null check (stars between 1 and 200),
  reward text not null check (char_length(reward) between 1 and 60),
  updated_by uuid not null references users(id),
  updated_at timestamptz not null default now()
);

-- Family board messages. The page shows the last seven days.
create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 1 and 200),
  user_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists notes_recent on notes (created_at);
