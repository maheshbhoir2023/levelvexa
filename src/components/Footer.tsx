import Link from "next/link";
import Logo from "./Logo";
import { PrivacyChoices } from "./Tracking";
import { footerLinks, nav, site } from "@/data/site";
import { games } from "@/data/games";

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-panel">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-mist">{site.tagline}</p>
          <p className="mt-3 text-sm text-mist">
            Every article on LevelVexa is reviewed and approved by an editor before it is published.
          </p>
        </div>
        <FooterCol title="Explore" links={nav.slice(1)} />
        <FooterCol title="Top games" links={games.slice(0, 6).map((g) => ({ href: `/games/${g.slug}`, label: g.name }))} />
        <FooterCol title="Company" links={footerLinks} />
      </div>
      <div className="border-t border-line">
        <div className="wrap flex flex-col gap-2 py-6 text-sm text-mist sm:flex-row sm:items-center sm:justify-between">
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <span>© 2026 LevelVexa. All rights reserved.</span>
            <PrivacyChoices />
          </p>
          <p>
            Game names and trademarks belong to their respective owners. Some store links may be affiliate links.{" "}
            <Link href="/affiliate-disclosure" className="text-neon-soft underline-offset-4 hover:underline">
              Learn more
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="font-display text-sm font-semibold text-white">{title}</h2>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-[15px] text-mist transition-colors hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
