import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/page";
import { settings } from "@/config/settings";
import { formatInr } from "@/lib/format";

export const metadata: Metadata = { title: "How it works" };

const { booking, hostPlan } = settings;

const guest = [
  ["Send a request", `Choose a date, start time and hours at least ${booking.minimumNoticeHours} hours ahead. You see the full price before you send it.`],
  ["Wait for the host", `They have ${booking.hostReplyHours} hours to reply, counted while the space is open. If they can't, you'll see similar spaces.`],
  ["Pay the advance", `Send ${booking.advancePercent}% to the host's UPI within ${booking.payAdvanceHours} hours, or the slot is released.`],
  ["Get the address", "The host confirms your payment and you see the exact address."],
  ["Arrive and pay the rest", "Pay the balance to the host at the space."],
] as const;

const host = [
  ["List your space", "Add the details, hours, photos and every charge. Or ask Kirayo's team to do it for you."],
  ["Get checked", "Kirayo checks your phone, ID, right to rent and UPI name, and visits the space. Copies of your ID are never kept."],
  ["Answer requests", "Accept the ones you want. The slot is held for the guest, with a gap after it to reset the room."],
  ["Get paid directly", "Guests pay your UPI. Kirayo takes no commission."],
  ["Pay a flat fee", `${formatInr(hostPlan.monthlyFeeInr)} a month, starting after ${hostPlan.startsAfterCompletedBookings} completed bookings.`],
] as const;

export default function HowItWorksPage() {
  return (
    <Page title="How Kirayo works" intro={<p>Guests and hosts deal with each other directly. Kirayo checks the spaces and keeps track of the booking.</p>}>
      <Steps title="If you need a space" steps={guest} />
      <Link href="/search" className="btn btn-primary mt-8">Find a space</Link>
      <div className="mt-20">
        <Steps title="If you have a space" steps={host} />
        <Link href="/host" className="btn mt-8">List your space</Link>
      </div>
      <p className="mt-16 max-w-[65ch]">
        Read the <Link href="/terms" className="link">terms and refund rules</Link> before you pay an advance.
      </p>
    </Page>
  );
}

function Steps({ title, steps }: { title: string; steps: readonly (readonly [string, string])[] }) {
  return (
    <section>
      <h2 className="text-page">{title}</h2>
      <ol className="ruled mt-6">
        {steps.map(([name, text], index) => (
          <li key={name} className="grid grid-cols-[2rem_1fr] gap-x-4 gap-y-1 py-5 md:grid-cols-[3rem_4fr_7fr]">
            <span aria-hidden className="text-title font-bold tabular-nums">{index + 1}</span>
            <h3 className="text-title">{name}</h3>
            <p className="col-start-2 max-w-[60ch] md:col-start-3">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
