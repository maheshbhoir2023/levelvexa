import type { Metadata } from "next";
import { Empty, RunList } from "@/components/admin/AutomationLists";
import { listRuns } from "@/lib/automation-data";

export const metadata: Metadata = { title: "Research History" };

export default async function Page() {
  const runs = await listRuns({ task: "research" });
  return runs.length ? (
    <section className="rounded-2xl border border-line bg-panel px-5 py-2">
      <RunList runs={runs} />
    </section>
  ) : (
    <Empty>No research yet. Start it on the Overview tab.</Empty>
  );
}
