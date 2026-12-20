"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { ArticleStatus, Database } from "@/lib/database.types";
import { getAdmin, requireAdmin } from "@/lib/auth";
import { ARTICLES_TAG } from "@/lib/content";
import { isSupabaseConfigured } from "@/lib/env";
import { sanitizeArticleHtml } from "@/lib/sanitize";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { istToUtcIso } from "@/lib/time";
import {
  type ArticleInput,
  type FieldErrors,
  categorySchema,
  draftSchema,
  rejectSchema,
  submitSchema,
  toFieldErrors,
} from "@/lib/validation";

/**
 * Every action re-checks the admin role on the server (requireAdmin) and then writes
 * with the admin's own session, so Row Level Security and the workflow triggers in the
 * database apply as well. Nothing here trusts values sent from the browser.
 */

export type ActionResult = { ok: true; id?: string; message?: string } | { ok: false; error: string; fieldErrors?: FieldErrors };

const STALE = "This article changed in the meantime or is not in the right state for that action. Refresh and try again.";

function dbError(message: string, code?: string): ActionResult {
  if (code === "23505") return { ok: false, error: "That URL slug is already used by another article.", fieldErrors: { slug: "This URL slug is already in use" } };
  if (code === "42501") return { ok: false, error: "You are not allowed to do that." };
  console.error("[admin action]", code, message);
  // Workflow trigger messages are safe and useful to show.
  if (code === "P0001") return { ok: false, error: message };
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------

export async function signIn(_prev: { error?: string } | undefined, formData: FormData): Promise<{ error?: string }> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured yet. Add the environment variables first." };
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Invalid email or password." };

  // Signed in — but only admins may continue. Role comes from the database.
  if (!(await getAdmin())) {
    await supabase.auth.signOut();
    return { error: "This account does not have admin access." };
  }
  redirect(next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin");
}

export async function signOut() {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/admin/login");
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

export async function saveArticle(input: ArticleInput & { id?: string }, intent: "draft" | "submit"): Promise<ActionResult> {
  const { supabase } = await requireAdmin();

  const parsed = (intent === "submit" ? submitSchema : draftSchema).safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: toFieldErrors(parsed.error) };
  }
  const v = parsed.data;
  const fields = {
    title: v.title,
    slug: v.slug,
    excerpt: v.excerpt,
    content: sanitizeArticleHtml(v.content),
    featured_image: v.featured_image ?? null,
    category_id: v.category_id,
    article_type: v.article_type,
    seo_title: v.seo_title ?? null,
    meta_description: v.meta_description ?? null,
  };

  let id = input.id;
  if (id) {
    if (!isUuid(id)) return { ok: false, error: "Invalid article." };
    const { data: current } = await supabase.from("news_articles").select("status, deleted_at").eq("id", id).maybeSingle();
    if (!current || current.deleted_at) return { ok: false, error: "Article not found." };

    const update: Database["public"]["Tables"]["news_articles"]["Update"] = { ...fields };
    if (intent === "submit" && (current.status === "draft" || current.status === "rejected")) update.status = "pending_approval";

    const { error } = await supabase.from("news_articles").update(update).eq("id", id).is("deleted_at", null);
    if (error) return dbError(error.message, error.code);
  } else {
    const { data, error } = await supabase
      .from("news_articles")
      .insert({ ...fields, status: intent === "submit" ? "pending_approval" : "draft" })
      .select("id")
      .single();
    if (error) return dbError(error.message, error.code);
    id = data.id;
  }

  // Replace sources only when they changed
  const { data: existing } = await supabase.from("article_sources").select("source_name, source_url").eq("article_id", id).order("created_at");
  const same =
    JSON.stringify((existing ?? []).map((s) => [s.source_name, s.source_url])) === JSON.stringify(v.sources.map((s) => [s.name, s.url]));
  if (!same) {
    const del = await supabase.from("article_sources").delete().eq("article_id", id);
    if (del.error) return dbError(del.error.message, del.error.code);
    if (v.sources.length) {
      const ins = await supabase
        .from("article_sources")
        .insert(v.sources.map((s) => ({ article_id: id!, source_name: s.name, source_url: s.url })));
      if (ins.error) return dbError(ins.error.message, ins.error.code);
    }
  }

  updateTag(ARTICLES_TAG);
  return { ok: true, id, message: intent === "submit" ? "Submitted for approval." : "Draft saved." };
}

type WorkflowAction =
  | { type: "submit" }
  | { type: "approve" }
  | { type: "reject"; reason: string }
  | { type: "toDraft" }
  | { type: "publish" }
  | { type: "schedule"; date: string; time: string }
  | { type: "unschedule" }
  | { type: "delete" }
  | { type: "restore" };

const FROM: Record<Exclude<WorkflowAction["type"], "delete" | "restore">, ArticleStatus[]> = {
  submit: ["draft", "rejected"],
  approve: ["pending_approval"],
  reject: ["pending_approval"],
  toDraft: ["pending_approval", "rejected", "approved", "scheduled", "published"],
  publish: ["approved", "scheduled"],
  schedule: ["approved", "scheduled"],
  unschedule: ["scheduled"],
};

