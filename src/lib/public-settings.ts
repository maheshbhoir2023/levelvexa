import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { AdKey } from "@/lib/database.types";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/** Settings that visitors may see: active ad places and the official social profiles. */
export const SITE_TAG = "site-settings";
export type AdPlace = { key: AdKey; ad_slot: string; position: number; devices: "all" | "desktop" | "mobile" };

/** AdSense publisher ID (ca-pub-…) and GA4 measurement ID (G-…). Both are visible on every website that uses them. */
export const adClient = () => {
  const id = (process.env.ADSENSE_PUBLISHER_ID ?? "").trim().replace(/^pub-/, "ca-pub-");
  return /^ca-pub-\d{10,20}$/.test(id) ? id : null;
};
export const gaId = () => {
  const id = (process.env.GA_MEASUREMENT_ID ?? "").trim().toUpperCase();
  return /^G-[A-Z0-9]{4,15}$/.test(id) ? id : null;
};

export async function getAds(): Promise<AdPlace[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SITE_TAG);
  if (!isSupabaseConfigured || !adClient()) return [];
  const { data, error } = await createSupabasePublicClient().rpc("public_ads");
  if (error) console.error("[ads] not loaded:", error.message);
  return data ?? [];
}

export async function getSocialProfiles(): Promise<{ platform: string; profile_url: string }[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SITE_TAG);
  if (!isSupabaseConfigured) return [];
  const { data } = await createSupabasePublicClient().rpc("public_social_profiles");
  return data ?? [];
}
