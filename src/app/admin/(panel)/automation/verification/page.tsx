import type { Metadata } from "next";
import Link from "next/link";
import { Confidence, Empty, StoryBadge } from "@/components/admin/AutomationLists";
import { listReports } from "@/lib/automation-data";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Verification Reports" };

export default async function Page() {
  const reports = await listReports();
  if (!reports.length) return <Empty>No reports yet. The verification agent writes one for every story it checks.</Empty>;
  return (
    <ul className="space-y-4">
      {reports.map((r) => (
        <li key={r.id} className="rounded-2xl border border-line bg-panel p-5">
          <div className="flex flex-wrap items-center gap-2">
            <StoryBadge status={r.status} />
            <Confidence value={r.confidence} />
          </div>
          <h2 className="mt-2 font-semibold">
            <Link href={`/admin/automation/candidates/${r.id}`} className="hover:text-neon-soft">
              {r.headline}
            </Link>
          </h2>
          <p className="mt-0.5 text-xs text-mist">
            {r.category?.name ?? "Gaming"} · published {r.report?.published_on ? formatIST(r.report.published_on, false) : "date unknown"} · checked {formatIST(r.updated_at)}
          </p>
          {(r.reason || r.report?.explanation) && <p className="mt-2 max-w-3xl break-words text-sm">{r.reason || r.report?.explanation}</p>}
          {r.report && (
            <div className="mt-3 space-y-2 text-sm text-mist">
              <p>
                {r.report.facts.length} confirmed {r.report.facts.length === 1 ? "fact" : "facts"} from{" "}
                {r.report.sources.length ? r.report.sources.map((s) => `${s.name} (${s.kind === "official" ? "official" : "press"})`).join(", ") : "no trusted source"}
              </p>
              {r.report.conflicts.map((c, i) => (
                <p key={i} className="text-amber-200">
                  Sources do not agree on {c.point}: {c.details}
                </p>
              ))}
              {r.report.warnings.map((w, i) => (
                <p key={i} className="text-amber-200">
                  {w}
                </p>
              ))}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
