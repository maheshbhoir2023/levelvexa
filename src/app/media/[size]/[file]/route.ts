import sharp from "sharp";
import { getPublishedArticle } from "@/lib/content";
import { imagePublicPrefix } from "@/lib/env";

const SIZES: Record<string, [number, number]> = { wide: [1200, 630], square: [1080, 1080], tall: [1000, 1500] };

/**
 * JPEG versions of the featured picture for link previews, Instagram, Pinterest and emails:
 * /media/wide/<article>.jpg. Works only for published articles and pictures from our own storage.
 */
export async function GET(_: Request, ctx: { params: Promise<{ size: string; file: string }> }) {
  const { size, file } = await ctx.params;
  const slug = file.match(/^([a-z0-9-]{1,120})\.jpg$/)?.[1];
  const box = Object.hasOwn(SIZES, size) ? SIZES[size] : null;
  const image = slug && box ? (await getPublishedArticle(slug))?.image : null;
  if (!box || !image?.startsWith(imagePublicPrefix)) return new Response("Not found", { status: 404 });
  try {
    const res = await fetch(image, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`storage answered ${res.status}`);
    const input = Buffer.from(await res.arrayBuffer());
    const [width, height] = box;
    // The whole picture stays visible; the free space shows a dark, blurred copy of it
    const back = await sharp(input, { limitInputPixels: 40_000_000 }).resize(width, height, { fit: "cover" }).blur(40).modulate({ brightness: 0.45 }).toBuffer();
    const front = await sharp(input).resize(width, height, { fit: size === "wide" ? "cover" : "inside" }).toBuffer();
    const jpeg = await sharp(back).composite([{ input: front, gravity: "centre" }]).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" } });
  } catch (e) {
    console.error("[media]", e instanceof Error ? e.message : e);
    return new Response("Picture not available", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
