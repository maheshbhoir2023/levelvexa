import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import NewsletterEditor from "@/components/admin/growth/NewsletterEditor";
import { Pill, letterStatus } from "@/components/admin/growth/parts";
import { Notice } from "@/components/admin/ui";
import { missingMailConfig } from "@/lib/email";
import { getLetterMaterial, getNewsletter, getSettings } from "@/lib/growth/admin-data";
import { NEWSLETTER_NAME, renderNewsletter } from "@/lib/growth/newsletter";
import { formatIST, utcToIstInputs } from "@/lib/time";

export const metadata: Metadata = { title: "Newsletter issue" };

export default async function Page({ params }: PageProps<"/admin/growth/newsletter/[id]">) {
  const [n, material, settings] = await Promise.all([getNewsletter((await params).id), getLetterMaterial(), getSettings()]);
  if (!n) notFound();
  const address = settings.newsletter_address ?? "";
  const html = n.html ?? renderNewsletter({ kind: n.kind, subject: n.subject, preheader: n.preheader, issueDate: n.issue_date, content: n.content, ...material, address: address || "Your postal address" }).html;
  const at = n.scheduled_at ? utcToIstInputs(n.scheduled_at) : { date: n.issue_date, time: settings.newsletter_time.slice(0, 5) };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl font-bold">{NEWSLETTER_NAME[n.kind]}</h2>
        <Pill tone={letterStatus[n.status][1]}>{letterStatus[n.status][0]}</Pill>
        <span className="text-sm text-mist">{n.sent_at ? `Sent ${formatIST(n.sent_at)}` : `Issue of ${n.issue_date}`}</span>
        <Link href="/admin/growth/newsletter" className="ml-auto text-sm text-volt-soft hover:underline">
          All newsletters
        </Link>
      </div>
      {n.error && <Notice kind="error">{n.error}</Notice>}
      <NewsletterEditor
        key={n.id}
        letter={{ id: n.id, status: n.status, subject: n.subject, preheader: n.preheader, content: n.content, updated_at: n.updated_at, date: at.date, time: at.time, audience: n.audience }}
        articles={material.articles.map((a) => ({ id: a.id, name: a.title }))}
        products={material.products.map((p) => ({ id: p.id, name: p.name }))}
        html={html}
        mailMissing={missingMailConfig()}
        addressMissing={!address.trim()}
        stopped={!settings.growth_enabled}
      />
    </div>
  );
}
