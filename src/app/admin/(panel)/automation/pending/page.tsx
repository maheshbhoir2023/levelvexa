import type { Metadata } from "next";
import ArticleTable from "@/components/admin/ArticleTable";
import { listRobotArticles } from "@/lib/automation-data";

export const metadata: Metadata = { title: "Automation: Pending Approval" };

export default async function Page() {
  return (
    <>
      <p className="mb-4 text-sm text-mist">Open an article to read it with its fact check, then approve or reject it. An approved article still needs you to publish or schedule it.</p>
      <ArticleTable rows={await listRobotArticles(["pending_approval"])} empty="Nothing is waiting for approval." />
    </>
  );
}
