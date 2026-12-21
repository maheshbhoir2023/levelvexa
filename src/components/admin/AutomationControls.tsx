"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { ActionResult } from "@/app/admin/actions";
import {
  addTrustedSource,
  dismissCandidate,
  planApprovedArticles,
  retryCandidate,
  retryImage,
  runNewsNow,
  saveBudget,
  saveDailyLimit,
  saveSchedule,
  setAgentEnabled,
  setAutomationEnabled,
  setTrustedSourceActive,
} from "@/app/admin/automation-actions";
import Icon, { type IconName } from "@/components/Icon";
import { Field, Notice, inputCls } from "./ui";

export function Result({ r }: { r: ActionResult | null }) {
  return r && <Notice kind={r.ok ? "ok" : "error"}>{r.ok ? r.message : r.error}</Notice>;
}

/** Start buttons. While a run is active the page refreshes itself. */
export function RunNews({ running, queued }: { running: boolean; queued: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const [waiting, setWaiting] = useState(false); // just clicked, the run is not visible yet

  useEffect(() => {
    if (!running && !waiting) return;
    const timer = setInterval(() => router.refresh(), 6000);
    const stop = setTimeout(() => setWaiting(false), 30_000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [running, waiting, router]);

  const run = (task: "all" | "research" | "process") =>
    start(async () => {
      const res = await runNewsNow(task);
      setR(res);
      setWaiting(res.ok);
      router.refresh();
    });
  const busy = pending || running || waiting;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => run("all")} disabled={busy} className="btn btn-primary">
          <Icon name={busy ? "refresh" : "bolt"} size={18} className={busy ? "animate-spin" : ""} />
          {busy ? "Working..." : "Start automation now"}
        </button>
        <button onClick={() => run("research")} disabled={busy} className="btn btn-ghost">
          <Icon name="search" size={16} /> Run research only
        </button>
        {queued > 0 && (
          <button onClick={() => run("process")} disabled={busy} className="btn btn-ghost">
            <Icon name="edit" size={16} /> Write queued stories ({queued})
          </button>
        )}
      </div>
      <Result r={r} />
    </div>
  );
}

/** A button for one server action, with its result below. */
export function ActionButton({ label, busyLabel, icon, primary, disabled, run, confirm }: { label: string; busyLabel: string; icon: IconName; primary?: boolean; disabled?: boolean; run: () => Promise<ActionResult>; confirm?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <div className="space-y-2">
      <button
        disabled={pending || disabled}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            setR(await run());
            router.refresh();
          });
        }}
        className={`btn disabled:opacity-50 ${primary ? "btn-primary" : "btn-ghost"}`}
      >
        <Icon name={pending ? "refresh" : icon} size={16} className={pending ? "animate-spin" : ""} /> {pending ? busyLabel : label}
      </button>
      <Result r={r} />
    </div>
  );
}

export function PauseResume({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <ActionButton key="pause" label="Pause automation" busyLabel="Pausing..." icon="hourglass" run={() => setAutomationEnabled(false)} />
  ) : (
    <ActionButton key="resume" label="Resume automation" busyLabel="Starting..." icon="bolt" primary run={() => setAutomationEnabled(true)} />
  );
}

/** Starts a failed job again. Finished steps are not repeated. */
export function RetryRun({ task }: { task: "research" | "process" }) {
  return <ActionButton label="Retry" busyLabel="Starting..." icon="refresh" run={() => runNewsNow(task)} />;
}

export function PlanArticles({ count }: { count: number }) {
  return (
    <ActionButton
      label={`Schedule all approved (${count})`}
      busyLabel="Scheduling..."
      icon="calendar"
      disabled={!count}
      run={planApprovedArticles}
      confirm={`Give ${count === 1 ? "the approved article" : `all ${count} approved articles`} the next free publishing times? They are then published automatically at those times.`}
    />
  );
}

export function AgentSwitch({ name, label, enabled }: { name: string; label: string; enabled: boolean }) {
  return enabled ? (
    <ActionButton key="off" label="Disable agent" busyLabel="Switching off..." icon="hourglass" run={() => setAgentEnabled(name, false)} confirm={`Disable the ${label} agent?`} />
  ) : (
    <ActionButton key="on" label="Enable agent" busyLabel="Switching on..." icon="bolt" primary run={() => setAgentEnabled(name, true)} />
  );
}

export function SettingsForm({ save, button, children }: { save: () => Promise<ActionResult>; button: string; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setR(await save());
          router.refresh();
        });
      }}
    >
      {children}
      <button disabled={pending} className="btn btn-primary">
        {pending ? "Saving..." : button}
      </button>
      <Result r={r} />
    </form>
  );
}

const timeCls = `${inputCls} max-w-36 [color-scheme:dark]`;

export function ScheduleForm({ research, writing, slots }: { research: string; writing: string; slots: string[] }) {
  const [at, setAt] = useState({ research, writing });
  const [list, setList] = useState(slots);
  return (
    <SettingsForm save={() => saveSchedule({ ...at, slots: list })} button="Save schedule">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Research starts (IST)" htmlFor="research-time">
          <input id="research-time" type="time" required value={at.research} onChange={(e) => setAt({ ...at, research: e.target.value })} className={timeCls} />
        </Field>
        <Field label="Checking and writing starts (IST)" htmlFor="writing-time" hint="Must be after research.">
          <input id="writing-time" type="time" required value={at.writing} onChange={(e) => setAt({ ...at, writing: e.target.value })} className={timeCls} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Publishing times (IST)</legend>
        <div className="flex flex-wrap gap-2">
          {list.map((t, i) => (
            <span key={i} className="flex items-center gap-1">
              <input
                type="time"
                required
                aria-label={`Publishing time ${i + 1}`}
                value={t}
                onChange={(e) => setList(list.map((x, n) => (n === i ? e.target.value : x)))}
                className={timeCls}
              />
              {list.length > 1 && (
                <button type="button" onClick={() => setList(list.filter((_, n) => n !== i))} aria-label={`Remove publishing time ${i + 1}`} className="grid size-10 place-items-center rounded-lg text-mist hover:text-white">
                  <Icon name="close" size={16} />
                </button>
              )}
            </span>
          ))}
          {list.length < 12 && (
            <button type="button" onClick={() => setList([...list, "21:00"])} className="btn btn-ghost">
              <Icon name="plus" size={16} /> Add time
            </button>
          )}
        </div>
        <p className="mt-1.5 text-xs text-mist">“Schedule all approved” uses these times. Only articles you approved are published.</p>
      </fieldset>
    </SettingsForm>
  );
}

