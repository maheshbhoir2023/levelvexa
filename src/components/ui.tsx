import Link from "next/link";
import Icon from "./Icon";

/** Date-only strings (demo content) are shown as-is; timestamps are shown in India Standard Time. */
export function formatDate(iso: string) {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: dateOnly ? "UTC" : "Asia/Kolkata",
  }).format(new Date(dateOnly ? `${iso}T00:00:00Z` : iso));
}

export function Badge({ children, tone = "neon" }: { children: React.ReactNode; tone?: "neon" | "volt" | "plain" }) {
  const tones = {
    neon: "bg-neon/15 text-neon-soft ring-neon/40",
    volt: "bg-volt/15 text-volt-soft ring-volt/40",
    plain: "bg-white/5 text-mist ring-line",
  };
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${tones[tone]}`}>{children}</span>;
}

export function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded-md bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-300/30">
      Demo
    </span>
  );
}

export function SectionHeading({
  title,
  intro,
  href,
  linkLabel = "View all",
}: {
  title: string;
  intro?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-[clamp(1.6rem,3vw,2.25rem)] font-bold leading-[1.1]">{title}</h2>
        {intro && <p className="mt-2 max-w-2xl text-mist">{intro}</p>}
      </div>
      {href && (
        <Link href={href} className="group inline-flex items-center gap-1.5 font-semibold text-volt-soft hover:text-white">
          {linkLabel}
          <Icon name="arrow" size={18} className="transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

export function PageHero({ title, intro, children }: { title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_120%_at_10%_0%,#b14dff33,transparent_60%),radial-gradient(50%_100%_at_90%_10%,#2f8cff26,transparent_60%)]" />
      <div className="wrap relative py-14 sm:py-20">
        <h1 className="font-display text-[clamp(2rem,5vw,3.25rem)] font-bold leading-[1.05]">{title}</h1>
        {intro && <p className="mt-4 max-w-2xl text-lg text-mist">{intro}</p>}
        {children}
      </div>
    </section>
  );
}
