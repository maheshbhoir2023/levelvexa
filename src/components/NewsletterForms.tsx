"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/newsletter-actions";

/** One question with one button. A link in an email is opened by spam filters too, so opening it changes nothing. */
export default function TokenForm({ action, token, newsletter, button, children }: { action: (s: FormState, f: FormData) => Promise<FormState>; token: string; newsletter?: string; button: string; children?: React.ReactNode }) {
  const [state, run, busy] = useActionState(action, null);
  if (state?.ok)
    return (
      <div role="status">
        <p className="text-lg">{state.message}</p>
        <Link href="/" className="btn btn-ghost mt-6">
          Back to LevelVexa
        </Link>
      </div>
    );
  return (
    <form action={run}>
      <input type="hidden" name="t" value={token} />
      {newsletter && <input type="hidden" name="n" value={newsletter} />}
      {children}
      <button className="btn btn-primary h-12" disabled={busy}>
        {busy ? "Please wait..." : button}
      </button>
      {state && (
        <p role="alert" className="mt-4 text-rose-300">
          {state.message}
        </p>
      )}
    </form>
  );
}
