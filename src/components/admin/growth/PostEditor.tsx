"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/admin/actions";
import { approvePost, markPublished, savePost, setPostStatus } from "@/app/admin/growth-actions";
import Icon from "@/components/Icon";
import type { SocialPost } from "@/lib/growth/admin-data";
import { cleanTag, downloadText, finalText, manualLink, PLATFORMS, postProblems, textLength, type PostText } from "@/lib/growth/social";
import { utcToIstInputs } from "@/lib/time";
import { ActionButton, Result } from "../AutomationControls";
import { Field, inputCls } from "../ui";

type Props = { post: SocialPost; campaigns: { id: string; name: string }[]; byApi: boolean; imageUrl: string; siteHost: string };

const fields = (p: SocialPost) => ({ title: p.title, body: p.body, script: p.script ?? "", tags: p.hashtags.join(" "), image: p.image_concept ?? "", campaign: p.campaign_id ?? "" });
const planned = (p: SocialPost) => {
  const at = p.scheduled_at ? utcToIstInputs(p.scheduled_at) : null;
  return { date: at?.date ?? "", time: at?.time ?? "18:00" };
};

/** Edit, preview, approve and publish one post. The server checks every step again. */
export default function PostEditor({ post, campaigns, byApi, imageUrl, siteHost }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const rule = PLATFORMS[post.platform];
  const [v, setV] = useState(() => fields(post));
  const [at, setAt] = useState(() => planned(post));
  // After a save the fields show the saved version, and the message stays visible
  const [version, setVersion] = useState(post.updated_at);
  if (version !== post.updated_at) {
    setVersion(post.updated_at);
    setV(fields(post));
    setAt(planned(post));
  }
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const hashtags = v.tags.split(/[\s,#]+/).map(cleanTag).filter((t) => t.length > 1);
  const text: PostText = { platform: post.platform, title: v.title, body: v.body, script: v.script || null, hashtags, image_concept: v.image || null, link_url: post.link_url };
  const problems = postProblems(text);
  const dirty = v.title !== post.title || v.body !== post.body || v.script !== (post.script ?? "") || hashtags.join() !== post.hashtags.join() || v.image !== (post.image_concept ?? "") || v.campaign !== (post.campaign_id ?? "");
  const locked = post.status === "published" || post.status === "publishing";
  const open = post.status === "draft" || post.status === "failed";

  const act = (run: () => Promise<ActionResult>) =>
    start(async () => {
      setR(await run());
      router.refresh();
    });
  const save = () => savePost(post.id, { title: v.title, body: v.body, script: v.script, hashtags, image_concept: v.image, campaign_id: v.campaign || null });
  const field = (key: "body" | "script" | "image", label: string, rows: number, counter?: { value: number; max: number }, hint?: string) => (
    <Field label={label} htmlFor={`post-${key}`} counter={counter} hint={hint}>
      <textarea id={`post-${key}`} rows={rows} disabled={locked} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} className={inputCls} />
    </Field>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <form
        className="h-fit space-y-4 rounded-2xl border border-line bg-panel p-5"
        onSubmit={(e) => {
          e.preventDefault();
          act(save);
        }}
      >
        {rule.titleMax > 0 && (
          <Field label={post.platform === "youtube" ? "Video title" : "Pin title"} htmlFor="post-title" counter={{ value: v.title.length, max: rule.titleMax }}>
            <input id="post-title" disabled={locked} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={inputCls} />
          </Field>
        )}
        {field("body", rule.body, 7, { value: textLength(text), max: rule.max }, "The number includes the link and the hashtags as the platform counts them.")}
        {post.platform === "youtube" && field("script", "Shorts script", 8)}
        <Field label="Hashtags" htmlFor="post-tags" counter={{ value: hashtags.length, max: rule.tags }} hint="Separate them with spaces. Use only tags that fit the article.">
          <input id="post-tags" disabled={locked} value={v.tags} onChange={(e) => setV({ ...v, tags: e.target.value })} className={inputCls} />
        </Field>
        {field("image", post.platform === "youtube" ? "Thumbnail idea" : "Image idea", 3)}
        {campaigns.length > 0 && (
          <Field label="Campaign (optional)" htmlFor="post-campaign">
            <select id="post-campaign" disabled={locked} value={v.campaign} onChange={(e) => setV({ ...v, campaign: e.target.value })} className={inputCls}>
              <option value="">None</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {problems.length > 0 && !locked && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-200">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {!locked && (
          <button disabled={pending || !dirty} className="btn btn-ghost disabled:opacity-50">
            {pending ? "Working..." : "Save changes"}
          </button>
        )}
      </form>

      <div className="space-y-6">
        <section aria-label="Preview" className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Preview</h2>
          <div className="mt-4 overflow-hidden rounded-xl border border-line bg-void">
            <p className="flex items-center gap-2 p-3 text-sm font-semibold">
              <span className="size-7 rounded-full bg-gradient-to-br from-neon to-volt" /> LevelVexa <span className="font-normal text-mist">on {rule.name}</span>
            </p>
            {post.article?.featured_image && (
              // eslint-disable-next-line @next/next/no-img-element -- exactly the file that the platform receives
              <img src={imageUrl} alt={post.article.image_alt ?? ""} className={`w-full object-cover ${rule.image === "wide" ? "aspect-[1200/630]" : rule.image === "square" ? "aspect-square" : "aspect-[2/3]"}`} />
            )}
            {post.platform === "facebook" && (
              <div className="border-y border-line bg-panel-2 p-3 text-sm">
                <span className="block text-xs text-mist">{siteHost}</span>
                <b>{post.article?.title}</b>
              </div>
            )}
            <div className="p-3 text-sm">
              {v.title && rule.titleMax > 0 && <p className="mb-1 font-bold">{v.title}</p>}
              <p className="whitespace-pre-wrap break-words">{finalText(text)}</p>
            </div>
          </div>
          <p className="mt-2 text-xs text-mist">The real post can look a little different in the app.</p>
        </section>

        <section aria-label="Approval" className="space-y-4 rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">{open ? "Approve" : "Publish"}</h2>
          {open && (
            <>
              <p className="text-sm text-mist">
                {byApi ? `After your approval the server sends this post to ${rule.name}.` : `Automatic publishing is off for ${rule.name}. After your approval you publish the post by hand. The time is only a reminder in the calendar.`}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-semibold">
                  Date (IST)
                  <input type="date" value={at.date} onChange={(e) => setAt({ ...at, date: e.target.value })} className={`${inputCls} mt-1.5 font-normal [color-scheme:dark]`} />
                </label>
                <label className="text-sm font-semibold">
                  Time (IST)
                  <input type="time" value={at.time} onChange={(e) => setAt({ ...at, time: e.target.value })} className={`${inputCls} mt-1.5 font-normal [color-scheme:dark]`} />
                </label>
              </div>
              {dirty && <p className="text-sm text-amber-200">Save your changes first. You approve the saved text.</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={pending || dirty || problems.length > 0} onClick={() => act(() => approvePost(post.id, post.updated_at, at.date ? at : null))} className="btn btn-primary disabled:opacity-50">
                  <Icon name="check" size={16} /> {at.date ? "Approve and schedule" : byApi ? "Approve and publish now" : "Approve"}
                </button>
                <button type="button" disabled={pending} onClick={() => act(() => setPostStatus(post.id, "rejected"))} className="btn text-rose-200 ring-1 ring-rose-400/50 hover:bg-rose-500/10">
                  Reject
                </button>
              </div>
            </>
          )}
          {post.status === "rejected" && <p className="text-sm text-mist">This post was rejected.</p>}
          {(post.status === "approved" || post.status === "rejected") && (
            <button type="button" disabled={pending} onClick={() => act(() => setPostStatus(post.id, "draft"))} className="btn btn-ghost">
              Back to draft
            </button>
          )}
          {post.status === "publishing" && <p className="text-sm text-mist">The server is publishing this post now. Refresh the page in a moment.</p>}
          {post.external_url && (
            <a href={post.external_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              <Icon name="external" size={16} /> Open the published post
            </a>
          )}
          <Result r={r} />
        </section>

        {(post.status === "approved" || post.status === "failed") && post.approved_at && (
          <section aria-label="Publish by hand" className="space-y-4 rounded-2xl border border-line bg-panel p-5">
            <h2 className="font-display text-lg font-bold">Publish by hand</h2>
            <p className="text-sm text-mist">{rule.how}</p>
            <div className="flex flex-wrap gap-2">
              <a href={manualLink(text, imageUrl)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                <Icon name="external" size={16} /> Open {rule.name}
              </a>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={async () => {
                  await navigator.clipboard.writeText(finalText(text));
                  setCopied(true);
                }}
              >
                <Icon name="copy" size={16} /> {copied ? "Copied" : "Copy text"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => download(`${post.article?.slug ?? "post"}-${post.platform}.txt`, downloadText(text, imageUrl))}>
                <Icon name="download" size={16} /> Download text
              </button>
              {post.article?.featured_image && (
                <a href={imageUrl} download={`${post.article.slug}-${rule.image}.jpg`} className="btn btn-ghost">
                  <Icon name="download" size={16} /> Download picture
                </a>
              )}
            </div>
            <Field label="Link to the published post" htmlFor="post-url">
              <input id="post-url" type="url" placeholder={`https://${rule.hosts[0]}/...`} value={url} onChange={(e) => setUrl(e.target.value)} className={inputCls} />
            </Field>
            <ActionButton label="Mark as published" busyLabel="Saving..." icon="check" disabled={!url} run={() => markPublished(post.id, url)} />
          </section>
        )}
      </div>
    </div>
  );
}

function download(name: string, content: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