export async function articleWorkflow(id: string, action: WorkflowAction): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  if (!isUuid(id)) return { ok: false, error: "Invalid article." };

  if (action.type === "delete" || action.type === "restore") {
    const deleting = action.type === "delete";
    const q = supabase
      .from("news_articles")
      .update({ deleted_at: deleting ? new Date().toISOString() : null })
      .eq("id", id);
    const { data, error } = await (deleting ? q.is("deleted_at", null) : q.not("deleted_at", "is", null)).select("id");
    if (error) return dbError(error.message, error.code);
    if (!data?.length) return { ok: false, error: STALE };
    updateTag(ARTICLES_TAG);
    return { ok: true, message: deleting ? "Moved to trash." : "Restored as a draft." };
  }

  const update: Database["public"]["Tables"]["news_articles"]["Update"] = {};
  switch (action.type) {
    case "submit": {
      // Submitting needs a complete article: validate what is stored.
      const { data: a } = await supabase
        .from("news_articles")
        .select("title, slug, excerpt, content, featured_image, category_id, article_type, seo_title, meta_description, article_sources(source_name, source_url)")
        .eq("id", id)
        .maybeSingle();
      if (!a) return { ok: false, error: "Article not found." };
      const check = submitSchema.safeParse({
        ...a,
        featured_image: a.featured_image ?? "",
        seo_title: a.seo_title ?? "",
        meta_description: a.meta_description ?? "",
        sources: a.article_sources.map((s) => ({ name: s.source_name, url: s.source_url })),
      });
      if (!check.success) {
        return { ok: false, error: `Complete the article before submitting: ${Object.values(toFieldErrors(check.error)).join("; ")}` };
      }
      update.status = "pending_approval";
      break;
    }
    case "approve":
      update.status = "approved";
      break;
    case "reject": {
      const reason = rejectSchema.safeParse(action.reason);
      if (!reason.success) return { ok: false, error: reason.error.issues[0].message };
      update.status = "rejected";
      update.rejection_reason = reason.data;
      break;
    }
    case "toDraft":
      update.status = "draft";
      break;
    case "publish":
      update.status = "published";
      break;
    case "unschedule":
      update.status = "approved";
      break;
    case "schedule": {
      const at = istToUtcIso(action.date, action.time);
      if (!at) return { ok: false, error: "Choose a valid date and time." };
      if (new Date(at).getTime() < Date.now() + 2 * 60_000) return { ok: false, error: "Choose a time at least 2 minutes from now (IST)." };
      if (new Date(at).getTime() > Date.now() + 366 * 86_400_000) return { ok: false, error: "Schedule within the next year." };
      update.status = "scheduled";
      update.scheduled_at = at;
      break;
    }
  }

  // Only update if the article is still in an allowed state (prevents double actions).
  const { data, error } = await supabase
    .from("news_articles")
    .update(update)
    .eq("id", id)
    .is("deleted_at", null)
    .in("status", FROM[action.type])
    .select("id");
  if (error) return dbError(error.message, error.code);
  if (!data?.length) return { ok: false, error: STALE };

  updateTag(ARTICLES_TAG);
  const messages: Record<string, string> = {
    submit: "Submitted for approval.",
    approve: "Approved. You can now publish or schedule it.",
    reject: "Article rejected.",
    toDraft: "Returned to draft.",
    publish: "Published. It is now live on the website.",
    schedule: "Scheduled.",
    unschedule: "Schedule cancelled. The article is approved and waiting.",
  };
  return { ok: true, message: messages[action.type] };
}

export async function runPublishJob(): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_run_publish_job");
  if (error) return dbError(error.message, error.code);
  const r = data as { published: number; failed: number };
  updateTag(ARTICLES_TAG);
  return r.failed
    ? { ok: false, error: `Published ${r.published}, ${r.failed} failed. See the publish log.` }
    : { ok: true, message: r.published ? `Published ${r.published} due article(s).` : "Nothing was due." };
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function saveCategory(input: {
  id?: string;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  is_active: boolean;
}): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: toFieldErrors(parsed.error) };
  const v = { ...parsed.data, description: parsed.data.description ?? null, image_url: parsed.data.image_url ?? null };

  if (input.id) {
    if (!isUuid(input.id)) return { ok: false, error: "Invalid category." };
    const { error } = await supabase.from("game_categories").update(v).eq("id", input.id);
    if (error) return error.code === "23505" ? { ok: false, error: "That slug is already used.", fieldErrors: { slug: "Already used" } } : dbError(error.message, error.code);
  } else {
    const { error } = await supabase.from("game_categories").insert(v);
    if (error) return error.code === "23505" ? { ok: false, error: "That slug is already used.", fieldErrors: { slug: "Already used" } } : dbError(error.message, error.code);
  }
  updateTag(ARTICLES_TAG);
  return { ok: true, message: input.id ? "Category updated." : "Category created." };
}
