import type { Metadata } from "next";
import ArticleTable from "@/components/admin/ArticleTable";
import { listRobotArticles } from "@/lib/automation-data";

export const metadata: Metadata = { title: "Generated Articles" };

export default async function Page() {
  return <ArticleTable rows={await listRobotArticles()} showStatusFilter empty="No articles written by the automation yet." />;
}
