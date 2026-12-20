import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import PageHeader from "@/components/admin/PageHeader";
import RunSchedulerButton from "@/components/admin/RunSchedulerButton";
import { getPublishLog, getRecentActivity, getStatusCounts, listAdminArticles } from "@/lib/admin-data";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Overview" };

export default async function OverviewPage() {
  const [counts, upcoming, ready, activity, log] = await Promise.all([
    getStatusCounts(),
    listAdminArticles({ statuses: ["scheduled"] }),
    listAdminArticles({ statuses: ["approved"] }),
    getRecentActivity(8),
    getPublishLog(undefined, 6),
  ]);
  const failures = log.filter((l) => !l.success);
  const stats = [
    { label: "Total Articles", value: counts.total, href: "/admin/articles", accent: "from-neon to-volt" },
    { label: "Draft Articles", value: counts.draft + counts.rejected, href: "/admin/drafts", accent: "from-slate-400 to-slate-600", note: counts.rejected ? `${counts.rejected} rejected` : undefined },
    { label: "Pending Approval", value: counts.pending, href: "/admin/pending", accent: "from-amber-300 to-amber-500" },
    { label: "Published Articles", value: counts.published, href: "/admin/published", accent: "from-emerald-300 to-emerald-500" },
    { label: "Scheduled Articles", value: counts.scheduled, href: "/admin/scheduled", accent: "from-neon to-fuchsia-400", note: counts.approved ? `${counts.approved} approved, not scheduled` : undefined },
  ];
  const upcomingSorted = [...upcoming].sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? "")).slice(0, 5);

  return (
    <>
      <PageHeader title="Overview" intro="Every article needs explicit admin approval before it can be published or scheduled.">
        <Link href="/admin/articles/new" className="btn btn-primary">
          <Icon name="plus" size={18} /> Create article
        </Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card relative overflow-hidden p-5">
            <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${s.accent}`} />
            <p className="text-sm text-mist">{s.label}</p>
            <p className="mt-2 font-display text-4xl font-bold">{s.value}</p>
            {s.note && <p className="mt-1 text-xs text-mist">{s.note}</p>}
          </Link>
        ))}
      </div>

      {counts.pending > 0 && (
        <Link href="/admin/pending" className="mt-6 flex items-center gap-3 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-4 text-amber-100 hover:bg-amber-400/15">
          <Icon name="hourglass" />
          <span className="flex-1">
            {counts.pending} article{counts.pending === 1 ? "" : "s"} waiting for your approval.
          </span>
          <Icon name="arrow" />
        </Link>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Upcoming scheduled</h2>
          {upcomingSorted.length ? (
            <ul className="mt-4 divide-y divide-line/70">
              {upcomingSorted.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <Icon name="calendar" size={18} className="shrink-0 text-neon-soft" />
                  <Link href={`/admin/articles/${a.id}`} className="min-w-0 flex-1 truncate font-medium hover:text-neon-soft">
                    {a.title}
                  </Link>
                  <span className="shrink-0 text-sm text-mist">{formatIST(a.scheduled_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-mist">Nothing scheduled.</p>
          )}
          {ready.length > 0 && (
            <p className="mt-4 text-sm">
              <Link href="/admin/scheduled" className="text-volt-soft hover:underline">
                {ready.length} approved article{ready.length === 1 ? " is" : "s are"} ready to publish or schedule →
              </Link>
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Scheduler</h2>
            <RunSchedulerButton />
          </div>
          <p className="mt-1 text-sm text-mist">Runs every minute on the database server (pg_cron). Failed runs are retried automatically.</p>
          {failures.length > 0 && (
            <div className="mt-3 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-100">
              <p className="flex items-center gap-2 font-semibold">
                <Icon name="alert" size={16} /> Recent publishing errors
              </p>
              <ul className="mt-1 space-y-1">
                {failures.map((l) => (
                  <li key={l.id}>
                    {l.article?.title ?? "Article"}: {l.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {log.length ? (
            <ul className="mt-4 divide-y divide-line/70 text-sm">
              {log.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2.5">
                  <span className={`size-2 shrink-0 rounded-full ${l.success ? "bg-emerald-400" : "bg-rose-400"}`} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{l.article?.title ?? "—"}</span>
                  <span className="shrink-0 text-mist">
                    {l.success ? "Published" : "Failed"} · {formatIST(l.ran_at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-mist">No scheduled publishes yet.</p>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-display text-lg font-bold">Recent activity</h2>
        {activity.length ? (
          <ul className="mt-4 divide-y divide-line/70">
            {activity.map((r) => (
              <li key={r.id} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:gap-4">
                <Link href={`/admin/articles/${r.article?.id}`} className="min-w-0 flex-1 truncate font-medium hover:text-neon-soft">
                  {r.article?.title ?? "Article"}
                </Link>
                <span className="text-sm text-mist sm:w-72 sm:truncate">{r.revision_note}</span>
                <span className="shrink-0 text-xs text-mist">
                  {r.editor?.display_name || r.editor?.email || "Scheduler"} · {formatIST(r.created_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-mist">
            No activity yet. <Link href="/admin/articles/new" className="text-volt-soft hover:underline">Write your first article</Link>.
          </p>
        )}
      </section>
    </>
  );
}
