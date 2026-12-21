"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import type { ActionResult } from "@/app/admin/actions";
import { approvePicture, deletePicture, regeneratePicture, replacePicture } from "@/app/admin/automation-actions";
import type { Picture } from "@/lib/automation-data";
import { formatIST } from "@/lib/time";
import { ActionButton } from "./AutomationControls";
import ImageUpload from "./ImageUpload";
import { Field, Modal, Notice, inputCls } from "./ui";

const states = {
  used: { label: "In the article", cls: "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40" },
  waiting: { label: "New, waiting for approval", cls: "bg-amber-400/10 text-amber-200 ring-amber-300/40" },
  unused: { label: "Not used", cls: "bg-white/5 text-mist ring-line" },
  failed: { label: "Failed", cls: "bg-rose-500/10 text-rose-300 ring-rose-400/40" },
};
const makers: Record<string, string> = { artwork: "Built-in artwork", openai: "AI picture (OpenAI)", upload: "Uploaded by an admin" };

export default function PictureCard({ p }: { p: Picture }) {
  const [dialog, setDialog] = useState<null | "preview" | "replace">(null);
  const s = states[p.state];
  const live = p.article?.status === "published";
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-line bg-panel">
      {p.url ? (
        <button onClick={() => setDialog("preview")} aria-label={`Preview: ${p.alt}`} className="group relative block aspect-video w-full overflow-hidden bg-void">
          {/* eslint-disable-next-line @next/next/no-img-element -- already an optimized WebP */}
          <img src={p.url} alt={p.alt ?? ""} loading="lazy" className="size-full object-cover transition-transform group-hover:scale-[1.02]" />
        </button>
      ) : (
        <div className="grid aspect-video place-items-center bg-void/60 p-6 text-center text-sm text-rose-300">
          <p className="line-clamp-5 break-words">{p.error ?? "The picture could not be created."}</p>
        </div>
      )}
      <div className="flex flex-1 flex-col p-4">
        <span className={`w-fit rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${s.cls}`}>{s.label}</span>
        <h2 className="mt-2 font-semibold">
          {p.article && p.article_id ? (
            <Link href={`/admin/articles/${p.article_id}`} className="hover:text-neon-soft">
              {p.article.title}
            </Link>
          ) : (
            <span className="text-mist">No article</span>
          )}
        </h2>
        {p.alt && <p className="mt-1 text-sm text-mist">{p.alt}</p>}
        <p className="mt-2 text-xs text-mist">
          {p.made?.provider && `${makers[p.made.provider] ?? p.made.provider}${p.made.model ? `, ${p.made.model}` : ""} · `}
          {formatIST(p.created_at)}
        </p>
        <div className="mt-auto flex flex-wrap items-start gap-2 pt-4">
          {p.article_id && p.article && (
            <>
              {p.url && (p.state === "waiting" || p.state === "unused" || p.status === "ready") && (
                <ActionButton
                  label={p.state === "used" ? "Approve" : "Approve and use"}
                  busyLabel="Approving..."
                  icon="check"
                  primary={p.state === "waiting"}
                  run={() => approvePicture(p.id)}
                  confirm={live && p.state !== "used" ? "This article is live. Change its picture on the website now?" : undefined}
                />
              )}
              <ActionButton label="Regenerate" busyLabel="Creating picture..." icon="refresh" run={() => regeneratePicture(p.article_id!)} />
              <button onClick={() => setDialog("replace")} className="btn btn-ghost">
                <Icon name="image" size={16} /> Replace
              </button>
            </>
          )}
          {p.state !== "used" && <ActionButton label="Delete" busyLabel="Deleting..." icon="trash" run={() => deletePicture(p.id)} confirm="Delete this picture? This cannot be undone." />}
        </div>
      </div>

      <Modal open={dialog === "preview"} onClose={() => setDialog(null)} title="Picture preview">
        {dialog === "preview" && p.url && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- already an optimized WebP */}
            <img src={p.url} alt={p.alt ?? ""} className="w-full rounded-xl" />
            <dl className="mt-4 space-y-2 text-sm">
              {[
                ["Shows", p.alt],
                ["Size", p.made?.width ? `${p.made.width} × ${p.made.height}, ${Math.round((p.made.bytes ?? 0) / 1024)} KB` : null],
                ["Prompt", p.made?.prompt],
                ["Licence", p.license_note],
              ].map(([k, v]) => v && (
                <div key={k}>
                  <dt className="text-mist">{k}</dt>
                  <dd className="break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost mt-4">
              <Icon name="external" size={16} /> Open full size
            </a>
          </>
        )}
      </Modal>
      <Modal open={dialog === "replace"} onClose={() => setDialog(null)} title="Replace picture">
        {dialog === "replace" && <ReplaceForm articleId={p.article_id!} live={live} close={() => setDialog(null)} />}
      </Modal>
    </li>
  );
}

function ReplaceForm({ articleId, live, close }: { articleId: string; live: boolean; close: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const [v, setV] = useState({ url: "", alt: "", license: "" });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await replacePicture({ articleId, ...v });
          setR(res);
          if (res.ok) {
            router.refresh();
            close();
          }
        });
      }}
    >
      <ImageUpload value={v.url} onChange={(url) => setV({ ...v, url })} />
      <Field label="What does the picture show?" htmlFor="replace-alt">
        <input id="replace-alt" required minLength={5} maxLength={250} value={v.alt} onChange={(e) => setV({ ...v, alt: e.target.value })} className={inputCls} />
      </Field>
      <Field label="Who made it, and why may you use it?" htmlFor="replace-license" hint="For example: official press kit of the publisher, or made by me. Use only your own or licensed pictures.">
        <input id="replace-license" required minLength={5} maxLength={300} value={v.license} onChange={(e) => setV({ ...v, license: e.target.value })} className={inputCls} />
      </Field>
      {live && <Notice kind="info">This article is live. The website changes immediately.</Notice>}
      {r && !r.ok && <Notice kind="error">{r.error}</Notice>}
      <button disabled={pending || !v.url} className="btn btn-primary disabled:opacity-50">
        {pending ? "Saving..." : "Use this picture"}
      </button>
    </form>
  );
}
