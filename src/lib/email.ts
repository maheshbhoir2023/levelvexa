import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Email service for the newsletter. The service is chosen with EMAIL_PROVIDER. Resend is built in;
 * another one needs only an object with the same three functions.
 */

export type Mail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string>; tags?: Record<string, string> };
/** retry: certainly not sent. unknown: no clear answer; ask again with the same key. failed: refused. */
export type SendResult = { outcome: "sent"; ids: string[] } | { outcome: "retry" | "unknown" | "failed"; error: string };
export type MailEvent = { type: "delivered" | "opened" | "clicked" | "bounced" | "complained"; at: string; tags: Record<string, string> };

type Provider = {
  name: string;
  /** Up to 100 emails. The same key never sends twice within 24 hours. */
  send(from: string, mails: Mail[], key: string): Promise<SendResult>;
  /** Checks the signature. "invalid" for a wrong one, null for a report that is not needed. */
  readEvent(body: string, headers: Headers): MailEvent | null | "invalid";
};

const apiKey = () => process.env.EMAIL_PROVIDER_API_KEY || process.env.RESEND_API_KEY || "";
const from = () => process.env.NEWSLETTER_FROM_EMAIL || "";
const secret = () => process.env.EMAIL_WEBHOOK_SECRET || "";

const EVENTS: Record<string, MailEvent["type"]> = {
  "email.delivered": "delivered", "email.opened": "opened", "email.clicked": "clicked", "email.bounced": "bounced", "email.complained": "complained", "email.suppressed": "bounced",
};

const resend: Provider = {
  name: "Resend",
  async send(sender, mails, key) {
    let res: Response;
    try {
      res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify(mails.map((m) => ({ from: sender, to: [m.to], subject: m.subject, html: m.html, text: m.text, headers: m.headers, tags: Object.entries(m.tags ?? {}).map(([name, value]) => ({ name, value })) }))),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      return { outcome: "unknown", error: "The email service did not answer. The same group is checked again in about 10 minutes, without a second copy." };
    }
    const json = await res.json().catch(() => null);
    if (res.ok) {
      const ids = Array.isArray(json?.data) ? json.data.map((d: { id?: string }) => String(d.id ?? "")) : [];
      return { outcome: "sent", ids };
    }
    const error = `Email service error ${res.status}: ${String(json?.message ?? json?.name ?? "").slice(0, 300)}`;
    if (res.status === 429) return { outcome: "retry", error: `${error} (limit of your plan or speed). It continues in an hour.` };
    return { outcome: res.status >= 500 || res.status === 409 ? "unknown" : "failed", error };
  },
  // Signature of Svix, which Resend uses: https://docs.svix.com/receiving/verifying-payloads/how-manual
  readEvent(body, headers) {
    const id = headers.get("svix-id") ?? "";
    const time = headers.get("svix-timestamp") ?? "";
    if (!secret() || !id || Math.abs(Date.now() / 1000 - Number(time)) > 300 || !/^\d+$/.test(time)) return "invalid";
    const good = createHmac("sha256", Buffer.from(secret().replace(/^whsec_/, ""), "base64")).update(`${id}.${time}.${body}`).digest();
    const ok = (headers.get("svix-signature") ?? "").split(" ").some((s) => {
      const given = Buffer.from(s.replace(/^v1,/, ""), "base64");
      return s.startsWith("v1,") && given.length === good.length && timingSafeEqual(given, good);
    });
    if (!ok) return "invalid";
    const e = JSON.parse(body) as { type?: string; created_at?: string; data?: { tags?: unknown; bounce?: { type?: string } } };
    const type = EVENTS[e.type ?? ""];
    // A temporary problem (full mailbox) must not remove a reader
    if (!type || (e.type === "email.bounced" && e.data?.bounce?.type && e.data.bounce.type !== "Permanent")) return null;
    const raw = e.data?.tags;
    const tags = Array.isArray(raw) ? Object.fromEntries(raw.map((t: { name: string; value: string }) => [t.name, t.value])) : ((raw ?? {}) as Record<string, string>);
    const at = new Date(e.created_at ?? "");
    return { type, tags, at: (Number.isNaN(at.getTime()) ? new Date() : at).toISOString() };
  },
};

const PROVIDERS: Record<string, Provider> = { resend };
export const mailProvider = (): Provider | null => PROVIDERS[(process.env.EMAIL_PROVIDER || "resend").toLowerCase()] ?? null;

/** Names of missing settings, never their values. */
export function missingMailConfig(): string[] {
  const out: string[] = [];
  if (!mailProvider()) out.push("EMAIL_PROVIDER (supported: resend)");
  if (!apiKey()) out.push("EMAIL_PROVIDER_API_KEY");
  if (!from()) out.push("NEWSLETTER_FROM_EMAIL");
  return out;
}
export const hasMailWebhook = () => Boolean(secret());

export async function sendMails(mails: Mail[], key: string): Promise<SendResult> {
  const missing = missingMailConfig();
  if (missing.length) return { outcome: "retry", error: `The email service is not set up. Missing settings: ${missing.join(", ")}` };
  return mailProvider()!.send(from(), mails, key);
}
