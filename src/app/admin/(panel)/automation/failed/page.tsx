import type { Metadata } from "next";
import Link from "next/link";
import { RetryImage, RetryRun, StoryActions } from "@/components/admin/AutomationControls";
import { Empty, RunList, StoryList } from "@/components/admin/AutomationLists";
import RunSchedulerButton from "@/components/admin/RunSchedulerButton";
import { listCandidates, listLatePublishing, listMissingPictures, listRuns } from "@/lib/automation-data";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Failed Jobs" };

export default async function Page() {
  const [stories, pictures, runs, late] = await Promise.all([listCandidates("failed"), listMissingPictures(), listRuns({ failed: true }), listLatePublishing()]);
  if (!stories.length && !pictures.length && !runs.length && !late.length) return <Empty>No failed jobs.</Empty>;
  return (
    <div className="space-y-8">
      {late.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Scheduled articles that were not published</h2>
            <RunSchedulerButton />
          </div>
          <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
            {late.map((a) => (
              <li key={a.id} className="py-4">
                <Link href={`/admin/articles/${a.id}`} className="font-medium hover:text-neon-soft">
                  {a.title}
                </Link>
                <p className="mt-0.5 break-words text-sm text-rose-300">{a.error ?? "The publishing job has not run. Check that the scheduling agent is enabled and pg_cron is on."}</p>
                <p className="mt-0.5 text-xs text-mist">
                  Planned for {formatIST(a.scheduled_at)}
                  {a.tries > 0 && ` · ${a.tries} failed tries`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pictures.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-bold">Articles without a picture</h2>
          <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
            {pictures.map((p) => (
              <li key={p.articleId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/articles/${p.articleId}`} className="font-medium hover:text-neon-soft">
                    {p.title}
                  </Link>
                  <p className="mt-0.5 break-words text-sm text-mist">{p.error}</p>
                </div>
                <RetryImage articleId={p.articleId} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {stories.length > 0 && (
        <section>
          <h2 className="mb-1 font-display text-lg font-bold">Stories that failed 3 times</h2>
          <p className="mb-3 text-sm text-mist">A retry continues after the last finished step.</p>
          <StoryList stories={stories} actions={(s) => <StoryActions id={s.id} status={s.status} />} />
        </section>
      )}
      {runs.length > 0 && (
        <section>
          <h2 className="mb-1 font-display text-lg font-bold">Failed jobs in the last 14 days</h2>
          <p className="mb-3 text-sm text-mist">Article jobs are tried again automatically. Research is tried up to 3 times a day. You can also retry it here.</p>
          <div className="rounded-2xl border border-line bg-panel px-5 py-2">
            <RunList runs={runs} actions={(r) => ((r.task === "research" || r.task === "process") && r.id === runs.find((x) => x.task === r.task)?.id ? <RetryRun task={r.task} /> : null)} />
          </div>
        </section>
      )}
    </div>
  );
}
