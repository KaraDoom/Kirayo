import type { Metadata } from "next";
import { Page } from "@/components/page";
import { RefundRules } from "@/components/refund-rules";
import { settings } from "@/config/settings";
import { formatInr } from "@/lib/format";

export const metadata: Metadata = { title: "Terms and refund rules" };

const { booking, cancellation, damage, hostPlan } = settings;

export default function TermsPage() {
  return (
    <Page title="Terms and refund rules">
      <p className="mb-12 max-w-[65ch] rounded-control bg-warn-soft px-4 py-3 text-warn-ink">
        <strong>Draft for lawyer review.</strong> These terms aren&apos;t final yet.
      </p>
      <div className="grid max-w-3xl gap-12">
        <Section title="What Kirayo does">
          <p>Kirayo lists podcast rooms and kitchen studios and keeps track of bookings. The booking itself is an agreement between the guest and the host. Kirayo isn&apos;t a party to it.</p>
        </Section>
        <Section title="Money">
          <p>Guests pay hosts directly: {booking.advancePercent}% as an advance after the host accepts, and the balance on arrival. Kirayo takes no commission and never holds guest money.</p>
          <p>Because Kirayo doesn&apos;t hold the money, it can&apos;t force a refund. It records refunds as due, sent and received, and can pause or remove a host who doesn&apos;t pay one.</p>
        </Section>
        <Section title="Cancellations and refunds">
          <RefundRules />
          <p>Hosts send refunds directly to the guest. If a host cancels {cancellation.hostCancellationsBeforePause} accepted bookings, their listing is paused until Kirayo reviews it.</p>
        </Section>
        <Section title="Damage">
          <p>Hosts can report damage within {damage.reportWithinHours} hours of a booking, with photos. Kitchen studios may ask for a security deposit of up to {formatInr(damage.maxKitchenDepositInr)}. Kirayo can warn, pause or remove either side, but doesn&apos;t pay for damage.</p>
        </Section>
        <Section title="Host fees">
          <p>Hosts pay {formatInr(hostPlan.monthlyFeeInr)} a month, starting after {hostPlan.startsAfterCompletedBookings} completed bookings.</p>
        </Section>
        <Section title="Checks on hosts">
          <p>Before a listing goes live, Kirayo checks the host&apos;s phone, ID, right to rent and UPI name, and visits the space. It keeps only a yes or no, the date and who checked. It never keeps copies of IDs or Aadhaar numbers.</p>
        </Section>
      </div>
    </Page>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-title">{title}</h2>
      <div className="mt-3 grid gap-4 [&>p]:max-w-[65ch]">{children}</div>
    </section>
  );
}
