"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { missingMailConfig, sendMails } from "@/lib/email";
import { confirmationEmail } from "@/lib/growth/newsletter";
import { missingRobotConfig, sharedRobotClient } from "@/lib/supabase/robot";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export type FormState = { ok: boolean; message: string } | null;

// Slows down scripts that enter many addresses. The database has its own limits.
const recent = new Map<string, number[]>();
function tooMany(ip: string) {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const list = (recent.get(ip) ?? []).filter((t) => t > now - 10 * 60_000);
  recent.set(ip, [...list, now]);
  return list.length >= 5;
}

/** The exact words next to the choices. They are stored as proof of what the person agreed to. */
const CONSENT = (daily: boolean, deals: boolean) =>
  `Send me the LevelVexa ${daily ? "weekly newsletter and daily digest" : "weekly newsletter"} by email.${deals ? " Also send me product offers with affiliate links." : ""} I can unsubscribe at any time.`;

export async function subscribe(_: FormState, form: FormData): Promise<FormState> {
  const email = z.string().trim().toLowerCase().max(254).pipe(z.email()).safeParse(form.get("email"));
  if (!email.success) return { ok: false, message: "Please enter a valid email address." };
  const sent: FormState = { ok: true, message: "Almost done! Open the email we sent you and confirm your address. Please also look in the spam folder." };
  if (form.get("website")) return sent; // invisible field: only robots fill it in
  if (missingRobotConfig().length || missingMailConfig().length) return { ok: false, message: "Newsletter sign-up is not open yet. Please come back soon." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (tooMany(ip)) return { ok: false, message: "Too many tries. Please wait 10 minutes." };

  const daily = form.get("daily") === "on";
  const deals = form.get("deals") === "on";
  const source = z.string().max(60).regex(/^[a-z/-]*$/).safeParse(form.get("source")).data ?? "website";
  let row: { subscriber_id: string; confirm_token: string } | undefined;
  try {
    const { data, error } = await (await sharedRobotClient()).rpc("newsletter_subscribe", { p_email: email.data, p_weekly: true, p_daily: daily, p_deals: deals, p_source: source, p_consent: CONSENT(daily, deals) });
    if (error?.code === "23514") return { ok: false, message: "Please enter a valid email address." };
    if (error) throw new Error(error.message);
    row = data?.[0];
  } catch (e) {
    console.error("[newsletter] sign-up:", e instanceof Error ? e.message : e);
    return { ok: false, message: "That did not work. Please try again in a few minutes." };
  }
  // The answer is the same for a known address, so nobody can find out who is a subscriber
  if (row) {
    const { subscriber_id, confirm_token } = row;
    after(async () => {
      const r = await sendMails([{ to: email.data, ...confirmationEmail(confirm_token), tags: { subscriber: subscriber_id } }], `confirm-${subscriber_id}-${confirm_token.slice(0, 12)}`);
      if (r.outcome !== "sent") console.error("[newsletter] confirmation email:", r.error);
    });
  }
  return sent;
}

const down: FormState = { ok: false, message: "That did not work. Please try again in a few minutes." };

export async function confirmSubscription(_: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("t") ?? "");
  if (!/^[0-9a-f]{64}$/.test(token)) return { ok: false, message: "This link is not complete. Please open it again from the email." };
  const { data, error } = await createSupabasePublicClient().rpc("newsletter_confirm", { p_token: token });
  if (error) return down;
  return data ? { ok: true, message: "Welcome! Your subscription is active." } : { ok: false, message: "This link is too old or was already replaced. Please sign up again." };
}

export async function unsubscribe(_: FormState, form: FormData): Promise<FormState> {
  const token = z.uuid().safeParse(form.get("t"));
  if (!token.success) return { ok: false, message: "This link is not complete. Please open it again from the email." };
  const { data, error } = await createSupabasePublicClient().rpc("newsletter_unsubscribe", { p_token: token.data, p_newsletter: z.uuid().safeParse(form.get("n")).data ?? null });
  if (error) return down;
  return data ? { ok: true, message: "You are unsubscribed. You will not get any more newsletters." } : { ok: false, message: "This link is not valid any more." };
}

export async function savePreferences(_: FormState, form: FormData): Promise<FormState> {
  const token = z.uuid().safeParse(form.get("t"));
  if (!token.success) return { ok: false, message: "This link is not complete. Please open it again from the email." };
  const on = (n: string) => form.get(n) === "on";
  const { data, error } = await createSupabasePublicClient().rpc("newsletter_save_preferences", { p_token: token.data, p_weekly: on("weekly"), p_daily: on("daily"), p_deals: on("deals") });
  if (error) return down;
  if (!data) return { ok: false, message: "Your subscription is not active. Please sign up again on the home page." };
  return { ok: true, message: on("weekly") || on("daily") ? "Saved." : "You chose no newsletter, so you are unsubscribed." };
}
