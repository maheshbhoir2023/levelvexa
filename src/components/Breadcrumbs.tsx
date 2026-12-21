import Link from "next/link";
import { breadcrumbLd, type Crumb } from "@/lib/seo";
import JsonLd from "./JsonLd";

/** Visible path to the page, with the same path as structured data. The last entry is the page itself. */
export default function Breadcrumbs({ items, ld = true }: { items: Crumb[]; ld?: boolean }) {
  return (
    <>
      {ld && <JsonLd data={breadcrumbLd(items)} />}
      <nav aria-label="Breadcrumb" className="text-sm text-mist">
        <ol className="flex flex-wrap gap-x-2 gap-y-1">
          {items.map((c, i) => (
            <li key={c.path} className="flex min-w-0 gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {i < items.length - 1 ? (
                <Link href={c.path} className="hover:text-white">
                  {c.name}
                </Link>
              ) : (
                <span aria-current="page" className="line-clamp-1 text-ink">
                  {c.name}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}
