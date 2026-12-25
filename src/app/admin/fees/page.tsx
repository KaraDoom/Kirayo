import type { Metadata } from "next";
import Link from "next/link";
import { Disclosure } from "@/components/disclosure";
import { Form, SubmitButton, TextField } from "@/components/form";
import { Page } from "@/components/page";
import { Tabs } from "@/components/tabs";
import { listFees, type AdminFee } from "@/lib/fees";
import { formatDate, formatInr, formatPhone, todayInIndia } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { whatsAppLink } from "@/lib/whatsapp";
import { recordFeePaid, waiveFee } from "../actions";

export const metadata: Metadata = { title: "Host fees" };

const reminder = (fee: AdminFee) =>
  whatsAppLink(
    fee.host_phone,
    `Hi ${fee.host_name ?? "there"}, your Kirayo fee of ${formatInr(fee.amount_inr)} for ${formatDate(fee.period_start)} to ${formatDate(fee.period_end)} is due.`,
  );

export default async function AdminFeesPage({ searchParams }: PageProps<"/admin/fees">) {
  const admin = await requireAdmin("/admin/fees");
  const due = (await searchParams).view !== "recorded";
  const fees = await listFees(admin, due);
  return (
    <Page title="Host fees" intro={<p>Collect the money yourself, then record it here.</p>}>
      <Tabs
        label="Fee lists"
        tabs={[
          { href: "/admin/fees", label: "To collect", current: due },
          { href: "/admin/fees?view=recorded", label: "Recorded", current: !due },
        ]}
      />
      {fees.length === 0 ? (
        <p className="border-t border-ink py-8">{due ? "No fees are due." : "Nothing recorded yet."}</p>
      ) : (
        <ul className="ruled">
          {fees.map((fee) => (
            <li key={fee.id} className="grid gap-x-8 gap-y-3 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div>
                <h2 className="text-title">
                  <Link href={`/admin/users/${fee.host_id}`} className="underline-offset-4 hover:underline">{fee.host_name ?? "No name yet"}</Link>
                </h2>
                <p>{formatPhone(fee.host_phone)}</p>
                <p className="mt-1"><strong className="tabular-nums">{formatInr(fee.amount_inr)}</strong> for {formatDate(fee.period_start)} to {formatDate(fee.period_end)}</p>
                {fee.paid_on && <p>Paid on {formatDate(fee.paid_on)}</p>}
                {fee.status === "waived" && <p>Not charged: {fee.note}</p>}
              </div>
              {due && (
                <div>
                  <a href={reminder(fee)} target="_blank" rel="noreferrer" className="btn btn-small">
                    WhatsApp a reminder<span className="sr-only"> to {fee.host_name} (opens WhatsApp)</span>
                  </a>
                  <Form action={recordFeePaid.bind(null, fee.id)} className="mt-4 flex flex-wrap items-end gap-3">
                    <TextField name="paid_on" label="Paid on" type="date" max={todayInIndia()} defaultValue={todayInIndia()} />
                    <SubmitButton busy="Saving…">Record as paid</SubmitButton>
                  </Form>
                  <Disclosure label="Don't charge this month">
                    <Form action={waiveFee.bind(null, fee.id)} className="grid max-w-md gap-4">
                      <TextField name="note" label="Why" maxLength={500} />
                      <div><SubmitButton busy="Saving…" className="btn">Don&apos;t charge</SubmitButton></div>
                    </Form>
                  </Disclosure>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
