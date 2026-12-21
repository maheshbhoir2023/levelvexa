"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { useReportWebVitals } from "next/web-vitals";
import { useState } from "react";
import { allowsAnalytics, saveConsent, useConsent } from "@/lib/consent";

type Metric = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];
const report = (m: Metric) => {
  const path = new URL(m.navigationURL || location.href, location.origin).pathname;
  if (path.startsWith("/newsletter") || path.startsWith("/admin")) return;
  navigator.sendBeacon("/api/vitals", JSON.stringify({ metric: m.name, value: m.value, path, mobile: matchMedia("(max-width: 767px)").matches }));
};
/** Page speed in real browsers. Sends the page, the number and "phone or computer", nothing about the visitor. */
function Vitals() {
  useReportWebVitals(report);
  return null;
}

function Analytics({ id }: { id: string }) {
  // Links from our emails contain a personal key. Google must never see these addresses.
  if (usePathname().startsWith("/newsletter")) return null;
  return (
    <>
      <Script id="ga" src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga-start" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});gtag('js',new Date());gtag('config','${id}',{allow_google_signals:false,allow_ad_personalization_signals:false});`}
      </Script>
    </>
  );
}

/** Loads analytics only after a yes, and asks once. Yes and no are equally easy. */
export default function Tracking({ gaId, ads }: { gaId: string | null; ads: boolean }) {
  const consent = useConsent();
  return (
    <>
      {allowsAnalytics(consent) && (
        <>
          {gaId && <Analytics id={gaId} />}
          <Vitals />
        </>
      )}
      {consent === "open" && (gaId || ads) && <ConsentBar analytics={!!gaId} ads={ads} />}
    </>
  );
}

function ConsentBar({ analytics, ads }: { analytics: boolean; ads: boolean }) {
  const [details, setDetails] = useState(false);
  const [a, setA] = useState(false);
  const [m, setM] = useState(false);
  const box = "mt-0.5 size-5 shrink-0 accent-[#b14dff]";
  return (
    <section id="site-consent" aria-label="Privacy choices" className="fixed inset-x-3 bottom-3 z-40 mx-auto max-h-[80vh] max-w-3xl overflow-y-auto rounded-2xl border border-line bg-panel p-4 shadow-[0_20px_60px_-20px_#000] sm:p-5">
      <p className="text-sm text-mist">
        May we use cookies for {analytics && ads ? "visitor statistics and advertising" : analytics ? "visitor statistics" : "advertising"}? LevelVexa works the same without them. You can change your choice at any time at the
        bottom of the page.{" "}
        <Link href="/privacy-policy" className="text-volt-soft underline underline-offset-2">
          Privacy Policy
        </Link>
      </p>
      {details && (
        <div className="mt-3 space-y-3 text-sm">
          {analytics && (
            <label className="flex gap-3">
              <input type="checkbox" checked={a} onChange={(e) => setA(e.target.checked)} className={box} />
              <span>
                <b>Statistics.</b> <span className="text-mist">Google Analytics shows us which articles are read, and how fast the pages load.</span>
              </span>
            </label>
          )}
          {ads && (
            <label className="flex gap-3">
              <input type="checkbox" checked={m} onChange={(e) => setM(e.target.checked)} className={box} />
              <span>
                <b>Advertising.</b> <span className="text-mist">Google AdSense and its partners show ads and set cookies for them.</span>
              </span>
            </label>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2 sm:justify-end">
        {details ? (
          <button type="button" onClick={() => saveConsent(a && m ? "all" : a ? "analytics" : m ? "ads" : "none")} className="btn btn-ghost flex-1 whitespace-nowrap sm:flex-none">
            Save my choice
          </button>
        ) : (
          <button type="button" onClick={() => setDetails(true)} className="btn btn-ghost flex-1 whitespace-nowrap sm:flex-none">
            Choose
          </button>
        )}
        <button type="button" onClick={() => saveConsent("none")} className="btn btn-ghost flex-1 whitespace-nowrap sm:flex-none">
          No thanks
        </button>
        <button type="button" onClick={() => saveConsent(analytics && ads ? "all" : analytics ? "analytics" : "ads")} className="btn btn-ghost flex-1 whitespace-nowrap sm:flex-none">
          Allow
        </button>
      </div>
    </section>
  );
}

/** In the footer of every page: opens the question again. */
export function PrivacyChoices() {
  const c = useConsent();
  if (c === "open" || c === "signal") return null;
  return (
    <button type="button" onClick={() => saveConsent(null)} className="text-left underline underline-offset-4 hover:text-white">
      Privacy choices
    </button>
  );
}
