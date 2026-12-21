import { Confidence } from "@/components/admin/AutomationLists";
import type { FactCheckData } from "@/lib/automation-data";

/** The confirmed facts, each with the exact quote from its source. */
export default function FactCheck({ data }: { data: FactCheckData }) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-lg font-bold">Fact check (news automation)</h2>
        <Confidence value={data.confidence} />
      </div>
      <p className="mt-1 text-sm text-mist">{[data.reason && `${data.reason}.`, data.explanation].filter(Boolean).join(" ")}</p>
      {data.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          {data.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {data.conflicts.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-300/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          <p className="font-semibold">The sources do not agree</p>
          <ul className="mt-1 space-y-1">
            {data.conflicts.map((c, i) => (
              <li key={i}>
                {c.point}: {c.details}
              </li>
            ))}
          </ul>
        </div>
      )}
      <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm">
        {data.facts.map((f, i) => (
          <li key={i}>
            <p>{f.claim}</p>
            <p className="mt-0.5 text-mist">
              “{f.quote}”{" "}
              {/^https?:\/\//i.test(f.source_url) && (
                <a href={f.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-volt-soft hover:underline">
                  Open source
                </a>
              )}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
