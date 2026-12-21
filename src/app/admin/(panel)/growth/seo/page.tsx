import type { Metadata } from "next";
import Link from "next/link";
import { ReviewArticle } from "@/components/admin/growth/GrowthControls";
import { NotConnected, Panel, PeriodPicker, Pill, Stats, Table } from "@/components/admin/growth/parts";
import { DailyChart } from "@/components/admin/store/Charts";
import { site } from "@/data/site";
import { getSeo, readDays } from "@/lib/growth/admin-data";
import { pct } from "@/lib/growth/facts";
import { VITALS, rateVital } from "@/lib/seo";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "SEO Dashboard" };

const SHOWN = 25;

export default async function Page({ searchParams }: PageProps<"/admin/growth/seo">) {
  const q = await searchParams;
  const days = readDays(q.days);
  const { search, audits, index, vitals } = await getSeo(days);
  const s = search.data;
  const page = Math.max(1, Math.trunc(Number(q.page)) || 1);
  // Problems first, then advice, then clean articles
  const level = (a: (typeof audits)[number]) => (a.issues.some((i) => i.level === "problem") ? 0 : a.issues.length ? 1 : 2);
  const sorted = [...audits].sort((a, b) => level(a) - level(b) || b.issues.length - a.issues.length);
  const shown = sorted.slice((page - 1) * SHOWN, page * SHOWN);
  const indexed = audits.filter((a) => index.get(a.article.id)?.verdict === "PASS").length;

  return (
    <div className="space-y-6">
      <PeriodPicker days={days} base="/admin/growth/seo" />
      {s ? (
        <>
          <Stats
            items={[
              { label: "Clicks", value: s.totals.clicks, now: s.totals.clicks, before: s.previous?.clicks },
              { label: "Impressions", value: s.totals.impressions, now: s.totals.impressions, before: s.previous?.impressions },
              { label: "Click rate (CTR)", value: s.totals.impressions ? pct(s.totals.ctr) : null },
              { label: "Average position", value: s.totals.impressions ? s.totals.position.toFixed(1) : null, note: "1 is the top" },
            ]}
          />
          <p className="text-xs text-mist">
            Google Search Console, {s.from} to {s.to}. Google needs about 3 days for final numbers.
          </p>
          <Panel title="Clicks from Google per day">
            <DailyChart days={s.days.map((d) => ({ day: d.day, value: d.clicks }))} unit="clicks" name="Clicks" />
          </Panel>
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel title="Top pages">
              <Table head={["Page", "Clicks", "Impressions", "CTR", "Position"]} rows={s.pages.slice(0, 15).map((r) => [r.key, r.clicks.toLocaleString("en-IN"), r.impressions.toLocaleString("en-IN"), pct(r.ctr), r.position.toFixed(1)])} empty="No page was shown in Google in this period." />
            </Panel>
            <Panel title="Search queries">
              <Table head={["Query", "Clicks", "Impressions", "CTR", "Position"]} rows={s.queries.slice(0, 15).map((r) => [r.key, r.clicks.toLocaleString("en-IN"), r.impressions.toLocaleString("en-IN"), pct(r.ctr), r.position.toFixed(1)])} empty="Google hides rare queries. There are none to show yet." />
            </Panel>
          </div>
        </>
      ) : (
        <NotConnected name="Google Search Console" error={search.error} />
      )}

      <Panel title="Page speed in real browsers" intro="Core Web Vitals of the last 28 days: 75 of 100 visits were at least this fast. Measured only for visitors who allowed statistics.">
        <Table
          head={["Value", "Phones", "Computers"]}
          empty="No measurements yet."
          rows={
            vitals.length
              ? ["LCP", "INP", "CLS", "FCP", "TTFB"].map((m) => [
                  `${VITALS[m].name} (${m})`,
                  ...[true, false].map((mobile) => {
                    const v = vitals.find((x) => x.metric === m && x.mobile === mobile);
                    if (!v) return "Not measured";
                    const rating = rateVital(m, v.p75);
                    return (
                      <span key={String(mobile)}>
                        {VITALS[m].unit ? `${Math.round(v.p75)} ms` : v.p75.toFixed(2)} <Pill tone={rating === "Good" ? "green" : rating === "Poor" ? "red" : "amber"}>{rating}</Pill>
                        <span className="block text-xs text-mist">{v.samples} visits</span>
                      </span>
                    );
                  }),
                ])
              : []
          }
        />
      </Panel>

      <Panel title="AI SEO Assistant: article checks" intro="These checks run without AI. Review with AI reads one article, looks for newer confirmed information and saves suggestions. It never changes an article.">
        {audits.length ? (
          <>
            <p className="mb-3 text-sm">
              {audits.length} published {audits.length === 1 ? "article" : "articles"}, {audits.filter((a) => level(a) === 0).length} with problems. {index.size ? `${indexed} of ${index.size} checked pages are in the Google index.` : ""}
            </p>
            <ul className="divide-y divide-line/70">
              {shown.map(({ article: a, issues, links, words }) => {
                const g = index.get(a.id);
                return (
                  <li key={a.id} className="grid gap-3 py-4 lg:grid-cols-[1fr_auto]">
                    <div className="min-w-0">
                      <Link href={`/admin/articles/${a.id}`} className="font-medium hover:text-neon-soft">
                        {a.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-mist">
                        {words} words · Google index: {g ? `${g.coverage_state ?? g.verdict} (${formatIST(g.checked_at, false)})` : "not checked yet"}
                      </p>
                      {issues.length ? (
                        <ul className="mt-2 space-y-1 text-sm">
                          {issues.map((i) => (
                            <li key={i.code} className={i.level === "problem" ? "text-amber-200" : "text-mist"}>
                              {i.text} <span className="text-xs">Now: {i.found}.</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-sm text-emerald-300">No problems found.</p>
                      )}
                      {links.length > 0 && (
                        <p className="mt-2 text-sm text-mist">
                          Internal links that fit:{" "}
                          {links.map((l, n) => (
                            <span key={l.path}>
                              {n > 0 && ", "}
                              <Link href={l.path} target="_blank" className="text-volt-soft hover:underline">
                                {l.title}
                              </Link>
                            </span>
                          ))}
                        </p>
                      )}
                    </div>
                    <ReviewArticle id={a.id} />
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex justify-between">
              {page > 1 ? <Link href={`?days=${days}&page=${page - 1}`} className="btn btn-ghost">Previous</Link> : <span />}
              {page * SHOWN < sorted.length && <Link href={`?days=${days}&page=${page + 1}`} className="btn btn-ghost">Next</Link>}
            </div>
          </>
        ) : (
          <p className="text-sm text-mist">There are no published articles yet.</p>
        )}
      </Panel>

      <Panel title="Files for search engines">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {["/sitemap.xml", "/news-sitemap.xml", "/robots.txt"].map((f) => (
            <li key={f}>
              <a href={f} target="_blank" className="text-volt-soft hover:underline">
                {f}
              </a>
            </li>
          ))}
          <li>
            <a href={`https://search.google.com/test/rich-results?url=${encodeURIComponent(audits[0] ? `${site.url}/news/${audits[0].article.slug}` : site.url)}`} target="_blank" rel="noopener noreferrer" className="text-volt-soft hover:underline">
              Test structured data at Google
            </a>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
