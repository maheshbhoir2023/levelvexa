import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PostEditor from "@/components/admin/growth/PostEditor";
import { Pill, socialStatus } from "@/components/admin/growth/parts";
import { Notice } from "@/components/admin/ui";
import { site } from "@/data/site";
import { getPost, listAccounts, listCampaigns } from "@/lib/growth/admin-data";
import { PLATFORMS } from "@/lib/growth/social";
import { DEFAULT_IMAGE, shareImage } from "@/lib/seo";
import { formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Social post" };

export default async function Page({ params }: PageProps<"/admin/growth/social/[id]">) {
  const post = await getPost((await params).id);
  if (!post) notFound();
  const [accounts, campaigns] = await Promise.all([listAccounts(), listCampaigns()]);
  const rule = PLATFORMS[post.platform];
  const account = accounts.find((a) => a.platform === post.platform);
  const image = post.article?.featured_image ? shareImage(post.article.slug, rule.image) : DEFAULT_IMAGE.url;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl font-bold">{rule.name}</h2>
        <Pill tone={socialStatus[post.status][1]}>{socialStatus[post.status][0]}</Pill>
        <span className="text-sm text-mist">
          {post.published_at ? `Published ${formatIST(post.published_at)}${post.published_via === "manual" ? " by hand" : ""}` : post.scheduled_at && `Planned ${formatIST(post.scheduled_at)}`}
        </span>
        <Link href="/admin/growth/social" className="ml-auto text-sm text-volt-soft hover:underline">
          All posts
        </Link>
      </div>
      {post.article && (
        <p className="text-sm text-mist">
          Article:{" "}
          <Link href={`/news/${post.article.slug}`} target="_blank" className="text-volt-soft hover:underline">
            {post.article.title}
          </Link>
        </p>
      )}
      {post.error && <Notice kind="error">{post.error}</Notice>}
      <PostEditor key={post.id} post={post} campaigns={campaigns.filter((c) => c.status === "approved" || c.id === post.campaign_id).map(({ id, name }) => ({ id, name }))} byApi={!!account?.use_api && account.enabled} imageUrl={`${site.url}${image}`} siteHost={new URL(site.url).host} />
    </div>
  );
}
