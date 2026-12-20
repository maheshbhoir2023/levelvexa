import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoryActions } from "@/components/admin/AutomationControls";
import { LogTable, StoryBadge } from "@/components/admin/AutomationLists";
import FactCheck from "@/components/admin/FactCheck";
import { getCandidate } from "@/lib/automation-data";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Review candidate" };

export default async function Page({ params }: PageProps<"/admin/automation/candidates/[id]">) {
  const s = await getCandidate((await params).id);
  if (!s) notFound();
  const meta: [string, React.ReactNode][] = [
    ["Game", s.category?.name ?? "—"],
    ["Source", s.source_name ?? "—"],
    [
      "Page",
      /^https?:\/\//i.test(s.source_url) ? (
        <a href={s.source_url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-volt-soft hover:underline">
          {s.source_url}
        </a>
      ) : (
        "—"
      ),
    ],
    ["Published", s.published_on ? formatIST(s.published_on, false) : "Date unknown"],
    ["Found", formatIST(s.created_at)],
    ["Attempts", s.attempts],
    ...(s.duplicate_of ? [["Same story as", s.duplicate_of] as [string, React.ReactNode]] : []),
  ];
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <StoryBadge status={s.status} />
        <h2 className="mt-3 font-display text-xl font-bold">{s.headline}</h2>
        <p className="mt-2 max-w-3xl">{s.summary}</p>
        {s.reason && <p className="mt-3 max-w-3xl break-words text-sm text-mist">{s.reason}</p>}
        <dl className="mt-4 space-y-2 text-sm">
          {meta.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
              <dt className="text-mist">{k}</dt>
              <dd className="min-w-0 break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex flex-wrap items-start gap-2">
          {s.article_id && (
            <Link href={`/admin/articles/${s.article_id}`} className="btn btn-primary">
              Open article
            </Link>
          )}
          <StoryActions id={s.id} status={s.status} />
        </div>
        {s.status === "needs_review" && (
          <p className="mt-4 max-w-3xl text-sm text-mist">
            “Check again” repeats the source check, for example after an official announcement. To use this story without the robot, open the source, check it yourself and create the article by hand.
          </p>
        )}
      </section>
      {s.factCheck && <FactCheck data={s.factCheck} />}
      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Steps</h2>
        {s.steps.length ? <LogTable logs={s.steps} /> : <p className="text-sm text-mist">No agent has worked on this story yet.</p>}
      </section>
    </div>
  );
}
