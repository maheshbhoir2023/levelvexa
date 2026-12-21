import type { Metadata } from "next";
import Link from "next/link";
import { NewIssue } from "@/components/admin/growth/NewsletterEditor";
import { Panel, Pill, letterStatus } from "@/components/admin/growth/parts";
import { Notice } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { hasMailWebhook, missingMailConfig } from "@/lib/email";
import { listNewsletters } from "@/lib/growth/admin-data";
import { NEWSLETTER_NAME } from "@/lib/growth/newsletter";
import { dayIST } from "@/lib/schedule";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Newsletter Management" };

export default async function Page() {
  await requireAdmin();
  const list = await listNewsletters();
  const missing = missingMailConfig();
  const tracked = hasMailWebhook();
  return (
    <div className="space-y-6">
      {missing.length > 0 && <Notice kind="info">The email service is not connected. You can prepare issues, but nothing can be sent, and visitors cannot sign up yet. Missing settings: {missing.join(", ")}</Notice>}
      {!missing.length && !tracked && <Notice kind="info">EMAIL_WEBHOOK_SECRET is missing. Deliveries, opens, clicks and bounces are not counted.</Notice>}
      <Panel title="New issue" intro="The draft starts with the most-read articles of the week or the day. You can change everything.">
        <NewIssue today={dayIST(new Date())} />
      </Panel>
      {list.length ? (
        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
          {list.map((n) => (
            <li key={n.id} className="grid gap-2 py-4 sm:grid-cols-[1fr_auto] sm:gap-4">
              <div className="min-w-0">
                <Link href={`/admin/growth/newsletter/${n.id}`} className="font-medium hover:text-neon-soft">
                  {n.subject}
                </Link>
                <p className="mt-0.5 text-xs text-mist">
                  {NEWSLETTER_NAME[n.kind]} · {n.issue_date} · {n.sent_at ? `sent ${formatIST(n.sent_at)}` : n.scheduled_at ? `planned ${formatIST(n.scheduled_at)}` : "no time"}
                </p>
                {n.error && <p className="mt-1 break-words text-sm text-rose-300">{n.error}</p>}
                {n.stats && (
                  <p className="mt-1 text-sm">
                    {n.stats.sent} of {n.stats.recipients} sent
                    {tracked || n.stats.delivered ? ` · ${n.stats.delivered} delivered · ${n.stats.opened} opened · ${n.stats.clicked} clicked · ${n.stats.bounced} bounced` : " · delivery not measured"}
                    {` · ${n.stats.unsubscribed} unsubscribed`}
                  </p>
                )}
              </div>
              <span>
                <Pill tone={letterStatus[n.status][1]}>{letterStatus[n.status][0]}</Pill>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No newsletters yet.</p>
      )}
      <p className="text-xs text-mist">Opens are not exact: some mail apps open every email by themselves, others hide it.</p>
    </div>
  );
}
