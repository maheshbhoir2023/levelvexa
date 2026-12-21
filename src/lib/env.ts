/**
 * Public configuration. Only NEXT_PUBLIC_* values may be used in browser code.
 * LevelVexa does not need the Supabase service-role key at all: every admin check
 * happens in the database (RLS + public.is_admin()), with the signed-in user's session.
 */
export const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://levelvexa.com").replace(/\/$/, "");

/** Bucket used for featured images (created by migration 003). */
export const IMAGE_BUCKET = "article-images";
export const imagePublicPrefix = `${supabaseUrl}/storage/v1/object/public/${IMAGE_BUCKET}/`;

/** Bucket for permitted product pictures (created by migration 012). */
export const PRODUCT_BUCKET = "product-images";
export const productImagePrefix = `${supabaseUrl}/storage/v1/object/public/${PRODUCT_BUCKET}/`;

// Fail fast if a secret key was put in a public variable by mistake.
if (supabaseKey) {
  const looksSecret =
    supabaseKey.startsWith("sb_secret_") ||
    (() => {
      try {
        const payload = JSON.parse(atob(supabaseKey.split(".")[1] ?? ""));
        return payload?.role === "service_role";
      } catch {
        return false;
      }
    })();
  if (looksSecret) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contains a SECRET / service_role key. Use the publishable (anon) key instead and rotate the leaked key in Supabase.",
    );
  }
}
