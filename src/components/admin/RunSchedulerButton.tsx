"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Icon from "@/components/Icon";
import { runPublishJob, type ActionResult } from "@/app/admin/actions";

/** Runs the publish job now (same database function pg_cron runs every minute). Safe to repeat. */
export default function RunSchedulerButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      {r && <span className={`text-sm ${r.ok ? "text-emerald-300" : "text-rose-300"}`} role="status">{r.ok ? r.message : r.error}</span>}
      <button
        onClick={() =>
          start(async () => {
            const res = await runPublishJob();
            setR(res);
            router.refresh();
          })
        }
        disabled={pending}
        className="btn btn-ghost h-10 text-sm"
      >
        <Icon name="refresh" size={16} className={pending ? "animate-spin" : ""} /> {pending ? "Running..." : "Run scheduler now"}
      </button>
    </div>
  );
}
