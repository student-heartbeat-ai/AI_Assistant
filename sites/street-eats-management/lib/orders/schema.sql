-- Customers' orders, their payment and what each took from stock.
-- Run after the menu, sales and purchasing schemas. Names and prices are copied
-- onto each order, so later menu changes do not alter past orders.
create table if not exists orders (
  id bigint generated always as identity primary key,
  branch text not null,
  -- A short number that starts again each day in each branch.
  ticket integer not null,
  ticket_day date not null,
  type text not null check (type in ('dine_in', 'takeout', 'delivery')),
  table_name text not null default '',
  customer_name text not null default '',
  customer_phone text not null default '',
  note text not null default '',
  status text not null check (status in ('new', 'in_progress', 'completed', 'paid', 'cancelled')),
  status_at timestamptz not null default now(),
  -- Cooking has started: it was moved to In Progress at least once.
  cooked boolean not null default false,
  completed_at timestamptz,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  tax_rate numeric(6, 3) not null default 0,
  tax numeric(12, 2) not null default 0,
  total numeric(12, 2) not null check (total >= 0),
  -- Sent by the screen, so pressing twice saves one order.
  token uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id),
  cancelled_reason text,
  cancelled_at timestamptz,
  cancelled_by uuid references users(id)
);
create unique index if not exists orders_ticket on orders (branch, ticket_day, ticket);
create index if not exists orders_open on orders (branch, status);

create table if not exists order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id),
  product_id uuid not null references products(id),
  name text not null,
  category text not null,
  quantity integer not null check (quantity > 0),
  -- The menu price of one, and what its chosen options add to one.
  unit_price numeric(12, 2) not null,
  options_price numeric(12, 2) not null default 0,
  -- Ingredient cost of one, options included, and whether every ingredient had a cost.
  unit_cost numeric(14, 4) not null,
  cost_complete boolean not null,
  instructions text not null default ''
);
create index if not exists order_items_order on order_items (order_id);

create table if not exists order_item_options (
  id bigint generated always as identity primary key,
  order_item_id bigint not null references order_items(id),
  group_name text not null,
  purpose text not null check (purpose in ('spice', 'addon', 'removal')),
  name text not null,
  price numeric(12, 2) not null default 0
);
create index if not exists order_item_options_item on order_item_options (order_item_id);

-- Every change of status: who and when.
create table if not exists order_status_history (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders(id),
  from_status text,
  to_status text not null,
  reason text,
  user_id uuid not null references users(id),
  at timestamptz not null default now()
);
create index if not exists order_status_history_order on order_status_history (order_id, id);

create table if not exists order_payments (
  id bigint generated always as identity primary key,
  -- One payment for an order, so it cannot be paid twice.
  order_id bigint not null unique references orders(id),
  method text not null check (method in ('cash', 'card', 'online')),
  subtotal numeric(12, 2) not null,
  discount numeric(12, 2) not null default 0,
  discount_reason text not null default '',
  tax numeric(12, 2) not null default 0,
  -- Subtotal less discount, plus tax. The tip is on top of this.
  total numeric(12, 2) not null,
  tip numeric(12, 2) not null default 0,
  received numeric(12, 2) not null,
  change_given numeric(12, 2) not null default 0,
  paid_at timestamptz not null default now(),
  paid_by uuid not null references users(id)
);

-- A paid order becomes a sale. The sale's total is what the customer paid, tax and tip included.
alter table orders add column if not exists sale_id bigint references sales(id);
alter table sales add column if not exists order_id bigint references orders(id);
alter table sales add column if not exists discount numeric(12, 2) not null default 0;
alter table sales add column if not exists tax numeric(12, 2) not null default 0;
alter table sales add column if not exists tip numeric(12, 2) not null default 0;
-- The share of the order's discount that falls on this line.
alter table sale_lines add column if not exists discount numeric(12, 2) not null default 0;
-- Set on stock changes made by an order, or by cancelling one.
alter table stock_movements add column if not exists order_id bigint references orders(id);
create index if not exists stock_movements_order on stock_movements (order_id) where order_id is not null;
