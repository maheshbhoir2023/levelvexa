import type { Metadata } from "next";
import ArticleTable from "@/components/admin/ArticleTable";
import PageHeader from "@/components/admin/PageHeader";
import RunSchedulerButton from "@/components/admin/RunSchedulerButton";
import { listAdminArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Scheduled" };

export default async function ScheduledPage() {
  const [scheduled, approved] = await Promise.all([listAdminArticles({ statuses: ["scheduled"] }), listAdminArticles({ statuses: ["approved"] })]);
  scheduled.sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""));
  return (
    <>
      <PageHeader title="Scheduled" intro="Approved articles publish automatically at their scheduled time (IST). The server checks every minute.">
        <RunSchedulerButton />
      </PageHeader>
      <ArticleTable rows={scheduled} empty="Nothing is scheduled." />
      <h2 className="mb-4 mt-12 font-display text-2xl font-bold">Approved, ready to publish</h2>
      <p className="-mt-2 mb-4 text-mist">Publish these now or give them a schedule.</p>
      <ArticleTable rows={approved} idPrefix="approved" empty="No approved articles are waiting." />
    </>
  );
}
