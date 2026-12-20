-- Menu items with their recipes, and what was sold. Run after the stock schema.
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  -- Each branch has its own, because the recipe uses that branch's stock.
  branch text not null,
  name text not null,
  category text not null,
  price numeric(12, 2) not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);
create unique index if not exists products_name on products (branch, lower(name)) where active;

create table if not exists product_ingredients (
  product_id uuid not null references products(id) on delete cascade,
  item_id uuid not null references stock_items(id),
  -- As typed (200 g); turned into the stock item's unit when sold.
  quantity numeric(12, 3) not null check (quantity > 0),
  unit text not null,
  primary key (product_id, item_id)
);

create table if not exists sales (
  id bigint generated always as identity primary key,
  branch text not null,
  total numeric(12, 2) not null check (total >= 0),
  payment text not null check (payment in ('cash', 'card', 'online')),
  -- Sent by the till, so pressing twice records one sale.
  token uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id),
  cancelled_at timestamptz,
  cancelled_by uuid references users(id)
);
create index if not exists sales_recent on sales (branch, created_at desc);

-- Name, price and cost are copied, so old sales do not change when a product does.
create table if not exists sale_lines (
  id bigint generated always as identity primary key,
  sale_id bigint not null references sales(id),
  product_id uuid not null references products(id),
  name text not null,
  category text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12, 2) not null,
  -- Ingredient cost of one, and whether every ingredient had a cost.
  unit_cost numeric(14, 4) not null,
  cost_complete boolean not null
);
create index if not exists sale_lines_sale on sale_lines (sale_id);

-- Set on stock changes made by a sale or by cancelling one.
alter table stock_movements add column if not exists sale_id bigint references sales(id);
create index if not exists stock_movements_sale on stock_movements (sale_id) where sale_id is not null;
