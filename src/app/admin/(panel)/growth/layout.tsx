import PageHeader from "@/components/admin/PageHeader";
import GrowthTabs from "@/components/admin/growth/GrowthTabs";
import { Notice } from "@/components/admin/ui";
import { getGrowthProblem } from "@/lib/growth/admin-data";

/** Started work keeps running after the response, within this limit (seconds). */
export const maxDuration = 300;

export default async function GrowthLayout({ children }: { children: React.ReactNode }) {
  const problem = await getGrowthProblem();
  return (
    <>
      <PageHeader title="Growth Center" intro="Search, social media, newsletter, ads and income. Nothing is posted or sent without your approval." />
      {problem ? (
        <Notice kind="error">The growth tables are missing in your database. Run migration 016 and 017 as described in docs/GROWTH_SETUP.md. ({problem})</Notice>
      ) : (
        <>
          <GrowthTabs />
          {children}
        </>
      )}
    </>
  );
}
