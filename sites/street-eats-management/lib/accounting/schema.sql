-- Expenses, the cash drawer and the end-of-day count. Run after the purchasing schema.
-- Nothing here is deleted: a mistake is marked as undone.
create table if not exists expenses (
  id bigint generated always as identity primary key,
  -- Null means the whole business.
  branch text,
  category text not null,
  -- Who was paid, such as a staff member's name for wages.
  payee text not null default '',
  note text not null default '',
  amount numeric(12, 2) not null check (amount > 0),
  -- The date it counts in the month's profit.
  spent_on date not null,
  -- For a bill not paid yet.
  due_date date,
  method text check (method in ('cash', 'bank', 'online')),
  paid_at timestamptz,
  paid_by uuid references users(id),
  -- Sent by the form, so pressing twice records one expense.
  token uuid not null unique,
  created_at timestamptz not null default now(),
  created_by uuid not null references users(id),
  removed_at timestamptz,
  removed_by uuid references users(id),
  check ((paid_at is null) = (method is null)),
  -- Cash comes out of one branch's drawer.
  check (method is distinct from 'cash' or branch is not null)
);
create index if not exists expenses_month on expenses (spent_on);

-- Money put into or taken out of a drawer that is not a sale or a payment.
create table if not exists cash_entries (
  id bigint generated always as identity primary key,
  branch text not null,
  kind text not null check (kind in ('in', 'out')),
  amount numeric(12, 2) not null check (amount > 0),
  note text not null default '',
  token uuid not null unique,
  at timestamptz not null default now(),
  created_by uuid not null references users(id),
  removed_at timestamptz,
  removed_by uuid references users(id)
);
create index if not exists cash_entries_branch on cash_entries (branch, at desc);

-- One count of one drawer. The figures are kept as they were at the time.
create table if not exists day_closes (
  id bigint generated always as identity primary key,
  branch text not null,
  counted_at timestamptz not null default now(),
  counted_by uuid not null references users(id),
  opening numeric(12, 2) not null,
  -- Signed: what came in is positive, what went out negative.
  cash_sales numeric(12, 2) not null,
  cash_suppliers numeric(12, 2) not null,
  cash_expenses numeric(12, 2) not null,
  cash_in numeric(12, 2) not null,
  cash_out numeric(12, 2) not null,
  corrections numeric(12, 2) not null,
  expected numeric(12, 2) not null,
  counted numeric(12, 2) not null check (counted >= 0),
  note text not null default '',
  token uuid not null unique,
  reopened_at timestamptz,
  reopened_by uuid references users(id)
);
create index if not exists day_closes_branch on day_closes (branch, counted_at desc);

-- A supplier payment entered by mistake.
alter table supplier_payments add column if not exists reversed_at timestamptz;
alter table supplier_payments add column if not exists reversed_by uuid references users(id);

-- The item's cost when it was wasted or counted, for the month's profit.
alter table stock_movements add column if not exists unit_cost numeric(12, 2);
