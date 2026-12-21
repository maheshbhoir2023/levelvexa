import { cleanCampaign } from "@/lib/store/rules";

let campaign: string | null = null;

/** Keeps the campaign of the address (?utm_source=instagram) in memory until the page is closed. Nothing is stored. */
export function rememberCampaign() {
  const q = new URLSearchParams(window.location.search);
  campaign = cleanCampaign([q.get("utm_source"), q.get("utm_campaign")].filter(Boolean).join(":")) ?? campaign;
}

/** Address of the click counter: the campaign if there is one, otherwise the place on the website. */
export const dealHref = (slug: string, placement: string) => `/go/${slug}?src=${encodeURIComponent(campaign ?? `site:${placement}`)}`;
