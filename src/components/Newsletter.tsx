"use client";

import Link from "next/link";
import { useActionState } from "react";
import { subscribe } from "@/app/newsletter-actions";
import Icon from "./Icon";

/** Sign-up for LEVELVEXA GAMING WEEKLY. Nobody gets a newsletter before confirming the address. */
export default function Newsletter({ source = "home" }: { source?: string }) {
  const [state, action, busy] = useActionState(subscribe, null);
  const box = "mt-0.5 size-5 shrink-0 accent-[#b14dff]";
  return (
    <section className="wrap mt-24" id="newsletter">
      <div className="relative overflow-hidden rounded-3xl border border-neon/30 bg-panel p-8 sm:p-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_140%_at_0%_0%,#b14dff40,transparent_60%),radial-gradient(60%_140%_at_100%_100%,#2f8cff38,transparent_60%)]" />
        <div className="relative grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[clamp(1.7rem,3.4vw,2.5rem)] font-bold leading-[1.08]">Get LevelVexa Gaming Weekly</h2>
            <p className="mt-3 max-w-lg text-mist">The biggest stories, the best guides and new games in one short email. No spam, unsubscribe at any time.</p>
          </div>
          {state?.ok ? (
            <div className="flex items-start gap-3 rounded-2xl border border-volt/40 bg-volt/10 p-5" role="status">
              <Icon name="mail" className="mt-0.5 shrink-0 text-volt-soft" />
              <p>{state.message}</p>
            </div>
          ) : (
            <form action={action} noValidate>
              <input type="hidden" name="source" value={source} />
              <p aria-hidden="true" className="absolute -left-[9999px]">
                <label>
                  Leave this empty <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <label htmlFor="newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="newsletter-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder="you@example.com"
                  aria-invalid={state?.ok === false}
                  aria-describedby="newsletter-msg"
                  className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-void/70 px-4 text-base outline-none placeholder:text-mist focus:border-volt"
                />
                <button className="btn btn-primary h-12" disabled={busy}>
                  {busy ? "Please wait..." : "Subscribe"}
                </button>
              </div>
              <div className="mt-4 space-y-2 text-sm">
                <label className="flex gap-3">
                  <input type="checkbox" name="daily" className={box} /> Also send me the daily digest
                </label>
                <label className="flex gap-3">
                  <input type="checkbox" name="deals" className={box} /> Also send me product offers with affiliate links
                </label>
              </div>
              <p id="newsletter-msg" role={state ? "alert" : undefined} className={`mt-3 text-sm ${state ? "text-rose-300" : "text-mist"}`}>
                {state?.message ?? (
                  <>
                    With Subscribe you ask us to send you the weekly newsletter by email. We measure opens and clicks if the email service supports it. Details are in our{" "}
                    <Link href="/privacy-policy" className="underline underline-offset-2">
                      Privacy Policy
                    </Link>
                    .
                  </>
                )}
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
