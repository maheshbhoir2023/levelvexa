import Header from "./Header";
import Footer from "./Footer";
import CampaignMemory from "./store/CampaignMemory";
import { hasRealArticles } from "./ads/AdSlot";
import Tracking from "./Tracking";
import { getPublishedArticles } from "@/lib/content";
import { gaId, getAds } from "@/lib/public-settings";

/** Public site frame: skip link, demo notice (only while demo content is shown), header and footer. */
export default async function SiteChrome({ children }: { children: React.ReactNode }) {
  const usingDemo = (await getPublishedArticles())[0]?.isDemo ?? false;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-panel focus:p-3">
        Skip to content
      </a>
      {usingDemo && (
        <div className="border-b border-line bg-panel-2 py-1.5 text-center text-[13px] text-mist">
          Preview: the stories shown are <strong className="text-neon-soft">demo content</strong> until the first articles are published.
        </div>
      )}
      <Header />
      <CampaignMemory />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
      <Tracking gaId={gaId()} ads={(await hasRealArticles()) && (await getAds()).length > 0} />
    </>
  );
}
