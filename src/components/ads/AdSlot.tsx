import type { AdKey } from "@/lib/database.types";
import { getPublishedArticles } from "@/lib/content";
import { adClient, getAds } from "@/lib/public-settings";
import AdUnit from "./AdUnit";

const HEIGHT: Record<AdKey, number> = { homepage_banner: 120, news_listing: 250, article_sidebar: 600, in_article: 250, footer: 120 };

/** Demo articles are marked, real ones are not. Without any article there is nothing to advertise next to. */
export async function hasRealArticles() {
  const [newest] = await getPublishedArticles();
  return !!newest && !newest.isDemo;
}

/** Only pages with real content use an ad place, never error, search, sign-in, legal or newsletter pages.
 * An ad place, or nothing while it is switched off in the dashboard or the site still shows demo articles. */
export default async function AdSlot({ place, className, minWidth }: { place: AdKey; className?: string; minWidth?: number }) {
  const client = (await hasRealArticles()) ? adClient() : null;
  const ad = (await getAds()).find((a) => a.key === place);
  return client && ad ? <AdUnit client={client} slot={ad.ad_slot} devices={ad.devices} height={HEIGHT[place]} minWidth={minWidth} className={className} /> : null;
}

export const adPosition = async (place: AdKey) => (await getAds()).find((a) => a.key === place)?.position ?? null;
