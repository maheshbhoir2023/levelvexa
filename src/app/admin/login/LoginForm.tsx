"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { signIn } from "@/app/admin/actions";
import { Notice, inputCls } from "@/components/admin/ui";

const notices: Record<string, string> = {
  forbidden: "Your account does not have admin access.",
  config: "Supabase is not configured yet. Add the environment variables from .env.example and restart the server.",
};

export default function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState(signIn, undefined);
  const notice = notices[params.get("error") ?? ""];

  return (
    <form action={action} className="mt-6 grid gap-4">
      <input type="hidden" name="next" value={params.get("next") ?? "/admin"} />
      {notice && !state?.error && <Notice kind="error">{notice}</Notice>}
      {state?.error && <Notice kind="error">{state.error}</Notice>}
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-semibold">
          Email
        </label>
        <input id="email" name="email" type="email" autoComplete="username" required className={`${inputCls} h-12`} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-semibold">
          Password
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={`${inputCls} h-12`} />
      </div>
      <button disabled={pending} className="btn btn-primary h-12 disabled:opacity-60">
        {pending ? "Signing in..." : "Log in"}
      </button>
    </form>
  );
}
