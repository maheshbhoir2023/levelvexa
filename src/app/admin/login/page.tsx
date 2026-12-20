import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark } from "@/components/Logo";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Admin login" };

export default function AdminLoginPage() {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_20%_10%,#b14dff33,transparent_70%),radial-gradient(40%_50%_at_90%_90%,#2f8cff2b,transparent_70%)]" />
      <div className="relative w-full max-w-md rounded-3xl border border-line bg-panel p-8 shadow-[0_30px_80px_-40px_#b14dff]">
        <LogoMark size={44} />
        <h1 className="mt-5 font-display text-3xl font-bold">Admin login</h1>
        <p className="mt-2 text-mist">LevelVexa editorial dashboard. Authorised staff only.</p>
        <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-xl bg-panel-2" />}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
