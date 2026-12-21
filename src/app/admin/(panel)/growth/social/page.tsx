import type { Metadata } from "next";
import Link from "next/link";
import { CreatePosts } from "@/components/admin/growth/GrowthControls";
import { Panel, Pill, socialStatus } from "@/components/admin/growth/parts";
import { listAccounts, listPosts, listWithoutPosts } from "@/lib/growth/admin-data";
import { PLATFORMS } from "@/lib/growth/social";
import type { SocialStatus } from "@/lib/database.types";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Social Media Center" };

export default async function Page({ searchParams }: PageProps<"/admin/growth/social">) {
  const q = await searchParams;
  const status = typeof q.status === "string" && Object.hasOwn(socialStatus, q.status) ? (q.status as SocialStatus) : undefined;
  const [posts, open, accounts] = await Promise.all([listPosts({ status }), listWithoutPosts(), listAccounts()]);
  const api = new Set(accounts.filter((a) => a.use_api && a.enabled).map((a) => a.platform));
  return (
    <div className="space-y-6">
      <Panel title="Prepare posts" intro="One draft for each platform, written only from the published article.">
        <CreatePosts articles={open} />
      </Panel>
      <nav aria-label="Filter posts" className="flex flex-wrap gap-2">
        {([["", "All"], ...Object.entries(socialStatus).filter(([k]) => k !== "publishing").map(([k, v]) => [k, v[0]])] as [string, string][]).map(([k, label]) => (
          <Link key={k} href={k ? `?status=${k}` : "?"} aria-current={(status ?? "") === k ? "true" : undefined} className={`flex min-h-10 items-center rounded-full px-4 text-sm font-semibold ring-1 ${(status ?? "") === k ? "bg-neon/25 text-white ring-neon/50" : "text-mist ring-line hover:text-white"}`}>
            {label}
          </Link>
        ))}
      </nav>
      {posts.length ? (
        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-panel px-5">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/growth/social/${p.id}`} className="grid gap-2 py-4 hover:text-neon-soft sm:grid-cols-[130px_1fr_auto] sm:gap-4">
                <span className="font-semibold">{PLATFORMS[p.platform].name}</span>
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words">{p.title || p.body}</span>
                  <span className="mt-0.5 line-clamp-1 text-xs text-mist">
                    {p.article?.title}
                    {p.status === "published" ? ` · published ${formatIST(p.published_at)}` : p.scheduled_at ? ` · planned ${formatIST(p.scheduled_at)}` : ""}
                    {p.written_by === "template" ? " · simple draft without AI" : ""}
                  </span>
                  {p.error && <span className="mt-1 block break-words text-sm text-rose-300">{p.error}</span>}
                </span>
                <span>
                  <Pill tone={socialStatus[p.status][1]}>{p.status === "approved" && !api.has(p.platform) ? "Approved, publish by hand" : socialStatus[p.status][0]}</Pill>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-mist">No posts here.</p>
      )}
    </div>
  );
}
