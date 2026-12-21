import PageHeader from "@/components/admin/PageHeader";
import StoreTabs from "@/components/admin/store/StoreTabs";
import { Notice } from "@/components/admin/ui";
import { getStoreProblem } from "@/lib/store/admin-data";

/** Price updates and file imports may need more time than a normal page (seconds). */
export const maxDuration = 300;

export default async function StoreAdminLayout({ children }: { children: React.ReactNode }) {
  const problem = await getStoreProblem();
  return (
    <>
      <PageHeader title="Affiliate Management" intro="Products, shops, links and verified reports of the gaming store." />
      {problem ? (
        <Notice kind="error">The store tables are missing in your database. Run migration 20261220001200_affiliate_store.sql, as described in docs/AFFILIATE_STORE.md. ({problem})</Notice>
      ) : (
        <>
          <StoreTabs />
          {children}
        </>
      )}
    </>
  );
}
