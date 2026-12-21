"use client";

import { useSyncExternalStore } from "react";

/** Visitor's own choice for analytics and advertising. Nothing of both is loaded before a yes. */
export const SITE_CONSENT = "lv_consent";
const EVENT = "lv-consent";
export type Consent = "open" | "signal" | "none" | "analytics" | "ads" | "all";

function read(): Consent {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  // A privacy signal of the browser is a no
  if (nav.globalPrivacyControl || nav.doNotTrack === "1") return "signal";
  return (document.cookie.match(new RegExp(`(?:^|; )${SITE_CONSENT}=(none|analytics|ads|all)`))?.[1] as Consent | undefined) ?? "open";
}

export function saveConsent(v: "none" | "analytics" | "ads" | "all" | null) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SITE_CONSENT}=${v ?? ""}; Path=/; Max-Age=${v ? 15_552_000 : 0}; SameSite=Lax${secure}`;
  if (v !== "analytics" && v !== "all") {
    // A withdrawn yes also removes the cookies of Google Analytics
    for (const c of document.cookie.split("; ")) {
      const name = c.split("=")[0];
      if (!/^_ga/.test(name)) continue;
      const parts = location.hostname.split(".");
      for (const d of ["", ...parts.map((_, i) => `; Domain=.${parts.slice(i).join(".")}`)]) document.cookie = `${name}=; Path=/; Max-Age=0${d}`;
    }
  }
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
export const useConsent = () => useSyncExternalStore(subscribe, read, (): Consent => "signal");
export const allowsAnalytics = (c: Consent) => c === "analytics" || c === "all";
export const allowsAds = (c: Consent) => c === "ads" || c === "all";
