-- Suppliers, what was bought from them and what was paid. Run after the stock schema.
create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null default '',
  -- Days to pay a credit purchase. Empty means cash only.
  credit_days integer check (credit_days between 0 and 365),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);
create unique index if not exists suppliers_name on suppliers (lower(name));

-- "ordered" is waiting to arrive. A market buy is recorded as already received.
create table if not exists purchases (
  id bigint generated always as identity primary key,
  branch text not null,
  supplier_id uuid references suppliers(id),
  status text not null check (status in ('ordered', 'received', 'cancelled')),
  payment text not null check (payment in ('cash', 'credit')),
  due_date date,
  note text not null default '',
  -- Sent by the form, so pressing twice records one purchase.
  token uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id),
  received_at timestamptz,
  received_by uuid references users(id),
  cancelled_at timestamptz,
  cancelled_by uuid references users(id),
  check (payment = 'cash' or supplier_id is not null)
);
create index if not exists purchases_recent on purchases (branch, status, id desc);

create table if not exists purchase_lines (
  id bigint generated always as identity primary key,
  purchase_id bigint not null references purchases(id),
  item_id uuid not null references stock_items(id),
  name text not null,
  unit text not null,
  -- What was ordered until it arrives, then what arrived.
  quantity numeric(12, 3) not null check (quantity >= 0),
  -- Total paid for the line. Null on an order with no price yet.
  amount numeric(12, 2) check (amount >= 0),
  -- The item's average cost before and after, so a cancellation can restore it.
  cost_before numeric(12, 2),
  cost_after numeric(12, 2)
);
create index if not exists purchase_lines_purchase on purchase_lines (purchase_id);

-- All money paid to suppliers. A cash purchase gets one when it is received.
create table if not exists supplier_payments (
  id bigint generated always as identity primary key,
  purchase_id bigint not null references purchases(id),
  amount numeric(12, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'bank', 'online')),
  token uuid not null unique,
  paid_at timestamptz not null default now(),
  created_by uuid not null references users(id)
);
create index if not exists supplier_payments_purchase on supplier_payments (purchase_id);

-- Set on stock changes made by a purchase or by cancelling one.
alter table stock_movements add column if not exists purchase_id bigint references purchases(id);
