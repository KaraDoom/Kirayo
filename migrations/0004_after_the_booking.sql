-- One review per completed booking, written by its guest.
create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null,
  hidden_at timestamptz,
  hidden_by uuid references users (id),
  created_at timestamptz not null default now()
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('listing', 'booking', 'damage')),
  listing_id uuid not null references listings (id) on delete cascade,
  booking_id uuid references bookings (id) on delete cascade,
  reporter_id uuid not null references users (id),
  reason text not null,
  details text not null,
  created_at timestamptz not null default now(),
  -- The reporter sees the answer.
  answer text,
  closed_by uuid references users (id),
  closed_at timestamptz,
  check ((kind = 'listing') = (booking_id is null)),
  check ((closed_at is null) = (answer is null))
);
create unique index reports_open_listing_idx on reports (reporter_id, listing_id) where kind = 'listing' and closed_at is null;
create unique index reports_open_booking_idx on reports (reporter_id, booking_id) where kind = 'booking' and closed_at is null;
create unique index reports_damage_idx on reports (booking_id) where kind = 'damage';
create index reports_open_idx on reports (created_at) where closed_at is null;

create table report_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references reports (id) on delete cascade,
  large bytea not null,
  small bytea not null,
  created_at timestamptz not null default clock_timestamp()
);
create index report_photos_report_idx on report_photos (report_id, created_at);

create table user_actions (
  id bigint generated always as identity primary key,
  user_id uuid not null references users (id) on delete cascade,
  action text not null check (action in ('warn', 'pause', 'remove', 'restore')),
  note text not null,
  admin_id uuid not null references users (id),
  at timestamptz not null default clock_timestamp()
);
create index user_actions_user_idx on user_actions (user_id, id desc);

-- One row for each month a host owes. Money is collected by hand and recorded here.
create table host_fees (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references users (id),
  period_start date not null,
  period_end date not null,
  amount_inr integer not null check (amount_inr >= 0),
  status text not null default 'due' check (status in ('due', 'paid', 'waived')),
  paid_on date,
  note text,
  recorded_by uuid references users (id),
  recorded_at timestamptz,
  unique (host_id, period_start),
  check (period_start <= period_end),
  check ((status = 'paid') = (paid_on is not null)),
  check ((status = 'due') = (recorded_by is null))
);
create index host_fees_due_idx on host_fees (period_start) where status = 'due';
