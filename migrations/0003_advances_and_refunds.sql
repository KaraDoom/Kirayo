alter table bookings
  add column advance_marked_at timestamptz,
  add column payment_reference text,
  add column advance_disputed_at timestamptz,
  add column confirmed_at timestamptz,
  -- Kirayo never holds money. These only track what the host owes the guest.
  add column refund_inr integer not null default 0 check (refund_inr >= 0),
  add column refund_status text not null default 'none' check (refund_status in ('none', 'due', 'sent', 'received', 'waived')),
  add column refund_due_by timestamptz,
  add column refund_sent_at timestamptz,
  add column refund_reference text,
  add column refund_received_at timestamptz,
  add check (refund_inr <= advance_inr),
  add check ((refund_status = 'none') = (refund_inr = 0)),
  add check (refund_status = 'none' or refund_due_by is not null);
create index bookings_refund_idx on bookings (refund_due_by) where refund_status in ('due', 'sent');
create index bookings_advance_idx on bookings (advance_marked_at) where status = 'advance_marked';

-- Accepted bookings the host cancelled since an admin last reviewed the listing.
alter table listings add column host_cancellations integer not null default 0;

alter table listing_decisions drop constraint listing_decisions_decision_check;
alter table listing_decisions
  add constraint listing_decisions_decision_check check (decision in ('approved', 'changes_needed', 'paused', 'resumed'));
-- No admin means the rule about host cancellations paused it.
alter table listing_decisions alter column decided_by drop not null;
