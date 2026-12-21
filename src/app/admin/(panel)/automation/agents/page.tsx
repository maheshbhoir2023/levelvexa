import type { Metadata } from "next";
import Link from "next/link";
import { AgentSwitch } from "@/components/admin/AutomationControls";
import { AgentBadge, agentNames, usd } from "@/components/admin/AutomationLists";
import { listAgents } from "@/lib/automation-data";
import type { AgentName } from "@/lib/database.types";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "AI Agents" };

/** The growth, social and newsletter jobs have their own switches in the Growth Center. */
type NewsAgent = Exclude<AgentName, "approval" | "growth" | "social" | "newsletter">;

/** What each agent does, and what happens when it is disabled. In working order. */
const about: Record<NewsAgent, [does: string, off: string]> = {
  research: ["Finds fresh gaming news in trusted websites, RSS feeds and web search.", "No new stories are collected."],
  verification: ["Opens the sources, compares them and gives every story a confidence score.", "No articles are written, because nothing may be written without a check."],
  writing: ["Writes an original English article from the confirmed facts.", "Stories wait until you enable it again."],
  seo: ["Improves the headline, address, description and tags, and suggests internal links.", "Articles keep the writer's own title and description."],
  image: ["Creates an original 16:9 picture with a description.", "Articles are saved as drafts without a picture."],
  duplicate: ["Compares stories with earlier stories and your articles.", "No articles are written, because repeats could not be found."],
  scheduling: ["Publishes approved articles at their scheduled time and tries again after an error.", "Scheduled articles wait. You can still publish by hand."],
  monitoring: ["Watches every job and the budget, and warns you about problems.", "No warnings are sent. The budget limits still work."],
};

const text = (name: AgentName) => about[name as NewsAgent] ?? ["", ""];

export default async function Page() {
  const agents = await listAgents();
  const order: string[] = Object.keys(about);
  agents.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {agents.map((a) => (
        <li key={a.name} className="flex flex-col rounded-2xl border border-line bg-panel p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">{agentNames[a.name]}</h2>
            <AgentBadge status={a.status} />
          </div>
          <p className="mt-2 text-sm text-mist">{text(a.name)[0]}</p>
          {!a.enabled && <p className="mt-2 text-sm text-amber-200">Disabled. {text(a.name)[1]}</p>}
          <div className="mt-4 border-t border-line/70 pt-3 text-sm">
            {a.last ? (
              <>
                <p className="text-xs text-mist">Last job: {formatIST(a.last.started_at)}</p>
                <p className={`mt-1 line-clamp-3 break-words ${a.last.status === "failed" ? "text-rose-300" : ""}`}>{a.last.status === "running" ? "Working..." : (a.last.error ?? a.last.detail ?? "Done")}</p>
              </>
            ) : (
              <p className="text-mist">No jobs yet.</p>
            )}
            <p className="mt-2 text-xs text-mist">
              Today: {a.today?.jobs ?? 0} jobs, {a.today?.failed ?? 0} failed{a.today && a.today.cost > 0 && `, about ${usd(a.today.cost)}`}
            </p>
          </div>
          <div className="mt-auto flex flex-wrap items-start gap-2 pt-4">
            <AgentSwitch name={a.name} label={agentNames[a.name]} enabled={a.enabled} />
            <Link href={`/admin/automation/logs?agent=${a.name}`} className="btn btn-ghost">
              View logs
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
