/** Date helpers for the publishing calendar. Days are "YYYY-MM-DD" and times "HH:mm", always in India time. */

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;

const atUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(atUtc(v)) && fromUtc(atUtc(v)) === v;
export const dayIST = (time: string | number | Date) => fromUtc(new Date(time).getTime() + IST);
export const timeIST = (time: string | number | Date) => new Date(new Date(time).getTime() + IST).toISOString().slice(11, 16);
export const startOfDay = (day: string) => new Date(atUtc(day) - IST).toISOString();
export const addDays = (day: string, n: number) => fromUtc(atUtc(day) + n * DAY);

export function addMonths(day: string, n: number) {
  const [y, m] = day.split("-").map(Number);
  return fromUtc(Date.UTC(y, m - 1 + n, 1));
}

export type CalendarView = "day" | "week" | "month";

/** The days a view shows. Weeks start on Monday; a month is filled up to whole weeks. */
export function calendarDays(view: CalendarView, day: string): string[] {
  const monday = (d: string) => addDays(d, -((new Date(atUtc(d)).getUTCDay() + 6) % 7));
  if (view === "day") return [day];
  if (view === "week") return Array.from({ length: 7 }, (_, i) => addDays(monday(day), i));
  const first = monday(`${day.slice(0, 7)}-01`);
  const last = addDays(addMonths(day, 1), -1);
  const days: string[] = [];
  for (let d = first; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

/** The next free publishing times: one article per time, starting at least 15 minutes from now. */
export function nextFreeSlots(count: number, slots: string[], taken: string[], now = Date.now()): string[] {
  const used = new Set(taken.map((t) => new Date(t).getTime()));
  const times = [...new Set(slots.map((s) => s.slice(0, 5)))].sort();
  const free: string[] = [];
  if (!times.length) return free;
  for (let day = dayIST(now), i = 0; free.length < count && i < 366; day = addDays(day, 1), i++) {
    for (const t of times) {
      const at = Date.parse(`${day}T${t}:00+05:30`);
      if (at >= now + 15 * 60_000 && !used.has(at) && free.length < count) free.push(new Date(at).toISOString());
    }
  }
  return free;
}
