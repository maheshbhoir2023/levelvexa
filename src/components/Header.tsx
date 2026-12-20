"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import Icon from "./Icon";
import { nav } from "@/data/site";

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

function NavLinks({ path, vertical, onNavigate }: { path: string; vertical?: boolean; onNavigate?: () => void }) {
  return (
    <ul className={vertical ? "flex flex-col gap-1" : "flex items-center gap-1"}>
      {nav.map((n) => {
        const active = isActive(path, n.href);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`relative block rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors hover:text-white ${
                active ? "text-white" : "text-mist"
              } ${vertical ? "text-lg hover:bg-panel-2" : ""}`}
            >
              {n.label}
              {active && !vertical && (
                <span className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded bg-gradient-to-r from-neon to-volt" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveNavLinks(props: { vertical?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  return <NavLinks path={path} {...props} />;
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <form
        role="search"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/search?q=${encodeURIComponent(q.trim())}`);
          onClose();
        }}
        className="wrap mt-24 max-w-2xl"
      >
        <div className="flex items-center gap-3 rounded-2xl border border-neon/50 bg-panel p-2 pl-4 shadow-[0_0_60px_-10px_#b14dff88]">
          <Icon name="search" className="text-neon-soft" />
          <label htmlFor="site-search" className="sr-only">
            Search LevelVexa
          </label>
          <input
            ref={input}
            id="site-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search games, news, guides..."
            className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-mist"
          />
          <button className="btn btn-primary">Search</button>
        </div>
        <p className="mt-3 text-center text-sm text-mist">Press Esc to close</p>
      </form>
    </div>
  );
}

export default function Header() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-void/80 backdrop-blur-xl">
      <div className="wrap flex h-[68px] items-center gap-4">
        <Logo />
        <nav aria-label="Main" className="ml-4 hidden xl:block">
          <Suspense fallback={<NavLinks path="" />}>
            <ActiveNavLinks />
          </Suspense>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setSearch(true)}
            className="grid size-11 place-items-center rounded-lg text-mist hover:bg-panel-2 hover:text-white"
            aria-label="Open search"
          >
            <Icon name="search" />
          </button>
          <Link href="/login" className="btn btn-ghost hidden sm:inline-flex">
            Login
          </Link>
          <Link href="/signup" className="btn btn-primary hidden sm:inline-flex">
            Sign Up
          </Link>
          <button
            onClick={() => setOpen(true)}
            className="grid size-11 place-items-center rounded-lg text-ink hover:bg-panel-2 xl:hidden"
            aria-label="Open menu"
            aria-expanded={open}
          >
            <Icon name="menu" />
          </button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[min(340px,88vw)] flex-col gap-6 border-l border-line bg-panel p-5">
            <div className="flex items-center justify-between">
              <Logo />
              <button onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-lg hover:bg-panel-2" aria-label="Close menu">
                <Icon name="close" />
              </button>
            </div>
            <nav aria-label="Mobile">
              <Suspense fallback={<NavLinks path="" vertical />}>
                <ActiveNavLinks vertical onNavigate={() => setOpen(false)} />
              </Suspense>
            </nav>
            <div className="mt-auto grid grid-cols-2 gap-2">
              <Link href="/login" onClick={() => setOpen(false)} className="btn btn-ghost">
                Login
              </Link>
              <Link href="/signup" onClick={() => setOpen(false)} className="btn btn-primary">
                Sign Up
              </Link>
            </div>
          </div>
        </div>
      )}

      {search && <SearchDialog onClose={() => setSearch(false)} />}
    </header>
  );
}
