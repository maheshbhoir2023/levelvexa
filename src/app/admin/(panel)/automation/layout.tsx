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
      <PageHeader title="AI Automation Center" intro="Eight AI agents find gaming news, check the sources and prepare drafts for you. Nothing is published without your approval." />
      {problem ? (
        <Notice kind="error">The automation tables are not complete in your database. Run the migrations listed in docs/NEWS_AUTOMATION.md. ({problem})</Notice>
      ) : (
        <>
          <AutomationTabs />
          {children}
        </>
      )}
    </>
  );
}
