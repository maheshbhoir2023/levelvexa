import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { siteUrl } from "@/lib/env";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// RESEND_API_KEY is the name used before migration 009
const emailKey = () => process.env.EMAIL_PROVIDER_API_KEY || process.env.RESEND_API_KEY;

export const isEmailConfigured = () => Boolean(emailKey() && process.env.NOTIFY_FROM_EMAIL && process.env.NOTIFY_ADMIN_EMAIL);

/**
 * Optional email through Resend. The dashboard notification is created by the database in any
 * case, so a failed email is only logged and never stops the article.
 */
async function sendEmail(subject: string, text: string, html: string, key: string) {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${emailKey()}`, "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM_EMAIL,
        to: process.env.NOTIFY_ADMIN_EMAIL!.split(",").map((e) => e.trim()).filter(Boolean),
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[news] email failed:", res.status);
  } catch (e) {
    console.error("[news] email failed:", e instanceof Error ? e.message : e);
  }
}

/** Problems, budget warnings and the daily report, together in one email. Each one is sent at most once. */
export async function emailAlerts(db: SupabaseClient<Database>) {
  const { data, error } = await db.rpc("automation_take_mail");
  if (error) return console.error("[news] could not read the alerts:", error.message);
  if (!data?.length || !isEmailConfigured()) return;
  const link = `${siteUrl}/admin/notifications`;
  await sendEmail(
    data.length === 1 ? data[0].title : `LevelVexa automation: ${data.length} messages`,
    `${data.map((n) => `${n.title}\n${n.body ?? ""}`).join("\n\n")}\n\nOpen: ${link}`,
    `${data.map((n) => `<h3>${escapeHtml(n.title)}</h3><p>${escapeHtml(n.body ?? "")}</p>`).join("")}<p><a href="${link}">Open the notifications</a></p>`,
    `alerts-${data[0].id}`,
  );
}

export async function emailApprovalRequest(article: { id: string; title: string; excerpt: string; check: string; imageMissing: boolean }) {
  if (!isEmailConfigured()) return;
  const subject = article.imageMissing ? "Draft without a picture" : "Waiting for approval";
  const link = `${siteUrl}/admin/articles/${article.id}`;
  await sendEmail(
    `${subject}: ${article.title}`,
    `${article.title}\n\n${article.excerpt}\n\n${article.check}\n\nReview it: ${link}\n\nNothing is published until you approve it.`,
    `<h2>${escapeHtml(article.title)}</h2><p>${escapeHtml(article.excerpt)}</p><p>${escapeHtml(article.check)}</p><p><a href="${link}">Review the article</a></p><p>Nothing is published until you approve it.</p>`,
    `approval-${article.id}`,
  );
}
