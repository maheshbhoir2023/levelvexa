import Link from "next/link";
import { change } from "@/lib/growth/facts";
import type { NewsletterStatus, SocialStatus, SubscriberStatus } from "@/lib/database.types";

/** Small building blocks of the Growth Center. */

export function Panel({ title, intro, children, id }: { title: string; intro?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="min-w-0 scroll-mt-24 rounded-2xl border border-line bg-panel p-5">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {intro && <p className="mt-1 text-sm text-mist">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export type Stat = { label: string; value: string | number | null; now?: number; before?: number; note?: string };

/** null means "not measured" and is never shown as zero. */
export function Stats({ items }: { items: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((s) => {
        const c = s.now === undefined ? null : change(s.now, s.before);
        return (
          <div key={s.label} className="flex min-w-0 flex-col-reverse justify-end rounded-2xl border border-line bg-panel p-4">
            <dt className="mt-1 text-sm text-mist">
              {s.label}
              {s.note && <span className="block text-xs">{s.note}</span>}
              {c !== null && (
                <span className={`block text-xs ${Math.abs(c) < 0.005 ? "" : c > 0 ? "text-emerald-300" : "text-rose-300"}`}>
                  {Math.abs(c) < 0.005 ? "Same as the period before" : `${c > 0 ? "+" : ""}${(c * 100).toFixed(0)}% against the period before`}
                </span>
              )}
            </dt>
            <dd className="break-words text-2xl font-semibold sm:text-3xl">{s.value === null ? <span className="text-base font-normal text-mist">Not measured</span> : typeof s.value === "number" ? s.value.toLocaleString("en-IN") : s.value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Honest replacement for numbers of a service that is not connected. */
export function NotConnected({ name, error }: { name: string; error: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-mist">
      <b className="text-ink">{name}:</b> {error}
      {error.startsWith("Not connected") && " See docs/GROWTH_SETUP.md. No numbers are shown until then."}
    </p>
  );
}

export function PeriodPicker({ days, base }: { days: number; base: string }) {
  return (
    <div role="group" aria-label="Period" className="flex w-fit rounded-xl p-1 ring-1 ring-line">
      {[7, 28, 90].map((d) => (
        <Link key={d} href={`${base}?days=${d}`} aria-current={d === days ? "true" : undefined} className={`flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold ${d === days ? "bg-neon/25 text-white" : "text-mist hover:text-white"}`}>
          {d} days
        </Link>
      ))}
    </div>
  );
}

export function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-mist">{empty}</p>;
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs text-mist">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`whitespace-nowrap py-2 font-semibold ${i ? "pl-4 text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n} className="border-b border-line/60 last:border-0">
              {r.map((c, i) => (
                <td key={i} className={`py-2 ${i ? "whitespace-nowrap pl-4 text-right tabular-nums" : "min-w-40 break-words"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TONES = {
  grey: "bg-white/5 text-mist ring-line",
  amber: "bg-amber-400/10 text-amber-200 ring-amber-300/40",
  blue: "bg-volt/15 text-volt-soft ring-volt/40",
  green: "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40",
  red: "bg-rose-500/10 text-rose-300 ring-rose-400/40",
  purple: "bg-neon/15 text-neon-soft ring-neon/40",
};
export function Pill({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${TONES[tone]}`}>{children}</span>;
}

export const socialStatus: Record<SocialStatus, [label: string, tone: keyof typeof TONES]> = {
  draft: ["Waiting for approval", "amber"],
  approved: ["Approved", "blue"],
  publishing: ["Being published", "purple"],
  published: ["Published", "green"],
  failed: ["Failed", "red"],
  rejected: ["Rejected", "grey"],
};
export const letterStatus: Record<NewsletterStatus, [label: string, tone: keyof typeof TONES]> = {
  draft: ["Waiting for approval", "amber"],
  approved: ["Approved", "blue"],
  sending: ["Sending", "purple"],
  sent: ["Sent", "green"],
  cancelled: ["Cancelled", "grey"],
};
export const readerStatus: Record<SubscriberStatus, [label: string, tone: keyof typeof TONES]> = {
  pending: ["Not confirmed", "amber"],
  active: ["Active", "green"],
  unsubscribed: ["Unsubscribed", "grey"],
  bounced: ["Address does not work", "red"],
  complained: ["Marked as spam", "red"],
};
