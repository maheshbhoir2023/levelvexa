import type { Metadata } from "next";
import Link from "next/link";
import { Empty } from "@/components/admin/AutomationLists";
import PictureCard from "@/components/admin/PictureCard";
import { listPictures, type PictureState } from "@/lib/automation-data";

export const metadata: Metadata = { title: "Generated Images" };

const filters: Record<PictureState, string> = { waiting: "New, waiting for approval", used: "In an article", unused: "Not used", failed: "Failed" };

export default async function Page({ searchParams }: PageProps<"/admin/automation/pictures">) {
  const { show: raw } = await searchParams;
  const show = typeof raw === "string" && Object.hasOwn(filters, raw) ? (raw as PictureState) : undefined;
  const all = await listPictures();
  const pictures = show ? all.filter((p) => p.state === show) : all;
  return (
    <>
      <nav aria-label="Filter pictures" className="mb-5 flex flex-wrap gap-2">
        {[["", "All"] as const, ...Object.entries(filters)].map(([key, label]) => (
          <Link
            key={key}
            href={key ? `?show=${key}` : "/admin/automation/pictures"}
            aria-current={(show ?? "") === key ? "true" : undefined}
            className={`rounded-full px-3 py-1.5 text-sm ring-1 ${(show ?? "") === key ? "bg-neon/20 text-white ring-neon/50" : "text-mist ring-line hover:text-white"}`}
          >
            {label} ({key ? all.filter((p) => p.state === key).length : all.length})
          </Link>
        ))}
      </nav>
      {pictures.length ? (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {pictures.map((p) => (
            <PictureCard key={p.id} p={p} />
          ))}
        </ul>
      ) : (
        <Empty>No pictures here.</Empty>
      )}
    </>
  );
}
