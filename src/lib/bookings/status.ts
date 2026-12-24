export const bookingStatuses = {
  requested: "Waiting for the host",
  accepted: "Advance due",
  advance_marked: "Advance sent",
  confirmed: "Confirmed",
  completed: "Completed",
  declined: "Declined",
  expired: "Request expired",
  released: "Advance not paid in time",
  withdrawn: "Request withdrawn",
  guest_cancelled: "Cancelled by guest",
  host_cancelled: "Cancelled by host",
  no_show: "Guest didn't arrive",
  not_as_listed: "Space wasn't as listed",
} as const;

export type BookingStatus = keyof typeof bookingStatuses;

export type RefundStatus = "none" | "due" | "sent" | "received" | "waived";
export const refundIsOpen = (status: RefundStatus) => status === "due" || status === "sent";

/** The slot is kept for the guest in these. */
export const heldStatuses: BookingStatus[] = ["accepted", "advance_marked", "confirmed"];
export const isActive = (status: BookingStatus) => status === "requested" || heldStatuses.includes(status);
