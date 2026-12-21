"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useConsent } from "@/lib/consent";
import { CONSENT_COOKIE } from "@/lib/store/consent";

const EVENT = "lv-store-consent";
type Choice = "yes" | "no" | "open" | "signal";

function read(): Choice {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === "1") return "signal";
  const v = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=(yes|no)`))?.[1];
  return (v as "yes" | "no" | undefined) ?? "open";
}

function save(v: "yes" | "no" | null) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${v ?? ""}; Path=/; Max-Age=${v ? 15_552_000 : 0}; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};
const useChoice = () => useSyncExternalStore(subscribe, read, (): Choice => "signal");

/** Asks once. Both answers are equally easy, and the store works the same with either one. */
export function StorePrivacyBar({ afterSiteQuestion }: { afterSiteQuestion: boolean }) {
  const waits = useConsent() === "open" && afterSiteQuestion; // never two questions at once
  if (useChoice() !== "open" || waits) return null;
  return (
    <section aria-label="Store privacy" className="fixed inset-x-3 bottom-3 z-30 mx-auto max-w-3xl rounded-2xl border border-line bg-panel p-4 shadow-[0_20px_60px_-20px_#000] sm:flex sm:items-center sm:gap-5">
      <p className="text-sm text-mist">
        May we count store visits with a random number? It cannot identify you and is deleted from your browser after 30 minutes.{" "}
        <Link href="/privacy-policy" className="text-volt-soft underline underline-offset-2">
          Privacy Policy
        </Link>
      </p>
      <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
        <button type="button" onClick={() => save("no")} className="btn btn-ghost flex-1 whitespace-nowrap">
          No thanks
        </button>
        <button type="button" onClick={() => save("yes")} className="btn btn-ghost flex-1 whitespace-nowrap">
          Allow
        </button>
      </div>
    </section>
  );
}

export function StorePrivacyChoice() {
  const c = useChoice();
  if (c === "open" || c === "signal") return null;
  return (
    <button type="button" onClick={() => save(null)} className="text-sm text-mist underline underline-offset-4 hover:text-white">
      Store privacy choice: {c === "yes" ? "allowed" : "not allowed"}
    </button>
  );
}
