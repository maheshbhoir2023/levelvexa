import { z } from "zod";
import { imagePublicPrefix } from "@/lib/env";

/** Shared by the editor (instant feedback) and Server Actions (the real check). */

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
}

export const plainTextLength = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().length;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .transform((v) => v || null)
    .nullable()
    .optional();

const source = z.object({
  name: z.string().trim().min(2, "Source name is too short").max(120, "Source name is too long"),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => {
      try {
        const u = new URL(v);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    }, "Enter a full source URL starting with https://"),
});

export const ARTICLE_TYPES = ["news", "guide", "review", "esports"] as const;

const base = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(160, "Title must be 160 characters or fewer"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "URL slug is too short")
    .max(120, "URL slug must be 120 characters or fewer")
    .regex(SLUG_RE, "Use lowercase letters, numbers and single hyphens only"),
  excerpt: z.string().trim().max(300, "Short description must be 300 characters or fewer").default(""),
  content: z.string().max(200_000, "Article is too long").default(""),
  featured_image: z
    .string()
    .trim()
    .refine((v) => v === "" || v.startsWith(imagePublicPrefix), "Upload the image with the uploader")
    .transform((v) => v || null)
    .nullable()
    .optional(),
  category_id: z.uuid("Choose a game category"),
  article_type: z.enum(ARTICLE_TYPES).default("news"),
  seo_title: optionalText(70, "SEO title"),
  meta_description: optionalText(170, "Meta description"),
  sources: z.array(source).max(5, "Add up to 5 sources").default([]),
});

/** Saving a draft only needs the basics. */
export const draftSchema = base;

/** Submitting for approval needs a complete article. */
export const submitSchema = base
  .refine((a) => a.excerpt.length >= 20, { path: ["excerpt"], message: "Write a short description of at least 20 characters" })
  .refine((a) => plainTextLength(a.content) >= 100, { path: ["content"], message: "Article content must be at least 100 characters" })
  .refine((a) => a.sources.length >= 1, { path: ["sources"], message: "Add at least one source before submitting" });

export type ArticleInput = z.input<typeof base>;
export type ArticleData = z.output<typeof base>;
export type FieldErrors = Partial<Record<string, string>>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
  slug: z.string().trim().toLowerCase().regex(SLUG_RE, "Use lowercase letters, numbers and hyphens").max(60),
  description: optionalText(300, "Description"),
  image_url: z
    .string()
    .trim()
    .refine((v) => v === "" || v.startsWith("https://"), "Image URL must start with https://")
    .transform((v) => v || null)
    .nullable()
    .optional(),
  is_active: z.boolean().default(true),
});

export const rejectSchema = z.string().trim().min(3, "Give a short reason (at least 3 characters)").max(1000);
