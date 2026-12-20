import type { Metadata } from "next";
import { GameGrid, Upcoming } from "@/components/sections";
import { PageHero } from "@/components/ui";

export const metadata: Metadata = {
  title: "Games",
  description: "Browse LevelVexa coverage by game: GTA 6, Minecraft, Fortnite, Valorant, PUBG, Free Fire, Call of Duty, EA Sports FC, Roblox and Apex Legends.",
  alternates: { canonical: "/games" },
};

export default function GamesPage() {
  return (
    <>
      <PageHero title="Games" intro="Pick a game to see its news, guides, reviews and esports coverage." />
      <div className="-mt-10">
        <GameGrid heading={false} />
      </div>
      <Upcoming />
    </>
  );
}
