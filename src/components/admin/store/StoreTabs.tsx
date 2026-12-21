"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const base = "/admin/store";
const tabs = [
  ["", "Store Overview"],
  ["/products", "Manage Products"],
  ["/products/new", "Add Product"],
  ["/stores", "Affiliate Stores"],
  ["/links", "Affiliate Links"],
  ["/prices", "Prices"],
  ["/clicks", "Click Analytics"],
  ["/conversions", "Conversion Reports"],
  ["/commissions", "Commission Reports"],
] as const;

export default function StoreTabs() {
  const path = usePathname();
  const active = path.startsWith(`${base}/products/`) && !path.endsWith("/new") ? "/products" : path.slice(base.length);
  return (
    <nav aria-label="Affiliate Management" className="mb-6 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 lg:min-w-0 lg:flex-wrap">
        {tabs.map(([href, label]) => (
          <li key={href}>
            <Link
              href={base + href}
              aria-current={href === active ? "page" : undefined}
              className={`flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors ${
                href === active ? "border-neon text-white" : "border-transparent text-mist hover:text-white"
              }`}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
