import "server-only";
import { siteUrl } from "@/lib/env";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// RESEND_API_KEY is the name used before migration 009
const emailKey = () => process.env.EMAIL_PROVIDER_API_KEY || process.env.RESEND_API_KEY;

export const isEmailConfigured = () => Boolean(emailKey() && process.env.NOTIFY_FROM_EMAIL && process.env.NOTIFY_ADMIN_EMAIL);

/**
 * Optional email through Resend. The dashboard notification is created by the database in any
 * case, so a failed email is only logged and never stops the article.
 */
export async function emailApprovalRequest(article: { id: string; title: string; excerpt: string; check: string; imageMissing: boolean }) {
  if (!isEmailConfigured()) return;
  const subject = article.imageMissing ? "Draft without a picture" : "Waiting for approval";
  const link = `${siteUrl}/admin/articles/${article.id}`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${emailKey()}`, "Content-Type": "application/json", "Idempotency-Key": `approval-${article.id}` },
      body: JSON.stringify({
        from: process.env.NOTIFY_FROM_EMAIL,
        to: process.env.NOTIFY_ADMIN_EMAIL!.split(",").map((e) => e.trim()).filter(Boolean),
        subject: `${subject}: ${article.title}`,
        text: `${article.title}\n\n${article.excerpt}\n\n${article.check}\n\nReview it: ${link}\n\nNothing is published until you approve it.`,
        html: `<h2>${escapeHtml(article.title)}</h2><p>${escapeHtml(article.excerpt)}</p><p>${escapeHtml(article.check)}</p><p><a href="${link}">Review the article</a></p><p>Nothing is published until you approve it.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[news] approval email failed:", res.status);
  } catch (e) {
    console.error("[news] approval email failed:", e instanceof Error ? e.message : e);
  }
}
