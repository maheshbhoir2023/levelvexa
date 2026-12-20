import Image from "next/image";
import Artwork from "./Artwork";
import type { Article } from "@/data/articles";

/** Featured image when the article has one (Supabase Storage), otherwise original artwork. */
export default function ArticleImage({
  a,
  className = "",
  sizes = "(max-width: 768px) 100vw, 33vw",
  priority = false,
  label,
}: {
  a: Pick<Article, "image" | "art" | "title">;
  className?: string;
  sizes?: string;
  priority?: boolean;
  label?: string;
}) {
  if (a.image) {
    return (
      <div className="relative h-full w-full">
        <Image src={a.image} alt={label ?? a.title} fill sizes={sizes} priority={priority} className={`object-cover ${className}`} />
      </div>
    );
  }
  return <Artwork variant={a.art.variant} hue={a.art.hue} className={className} label={label} />;
}
