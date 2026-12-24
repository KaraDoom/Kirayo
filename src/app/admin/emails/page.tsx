import type { Metadata } from "next";
import { Page } from "@/components/page";
import { listEmails } from "@/lib/email/outbox";
import { formatTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Emails" };

const statusText: Record<string, string> = { queued: "Waiting to send", sent: "Sent", saved: "Not sent, test only", failed: "Failed" };

export default async function AdminEmailsPage() {
  const { onlySaves, emails } = await listEmails(await requireAdmin("/admin/emails"));
  return (
    <Page
      title="Emails"
      intro={<p>{onlySaves ? "No email account is connected, so nothing is sent. This is what people would have received." : "The latest 100 emails."}</p>}
    >
      {emails.length === 0 ? (
        <p className="border-t border-ink py-8">No emails yet. They show up here after someone asks for a space.</p>
      ) : (
        <ul className="ruled">
          {emails.map((email) => (
            <li key={email.id}>
              <details>
                <summary className="flex min-h-14 cursor-pointer flex-wrap items-center justify-between gap-x-6 py-3">
                  <span className="min-w-0"><strong>{email.subject}</strong><span className="block text-sm break-all text-muted">{email.to_address}, {formatTime(email.created_at)}</span></span>
                  <span className={`tag ${email.status === "failed" ? "tag-warn" : ""}`}>{statusText[email.status]}</span>
                </summary>
                <p className="max-w-[65ch] pb-5 whitespace-pre-line">{email.body}</p>
                {email.last_error && <p className="pb-5 text-sm font-semibold text-error">{email.last_error}</p>}
              </details>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
