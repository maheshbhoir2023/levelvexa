import type { Metadata } from "next";
import Link from "next/link";
import { RetryImage, StoryActions } from "@/components/admin/AutomationControls";
import { Empty, RunList, StoryList } from "@/components/admin/AutomationLists";
import { listCandidates, listMissingPictures, listRuns } from "@/lib/automation-data";

export const metadata: Metadata = { title: "Failed Jobs" };

export default async function Page() {
  const [stories, pictures, runs] = await Promise.all([listCandidates("failed"), listMissingPictures(), listRuns({ failed: true })]);
  if (!stories.length && !pictures.length && !runs.length) return <Empty>No failed jobs.</Empty>;
  return (
    <div className="space-y-8">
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
          <p className="mb-3 text-sm text-mist">Article jobs are tried again automatically. If research failed, start it again on the Overview tab.</p>
          <div className="rounded-2xl border border-line bg-panel px-5 py-2">
            <RunList runs={runs} />
          </div>
        </section>
      )}
    </div>
  );
}
