import { z } from "zod";
import { productImagePrefix } from "@/lib/env";
import { toNumber } from "@/lib/store/rules";
import { SLUG_RE } from "@/lib/validation";

const price = (label: string) =>
  z
    .string()
    .trim()
    .max(20)
    .transform((v, ctx) => {
      if (!v) return null;
      const n = toNumber(v);
      if (n === null || n <= 0 || n >= 1e10) {
        ctx.addIssue({ code: "custom", message: `${label} must be a number such as 1499` });
        return z.NEVER;
      }
      return Math.round(n * 100) / 100;
    });

export const productSchema = z
  .object({
    product_name: z.string().trim().min(3, "Enter the product name").max(200, "Use 200 characters or fewer"),
    slug: z.string().trim().toLowerCase().min(3, "URL slug is too short").max(120).regex(SLUG_RE, "Use lowercase letters, numbers and single hyphens only"),
    brand: z.string().trim().min(1, "Enter the brand").max(80),
    description: z.string().trim().max(2000, "Use 2,000 characters or fewer"),
    category_id: z.uuid("Choose a category"),
    store_id: z.uuid("Choose a shop"),
    external_id: z
      .string()
      .trim()
      .regex(/^([A-Za-z0-9_.-]{2,80})?$/, "Use only letters, numbers, dots, hyphens and underscores")
      .transform((v) => v || null),
    affiliate_url: z.string().trim().max(2000).transform((v) => v || null),
    product_image_url: z.string().trim().max(1000).transform((v) => v || null),
    image_license: z.string().trim().max(300, "Use 300 characters or fewer").transform((v) => v || null),
    current_price: price("The price"),
    original_price: price("The original price"),
    availability_status: z.enum(["in_stock", "limited", "out_of_stock", "unknown"]),
    is_featured: z.boolean(),
    is_active: z.boolean(),
  })
  .refine((p) => !p.is_active || p.affiliate_url, { path: ["affiliate_url"], message: "Add the affiliate link before you show the product" })
  .refine((p) => p.original_price === null || (p.current_price !== null && p.original_price > p.current_price), {
    path: ["original_price"],
    message: "The original price must be higher than the current price",
  });
export type ProductInput = z.input<typeof productSchema>;

export const isOwnProductImage = (url: string) => url.startsWith(productImagePrefix);

export const storeSchema = z.object({
  store_name: z.string().trim().min(2, "Enter the name of the shop").max(60),
  provider_code: z
    .string()
    .trim()
    .toLowerCase()
    .max(40)
    .regex(/^[a-z0-9]+(_[a-z0-9]+)*$/, "Use lowercase letters, numbers and underscores"),
  affiliate_program_status: z.enum(["not_applied", "pending", "approved", "rejected", "suspended"]),
  allowed_domains: z.string().transform((v, ctx) => {
    const list = [
      ...new Set(
        v
          .toLowerCase()
          .split(/[\s,;]+/)
          .map((d) => d.replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/^www\./, ""))
          .filter(Boolean),
      ),
    ];
    const bad = list.find((d) => !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d));
    if (bad || !list.length || list.length > 15) {
      ctx.addIssue({ code: "custom", message: bad ? `"${bad}" is not a website address` : "Enter 1 to 15 websites" });
      return z.NEVER;
    }
    return list;
  }),
  tracking_id: z
    .string()
    .trim()
    .regex(/^([A-Za-z0-9_.-]{2,80})?$/, "Use only letters, numbers, dots, hyphens and underscores")
    .transform((v) => v || null),
  price_max_age_hours: z.number().int().min(2, "At least 2 hours").max(168, "At most 168 hours"),
  disclosure: z.string().trim().max(500, "Use 500 characters or fewer").transform((v) => v || null),
  is_active: z.boolean(),
});
export type StoreInput = z.input<typeof storeSchema>;
