"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markNotificationsRead } from "@/app/admin/automation-actions";

/** Marks one notification (with id) or all of them as read. */
export default function MarkReadButton({ id, label }: { id?: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="shrink-0 text-right">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await markNotificationsRead(id);
            setError(r.ok ? null : r.error);
            router.refresh();
          })
        }
        className="btn btn-ghost h-9 text-xs"
      >
        {pending ? "Saving..." : label}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
