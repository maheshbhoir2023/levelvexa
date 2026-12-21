import type { Metadata } from "next";

/** Personal pages from our emails: never in search results, and their address is never passed on to other websites. */
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer", alternates: { canonical: null } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="wrap max-w-2xl py-16 sm:py-24">{children}</div>;
}
