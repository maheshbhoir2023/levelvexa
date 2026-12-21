import type { Metadata } from "next";
import Link from "next/link";
import { NotConnected, Panel, PeriodPicker, Stats, Table } from "@/components/admin/growth/parts";
import { ClickBars, DailyChart } from "@/components/admin/store/Charts";
import type { Platform } from "@/lib/database.types";
import { hasMailWebhook } from "@/lib/email";
import { getGoogle, getOwn, listPosts, readDays } from "@/lib/growth/admin-data";
import { money, pct } from "@/lib/growth/facts";
import { PLATFORMS } from "@/lib/growth/social";
import { startOfDay } from "@/lib/schedule";

export const metadata: Metadata = { title: "Analytics" };

const int = (v: number) => v.toLocaleString("en-IN");
const time = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);

export default async function Page({ searchParams }: PageProps<"/admin/growth/analytics">) {
  const days = readDays((await searchParams).days);
  const [google, { own, before, from }, published] = await Promise.all([getGoogle(days), getOwn(days), listPosts({ status: "published" })]);
  const ga = google.analytics.data;
  const s = google.search.data;
  const bars = (list: { name: string; value: number }[]) => list.slice(0, 8).map((x) => ({ name: x.name, clicks: x.value }));
  const recent = published.filter((p) => p.published_at && p.published_at >= startOfDay(from));
  const metric = (m: unknown) => Object.entries((m ?? {}) as Record<string, number>).map(([k, v]) => `${int(v)} ${k}`).join(", ");
  const n = own.newsletter;
  const tracked = hasMailWebhook() || n.delivered > 0;

  return (
    <div className="space-y-8">
      <PeriodPicker days={days} base="/admin/growth/analytics" />

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold">Website and content</h2>
        {ga ? (
          <>
            <Stats
              items={[
                { label: "Active users", value: ga.totals.users, now: ga.totals.users, before: ga.previous?.users },
                { label: "New users", value: ga.totals.newUsers, now: ga.totals.newUsers, before: ga.previous?.newUsers },
                { label: "Sessions", value: ga.totals.sessions, now: ga.totals.sessions, before: ga.previous?.sessions },
                { label: "Page views", value: ga.totals.views, now: ga.totals.views, before: ga.previous?.views },
                { label: "Engagement rate", value: ga.totals.sessions ? pct(ga.totals.engagementRate) : null },
                { label: "Average engagement per user", value: ga.totals.users ? time(ga.totals.seconds) : null },
              ]}
            />
            <Panel title="Active users per day">
              <DailyChart days={ga.days.map((d) => ({ day: d.day, value: d.users }))} unit="users" name="Active users" />
            </Panel>
            <div className="grid gap-6 xl:grid-cols-3">
              <Panel title="Traffic sources" intro="Sessions">
                <ClickBars items={bars(ga.channels)} empty="No sessions in this period." />
              </Panel>
              <Panel title="Popular games and categories" intro="Views of articles and game pages">
                <ClickBars items={bars(ga.categories)} empty="No views in this period." />
              </Panel>
              <Panel title="Visits from social networks" intro="Sessions">
                <ClickBars items={bars(ga.social)} empty="No visits from social networks in this period." />
              </Panel>
            </div>
            <Panel title="Most viewed articles">
              <Table head={["Page", "Views", "Average engagement"]} rows={ga.pages.filter((p) => p.path.startsWith("/news/")).slice(0, 20).map((p) => [p.path, int(p.views), time(p.seconds)])} empty="No article was viewed in this period." />
            </Panel>
            <p className="text-xs text-mist">
              Google Analytics, {ga.from} to {ga.to}. Only visitors who allowed statistics are counted, so the real numbers are higher.
            </p>
          </>
        ) : (
          <NotConnected name="Google Analytics" error={google.analytics.error!} />
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold">Google Search</h2>
        {s ? (
          <Stats
            items={[
              { label: "Organic clicks", value: s.totals.clicks, now: s.totals.clicks, before: s.previous?.clicks },
              { label: "Impressions", value: s.totals.impressions, now: s.totals.impressions, before: s.previous?.impressions },
              { label: "Click rate (CTR)", value: s.totals.impressions ? pct(s.totals.ctr) : null },
              { label: "Average position", value: s.totals.impressions ? s.totals.position.toFixed(1) : null },
            ]}
          />
        ) : (
          <NotConnected name="Google Search Console" error={google.search.error!} />
        )}
      </section>

      <Panel title="Social media" intro="Reactions are read from the official interfaces. For posts published by hand they are not available here.">
        <Table
          head={["Post", "Platform", "Reactions"]}
          rows={recent.slice(0, 30).map((p) => [
            <Link key="l" href={`/admin/growth/social/${p.id}`} className="hover:text-neon-soft">
              {p.article?.title ?? p.title}
            </Link>,
            PLATFORMS[p.platform as Platform].name,
            metric(p.metrics) || "Not measured",
          ])}
          empty="No post was published in this period."
        />
      </Panel>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold">Newsletter</h2>
        <Stats
          items={[
            { label: "Active subscribers", value: own.subscribers.active },
            { label: "New subscribers", value: own.subscribers.new, now: own.subscribers.new, before: before.subscribers.new },
            { label: "Unsubscribed", value: own.subscribers.unsubscribed },
            { label: "Emails sent", value: n.sent, note: `${n.issues} ${n.issues === 1 ? "issue" : "issues"}` },
            { label: "Delivered", value: tracked ? n.delivered : null, note: tracked && n.sent ? pct(n.delivered / n.sent) : undefined },
            { label: "Opened", value: tracked && n.opened ? n.opened : null, note: "Not exact: some mail apps open emails by themselves" },
            { label: "Clicked a link", value: tracked ? n.clicked : null, note: n.delivered ? pct(n.clicked / n.delivered) : undefined },
            { label: "Bounced", value: tracked ? n.bounced : null },
          ]}
        />
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold">Affiliate store</h2>
        <Stats
          items={[
            { label: "Clicks on products", value: own.affiliate.clicks, now: own.affiliate.clicks, before: before.affiliate.clicks },
            { label: "Verified orders", value: own.affiliate.verified.length ? own.affiliate.verified.reduce((a, v) => a + v.conversions, 0) : null, note: "From imported shop reports" },
            { label: "Verified commission", value: own.affiliate.verified.length ? own.affiliate.verified.map((v) => money(v.amount, v.currency)).join(" + ") : null, note: "From imported shop reports" },
          ]}
        />
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Top products">
            <ClickBars items={own.affiliate.products} />
          </Panel>
          <Panel title="Shops">
            <ClickBars items={own.affiliate.stores} />
          </Panel>
        </div>
      </section>
    </div>
  );
}
