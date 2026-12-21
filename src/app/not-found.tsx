import NotFoundMessage from "@/components/NotFoundMessage";
import SiteChrome from "@/components/SiteChrome";

/** For addresses that no part of the website knows. Missing articles and products use (site)/not-found. */
export default function NotFound() {
  return (
    <SiteChrome>
      <NotFoundMessage />
    </SiteChrome>
  );
}
