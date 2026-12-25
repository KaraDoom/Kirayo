import type { BookingView } from "@/lib/bookings/queries";
import type { BookingStatus } from "@/lib/bookings/status";

const text: Partial<Record<BookingStatus, { guest: string; host: string }>> = {
  declined: { guest: "The host couldn't take this booking.", host: "You turned this request down." },
  expired: { guest: "The host didn't reply in time.", host: "The time to reply has passed." },
  released: {
    guest: "The advance wasn't marked as paid in time, so the slot was released.",
    host: "The guest didn't pay the advance in time. The slot is free again.",
  },
  completed: { guest: "This booking is completed.", host: "This booking is completed." },
  guest_cancelled: { guest: "You cancelled this booking.", host: "The guest cancelled this booking." },
  host_cancelled: { guest: "The host cancelled this booking.", host: "You cancelled this booking." },
  no_show: {
    guest: "The host says you didn't arrive, so they keep the advance.",
    host: "You marked that the guest didn't arrive. You keep the advance.",
  },
  not_as_listed: {
    guest: "Kirayo agreed that you didn't get the space as listed.",
    host: "Kirayo found that the guest didn't get the space as listed.",
  },
  withdrawn: { guest: "You withdrew this request.", host: "The guest withdrew this request." },
};

export function Closed({ booking }: { booking: BookingView }) {
  const lines = text[booking.status];
  if (!lines) return null;
  return (
    <section>
      <h2 className="text-title">{booking.role === "host" ? lines.host : lines.guest}</h2>
      {booking.close_note && booking.status !== "completed" && <p className="mt-2 max-w-[60ch]">{booking.close_note}</p>}
    </section>
  );
}
