import type { Metadata } from "next";
import { BudgetForm, DailyLimit, PauseResume, ScheduleForm, TrustedSources } from "@/components/admin/AutomationControls";
import { getAutomationSettings } from "@/lib/automation-data";
import { newsModel } from "@/lib/news/cost";
import { imageProvider } from "@/lib/news/images";
import { isEmailConfigured } from "@/lib/news/notify";
import { missingAutomationConfig } from "@/lib/supabase/robot";

export const metadata: Metadata = { title: "Automation Settings" };

export default async function Page() {
  const { settings, sources } = await getAutomationSettings();
  const missing = missingAutomationConfig();
  const provider = imageProvider();
  // Shows only whether a key is set, never its value.
  const services: [string, string, boolean][] = [
    ["Claude and news robot", missing.length ? `Missing: ${missing.join(", ")}` : `Ready, model ${newsModel()}`, !missing.length],
    ["Daily schedule", (process.env.CRON_SECRET || process.env.AUTOMATION_SECRET || "").length >= 32 ? "CRON_SECRET is set" : "CRON_SECRET is missing or too short", (process.env.CRON_SECRET || process.env.AUTOMATION_SECRET || "").length >= 32],
    [
      "Pictures",
      provider === "artwork" ? "Built-in abstract artwork (free)" : provider === "openai" ? (process.env.IMAGE_PROVIDER_API_KEY ? "AI pictures (OpenAI)" : "IMAGE_PROVIDER_API_KEY is missing") : "IMAGE_PROVIDER has an unknown value",
      provider === "artwork" || (provider === "openai" && Boolean(process.env.IMAGE_PROVIDER_API_KEY)),
    ],
    ["NewsAPI (optional)", process.env.NEWS_API_KEY ? "On" : "Off. Web search and RSS feeds are used.", true],
    ["Email alerts (optional)", isEmailConfigured() ? "On" : "Off. Notifications appear in this dashboard.", true],
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Daily schedule</h2>
          <p className="mb-4 mt-1 text-sm text-mist">{settings.enabled ? "On. The server starts the agents every day at these times." : "Paused. Nothing starts by itself."}</p>
          <PauseResume enabled={settings.enabled} />
          <div className="mt-5 border-t border-line pt-5">
            <ScheduleForm research={settings.research_time.slice(0, 5)} writing={settings.writing_time.slice(0, 5)} slots={settings.publish_slots.map((s) => s.slice(0, 5))} />
          </div>
          <div className="mt-5 border-t border-line pt-5">
            <DailyLimit dailyLimit={settings.daily_limit} />
          </div>
        </section>
        <div className="space-y-6">
        <section id="budget" className="scroll-mt-24 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">AI budget</h2>
          <p className="mb-4 mt-1 text-sm text-mist">At the limit, no new paid job starts. A story that is already being written is finished, so the cost can go slightly over.</p>
          <BudgetForm daily={settings.daily_budget} monthly={settings.monthly_budget} warn={settings.budget_warn_percent} />
        </section>
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Services</h2>
          <dl className="mt-3 divide-y divide-line/70 text-sm">
            {services.map(([name, text, ok]) => (
              <div key={name} className="grid gap-1 py-2.5 sm:grid-cols-[180px_1fr]">
                <dt className="font-medium">{name}</dt>
                <dd className={`break-words ${ok ? "text-mist" : "text-amber-200"}`}>{text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-mist">Keys are set as environment variables on the server. See docs/NEWS_AUTOMATION.md.</p>
        </section>
        </div>
      </div>
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="font-display text-lg font-bold">Trusted sources</h2>
        <p className="mb-4 mt-1 text-sm text-mist">
          A story needs one official source, or two different press sites. Facts from any other website are ignored. Add an RSS feed only if its terms allow this use.
        </p>
        <TrustedSources sources={sources} />
      </section>
    </div>
  );
}
