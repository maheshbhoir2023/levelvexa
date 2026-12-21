import type { Metadata } from "next";
import { RunList } from "@/components/admin/AutomationLists";
import { AccountForm, GrowthSettingsForm, RunGrowth } from "@/components/admin/growth/GrowthControls";
import { Panel } from "@/components/admin/growth/parts";
import { hasMailWebhook, mailProvider, missingMailConfig } from "@/lib/email";
import { getSettings, listAccounts, listGrowthRuns } from "@/lib/growth/admin-data";
import { missingFor } from "@/lib/growth/google";
import { missingSocialConfig } from "@/lib/growth/publish";
import { PLATFORMS, platformList } from "@/lib/growth/social";
import { adClient, gaId } from "@/lib/public-settings";
import { missingRobotConfig } from "@/lib/supabase/robot";

export const metadata: Metadata = { title: "Growth Automation Settings" };

export default async function Page() {
  const [s, accounts, runs] = await Promise.all([getSettings(), listAccounts(), listGrowthRuns()]);
  // Shows only whether a setting exists, never its value
  const cron = (process.env.CRON_SECRET || process.env.AUTOMATION_SECRET || "").length >= 32;
  const services: [string, string[], string][] = [
    ["Server robot", missingRobotConfig(), "Ready"],
    ["Daily schedule", cron ? [] : ["CRON_SECRET (at least 32 characters)"], "Ready"],
    ["AI texts and advice", process.env.ANTHROPIC_API_KEY ? [] : ["ANTHROPIC_API_KEY"], "Ready"],
    ["Google Analytics tag", gaId() ? [] : ["GA_MEASUREMENT_ID"], "On the website, after consent"],
    ["Google Analytics reports", missingFor.analytics(), "Connected"],
    ["Google Search Console", missingFor.search(), "Connected"],
    ["AdSense on the website", adClient() ? [] : ["ADSENSE_PUBLISHER_ID"], "Publisher ID set"],
    ["AdSense reports", missingFor.adsense(), "Connected"],
    ["Email service", missingMailConfig(), `${mailProvider()?.name} connected`],
    ["Email statistics", hasMailWebhook() ? [] : ["EMAIL_WEBHOOK_SECRET"], "On"],
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Automation" intro="The server does this work. No browser has to be open.">
          <GrowthSettingsForm
            settings={{
              growth_enabled: s.growth_enabled,
              growth_time: s.growth_time.slice(0, 5),
              social_drafts: s.social_drafts,
              newsletter_drafts: s.newsletter_drafts,
              newsletter_weekday: s.newsletter_weekday,
              newsletter_time: s.newsletter_time.slice(0, 5),
              newsletter_address: s.newsletter_address ?? "",
            }}
          />
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
            <RunGrowth />
            <RunGrowth task="social" label="Publish due posts now" />
            <RunGrowth task="newsletter" label="Send due newsletters now" />
          </div>
        </Panel>
        <Panel title="Connections" intro="Keys are stored only as environment variables on the server. See docs/GROWTH_SETUP.md.">
          <dl className="divide-y divide-line/70 text-sm">
            {services.map(([name, missing, ok]) => (
              <div key={name} className="grid gap-1 py-2.5 sm:grid-cols-[190px_1fr]">
                <dt className="font-medium">{name}</dt>
                <dd className={`break-words ${missing.length ? "text-amber-200" : "text-emerald-300"}`}>{missing.length ? `Missing: ${missing.join(", ")}` : ok}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
      <h2 className="font-display text-xl font-bold">Social media accounts</h2>
      <div className="grid gap-6 xl:grid-cols-2">
        {platformList.map((p) => {
          const a = accounts.find((x) => x.platform === p);
          return (
            a && (
              <Panel key={p} title={PLATFORMS[p].name}>
                <AccountForm account={{ platform: p, handle: a.handle ?? "", profile_url: a.profile_url ?? "", enabled: a.enabled, use_api: a.use_api }} name={PLATFORMS[p].name} missing={missingSocialConfig(p)} canUseApi={p !== "youtube"} />
              </Panel>
            )
          );
        })}
      </div>
      <Panel title="Automation log" intro="A failed daily check is tried again up to 3 times a day.">{runs.length ? <RunList runs={runs} /> : <p className="text-sm text-mist">No jobs yet.</p>}</Panel>
    </div>
  );
}
