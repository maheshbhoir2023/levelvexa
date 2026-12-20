"use client";

import Link from "next/link";
import { useState } from "react";
import { LogoMark } from "./Logo";

/** Login / sign-up UI only. Real authentication is built in Phase 2. */
export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [sent, setSent] = useState(false);
  const signup = mode === "signup";

  return (
    <div className="wrap grid min-h-[70vh] place-items-center py-14">
      <div className="w-full max-w-md rounded-3xl border border-line bg-panel p-8 shadow-[0_30px_80px_-40px_#b14dff]">
        <LogoMark size={44} />
        <h1 className="mt-5 font-display text-3xl font-bold">{signup ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-2 text-mist">{signup ? "Join the LevelVexa community." : "Log in to comment, like and join discussions."}</p>
        <form
          className="mt-6 grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSent(true);
          }}
        >
          {signup && <Field id="auth-name" label="Username" type="text" auto="username" />}
          <Field id="auth-email" label="Email" type="email" auto="email" />
          <Field id="auth-pass" label="Password" type="password" auto={signup ? "new-password" : "current-password"} />
          <button className="btn btn-primary h-12">{signup ? "Sign Up" : "Login"}</button>
          {sent && (
            <p className="rounded-lg border border-volt/40 bg-volt/10 p-3 text-sm" role="status">
              Accounts are switched on in Phase 2. Nothing was submitted.
            </p>
          )}
        </form>
        <p className="mt-6 text-center text-sm text-mist">
          {signup ? "Already have an account? " : "New to LevelVexa? "}
          <Link href={signup ? "/login" : "/signup"} className="font-semibold text-neon-soft hover:underline">
            {signup ? "Log in" : "Create an account"}
          </Link>
        </p>
      </div>
    </div>
  );
}

function Field({ id, label, type, auto }: { id: string; label: string; type: string; auto: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        type={type}
        autoComplete={auto}
        required
        className="h-12 w-full rounded-xl border border-line bg-void/60 px-4 text-base outline-none focus:border-volt"
      />
    </div>
  );
}
