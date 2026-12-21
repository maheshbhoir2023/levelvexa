"use client";

import Icon from "@/components/Icon";
import type { StoreProduct } from "@/lib/store/rules";
import { dealHref } from "./campaign";

/**
 * Opens the shop in a new tab through /go/<slug>. "sponsored" marks the link as advertising.
 * The referrer is sent on purpose, so that the shop can see where the visitor comes from.
 */
export default function DealButton({ p, placement, large = false }: { p: Pick<StoreProduct, "slug" | "name" | "store" | "isDemo">; placement: string; large?: boolean }) {
  const size = large ? "h-12 px-7" : "w-full px-3 text-sm";
  if (p.isDemo) {
    return (
      <span className={`btn btn-ghost cursor-default opacity-70 ${size}`} aria-disabled="true">
        Demo: no shop link
      </span>
    );
  }
  const addCampaign = (e: React.SyntheticEvent<HTMLAnchorElement>) => {
    e.currentTarget.href = dealHref(p.slug, placement);
  };
  return (
    <a
      href={`/go/${p.slug}?src=${encodeURIComponent(`site:${placement}`)}`}
      onPointerDown={addCampaign}
      onClick={addCampaign}
      target="_blank"
      rel="sponsored nofollow noopener"
      className={`btn btn-primary ${size}`}
    >
      View Deal on {p.store}
      <Icon name="external" size={16} className="shrink-0" />
      <span className="sr-only">
        : {p.name}. Affiliate link, opens in a new tab.
      </span>
    </a>
  );
}
