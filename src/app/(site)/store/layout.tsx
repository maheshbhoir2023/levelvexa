import Link from "next/link";
import { StorePrivacyBar, StorePrivacyChoice } from "@/components/store/StorePrivacy";
import { AFFILIATE_DISCLOSURE } from "@/data/store";
import { hasRealArticles } from "@/components/ads/AdSlot";
import { gaId, getAds } from "@/lib/public-settings";
import { getStore, getStoreDisclosures } from "@/lib/store/data";

/** Every store page ends with the disclosures and the price notice. */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [{ isDemo, products }, disclosures] = await Promise.all([getStore(), getStoreDisclosures()]);
  const asks = !!gaId() || ((await hasRealArticles()) && (await getAds()).length > 0);
  return (
    <>
      {isDemo && (
        <p className="border-b border-amber-300/20 bg-amber-400/10 px-4 py-2 text-center text-sm text-amber-200">
          The store shows demo products. They are not real and have no price or shop link.
        </p>
      )}
      {children}
      <aside aria-label="Affiliate disclosure" className="wrap mt-16">
        <div className="space-y-3 rounded-2xl border border-line bg-panel p-5 text-sm text-mist sm:p-6">
          <h2 className="font-display text-lg font-bold text-ink">Affiliate Disclosure</h2>
          <p>{AFFILIATE_DISCLOSURE}</p>
          {disclosures.map((d) => (
            <p key={d.provider_code}>{d.disclosure}</p>
          ))}
          <p>
            Product prices and availability are accurate as of the date and time indicated and are subject to change. The price and availability shown on the website of
            the shop at the time of purchase will apply.
          </p>
          {products.some((p) => p.provider === "amazon_in") && (
            <p>
              Certain content that appears on this site comes from Amazon Seller Services Private Limited. This content is provided “as is” and is subject to change or removal at
              any time.
            </p>
          )}
          <p className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/affiliate-disclosure" className="text-neon-soft hover:underline">
              Full disclosure
            </Link>
            <Link href="/affiliate-terms" className="text-neon-soft hover:underline">
              Affiliate terms
            </Link>
            <Link href="/privacy-policy" className="text-neon-soft hover:underline">
              Privacy policy
            </Link>
            <StorePrivacyChoice />
          </p>
        </div>
      </aside>
      <StorePrivacyBar afterSiteQuestion={asks} />
    </>
  );
}
