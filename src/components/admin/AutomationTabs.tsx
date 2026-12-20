"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const base = "/admin/automation";
const tabs = [
  ["", "Overview"],
  ["/research", "Research History"],
  ["/candidates", "News Candidates"],
  ["/articles", "Generated Articles"],
  ["/pending", "Pending Approval"],
  ["/failed", "Failed Jobs"],
  ["/logs", "Logs"],
  ["/settings", "Settings"],
] as const;

export default function AutomationTabs() {
  const path = usePathname();
  return (
    <nav aria-label="AI News Automation" className="mb-6 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1">
        {tabs.map(([href, label]) => {
          const active = href ? path.startsWith(base + href) : path === base;
          return (
            <li key={href}>
              <Link
                href={base + href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors ${
                  active ? "border-neon text-white" : "border-transparent text-mist hover:text-white"
                }`}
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
