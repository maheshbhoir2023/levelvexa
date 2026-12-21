import type { Metadata } from "next";
import Link from "next/link";
import { ClickBars, DailyClicks } from "@/components/admin/store/Charts";
import { getClickStats } from "@/lib/store/admin-data";

export const metadata: Metadata = { title: "Click Analytics" };

const ranges = [7, 30, 90, 365];

export default async function Page({ searchParams }: PageProps<"/admin/store/clicks">) {
  const raw = Number((await searchParams).days);
  const days = ranges.includes(raw) ? raw : 30;
  const s = await getClickStats(days);
  return (
    <div className="space-y-6">
      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {ranges.map((d) => (
          <Link
            key={d}
            href={`?days=${d}`}
            aria-current={d === days ? "true" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm ring-1 ${d === days ? "bg-neon/20 text-white ring-neon/50" : "text-mist ring-line hover:text-white"}`}
          >
            Last {d} days
          </Link>
        ))}
      </nav>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {[
          ["Product clicks", s.total],
          ["Visits with consent", s.sessions],
          ["Clicks since the start", s.all_time],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end rounded-2xl border border-line bg-panel p-4">
            <dt className="mt-1 text-sm text-mist">{label}</dt>
            <dd className="text-3xl font-semibold">{value.toLocaleString("en-IN")}</dd>
          </div>
        ))}
      </dl>
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-4 font-display text-lg font-bold">Clicks per day</h2>
        <DailyClicks key={days} days={s.daily} />
      </section>
      <div className="grid gap-6 md:grid-cols-2">
        {(
          [
            ["Clicks by shop", s.stores],
            ["Top products", s.products],
            ["Top categories", s.categories],
            ["Where the clicks came from", s.sources],
          ] as const
        ).map(([title, items]) => (
          <section key={title} className="min-w-0 rounded-2xl border border-line bg-panel p-5">
            <h2 className="mb-4 font-display text-lg font-bold">{title}</h2>
            <ClickBars items={items} />
          </section>
        ))}
      </div>
      <p className="text-sm text-mist">
        A click is not a sale. Sales and commissions are shown only in the reports you import. Known bots and double clicks are not counted. “site:” means a place on this website.
      </p>
    </div>
  );
}
