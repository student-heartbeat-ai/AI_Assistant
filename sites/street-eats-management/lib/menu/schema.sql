-- Menu setup: categories, choices for an item, pictures and tables. Run after the sales schema.
-- Items are the products already in the sales schema, with their recipes.
create table if not exists menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  -- Added by the demo data, so it can be removed with it.
  demo boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists menu_categories_name on menu_categories (lower(name));

-- Off while an item is not being sold for now. Removing a product is still "active".
alter table products add column if not exists available boolean not null default true;

create table if not exists product_images (
  product_id uuid primary key references products(id) on delete cascade,
  content_type text not null,
  data bytea not null,
  updated_at timestamptz not null default now()
);

-- Spice level, add-ons or removals that a customer can choose for an item.
-- They belong to a branch, because their recipes use that branch's stock.
create table if not exists option_groups (
  id uuid primary key default gen_random_uuid(),
  branch text not null,
  name text not null,
  purpose text not null check (purpose in ('spice', 'addon', 'removal')),
  multiple boolean not null default false,
  required boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);
create unique index if not exists option_groups_name on option_groups (branch, lower(name)) where active;

create table if not exists options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references option_groups(id) on delete cascade,
  name text not null,
  price numeric(12, 2) not null default 0 check (price >= 0),
  sort integer not null default 0
);
create index if not exists options_group on options (group_id, sort);

-- What choosing an option takes from stock, such as 1 more patty for a double patty.
create table if not exists option_ingredients (
  option_id uuid not null references options(id) on delete cascade,
  item_id uuid not null references stock_items(id),
  quantity numeric(12, 3) not null check (quantity > 0),
  unit text not null,
  primary key (option_id, item_id)
);

create table if not exists product_option_groups (
  product_id uuid not null references products(id) on delete cascade,
  group_id uuid not null references option_groups(id) on delete cascade,
  sort integer not null default 0,
  primary key (product_id, group_id)
);

create table if not exists dining_tables (
  id uuid primary key default gen_random_uuid(),
  branch text not null,
  name text not null,
  active boolean not null default true
);
create unique index if not exists dining_tables_name on dining_tables (branch, lower(name)) where active;
