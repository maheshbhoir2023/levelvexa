"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const base = "/admin/growth";
const tabs = [
  ["", "Growth Overview"],
  ["/seo", "SEO Dashboard"],
  ["/social", "Social Media Center"],
  ["/calendar", "Social Calendar"],
  ["/newsletter", "Newsletter"],
  ["/subscribers", "Subscribers"],
  ["/ads", "Advertisements"],
  ["/analytics", "Analytics"],
  ["/revenue", "Revenue Reports"],
  ["/assistant", "AI Growth Assistant"],
  ["/settings", "Automation Settings"],
] as const;

export default function GrowthTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Growth Center" className="mb-6 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 lg:min-w-0 lg:flex-wrap">
        {tabs.map(([href, label]) => {
          const active = href ? path.startsWith(base + href) : path === base;
          return (
            <li key={href}>
              <Link
                href={base + href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors ${active ? "border-neon text-white" : "border-transparent text-mist hover:text-white"}`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
