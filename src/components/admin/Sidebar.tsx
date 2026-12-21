"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { LogoMark } from "@/components/Logo";
import { signOut } from "@/app/admin/actions";

type Counts = { draft: number; rejected: number; pending: number; published: number; scheduled: number; approved: number; unread: number };

const items: { href: string; label: string; icon: IconName; count?: (c: Counts) => number; alert?: boolean }[] = [
  { href: "/admin", label: "Overview", icon: "grid" },
  { href: "/admin/notifications", label: "Notifications", icon: "bell", count: (c) => c.unread, alert: true },
  { href: "/admin/automation", label: "AI Automation Center", icon: "bolt" },
  { href: "/admin/store", label: "Affiliate Management", icon: "bag" },
  { href: "/admin/growth", label: "Growth Center", icon: "chart" },
  { href: "/admin/articles", label: "All News", icon: "list" },
  { href: "/admin/articles/new", label: "Create Article", icon: "plus" },
  { href: "/admin/drafts", label: "Drafts", icon: "file", count: (c) => c.draft + c.rejected },
  { href: "/admin/pending", label: "Pending Approval", icon: "hourglass", count: (c) => c.pending, alert: true },
  { href: "/admin/published", label: "Published", icon: "globe", count: (c) => c.published },
  { href: "/admin/scheduled", label: "Scheduled", icon: "calendar", count: (c) => c.scheduled + c.approved },
  { href: "/admin/categories", label: "Categories", icon: "tag" },
  { href: "/admin/trash", label: "Trash", icon: "trash" },
  { href: "/admin/settings", label: "Admin Settings", icon: "settings" },
];

function isActive(path: string, href: string) {
  if (href === "/admin") return path === "/admin";
  if (href === "/admin/articles") return path === "/admin/articles" || (/^\/admin\/articles\/[^/]+/.test(path) && path !== "/admin/articles/new");
  return path.startsWith(href);
}

function Nav({ counts, onNavigate }: { counts: Counts; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <ul className="space-y-1">
      {items.map((it) => {
        const active = isActive(path, it.href);
        const n = it.count?.(counts) ?? 0;
        return (
          <li key={it.href}>
            <Link
              href={it.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors ${
                active ? "bg-gradient-to-r from-neon/25 to-volt/10 text-white ring-1 ring-neon/40" : "text-mist hover:bg-panel-2 hover:text-white"
              }`}
            >
              <Icon name={it.icon} size={18} className={active ? "text-neon-soft" : ""} />
              <span className="flex-1">{it.label}</span>
              {n > 0 && (
                <span
                  className={`min-w-6 rounded-full px-1.5 text-center text-xs font-bold leading-5 ${
                    it.alert ? "bg-amber-400 text-black" : "bg-panel-2 text-mist ring-1 ring-line"
                  }`}
                >
                  {n}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Account({ name, email }: { name: string; email: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel-2/60 p-3">
      <p className="truncate text-sm font-semibold">{name}</p>
      <p className="truncate text-xs text-mist">{email}</p>
      <form action={signOut} className="mt-3">
        <button className="flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold ring-1 ring-line hover:text-white hover:ring-rose-400">
          <Icon name="logout" size={16} /> Log out
        </button>
      </form>
    </div>
  );
}

export default function Sidebar({ name, email, counts }: { name: string; email: string; counts: Counts }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  const brand = (
    <Link href="/admin" className="flex items-center gap-2.5">
      <LogoMark size={32} />
      <span className="font-display text-lg font-bold leading-none">
        LEVEL<span className="text-gradient">VEXA</span>
        <span className="mt-0.5 block text-[11px] font-semibold text-mist">Admin dashboard</span>
      </span>
    </Link>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col gap-6 border-r border-line bg-panel p-5 lg:flex">
        {brand}
        <nav aria-label="Admin" className="flex-1 overflow-y-auto">
          <Nav counts={counts} />
        </nav>
        <Link href="/" target="_blank" className="flex items-center gap-2 text-sm text-mist hover:text-white">
          <Icon name="external" size={16} /> View website
        </Link>
        <Account name={name} email={email} />
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-panel/90 px-4 backdrop-blur lg:hidden">
        {brand}
        <button onClick={() => setOpen(true)} className="grid size-11 place-items-center rounded-lg hover:bg-panel-2" aria-label="Open admin menu" aria-expanded={open}>
          <Icon name="menu" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(320px,88vw)] flex-col gap-5 overflow-y-auto border-r border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              {brand}
              <button onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-lg hover:bg-panel-2" aria-label="Close admin menu">
                <Icon name="close" />
              </button>
            </div>
            <nav aria-label="Admin mobile" className="flex-1">
              <Nav counts={counts} onNavigate={() => setOpen(false)} />
            </nav>
            <Account name={name} email={email} />
          </div>
        </div>
      )}
    </>
  );
}
