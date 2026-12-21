import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/ui";
import { infoPages } from "@/data/pages";
import { pageMeta } from "@/lib/seo";
import { getStoreDisclosures } from "@/lib/store/data";

/** Addresses that did not exist at build time are rendered completely on the first visit, with a real 404 if missing. */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return Object.keys(infoPages).map((info) => ({ info }));
}

export async function generateMetadata({ params }: PageProps<"/[info]">): Promise<Metadata> {
  const { info } = await params;
  const page = infoPages[info];
  return page ? pageMeta({ title: page.title, description: page.description ?? page.intro, path: `/${info}` }) : {};
}

export default async function InfoPage({ params }: PageProps<"/[info]">) {
  const { info } = await params;
  const page = infoPages[info];
  if (!page) notFound();
  // Statements of the affiliate programmes that LevelVexa really belongs to
  const programmes = info === "affiliate-disclosure" ? await getStoreDisclosures() : [];

  return (
    <>
      <PageHero title={page.title} intro={page.intro} />
      <div className="wrap mt-10 max-w-3xl space-y-8">
        {page.sections.map((s) => (
          <section key={s.h}>
            <h2 className="font-display text-2xl font-bold">{s.h}</h2>
            <p className="mt-2 text-[17px] leading-relaxed text-ink/85">{s.p}</p>
          </section>
        ))}
        {programmes.map((d) => (
          <section key={d.store_name}>
            <h2 className="font-display text-2xl font-bold">{d.store_name}</h2>
            <p className="mt-2 text-[17px] leading-relaxed text-ink/85">{d.disclosure}</p>
          </section>
        ))}
        <p className="text-sm text-mist">Last updated: December 2026</p>
      </div>
    </>
  );
}
