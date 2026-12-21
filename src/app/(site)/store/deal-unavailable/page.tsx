import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/ui";

export const metadata: Metadata = { title: "Deal not available", robots: { index: false } };

export default function DealUnavailable() {
  return (
    <PageHero title="This deal is not available" intro="The product was removed or its shop link is being updated. We did not send you to another website.">
      <Link href="/store" className="btn btn-primary mt-7">
        Back to the store
      </Link>
    </PageHero>
  );
}
