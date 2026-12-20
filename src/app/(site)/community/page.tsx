import type { Metadata } from "next";
import Link from "next/link";
import { Community } from "@/components/sections";
import { PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "Community",
  description: "Join the LevelVexa gaming community: discussions, clips and squad finding.",
  alternates: { canonical: "/community" },
};

export default function CommunityPage() {
  return (
    <>
      <PageHero title="Community" intro="Discussions, game groups and squad finding. Posting opens with accounts in Phase 2.">
        <div className="mt-6 flex gap-3">
          <Link href="/signup" className="btn btn-primary">
            Create account
          </Link>
          <Link href="/login" className="btn btn-ghost">
            Log in
          </Link>
        </div>
      </PageHero>
      <div className="-mt-8">
        <Community />
      </div>
    </>
  );
}