export function BudgetForm({ daily, monthly, warn }: { daily: number; monthly: number; warn: number }) {
  const [v, setV] = useState({ daily: String(daily), monthly: String(monthly), warn: String(warn) });
  const field = (key: keyof typeof v, label: string, min: number, max: number, step: string, hint?: string) => (
    <Field label={label} htmlFor={`budget-${key}`} hint={hint}>
      <input id={`budget-${key}`} type="number" min={min} max={max} step={step} required value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} className={`${inputCls} max-w-36`} />
    </Field>
  );
  return (
    <SettingsForm save={() => saveBudget({ daily: Number(v.daily), monthly: Number(v.monthly), warn: Number(v.warn) })} button="Save budget">
      <div className="grid gap-4 sm:grid-cols-3">
        {field("daily", "Daily limit (US$)", 0.5, 500, "0.5")}
        {field("monthly", "Monthly limit (US$)", 1, 10000, "1")}
        {field("warn", "Warn me at (%)", 10, 99, "1")}
      </div>
    </SettingsForm>
  );
}

export function StoryActions({ id, status }: { id: string; status: string }) {
  const again = ["failed", "needs_review", "expired"].includes(status);
  return (
    <div className="flex flex-wrap gap-2">
      {again && <ActionButton label={status === "needs_review" ? "Check again" : "Retry"} busyLabel="Starting..." icon="refresh" run={() => retryCandidate(id)} />}
      {(again || status === "queued") && (
        <ActionButton label="Dismiss" busyLabel="Dismissing..." icon="close" run={() => dismissCandidate(id)} confirm="Dismiss this story? No article will be written." />
      )}
    </div>
  );
}

export function RetryImage({ articleId }: { articleId: string }) {
  return <ActionButton label="Create picture again" busyLabel="Creating picture..." icon="image" run={() => retryImage(articleId)} />;
}

export function DailyLimit({ dailyLimit }: { dailyLimit: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [limit, setLimit] = useState(String(dailyLimit));
  const [r, setR] = useState<ActionResult | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setR(await saveDailyLimit(Number(limit)));
          router.refresh();
        });
      }}
    >
      <Field label="Articles per day" htmlFor="daily-limit" hint="1 to 10. Fewer are written when there is not enough confirmed news. Each article uses paid AI calls.">
        <input id="daily-limit" type="number" min={1} max={10} required value={limit} onChange={(e) => setLimit(e.target.value)} className={`${inputCls} max-w-32`} />
      </Field>
      <button disabled={pending} className="btn btn-primary">
        {pending ? "Saving..." : "Save target"}
      </button>
      <Result r={r} />
    </form>
  );
}

type Source = { id: string; name: string; domain: string; kind: "official" | "press"; is_active: boolean; feed_url: string | null };

export function TrustedSources({ sources }: { sources: Source[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [r, setR] = useState<ActionResult | null>(null);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [feed, setFeed] = useState("");
  const [kind, setKind] = useState<Source["kind"]>("official");

  const act = (fn: () => Promise<ActionResult>, done?: () => void) =>
    start(async () => {
      const res = await fn();
      setR(res);
      if (res.ok) done?.();
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <form
        className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.4fr_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addTrustedSource({ name, domain, kind, feed_url: feed }), () => {
            setName("");
            setDomain("");
            setFeed("");
          });
        }}
      >
        <Field label="Name" htmlFor="source-name">
          <input id="source-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Website" htmlFor="source-domain">
          <input id="source-domain" required placeholder="example.com" value={domain} onChange={(e) => setDomain(e.target.value)} className={inputCls} />
        </Field>
        <Field label="RSS feed (optional)" htmlFor="source-feed">
          <input id="source-feed" type="url" placeholder="https://example.com/feed/" value={feed} onChange={(e) => setFeed(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Type" htmlFor="source-kind">
          <select id="source-kind" value={kind} onChange={(e) => setKind(e.target.value as Source["kind"])} className={inputCls}>
            <option value="official">Official</option>
            <option value="press">Press</option>
          </select>
        </Field>
        <button disabled={pending} className="btn btn-primary">
          <Icon name="plus" size={18} /> Add
        </button>
      </form>
      <Result r={r} />
      <ul className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
        {sources.map((s) => (
          <li key={s.id} className={`flex items-center gap-3 border-b border-line/70 py-2 text-sm ${s.is_active ? "" : "opacity-60"}`}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.name}</p>
              <p className="truncate text-xs text-mist">
                {s.domain} · {s.kind === "official" ? "Official" : "Press"}
                {s.feed_url && " · RSS"}
              </p>
            </div>
            <button
              onClick={() => act(() => setTrustedSourceActive(s.id, !s.is_active))}
              disabled={pending}
              aria-label={`${s.is_active ? "Switch off" : "Switch on"} ${s.name}`}
              className="btn btn-ghost h-9 text-xs"
            >
              {s.is_active ? "On" : "Off"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
