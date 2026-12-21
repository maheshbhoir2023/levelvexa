"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { allowsAds, useConsent } from "@/lib/consent";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const onResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

/**
 * One AdSense unit. It is loaded only after the visitor allowed advertising, is always labelled,
 * keeps its space free so the text does not jump, and has distance to links and buttons.
 */
export default function AdUnit({ client, slot, devices, height, minWidth = 0, className = "" }: { client: string; slot: string; devices: "all" | "desktop" | "mobile"; height: number; minWidth?: number; className?: string }) {
  const consent = useConsent();
  const path = usePathname();
  // A yes or no, not the width: the unit must not start again on every change of the window size
  const fits = useSyncExternalStore(
    onResize,
    () => innerWidth >= minWidth && (devices === "all" || (devices === "desktop") === innerWidth >= 1024),
    () => false,
  );
  if (!allowsAds(consent) || !fits) return null;
  return (
    <aside aria-label="Advertisement" className={`my-10 ${className}`} data-ad={slot}>
      <p className="mb-2 text-center text-xs text-mist">Advertisement</p>
      <Unit key={path} client={client} slot={slot} height={height} />
    </aside>
  );
}

function Unit({ client, slot, height }: { client: string; slot: string; height: number }) {
  const pushed = useRef(false);
  useEffect(() => {
    if (pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // an ad blocker must not break the page
    }
  }, []);
  return (
    <>
      <Script id="adsense" async src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`} crossOrigin="anonymous" strategy="lazyOnload" />
      <ins className="adsbygoogle block overflow-hidden" style={{ display: "block", minHeight: height }} data-ad-client={client} data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
    </>
  );
}
