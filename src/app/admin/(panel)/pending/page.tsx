import type { Metadata } from "next";
import Link from "next/link";
import Icon from "@/components/Icon";
import ArticleTable from "@/components/admin/ArticleTable";
import PageHeader from "@/components/admin/PageHeader";
import { listAdminArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Pending Approval" };

export default async function Page() {
  const rows = await listAdminArticles({ statuses: ["pending_approval"] });
  return (
    <>
      <PageHeader title="Pending Approval" intro="Review each article, then approve it or reject it with a reason.">
        <Link href="/admin/articles/new" className="btn btn-primary">
          <Icon name="plus" size={18} /> Create article
        </Link>
      </PageHeader>
      <ArticleTable rows={rows} empty="Nothing is waiting for approval." />
    </>
  );
}
