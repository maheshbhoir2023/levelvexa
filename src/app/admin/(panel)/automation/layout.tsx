import AutomationTabs from "@/components/admin/AutomationTabs";
import PageHeader from "@/components/admin/PageHeader";
import { Notice } from "@/components/admin/ui";
import { getAutomationProblem } from "@/lib/automation-data";

/** Started work keeps running after the response, within this limit (seconds). */
export const maxDuration = 300;

export default async function AutomationLayout({ children }: { children: React.ReactNode }) {
  const problem = await getAutomationProblem();
  return (
    <>
      <PageHeader title="AI News Automation" intro="Finds gaming news, checks the sources, writes drafts and sends them to you. Nothing is published without your approval." />
      {problem ? (
        <Notice kind="error">The automation tables are not complete in your database. Run the Phase 3 migrations listed in docs/NEWS_AUTOMATION.md. ({problem})</Notice>
      ) : (
        <>
          <AutomationTabs />
          {children}
        </>
      )}
    </>
  );
}
