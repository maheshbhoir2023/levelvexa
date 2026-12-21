import type { Metadata } from "next";
import { PlanArticles } from "@/components/admin/AutomationControls";
import PublishingCalendar from "@/components/admin/PublishingCalendar";
import { Notice } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { getCalendar } from "@/lib/automation-data";
import { addDays, calendarDays, dayIST, isDay, type CalendarView } from "@/lib/schedule";

export const metadata: Metadata = { title: "Publishing Calendar" };

export default async function Page({ searchParams }: PageProps<"/admin/automation/calendar">) {
  await requireAdmin(); // before reading the clock: this page is never prerendered
  const q = await searchParams;
  const view: CalendarView = q.view === "day" || q.view === "week" ? q.view : "month";
  const today = dayIST(new Date());
  const day = isDay(q.day) ? q.day : today;
  const days = calendarDays(view, day);
  const data = await getCalendar(days[0], addDays(days[days.length - 1], 1));
  return (
    <div className="space-y-5">
      {!data.schedulerOn && <Notice kind="info">The scheduling agent is disabled. Scheduled articles are not published until you enable it.</Notice>}
      <PublishingCalendar view={view} day={day} today={today} days={days} events={data.events} approved={data.approved} slots={data.slots} />
      {data.schedulerOn && <PlanArticles count={data.approved.length} />}
    </div>
  );
}
