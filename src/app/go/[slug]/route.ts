import type { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { CONSENT_COOKIE, SESSION_COOKIE } from "@/lib/store/consent";
import { cleanCampaign, isAllowedDestination, isBot } from "@/lib/store/rules";
import { createSupabasePublicClient } from "@/lib/supabase/public";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const redirect = (to: string, cookie?: string) =>
  new Response(null, {
    status: 302,
    headers: {
      Location: to,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      // The shop can see that the visitor comes from this website. Affiliate programmes require that.
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...(cookie ? { "Set-Cookie": cookie } : {}),
    },
  });

/**
 * "View Deal": /go/<product slug>?src=<page or campaign>
 * The destination never comes from the address. It is the link an admin saved for this product; the
 * database checks the product, the shop and the website, and it is checked here once more.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/go/[slug]">) {
  const { slug } = await ctx.params;
  const unavailable = "/store/deal-unavailable";
  if (!isSupabaseConfigured || !/^[a-z0-9-]{3,120}$/.test(slug)) return redirect(unavailable);

  const h = request.headers;
  const prefetch = /prefetch|preview/i.test(`${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""}`);
  const count = request.method === "GET" && !prefetch && !isBot(h.get("user-agent"));

  // Anonymous visit number: only with consent, and never against a privacy signal of the browser.
  const consent = request.cookies.get(CONSENT_COOKIE)?.value === "yes" && h.get("sec-gpc") !== "1" && h.get("dnt") !== "1";
  const known = request.cookies.get(SESSION_COOKIE)?.value ?? "";
  const session = consent && count ? (UUID.test(known) ? known : crypto.randomUUID()) : null;

  const { data, error } = await createSupabasePublicClient().rpc("record_affiliate_click", {
    p_slug: slug,
    p_session: session,
    p_source: cleanCampaign(request.nextUrl.searchParams.get("src")),
    p_count: count,
  });
  if (error) console.error("[store] click failed:", error.message);
  const deal = data?.[0];
  if (!deal || !isAllowedDestination(deal.affiliate_url, deal.allowed_domains)) return redirect(unavailable);

  // The saved link is used exactly as it is, so the tracking stays unchanged.
  const secure = request.nextUrl.protocol === "https:" ? "; Secure" : "";
  return redirect(deal.affiliate_url, session ? `${SESSION_COOKIE}=${session}; Path=/go; Max-Age=1800; HttpOnly; SameSite=Lax${secure}` : undefined);
}
