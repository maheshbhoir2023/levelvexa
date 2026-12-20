import sharp from "sharp";

/** Accepts only a real, large enough PNG, JPEG or WebP and returns a 1600×900 WebP without metadata. */
export async function toWebCover(input: Buffer): Promise<Buffer> {
  const meta = await sharp(input, { limitInputPixels: 40_000_000 }).metadata().catch(() => null);
  if (!meta || !["png", "jpeg", "webp"].includes(meta.format ?? "")) throw new Error("The generated file is not a valid image");
  if ((meta.width ?? 0) < 1000 || (meta.height ?? 0) < 560) throw new Error("The generated image is too small");
  return sharp(input, { limitInputPixels: 40_000_000 }).resize(1600, 900, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
}
