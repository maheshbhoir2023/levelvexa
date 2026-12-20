"use client";

import { useEffect, useRef } from "react";
import Icon from "@/components/Icon";
import type { ArticleStatus } from "@/lib/database.types";

export const statusMeta: Record<ArticleStatus | "deleted", { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-white/5 text-mist ring-line" },
  pending_approval: { label: "Pending approval", cls: "bg-amber-400/10 text-amber-200 ring-amber-300/40" },
  approved: { label: "Approved", cls: "bg-volt/15 text-volt-soft ring-volt/40" },
  rejected: { label: "Rejected", cls: "bg-rose-500/10 text-rose-300 ring-rose-400/40" },
  scheduled: { label: "Scheduled", cls: "bg-neon/15 text-neon-soft ring-neon/40" },
  published: { label: "Published", cls: "bg-emerald-400/10 text-emerald-300 ring-emerald-300/40" },
  deleted: { label: "In trash", cls: "bg-rose-500/10 text-rose-300 ring-rose-400/40" },
};

export function StatusBadge({ status }: { status: ArticleStatus | "deleted" }) {
  const m = statusMeta[status];
  return <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${m.cls}`}>{m.label}</span>;
}

/** Accessible modal built on the native <dialog> element (focus trap, Esc to close). */
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(480px,calc(100vw-32px))] rounded-2xl border border-line bg-panel p-0 text-ink shadow-[0_30px_80px_-30px_#b14dff] backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="-m-2 grid size-10 place-items-center rounded-lg text-mist hover:bg-panel-2 hover:text-white" aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </dialog>
  );
}

export function Notice({ kind, children }: { kind: "ok" | "error" | "info"; children: React.ReactNode }) {
  const cls = {
    ok: "border-emerald-300/40 bg-emerald-400/10 text-emerald-100",
    error: "border-rose-400/40 bg-rose-500/10 text-rose-100",
    info: "border-volt/40 bg-volt/10 text-volt-soft",
  }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>
      {children}
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border border-line bg-void/60 px-3.5 py-2.5 text-base outline-none placeholder:text-mist/70 focus:border-volt aria-[invalid=true]:border-rose-400";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  counter,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  counter?: { value: number; max: number };
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-semibold">
          {label}
        </label>
        {counter && (
          <span className={`text-xs ${counter.value > counter.max ? "text-rose-300" : "text-mist"}`}>
            {counter.value}/{counter.max}
          </span>
        )}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1.5 text-sm text-rose-300">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-mist">{hint}</p>
      )}
    </div>
  );
}
