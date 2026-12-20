import type { Metadata } from "next";
import Link from "next/link";
import { Empty, StoryList, storyStatus } from "@/components/admin/AutomationLists";
import { listCandidates } from "@/lib/automation-data";
import type { CandidateStatus } from "@/lib/database.types";

export const metadata: Metadata = { title: "News Candidates" };

export default async function Page({ searchParams }: PageProps<"/admin/automation/candidates">) {
  const { status: raw } = await searchParams;
  const status = typeof raw === "string" && Object.hasOwn(storyStatus, raw) ? (raw as CandidateStatus) : undefined;
  const stories = await listCandidates(status);
  const filters: [CandidateStatus | undefined, string][] = [[undefined, "All"], ...(Object.keys(storyStatus) as CandidateStatus[]).map((s): [CandidateStatus, string] => [s, storyStatus[s].label])];
  return (
    <>
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {filters.map(([s, label]) => (
          <Link
            key={label}
            href={s ? `?status=${s}` : "/admin/automation/candidates"}
            aria-current={s === status ? "true" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm ring-1 ${s === status ? "bg-neon/20 text-white ring-neon/50" : "text-mist ring-line hover:text-white"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {stories.length ? <StoryList stories={stories} /> : <Empty>No stories here.</Empty>}
    </>
  );
}
