"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import { articleWorkflow, type ActionResult } from "@/app/admin/actions";
import type { CalendarItem } from "@/lib/automation-data";
import { addDays, addMonths, dayIST, nextFreeSlots, timeIST, type CalendarView } from "@/lib/schedule";
import { formatIST } from "@/lib/time";
import { Modal, Notice, StatusBadge, inputCls } from "./ui";

const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...o }).format(new Date(`${day}T00:00:00Z`));
const views: [CalendarView, string][] = [["day", "Day"], ["week", "Week"], ["month", "Month"]];

type Dialog = { item: CalendarItem | null; date: string; time: string } | null;

/** Day, week and month calendar. Drag an article to a day, or use the buttons. The server checks every change. */
export default function PublishingCalendar({ view, day, today, days, events, approved, slots }: { view: CalendarView; day: string; today: string; days: string[]; events: CalendarItem[]; approved: CalendarItem[]; slots: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const scheduled = events.filter((e) => e.status === "scheduled");
  const move = (n: number) => (view === "month" ? addMonths(day, n) : addDays(day, view === "week" ? n * 7 : n));
  const url = (v: CalendarView, d: string) => `?view=${v}&day=${d}`;
  const title = view === "month" ? fmt(day, { month: "long", year: "numeric" }) : view === "day" ? fmt(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : `${fmt(days[0], { day: "numeric", month: "short" })} to ${fmt(days[6], { day: "numeric", month: "short", year: "numeric" })}`;

  /** Opens the dialog with a sensible time for that day. */
  const plan = (item: CalendarItem | null, date?: string, time?: string) => {
    const taken = scheduled.filter((e) => e.id !== item?.id).flatMap((e) => e.at ?? []);
    const from = date && date > today ? Date.parse(`${date}T00:00:00+05:30`) - 15 * 60_000 : undefined;
    const free = nextFreeSlots(1, slots, taken, from)[0];
    const own = item?.status === "scheduled" && item.at ? item.at : null;
    const fallback = free && (!date || dayIST(free) === date) ? { date: dayIST(free), time: timeIST(free) } : { date: date ?? today, time: "21:00" };
    setResult(null);
    setDialog({ item, date: date ?? (own ? dayIST(own) : fallback.date), time: time ?? (own ? timeIST(own) : fallback.time) });
  };

  const send = (id: string, action: Parameters<typeof articleWorkflow>[1]) =>
    start(async () => {
      const r = await articleWorkflow(id, action);
      setResult(r);
      if (r.ok) {
        setDialog(null);
        router.refresh();
      }
    });

  const drop = (e: React.DragEvent, date: string) => {
    e.preventDefault();
    setOver(null);
    const item = [...approved, ...scheduled].find((a) => a.id === e.dataTransfer.getData("text/plain"));
    if (item && date >= today) plan(item, date);
  };

  const chip = (e: CalendarItem) => (
    <button
      key={e.id}
      draggable={e.status === "scheduled"}
      onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.id)}
      onClick={() => plan(e)}
      title={e.title}
      className={`block w-full rounded-lg px-2 py-1.5 text-left text-xs ring-1 ${e.status === "published" ? "bg-emerald-400/10 ring-emerald-300/40" : "cursor-grab bg-neon/15 ring-neon/40"} hover:brightness-125`}
    >
      <span className={`font-semibold ${e.status === "published" ? "text-emerald-300" : "text-neon-soft"}`}>
        {e.at && timeIST(e.at)} {e.status === "published" ? "Published" : "Scheduled"}
      </span>
      <span className={view === "month" ? "line-clamp-2" : "line-clamp-3"}>{e.title}</span>
    </button>
  );

  const on = (d: string) => events.filter((e) => e.at && dayIST(e.at) === d).sort((a, b) => a.at!.localeCompare(b.at!));
  const current = dialog?.item;

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto font-display text-xl font-bold" aria-live="polite">
            {title}
          </h2>
          <div className="flex gap-1">
            <Link href={url(view, move(-1))} aria-label={`Previous ${view}`} className="btn btn-ghost size-11 p-0">
              <Icon name="arrow" size={16} className="rotate-180" />
            </Link>
            <Link href={url(view, today)} className="btn btn-ghost">
              Today
            </Link>
            <Link href={url(view, move(1))} aria-label={`Next ${view}`} className="btn btn-ghost size-11 p-0">
              <Icon name="arrow" size={16} />
            </Link>
          </div>
          <div className="flex rounded-xl p-1 ring-1 ring-line" role="group" aria-label="Calendar view">
            {views.map(([v, label]) => (
              <Link key={v} href={url(v, day)} aria-current={v === view ? "true" : undefined} className={`flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold ${v === view ? "bg-neon/25 text-white" : "text-mist hover:text-white"}`}>
                {label}
              </Link>
            ))}
          </div>
        </div>

        {result && !dialog && (
          <div className="mb-4">
            <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>
          </div>
        )}

        {view === "day" ? (
          <DayList
            items={on(day)}
            slots={slots}
            chip={chip}
            add={day >= today && approved.length ? (t) => plan(approved.length === 1 ? approved[0] : null, day, t) : undefined}
          />
        ) : (
          <>
            <div className="hidden grid-cols-7 gap-1.5 pb-2 text-center text-xs font-semibold text-mist md:grid" aria-hidden>
              {days.slice(0, 7).map((d) => (
                <span key={d}>{fmt(d, { weekday: "short" })}</span>
              ))}
            </div>
            <ul className="grid gap-1.5 md:grid-cols-7">
              {days.map((d) => {
                const items = on(d);
                const outside = view === "month" && d.slice(0, 7) !== day.slice(0, 7);
                const open = d >= today;
                return (
                  <li
                    key={d}
                    onDragOver={(e) => {
                      if (!open) return;
                      e.preventDefault();
                      setOver(d);
                    }}
                    onDragLeave={() => setOver(null)}
                    onDrop={(e) => drop(e, d)}
                    className={`min-w-0 rounded-xl border p-2 ${view === "week" ? "md:min-h-72" : "md:min-h-28"} ${over === d ? "border-volt bg-volt/10" : d === today ? "border-neon/60 bg-panel" : "border-line bg-panel"} ${outside ? "opacity-50" : ""} ${view === "month" && !items.length && d !== today ? "max-md:hidden" : ""}`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <Link href={url("day", d)} aria-label={fmt(d, { weekday: "long", day: "numeric", month: "long" })} className={`rounded px-1 text-sm font-semibold hover:text-neon-soft ${d === today ? "text-neon-soft" : ""}`}>
                        <span className="md:hidden">{fmt(d, { weekday: "short", day: "numeric", month: "short" })}</span>
                        <span className="max-md:hidden">{Number(d.slice(8))}</span>
                      </Link>
                      {open && approved.length > 0 && (
                        <button onClick={() => plan(approved.length === 1 ? approved[0] : null, d)} aria-label={`Schedule an article on ${fmt(d, { day: "numeric", month: "long" })}`} className="grid size-7 place-items-center rounded-lg text-mist hover:bg-panel-2 hover:text-white">
                          <Icon name="plus" size={14} />
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5">{items.map(chip)}</div>
                  </li>
                );
              })}
            </ul>
            {view === "month" && !events.length && <p className="mt-3 text-sm text-mist md:hidden">Nothing is scheduled or published in this month.</p>}
          </>
        )}
        <p className="mt-3 text-xs text-mist">All times are India time (IST).</p>
      </div>

      <section className="h-fit rounded-2xl border border-line bg-panel p-4">
        <h2 className="font-display text-lg font-bold">Approved, no time yet</h2>
        {approved.length ? (
          <>
            <p className="mt-1 text-xs text-mist">Drag an article to a day, or press Schedule.</p>
            <ul className="mt-3 grid gap-2 md:grid-cols-2 2xl:grid-cols-1">
              {approved.map((a) => (
                <li key={a.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)} className="cursor-grab rounded-xl bg-volt/10 p-3 text-sm ring-1 ring-volt/40">
                  <p className="line-clamp-3 font-medium">{a.title}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-mist">{a.category}</span>
                    <button onClick={() => plan(a)} className="btn btn-ghost h-9 text-xs">
                      Schedule
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-mist">
            Nothing here. Only articles you approved can be scheduled.{" "}
            <Link href="/admin/automation/pending" className="text-volt-soft hover:underline">
              Open pending articles
            </Link>
          </p>
        )}
      </section>

      <Modal open={dialog !== null} onClose={() => setDialog(null)} title={current?.status === "published" ? "Published article" : current?.status === "scheduled" ? "Scheduled article" : "Schedule an article"}>
        {dialog && (
          <div className="space-y-4">
            {current ? (
              <div>
                <StatusBadge status={current.status} />
                <p className="mt-2 font-semibold">{current.title}</p>
                <p className="text-sm text-mist">
                  {current.category}
                  {current.at && ` · ${formatIST(current.at)}`}
                </p>
              </div>
            ) : (
              <label className="block text-sm font-semibold">
                Approved article
                <select defaultValue="" onChange={(e) => setDialog({ ...dialog, item: approved.find((a) => a.id === e.target.value) ?? null })} className={`${inputCls} mt-1.5 font-normal`}>
                  <option value="" disabled>
                    Choose an article
                  </option>
                  {approved.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {current?.status === "published" ? (
              <div className="flex flex-wrap gap-2">
                <Link href={`/news/${current.slug}`} target="_blank" className="btn btn-primary">
                  View live
                </Link>
                <Link href={`/admin/articles/${current.id}`} className="btn btn-ghost">
                  Open in admin
                </Link>
              </div>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (current) send(current.id, { type: "schedule", date: dialog.date, time: dialog.time });
                }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm font-semibold">
                    Date
                    <input type="date" required min={today} value={dialog.date} onChange={(e) => setDialog({ ...dialog, date: e.target.value })} className={`${inputCls} mt-1.5 font-normal [color-scheme:dark]`} />
                  </label>
                  <label className="text-sm font-semibold">
                    Time (IST)
                    <input type="time" required value={dialog.time} onChange={(e) => setDialog({ ...dialog, time: e.target.value })} className={`${inputCls} mt-1.5 font-normal [color-scheme:dark]`} />
                  </label>
                </div>
                {result && !result.ok && <Notice kind="error">{result.error}</Notice>}
                <div className="flex flex-wrap gap-2">
                  <button disabled={pending || !current} className="btn btn-primary disabled:opacity-50">
                    {pending ? "Saving..." : current?.status === "scheduled" ? "Reschedule" : "Schedule"}
                  </button>
                  {current?.status === "scheduled" && (
                    <button type="button" disabled={pending} onClick={() => send(current.id, { type: "unschedule" })} className="btn text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10">
                      Cancel schedule
                    </button>
                  )}
                  {current && (
                    <Link href={`/admin/articles/${current.id}`} className="btn btn-ghost">
                      Open article
                    </Link>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

/** The publishing times of one day, free or used, together with everything else on that day. */
function DayList({ items, slots, chip, add }: { items: CalendarItem[]; slots: string[]; chip: (e: CalendarItem) => React.ReactNode; add?: (time: string) => void }) {
  const times = [...new Set([...slots, ...items.map((e) => timeIST(e.at!))])].sort();
  return (
    <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-4">
      {times.map((t) => {
        const here = items.filter((e) => timeIST(e.at!) === t);
        return (
          <li key={t} className="grid grid-cols-[56px_1fr] items-center gap-3 py-3">
            <span className="text-sm font-semibold tabular-nums text-mist">{t}</span>
            {here.length ? (
              <div className="space-y-1.5">{here.map(chip)}</div>
            ) : (
              <div className="flex items-center justify-between gap-3 text-sm text-mist">
                Free
                {add && (
                  <button onClick={() => add(t)} className="btn btn-ghost h-9 text-xs">
                    Schedule here
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
