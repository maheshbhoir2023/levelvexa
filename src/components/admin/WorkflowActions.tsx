"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { articleWorkflow, type ActionResult } from "@/app/admin/actions";
import type { ArticleStatus } from "@/lib/database.types";
import { utcToIstInputs } from "@/lib/time";
import { Modal, Notice, inputCls } from "./ui";

type Dialog = null | "reject" | "schedule" | "delete" | "publish" | "unpublish" | "approve";

type Item =
  | { kind: "link"; label: string; href: string; icon: IconName; external?: boolean }
  | { kind: "action"; label: string; icon: IconName; run: () => void; tone?: "danger" | "primary" };

function defaultSchedule(current: string | null) {
  if (current && new Date(current).getTime() > Date.now()) return utcToIstInputs(current);
  const tomorrow = utcToIstInputs(new Date(Date.now() + 86_400_000).toISOString());
  return { date: tomorrow.date, time: "09:00" };
}

/**
 * Status-aware workflow controls: View, Edit, Preview, Submit, Approve, Reject, Publish,
 * Schedule, Return to draft, Delete, Restore. Destructive or public-facing actions ask
 * for confirmation first. The server re-validates every action.
 */
export default function WorkflowActions({
  id,
  status,
  slug,
  deleted = false,
  scheduledAt = null,
  layout = "buttons",
  onResult,
}: {
  id: string;
  status: ArticleStatus;
  slug: string;
  deleted?: boolean;
  scheduledAt?: string | null;
  layout?: "buttons" | "menu";
  onResult?: (r: ActionResult) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [reason, setReason] = useState("");
  const [when, setWhen] = useState({ date: "", time: "" });
  const [minDate, setMinDate] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const run = (action: Parameters<typeof articleWorkflow>[1]) =>
    start(async () => {
      const r = await articleWorkflow(id, action);
      setResult(r);
      onResult?.(r);
      if (r.ok) {
        setDialog(null);
        setReason("");
        router.refresh();
      }
    });

  const open = (d: Dialog) => {
    setMenuOpen(false);
    setResult(null);
    if (d === "schedule") {
      // computed on click (not during render) so the current time is never baked into HTML
      setWhen(defaultSchedule(scheduledAt));
      setMinDate(utcToIstInputs(new Date().toISOString()).date);
    }
    setDialog(d);
  };

  const items: Item[] = [];
  const view: Item = { kind: "link", label: "View", href: `/admin/articles/${id}`, icon: "eye" };
  const edit: Item = { kind: "link", label: "Edit", href: `/admin/articles/${id}/edit`, icon: "edit" };
  const preview: Item = { kind: "link", label: "Preview", href: `/admin/articles/${id}/preview`, icon: "eye", external: true };
  const del: Item = { kind: "action", label: "Delete", icon: "trash", run: () => open("delete"), tone: "danger" };
  const toDraft: Item = { kind: "action", label: "Return to draft", icon: "file", run: () => run({ type: "toDraft" }) };

  if (deleted) {
    items.push(view, { kind: "action", label: "Restore as draft", icon: "refresh", run: () => run({ type: "restore" }), tone: "primary" });
  } else {
    if (layout === "menu") items.push(view);
    switch (status) {
      case "draft":
        items.push(edit, preview, { kind: "action", label: "Submit for approval", icon: "send", run: () => run({ type: "submit" }), tone: "primary" }, del);
        break;
      case "rejected":
        items.push(edit, preview, { kind: "action", label: "Re-submit for approval", icon: "send", run: () => run({ type: "submit" }), tone: "primary" }, toDraft, del);
        break;
      case "pending_approval":
        items.push(
          preview,
          { kind: "action", label: "Approve", icon: "check", run: () => open("approve"), tone: "primary" },
          { kind: "action", label: "Reject", icon: "close", run: () => open("reject"), tone: "danger" },
          edit,
          toDraft,
          del,
        );
        break;
      case "approved":
        items.push(
          preview,
          { kind: "action", label: "Publish now", icon: "globe", run: () => open("publish"), tone: "primary" },
          { kind: "action", label: "Schedule", icon: "calendar", run: () => open("schedule") },
          edit,
          toDraft,
          del,
        );
        break;
      case "scheduled":
        items.push(
          preview,
          { kind: "action", label: "Publish now", icon: "globe", run: () => open("publish"), tone: "primary" },
          { kind: "action", label: "Reschedule", icon: "calendar", run: () => open("schedule") },
          { kind: "action", label: "Cancel schedule", icon: "close", run: () => run({ type: "unschedule" }) },
          edit,
          del,
        );
        break;
      case "published":
        items.push(
          { kind: "link", label: "View live", href: `/news/${slug}`, icon: "external", external: true },
          edit,
          { kind: "action", label: "Unpublish (to draft)", icon: "file", run: () => open("unpublish"), tone: "danger" },
          del,
        );
        break;
    }
  }

  const btnCls = (tone?: "danger" | "primary") =>
    tone === "primary"
      ? "btn btn-primary h-10 px-4 text-sm"
      : tone === "danger"
        ? "btn h-10 px-4 text-sm ring-1 ring-rose-400/50 text-rose-200 hover:bg-rose-500/10"
        : "btn btn-ghost h-10 px-4 text-sm";

  const rendered =
    layout === "menu" ? (
      <details open={menuOpen} onToggle={(e) => setMenuOpen(e.currentTarget.open)} className="relative">
        <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ring-1 ring-line hover:ring-volt [&::-webkit-details-marker]:hidden">
          Actions <span aria-hidden>▾</span>
        </summary>
        <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-line bg-panel-2 p-1.5 shadow-2xl">
          {items.map((it) =>
            it.kind === "link" ? (
              <Link
                key={it.label}
                href={it.href}
                target={it.external ? "_blank" : undefined}
                className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm hover:bg-panel"
              >
                <Icon name={it.icon} size={16} /> {it.label}
              </Link>
            ) : (
              <button
                key={it.label}
                onClick={it.run}
                disabled={pending}
                className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-panel disabled:opacity-50 ${
                  it.tone === "danger" ? "text-rose-300" : it.tone === "primary" ? "text-neon-soft" : ""
                }`}
              >
                <Icon name={it.icon} size={16} /> {it.label}
              </button>
            ),
          )}
        </div>
      </details>
    ) : (
      <div className="flex flex-wrap gap-2">
        {items.map((it) =>
          it.kind === "link" ? (
            <Link key={it.label} href={it.href} target={it.external ? "_blank" : undefined} className={btnCls()}>
              <Icon name={it.icon} size={16} /> {it.label}
            </Link>
          ) : (
            <button key={it.label} onClick={it.run} disabled={pending} className={`${btnCls(it.tone)} disabled:opacity-50`}>
              <Icon name={it.icon} size={16} /> {it.label}
            </button>
          ),
        )}
      </div>
    );

  const dialogError = result && !result.ok && dialog ? <Notice kind="error">{result.error}</Notice> : null;

  return (
    <>
      {rendered}
      {layout === "buttons" && result && !dialog && (
        <div className="mt-3">
          <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>
        </div>
      )}

      <Modal open={dialog === "approve"} onClose={() => setDialog(null)} title="Approve this article?">
        <p className="text-mist">Approving does not publish it. After approval you can publish it now or schedule it.</p>
        <div className="mt-4 space-y-3">
          {dialogError}
          <div className="flex justify-end gap-2">
            <button onClick={() => setDialog(null)} className="btn btn-ghost">Cancel</button>
            <button onClick={() => run({ type: "approve" })} disabled={pending} className="btn btn-primary">
              {pending ? "Approving..." : "Approve"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={dialog === "publish"} onClose={() => setDialog(null)} title="Publish now?">
        <p className="text-mist">The article will go live on levelvexa.com immediately and appear on the homepage.</p>
        <div className="mt-4 space-y-3">
          {dialogError}
          <div className="flex justify-end gap-2">
            <Link href={`/admin/articles/${id}/preview`} target="_blank" className="btn btn-ghost">Preview first</Link>
            <button onClick={() => run({ type: "publish" })} disabled={pending} className="btn btn-primary">
              {pending ? "Publishing..." : "Publish now"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={dialog === "unpublish"} onClose={() => setDialog(null)} title="Unpublish this article?">
        <p className="text-mist">It will be removed from the website and returned to draft. It must be approved again before it can go live.</p>
        <div className="mt-4 space-y-3">
          {dialogError}
          <div className="flex justify-end gap-2">
            <button onClick={() => setDialog(null)} className="btn btn-ghost">Cancel</button>
            <button onClick={() => run({ type: "toDraft" })} disabled={pending} className={btnCls("danger")}>
              {pending ? "Unpublishing..." : "Unpublish"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={dialog === "delete"} onClose={() => setDialog(null)} title="Move to trash?">
        <p className="text-mist">
          The article is hidden everywhere{status === "published" ? ", including the live website," : ""} and moved to Trash. Its revision history is kept, and you can restore it as a draft.
        </p>
        <div className="mt-4 space-y-3">
          {dialogError}
          <div className="flex justify-end gap-2">
            <button onClick={() => setDialog(null)} className="btn btn-ghost">Cancel</button>
            <button onClick={() => run({ type: "delete" })} disabled={pending} className={btnCls("danger")}>
              {pending ? "Deleting..." : "Move to trash"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={dialog === "reject"} onClose={() => setDialog(null)} title="Reject article">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run({ type: "reject", reason });
          }}
          className="space-y-3"
        >
          <label htmlFor={`reason-${id}`} className="text-sm font-semibold">
            Reason (shown to the writer)
          </label>
          <textarea
            id={`reason-${id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            maxLength={1000}
            required
            minLength={3}
            placeholder="For example: needs an official source for the release date."
            className={inputCls}
          />
          {dialogError}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="btn btn-ghost">Cancel</button>
            <button disabled={pending || reason.trim().length < 3} className={`${btnCls("danger")} disabled:opacity-50`}>
              {pending ? "Rejecting..." : "Reject"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={dialog === "schedule"} onClose={() => setDialog(null)} title={status === "scheduled" ? "Reschedule publishing" : "Schedule publishing"}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run({ type: "schedule", ...when });
          }}
          className="space-y-4"
        >
          <p className="text-sm text-mist">Times are in India Standard Time (Asia/Kolkata). The server publishes the article automatically within a minute of this time.</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`date-${id}`} className="mb-1.5 block text-sm font-semibold">Date</label>
              <input
                id={`date-${id}`}
                type="date"
                required
                value={when.date}
                min={minDate}
                onChange={(e) => setWhen({ ...when, date: e.target.value })}
                className={`${inputCls} [color-scheme:dark]`}
              />
            </div>
            <div>
              <label htmlFor={`time-${id}`} className="mb-1.5 block text-sm font-semibold">Time (IST)</label>
              <input
                id={`time-${id}`}
                type="time"
                required
                value={when.time}
                onChange={(e) => setWhen({ ...when, time: e.target.value })}
                className={`${inputCls} [color-scheme:dark]`}
              />
            </div>
          </div>
          {dialogError}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDialog(null)} className="btn btn-ghost">Cancel</button>
            <button disabled={pending} className="btn btn-primary">
              {pending ? "Scheduling..." : "Schedule"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
