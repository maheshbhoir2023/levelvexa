"use client";

import { useEffect, useRef, useState } from "react";

const H = 220;
const PAD = { top: 16, right: 16, bottom: 28, left: 44 };
const label = (day: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day.slice(0, 10)}T00:00:00Z`));

type Unit = "clicks" | "users" | "usd";
const one = { clicks: "click", users: "user" };
const withUnit = (v: number, unit: Unit) => (unit === "usd" ? show(v, unit) : `${show(v, unit)} ${v === 1 ? one[unit] : unit}`);
const show = (v: number, unit: Unit) => (unit === "usd" ? `$${v.toFixed(2)}` : v.toLocaleString("en-IN"));

/** Round axis end: 7 → 8, 43 → 60, 130 → 200. Clicks use whole numbers, money at least 5 cents. */
function axis(max: number, unit: Unit) {
  const least = unit === "usd" ? 0.05 : 1;
  const raw = Math.max(least, max / 4);
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(least, [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!);
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step);
}

export function DailyClicks({ days }: { days: { day: string; clicks: number }[] }) {
  return <DailyChart days={days.map((d) => ({ day: d.day, value: d.clicks }))} unit="clicks" name="Clicks" />;
}

/** One value per day: one line, so no legend. Pointer or arrow keys show the value of a day. */
export function DailyChart({ days, unit, name }: { days: { day: string; value: number }[]; unit: Unit; name: string }) {
  const [at, setAt] = useState<number | null>(null);
  // Drawn at its real width, so the labels keep their size on a phone
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const ticks = axis(Math.max(...days.map((d) => d.value)), unit);
  const top = ticks[ticks.length - 1];
  const x = (i: number) => PAD.left + (days.length === 1 ? 0.5 : i / (days.length - 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(W / 110))));
  const current = at === null ? null : days[at];

  return (
    <div>
      <div
        ref={box}
        className="relative rounded-lg"
        tabIndex={0}
        role="group"
        aria-label={`${name} per day. Use the left and right arrow keys to read each day.`}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length - 1) + (e.key === "ArrowLeft" ? -1 : at === null ? 0 : 1))));
        }}
        onBlur={() => setAt(null)}
        onPointerLeave={() => setAt(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setAt(Math.min(days.length - 1, Math.max(0, Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (days.length - 1)))));
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="#262039" />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#a9a4bd" style={{ fontVariantNumeric: "tabular-nums" }}>
                {unit === "usd" && ticks[1] >= 1 ? `$${t}` : show(t, unit)}
              </text>
            </g>
          ))}
          {days.map((d, i) => (days.length - 1 - i) % every === 0 && (
            <text key={d.day} x={x(i)} y={H - 8} textAnchor={i === days.length - 1 ? "end" : "middle"} fontSize="12" fill="#a9a4bd">
              {label(d.day)}
            </text>
          ))}
          <path d={`${line}L${x(days.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="#2f8cff" opacity="0.1" />
          <path d={line} fill="none" stroke="#2f8cff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {at !== null && (
            <>
              <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={y(0)} stroke="#a9a4bd" />
              <circle cx={x(at)} cy={y(days[at].value)} r="5" fill="#2f8cff" stroke="#0e0c16" strokeWidth="2" />
            </>
          )}
        </svg>
        {current && at !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm shadow-lg"
            style={{ left: `${(x(at) / W) * 100}%`, transform: `translateX(${at > days.length / 2 ? "calc(-100% - 10px)" : "10px"})` }}
          >
            <span className="font-semibold">
              {withUnit(current.value, unit)}
            </span>
            <span className="block text-xs text-mist">{label(current.day)}</span>
          </div>
        )}
        <p className="sr-only" role="status">
          {current && `${label(current.day)}: ${withUnit(current.value, unit)}`}
        </p>
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer text-mist hover:text-white">Show as table</summary>
        <table className="mt-2 w-full max-w-xs text-left">
          <thead className="text-mist">
            <tr>
              <th className="py-1 font-semibold">Day</th>
              <th className="py-1 text-right font-semibold">{name}</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {[...days].reverse().map((d) => (
              <tr key={d.day} className="border-t border-line/60">
                <td className="py-1">{label(d.day)}</td>
                <td className="py-1 text-right">{show(d.value, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** Horizontal bars with the value at the end. Every value is written out, so no tooltip is needed. */
export function ClickBars({ items, empty = "No clicks in this period." }: { items: { name: string; clicks: number }[]; empty?: string }) {
  if (!items.length) return <p className="text-sm text-mist">{empty}</p>;
  const max = Math.max(...items.map((i) => i.clicks));
  return (
    <ul className="space-y-3">
      {items.map((i, n) => (
        <li key={`${i.name}-${n}`} className="text-sm">
          <p className="truncate" title={i.name}>
            {i.name}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-2.5 min-w-1 rounded-r bg-[#2f8cff]" style={{ width: `calc((100% - 4rem) * ${i.clicks / max})` }} />
            <span className="font-semibold tabular-nums">{i.clicks.toLocaleString("en-IN")}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
