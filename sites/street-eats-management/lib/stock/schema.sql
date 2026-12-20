-- Stock kept by each branch. Items are never deleted: "removed" turns active off,
-- so the history stays.
create table if not exists stock_items (
  id uuid primary key default gen_random_uuid(),
  -- A branches.id, checked by the app.
  branch text not null,
  name text not null,
  category text not null,
  unit text not null,
  quantity numeric(12, 3) not null default 0 check (quantity >= 0),
  -- The item shows as low when the quantity is at or below this.
  reorder_level numeric(12, 3) not null default 0 check (reorder_level >= 0),
  unit_cost numeric(12, 2) check (unit_cost >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);

create unique index if not exists stock_items_name on stock_items (branch, lower(name)) where active;

-- Every change to an item: who, what and when.
create table if not exists stock_movements (
  id bigint generated always as identity primary key,
  item_id uuid not null references stock_items(id),
  kind text not null check (kind in ('opening', 'received', 'used', 'wasted', 'count', 'edited', 'removed', 'restored')),
  change numeric(12, 3) not null default 0,
  quantity_after numeric(12, 3) not null,
  -- The unit at the time, so old entries stay right if the unit is changed.
  unit text not null,
  note text not null default '',
  user_id uuid not null references users(id),
  at timestamptz not null default now()
);
create index if not exists stock_movements_item on stock_movements (item_id, id desc);
