-- Home page carousel. lang null means the slide shows in every language.
create table if not exists home_slides (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('video', 'text')),
  video_id text,
  heading text,
  description text,
  lang text,
  visible boolean not null default true,
  position integer not null,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);
