/** What people can report, by where they report it from. The first two are for bookings. */
export const reportReasons = {
  guest: {
    not_as_listed: "The space isn't as listed",
    did_not_happen: "The booking didn't happen",
    paid_but_released: "I paid, but the slot was released",
    refund: "My refund is late or wrong",
    host: "How the host behaved",
    other: "Something else",
  },
  host: {
    payment: "A payment problem",
    guest: "How the guest behaved",
    other: "Something else",
  },
  listing: {
    wrong_details: "Photos or details are wrong",
    not_real: "The space isn't real or isn't theirs",
    unsafe: "It isn't safe",
    outside_payment: "I was asked to pay before booking",
    other: "Something else",
  },
} as const;

const all: Record<string, string> = { ...reportReasons.guest, ...reportReasons.host, ...reportReasons.listing, damage: "Damage" };
export const reasonLabel = (reason: string) => all[reason] ?? reason;
