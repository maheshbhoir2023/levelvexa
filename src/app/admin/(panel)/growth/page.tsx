import type { Metadata } from "next";
import Link from "next/link";
import { NotConnected, Panel, PeriodPicker, Stats, type Stat } from "@/components/admin/growth/parts";
import { ClickBars, DailyChart } from "@/components/admin/store/Charts";
import { getGoogle, getOwn, getTodo, listGrowthReports, readDays } from "@/lib/growth/admin-data";
import { money, pct } from "@/lib/growth/facts";
import { PLATFORMS } from "@/lib/growth/social";
import type { Platform } from "@/lib/database.types";

export const metadata: Metadata = { title: "Growth Overview" };

export default async function Page({ searchParams }: PageProps<"/admin/growth">) {
  const days = readDays((await searchParams).days);
  const [{ own, before }, google, todo, reports] = await Promise.all([getOwn(days), getGoogle(days), getTodo(), listGrowthReports()]);
  const { data: ga } = google.analytics;
  const { data: search } = google.search;
  const waiting = [
    { n: todo.drafts, text: todo.drafts === 1 ? "social post to approve" : "social posts to approve", href: "/social?status=draft" },
    { n: todo.approved, text: todo.approved === 1 ? "approved post not yet online" : "approved posts not yet online", href: "/social?status=approved" },
    { n: todo.failed, text: todo.failed === 1 ? "failed post" : "failed posts", href: "/social?status=failed" },
    { n: todo.letters, text: todo.letters === 1 ? "newsletter to approve" : "newsletters to approve", href: "/newsletter" },
    { n: todo.advice, text: todo.advice === 1 ? "new piece of advice" : "new pieces of advice", href: "/assistant" },
  ].filter((w) => w.n > 0);
  const stats: Stat[] = [
    { label: "Active users", value: ga?.totals.users ?? null, now: ga?.totals.users, before: ga?.previous?.users, note: "Google Analytics" },
    { label: "Clicks from Google Search", value: search?.totals.clicks ?? null, now: search?.totals.clicks, before: search?.previous?.clicks, note: search ? `Click rate ${pct(search.totals.ctr)}` : "Search Console" },
    { label: "Articles published", value: own.articles, now: own.articles, before: before.articles },
    { label: "Active subscribers", value: own.subscribers.active, note: `${own.subscribers.new} new, ${own.subscribers.unsubscribed} unsubscribed` },
    { label: "Clicks on affiliate products", value: own.affiliate.clicks, now: own.affiliate.clicks, before: before.affiliate.clicks },
    { label: "Social posts published", value: Object.values(own.social.published).reduce((a, b) => a + b, 0) },
    { label: "Commission in shop reports", value: own.affiliate.verified.length ? own.affiliate.verified.map((v) => money(v.amount, v.currency)).join(" + ") : null, note: "From imported reports" },
    { label: "Income received", value: own.income.length ? own.income.map((v) => money(v.amount, v.currency)).join(" + ") : null, note: "Entered with a payment number" },
  ];
  const last = reports[0];

  return (
    <div className="space-y-6">
      <PeriodPicker days={days} base="/admin/growth" />
      {waiting.length > 0 && (
        <Panel title="Waiting for you">
          <ul className="flex flex-wrap gap-2">
            {waiting.map((w) => (
              <li key={w.text}>
                <Link href={`/admin/growth${w.href}`} className="btn btn-ghost">
                  <b className="text-amber-200">{w.n}</b> {w.text}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Stats items={stats} />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Panel title={`Active users per day, last ${days} days`}>
          {ga ? <DailyChart days={ga.days.map((d) => ({ day: d.day, value: d.users }))} unit="users" name="Active users" /> : <NotConnected name="Google Analytics" error={google.analytics.error!} />}
        </Panel>
        <Panel title="Published social posts">
          <ClickBars items={Object.entries(own.social.published).map(([p, clicks]) => ({ name: PLATFORMS[p as Platform].name, clicks }))} empty="No post was published in this period." />
        </Panel>
      </div>
      <Panel title="Latest report">
        {last ? (
          <>
            <p className="whitespace-pre-line text-sm">{last.summary}</p>
            <Link href="/admin/growth/assistant#reports" className="mt-3 inline-block text-sm text-volt-soft hover:underline">
              All reports
            </Link>
          </>
        ) : (
          <p className="text-sm text-mist">The first report is made after the next daily check.</p>
        )}
      </Panel>
    </div>
  );
}
