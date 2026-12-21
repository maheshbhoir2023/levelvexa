import "server-only";
import sharp from "sharp";
import { z } from "zod";
import { ART_SCENES, renderArtwork } from "@/lib/news/artwork";
import { addUsage, imageUsage, type Usage } from "@/lib/news/cost";
import { toWebCover } from "@/lib/news/cover";

/**
 * Featured images. IMAGE_PROVIDER selects the provider:
 *   openai  - AI images through the OpenAI Image API (needs IMAGE_PROVIDER_API_KEY)
 *   artwork - abstract art drawn by this website (free, no key)
 * Without IMAGE_PROVIDER: openai if a key is set, otherwise artwork.
 * To add a provider, add a function to `providers` that returns the image bytes.
 */

export const imageBriefSchema = z.object({
  prompt: z.string(),
  scene: z.enum(ART_SCENES),
  hue: z.number(),
  seed: z.string(),
  alt: z.string().catch(""),
});
export type ImageBrief = z.infer<typeof imageBriefSchema>;

/** Saved with the article, so an admin can see how a picture was made. */
export const imageInfoSchema = z.object({
  provider: z.string(),
  model: z.string().nullable(),
  prompt: z.string(),
  width: z.number(),
  height: z.number(),
  bytes: z.number(),
  created_at: z.string(),
});
export type ImageInfo = z.infer<typeof imageInfoSchema>;

const imageModel = () => process.env.IMAGE_MODEL || "gpt-image-2.6-flare";

const RULES =
  "Wide 16:9 landscape cover for a professional gaming news website. Cinematic editorial illustration, dramatic lighting, rich detail, one clear subject. " +
  "Entirely original design. No text, letters, numbers, logos, brand marks, watermarks, user interface or screenshots. " +
  "No existing game characters, no recognisable copyrighted designs and no real people.";

type Provider = (brief: ImageBrief, signal: AbortSignal, usage: Usage) => Promise<Buffer>;

const openai: Provider = async (brief, signal, usage) => {
  const key = process.env.IMAGE_PROVIDER_API_KEY;
  if (!key) throw new Error("IMAGE_PROVIDER_API_KEY is not set");
  const quality = process.env.IMAGE_QUALITY || "medium";
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: imageModel(),
      quality,
      size: "1536x864",
      n: 1,
      prompt: `${brief.prompt}\n\n${RULES}`,
    }),
    signal,
  });
  if (!res.ok) {
    // The provider's message can repeat parts of the key, so only the status and error code are kept.
    const code = await res.json().then((b) => b?.error?.code ?? b?.error?.type, () => null);
    throw new Error(`The image provider answered with error ${res.status}${typeof code === "string" ? ` (${code.slice(0, 60)})` : ""}`);
  }
  const body = await res.json();
  addUsage(usage, imageUsage(imageModel(), quality, body?.usage));
  const b64 = body?.data?.[0]?.b64_json;
  if (typeof b64 !== "string") throw new Error("The image provider returned no image");
  return Buffer.from(b64, "base64");
};

const artwork: Provider = async (brief) => sharp(Buffer.from(renderArtwork(brief.seed, brief.scene, brief.hue))).png().toBuffer();

const providers: Record<string, Provider> = { openai, artwork };

export const imageProvider = () => process.env.IMAGE_PROVIDER?.toLowerCase() || (process.env.IMAGE_PROVIDER_API_KEY ? "openai" : "artwork");

/** False for the free built-in artwork: it does not use the API budget. */
export const isPaidProvider = () => imageProvider() !== "artwork";

export async function generateCover(brief: ImageBrief, signal: AbortSignal, usage: Usage): Promise<{ image: Buffer; info: ImageInfo }> {
  const name = imageProvider();
  const provider = Object.hasOwn(providers, name) ? providers[name] : null;
  if (!provider) throw new Error(`Unknown IMAGE_PROVIDER "${name}". Use openai or artwork.`);
  const image = await toWebCover(await provider(brief, AbortSignal.any([signal, AbortSignal.timeout(150_000)]), usage));
  const ai = name !== "artwork";
  return {
    image,
    info: {
      provider: name,
      model: ai ? imageModel() : null,
      prompt: ai ? brief.prompt : `Built-in "${brief.scene}" artwork`,
      width: 1600,
      height: 900,
      bytes: image.length,
      created_at: new Date().toISOString(),
    },
  };
}

export function coverPath(folder: "automation" | "articles") {
  const now = new Date();
  return `${folder}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.webp`;
}
