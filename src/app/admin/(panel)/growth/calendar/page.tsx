import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import { socialStatus } from "@/components/admin/growth/parts";
import { requireAdmin } from "@/lib/auth";
import { listPosts } from "@/lib/growth/admin-data";
import { PLATFORMS } from "@/lib/growth/social";
import { addDays, addMonths, calendarDays, dayIST, isDay, startOfDay, timeIST } from "@/lib/schedule";

export const metadata: Metadata = { title: "Social Publishing Calendar" };

const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...o }).format(new Date(`${day}T00:00:00Z`));

export default async function Page({ searchParams }: PageProps<"/admin/growth/calendar">) {
  await requireAdmin(); // before reading the clock: this page is never prerendered
  const q = await searchParams;
  const today = dayIST(new Date());
  const day = isDay(q.day) ? q.day : today;
  const days = calendarDays("month", day);
  const posts = await listPosts({ from: startOfDay(days[0]), until: startOfDay(addDays(days[days.length - 1], 1)) });
  const items = posts.map((p) => ({ p, at: p.published_at ?? p.scheduled_at! })).sort((a, b) => a.at.localeCompare(b.at));
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-display text-xl font-bold">{fmt(day, { month: "long", year: "numeric" })}</h2>
        <Link href={`?day=${addMonths(day, -1)}`} aria-label="Previous month" className="btn btn-ghost size-11 p-0">
          <Icon name="arrow" size={16} className="rotate-180" />
        </Link>
        <Link href={`?day=${today}`} className="btn btn-ghost">
          Today
        </Link>
        <Link href={`?day=${addMonths(day, 1)}`} aria-label="Next month" className="btn btn-ghost size-11 p-0">
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      <ul className="grid gap-1.5 md:grid-cols-7">
        {days.map((d) => {
          const here = items.filter((i) => dayIST(i.at) === d);
          return (
            <li key={d} className={`min-w-0 rounded-xl border bg-panel p-2 md:min-h-28 ${d === today ? "border-neon/60" : "border-line"} ${d.slice(0, 7) !== day.slice(0, 7) ? "opacity-50" : ""} ${here.length || d === today ? "" : "max-md:hidden"}`}>
              <p className="mb-1.5 px-1 text-sm font-semibold">{fmt(d, { weekday: "short", day: "numeric" })}</p>
              <div className="space-y-1.5">
                {here.map(({ p, at }) => (
                  <Link key={p.id} href={`/admin/growth/social/${p.id}`} title={p.title || p.body} className={`block rounded-lg px-2 py-1.5 text-xs ring-1 hover:brightness-125 ${p.status === "published" ? "bg-emerald-400/10 ring-emerald-300/40" : p.status === "failed" ? "bg-rose-500/10 ring-rose-400/40" : "bg-neon/15 ring-neon/40"}`}>
                    <b>
                      {timeIST(at)} {PLATFORMS[p.platform].name}
                    </b>
                    <span className="block text-mist">{socialStatus[p.status][0]}</span>
                    <span className="line-clamp-2">{p.article?.title}</span>
                  </Link>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-mist">All times are India time (IST). To plan a post, open it in the Social Media Center and approve it with a date.</p>
    </div>
  );
}
