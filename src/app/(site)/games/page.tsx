import { GameGrid, Upcoming } from "@/components/sections";
import { PageHero } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Games",
  description: "Browse LevelVexa coverage by game: GTA 6, Minecraft, Fortnite, Valorant, PUBG, Free Fire, Call of Duty, EA Sports FC, Roblox and Apex Legends.",
  path: "/games",
});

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
