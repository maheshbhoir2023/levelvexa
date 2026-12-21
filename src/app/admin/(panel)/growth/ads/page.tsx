import type { Metadata } from "next";
import Link from "next/link";
import { AdsSwitch, PlacementForm } from "@/components/admin/growth/GrowthControls";
import { NotConnected, Panel, Stats, Table } from "@/components/admin/growth/parts";
import { infoPages } from "@/data/pages";
import { site } from "@/data/site";
import type { AdKey } from "@/lib/database.types";
import { getSettings, listPlacements, listPublic } from "@/lib/growth/admin-data";
import { getAdsense } from "@/lib/growth/google";
import { requireAdmin } from "@/lib/auth";
import { adClient } from "@/lib/public-settings";

export const metadata: Metadata = { title: "Advertisement Management" };

const PLACES: Record<AdKey, { name: string; where: string; positions: [number, string][]; page: "Home page" | "News page" | "Article" }> = {
  homepage_banner: { name: "Homepage banner", where: "Between two sections of the home page.", positions: [[1, "After Trending"], [2, "After Latest news"], [3, "After Games"]], page: "Home page" },
  news_listing: { name: "News listing", where: "Between the article cards of the news page.", positions: [[3, "After 3 articles"], [6, "After 6 articles"]], page: "News page" },
  article_sidebar: { name: "Article sidebar", where: "Next to the text, only on wide screens (1480 pixels or more).", positions: [], page: "Article" },
  in_article: { name: "In-article", where: "Between two paragraphs. Short articles never get this ad.", positions: [3, 4, 5, 6, 8].map((n) => [n, `After paragraph ${n}`]), page: "Article" },
  footer: { name: "Footer", where: "Above the footer.", positions: [], page: "Article" },
};
const order = Object.keys(PLACES) as AdKey[];

