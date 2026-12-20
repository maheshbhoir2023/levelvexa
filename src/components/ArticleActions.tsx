"use client";

import { useEffect, useState } from "react";
import Icon from "./Icon";

/** Like button. Phase 1 remembers the like in this browser only; Phase 2 stores counts in the database. */
export function LikeButton({ slug }: { slug: string }) {
  const key = `lvx-like-${slug}`;
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser-only storage after hydration
      setLiked(localStorage.getItem(key) === "1");
    } catch {}
  }, [key]);

  return (
    <button
      onClick={() => {
        const next = !liked;
        setLiked(next);
        try {
          localStorage.setItem(key, next ? "1" : "0");
        } catch {}
      }}
      aria-pressed={liked}
      className={`btn ring-1 ${liked ? "bg-neon/20 text-neon-soft ring-neon" : "text-ink ring-line hover:ring-neon"}`}
    >
      <Icon name="heart" className={liked ? "fill-current" : ""} />
      {liked ? "Liked" : "Like"}
    </button>
  );
}

export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const targets = [
    { label: "X", href: `https://x.com/intent/post?url=${u}&text=${t}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { label: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}` },
    { label: "Reddit", href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-semibold text-mist">Share</span>
      {targets.map((s) => (
        <a
          key={s.label}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold ring-1 ring-line hover:text-white hover:ring-volt"
        >
          {s.label}
        </a>
      ))}
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {}
        }}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ring-1 ring-line hover:ring-volt"
      >
        <Icon name={copied ? "check" : "link"} size={16} />
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

export function CommentsPlaceholder() {
  const [text, setText] = useState("");
  const [note, setNote] = useState(false);
  return (
    <section aria-labelledby="comments-title" className="rounded-2xl border border-line bg-panel p-6">
      <h2 id="comments-title" className="font-display text-xl font-bold">
        Comments
      </h2>
      <p className="mt-1 text-sm text-mist">Comments open in Phase 2, once accounts and moderation are ready.</p>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          setNote(true);
        }}
      >
        <label htmlFor="comment-text" className="sr-only">
          Your comment
        </label>
        <textarea
          id="comment-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Join the discussion..."
          className="w-full rounded-xl border border-line bg-void/60 p-3 text-base outline-none placeholder:text-mist focus:border-volt"
        />
        <div className="mt-3 flex items-center gap-3">
          <button className="btn btn-primary">Post comment</button>
          {note && <p className="text-sm text-volt-soft">Log in will be required to comment (Phase 2).</p>}
        </div>
      </form>
    </section>
  );
}
