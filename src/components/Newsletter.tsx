"use client";

import { useState } from "react";
import Icon from "./Icon";

/** Newsletter form. Phase 1 only validates the email; the email service is connected in Phase 2. */
export default function Newsletter() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "error" | "done">("idle");

  return (
    <section className="wrap mt-24">
      <div className="relative overflow-hidden rounded-3xl border border-neon/30 bg-panel p-8 sm:p-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_140%_at_0%_0%,#b14dff40,transparent_60%),radial-gradient(60%_140%_at_100%_100%,#2f8cff38,transparent_60%)]" />
        <div className="relative grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[clamp(1.7rem,3.4vw,2.5rem)] font-bold leading-[1.08]">Get the week in gaming, every Friday</h2>
            <p className="mt-3 max-w-lg text-mist">
              The biggest stories, the best guides and hand-picked gear deals in one short email. No spam, unsubscribe anytime.
            </p>
          </div>
          {state === "done" ? (
            <div className="flex items-center gap-3 rounded-2xl border border-volt/40 bg-volt/10 p-5" role="status">
              <Icon name="check" className="text-volt-soft" />
              <p>
                Thanks! <span className="text-mist">Sign-ups go live in Phase 2; nothing has been sent yet.</span>
              </p>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setState("error");
                setState("done");
                setEmail("");
              }}
            >
              <div className="flex flex-col gap-3 sm:flex-row">
                <label htmlFor="newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="newsletter-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setState("idle");
                  }}
                  placeholder="you@example.com"
                  aria-invalid={state === "error"}
                  aria-describedby="newsletter-msg"
                  className="h-12 flex-1 rounded-xl border border-line bg-void/70 px-4 text-base outline-none placeholder:text-mist focus:border-volt"
                />
                <button className="btn btn-primary h-12">Subscribe</button>
              </div>
              <p id="newsletter-msg" className={`mt-2 text-sm ${state === "error" ? "text-rose-300" : "text-mist"}`}>
                {state === "error" ? "Please enter a valid email address." : "By subscribing you agree to our Privacy Policy."}
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