export default async function Page() {
  await requireAdmin(); // before reading the clock: this page is never prerendered
  const [list, settings, articles, report] = await Promise.all([listPlacements(), getSettings(), listPublic(), getAdsense(28)]);
  const placements = order.flatMap((k) => list.find((p) => p.key === k) ?? []);
  const active = new Map(placements.filter((p) => p.enabled).map((p) => [p.key, p]));
  const client = adClient();
  const r = report.data;
  // null: only the owner can answer it
  const checks: { text: string; done: boolean | null; help?: string }[] = [
    { text: "Publisher ID is set (ADSENSE_PUBLISHER_ID)", done: !!client, help: "It adds the ownership tag to every page and creates /ads.txt." },
    { text: "The website has its final https address", done: site.url.startsWith("https://"), help: `Now: ${site.url}` },
    { text: "Original, approved articles are published", done: articles.length >= 15, help: `Now: ${articles.length}. Google names no minimum. We suggest at least 15 to 25 useful articles before you apply.` },
    { text: "Demo content is switched off or replaced", done: process.env.SHOW_DEMO_CONTENT === "false", help: "Set SHOW_DEMO_CONTENT=false. The community and upcoming games sections on the home page still show marked samples. Replace them before you apply." },
    { text: "About, Contact, Terms and Privacy pages exist", done: ["about", "contact", "terms", "privacy-policy"].every((p) => p in infoPages) },
    { text: "A lawyer has checked the privacy policy and the contact mailbox works", done: null },
    { text: "Google's certified consent message is active for Europe, the UK and Switzerland", done: null, help: "In AdSense: Privacy & messaging. Our own cookie question does not replace it there." },
    { text: "You are at least 18, and the AdSense account has your real name and address", done: null },
    { text: "Google has approved the website", done: null, help: "Only Google decides this. You see the status in AdSense under Sites. LevelVexa cannot promise an approval." },
    { text: "You and your team never click on your own ads", done: null, help: "Never ask visitors to click ads either. Google closes accounts for this." },
  ];

  return (
    <div className="space-y-6">
      <Panel title={settings.ads_enabled ? "Ads are switched on" : "Ads are switched off"} intro={client ? "Ads appear only in active places, only after the visitor allowed advertising, and never on demo, login, search, legal or error pages." : "Set ADSENSE_PUBLISHER_ID on the server first. Until then no ad code is on the website."}>
        <AdsSwitch enabled={settings.ads_enabled} ready={!!client && active.size > 0} />
        {!settings.ads_enabled && client && !active.size && <p className="mt-2 text-sm text-mist">Activate at least one place below first.</p>}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        {placements.map((p) => (
          <Panel key={p.key} title={PLACES[p.key].name} intro={PLACES[p.key].where}>
            <PlacementForm ad={{ key: p.key, enabled: p.enabled, ad_slot: p.ad_slot ?? "", position: p.position, devices: p.devices }} positions={PLACES[p.key].positions} fixedDevice={p.key === "article_sidebar"} />
          </Panel>
        ))}
      </div>

      <Panel title="Preview of the ad places" intro="Purple: active. Dashed: not active. The real pages show nothing while ads are off.">
        <div className="grid gap-5 md:grid-cols-3">
          <Sketch title="Home page">
            <Block>Top story</Block>
            <Block>Trending</Block>
            {[1, 2, 3].map((n) => (
              <div key={n} className="space-y-2">
                {(active.get("homepage_banner")?.position ?? placements.find((p) => p.key === "homepage_banner")?.position) === n && <Ad on={active.has("homepage_banner")}>Homepage banner</Ad>}
                {n < 3 && <Block>{n === 1 ? "Latest news" : "Games"}</Block>}
              </div>
            ))}
            <Block>Community, store, newsletter</Block>
            <Ad on={active.has("footer")}>Footer</Ad>
          </Sketch>
          <Sketch title="News page">
            <Cards />
            {placements.find((p) => p.key === "news_listing")?.position !== 3 && <Cards />}
            <Ad on={active.has("news_listing")}>News listing</Ad>
            <Cards />
            <Ad on={active.has("footer")}>Footer</Ad>
          </Sketch>
          <Sketch title="Article">
            <Block>Headline and picture</Block>
            <div className="flex gap-2">
              <div className="flex-1 space-y-2">
                <Block>Paragraphs 1 to {placements.find((p) => p.key === "in_article")?.position}</Block>
                <Ad on={active.has("in_article")}>In-article</Ad>
                <Block>At least 3 more paragraphs</Block>
              </div>
              <div className="w-1/4">
                <Ad on={active.has("article_sidebar")} tall>
                  Sidebar
                </Ad>
              </div>
            </div>
            <Block>Related articles</Block>
            <Ad on={active.has("footer")}>Footer</Ad>
          </Sketch>
        </div>
      </Panel>

      <Panel title="Performance" intro="Last 28 days. Google calls the earnings estimated until they are paid.">
        {r ? (
          <div className="space-y-4">
            <Stats
              items={[
                { label: "Estimated earnings", value: `${r.earnings.toFixed(2)} ${r.currency}` },
                { label: "Ad impressions", value: r.impressions },
                { label: "Ad clicks", value: r.clicks },
                { label: "Page views with ads", value: r.pageViews },
              ]}
            />
            <Table head={["Ad unit", "Estimated earnings", "Impressions", "Clicks"]} rows={r.units.map((u) => [u.name, `${u.earnings.toFixed(2)} ${r.currency}`, u.impressions.toLocaleString("en-IN"), u.clicks.toLocaleString("en-IN")])} empty="No ad was shown in this period." />
          </div>
        ) : (
          <NotConnected name="AdSense" error={report.error!} />
        )}
      </Panel>

      <Panel title="AdSense readiness checklist">
        <ul className="space-y-3 text-sm">
          {checks.map((c) => (
            <li key={c.text} className="grid grid-cols-[110px_1fr] gap-3">
              <span className={c.done ? "font-semibold text-emerald-300" : c.done === null ? "font-semibold text-volt-soft" : "font-semibold text-amber-200"}>{c.done ? "Done" : c.done === null ? "Check yourself" : "Open"}</span>
              <span>
                {c.text}
                {c.help && <span className="block text-mist">{c.help}</span>}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          <Link href="/ads.txt" target="_blank" prefetch={false} className="text-volt-soft hover:underline">
            Open /ads.txt
          </Link>
        </p>
      </Panel>
    </div>
  );
}

function Sketch({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure>
      <figcaption className="mb-2 text-sm font-semibold">{title}</figcaption>
      <div className="space-y-2 rounded-xl border border-line bg-void p-3">{children}</div>
    </figure>
  );
}
const Block = ({ children }: { children: React.ReactNode }) => <div className="rounded-md bg-panel-2 px-2 py-4 text-center text-xs text-mist">{children}</div>;
const Ad = ({ on, tall, children }: { on: boolean; tall?: boolean; children: React.ReactNode }) => (
  <div className={`grid place-items-center rounded-md px-1 text-center text-xs font-semibold ${tall ? "h-full min-h-40" : "py-3"} ${on ? "bg-neon/30 text-white ring-1 ring-neon" : "border border-dashed border-line text-mist"}`}>{children}</div>
);
const Cards = () => (
  <div className="grid grid-cols-3 gap-2">
    {[1, 2, 3].map((n) => (
      <div key={n} className="h-12 rounded-md bg-panel-2" />
    ))}
  </div>
);
