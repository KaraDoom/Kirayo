create extension if not exists btree_gist;

create table bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings (id),
  guest_id uuid not null references users (id),
  status text not null default 'requested' check (status in (
    'requested', 'accepted', 'advance_marked', 'confirmed', 'completed',
    'declined', 'expired', 'released', 'withdrawn', 'guest_cancelled', 'host_cancelled', 'no_show', 'not_as_listed')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- The end of the slot plus the gap that applied when it was requested.
  held_until timestamptz not null,
  people integer not null check (people > 0),
  purpose text not null,

  -- The price the guest agreed to. Later changes to the listing don't touch it.
  hours integer not null check (hours > 0),
  hourly_price_inr integer not null,
  charges jsonb not null,
  total_inr integer not null check (total_inr >= 0),
  advance_inr integer not null check (advance_inr between 0 and total_inr),
  security_deposit_inr integer not null,
  overtime_price_inr integer not null,

  requested_at timestamptz not null default now(),
  reply_by timestamptz not null,
  accepted_at timestamptz,
  pay_by timestamptz,
  -- Copied when the host accepts, so a later change can't redirect a payment.
  upi_id text,
  upi_name text,
  closed_at timestamptz,
  close_note text,

  check (starts_at < ends_at and ends_at <= held_until),
  check (status not in ('accepted', 'advance_marked', 'confirmed') or (pay_by is not null and upi_id is not null))
);
create index bookings_listing_idx on bookings (listing_id, starts_at);
create index bookings_guest_idx on bookings (guest_id, starts_at desc);
create index bookings_reply_idx on bookings (reply_by) where status = 'requested';
create index bookings_pay_idx on bookings (pay_by) where status = 'accepted';

-- Every stretch of time that can't be booked: accepted bookings with their gap,
-- and times the host blocked. The database itself refuses any overlap.
create table listing_holds (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings (id) on delete cascade,
  booking_id uuid unique references bookings (id) on delete cascade,
  during tstzrange not null check (not isempty(during)),
  note text,
  constraint listing_holds_no_overlap exclude using gist (listing_id with =, during with &&)
);

-- What happened to a booking, when, and who did it. No actor means a deadline passed.
create table booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references bookings (id) on delete cascade,
  event text not null,
  actor_id uuid references users (id),
  note text,
  at timestamptz not null default clock_timestamp()
);
create index booking_events_booking_idx on booking_events (booking_id, id);
