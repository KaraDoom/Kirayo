-- Times are timestamptz (UTC). Money is whole rupees in integer *_inr columns.

create table users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+91[6-9][0-9]{9}$'),
  phone_verified_at timestamptz,
  name text,
  email text,
  is_admin boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused', 'removed')),
  created_at timestamptz not null default now()
);

create table otp_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  ip_hash text not null,
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index otp_codes_phone_idx on otp_codes (phone, created_at desc);
create index otp_codes_ip_idx on otp_codes (ip_hash, created_at desc);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);

-- Where guests pay the host. Kept apart from users and listings so that no
-- public query can pick it up by accident.
create table host_payment_details (
  user_id uuid primary key references users (id) on delete cascade,
  upi_id text not null,
  upi_name text not null,
  updated_at timestamptz not null default now()
);

create table listings (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references users (id),
  created_by uuid not null references users (id),
  type text not null check (type in ('podcast', 'kitchen')),
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'changes_needed', 'live', 'paused', 'removed')),
  -- Goes up on every content change, so an admin can only approve what they saw.
  version integer not null default 1,
  is_demo boolean not null default false,
  title text not null,
  area text not null,
  description text,
  hourly_price_inr integer check (hourly_price_inr > 0),
  minimum_hours integer check (minimum_hours between 1 and 24),
  max_people integer check (max_people > 0),
  overtime_price_inr integer check (overtime_price_inr >= 0),
  security_deposit_inr integer not null default 0 check (security_deposit_inr >= 0),
  setup_time_paid boolean,
  parking text check (parking in ('none', 'street', 'free', 'paid')),
  has_ac boolean,
  power_backup text check (power_backup in ('none', 'partial', 'full')),
  floor integer,
  has_lift boolean,
  access_notes text,
  noise_notes text,
  house_rules text,
  -- Fields that only apply to one type, validated in src/lib/listings/schema.ts.
  details jsonb not null default '{}',
  -- Set only by an admin, together with the space_visited check.
  visited_on date,
  submitted_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type = 'kitchen' or security_deposit_inr = 0),
  check (status not in ('pending', 'live')
    or (hourly_price_inr is not null and minimum_hours is not null and max_people is not null))
);
create index listings_live_idx on listings (area, type, hourly_price_inr) where status = 'live';
create index listings_host_idx on listings (host_id);
create index listings_status_idx on listings (status, submitted_at);

-- The exact address. Shown only to the host, admins and, later, guests with a
-- confirmed booking.
create table listing_addresses (
  listing_id uuid primary key references listings (id) on delete cascade,
  address text not null,
  landmark text,
  pin_code text not null check (pin_code ~ '^[1-9][0-9]{5}$')
);

-- Minutes after midnight, Asia/Kolkata. No row means closed. 0 is Sunday.
create table listing_hours (
  listing_id uuid not null references listings (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens_min integer not null check (opens_min between 0 and 1439),
  closes_min integer not null check (closes_min between 1 and 1440),
  primary key (listing_id, weekday),
  check (opens_min < closes_min)
);

create table listing_charges (
  listing_id uuid not null references listings (id) on delete cascade,
  position smallint not null,
  label text not null,
  amount_inr integer not null check (amount_inr > 0),
  unit text not null check (unit in ('booking', 'hour', 'person')),
  is_required boolean not null,
  primary key (listing_id, position)
);

create table listing_photos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings (id) on delete cascade,
  position integer not null,
  width integer not null,
  height integer not null,
  large bytea not null,
  small bytea not null,
  created_at timestamptz not null default now()
);
create index listing_photos_listing_idx on listing_photos (listing_id, position);

-- Yes or no, when, and who. Never documents or ID numbers.
create table listing_checks (
  listing_id uuid not null references listings (id) on delete cascade,
  check_key text not null
    check (check_key in ('phone_verified', 'id_seen', 'right_to_rent_seen', 'upi_name_matches', 'space_visited')),
  passed boolean not null,
  checked_by uuid not null references users (id),
  checked_at timestamptz not null default now(),
  primary key (listing_id, check_key)
);

create table listing_decisions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references listings (id) on delete cascade,
  decision text not null check (decision in ('approved', 'changes_needed')),
  note text,
  decided_by uuid not null references users (id),
  decided_at timestamptz not null default now()
);
create index listing_decisions_listing_idx on listing_decisions (listing_id, decided_at desc);
