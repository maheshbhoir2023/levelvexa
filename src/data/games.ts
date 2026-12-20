import type { ArtVariant } from "@/components/Artwork";

export type Game = {
  slug: string;
  name: string;
  genre: string;
  platforms: string;
  blurb: string;
  official: string;
  art: { variant: ArtVariant; hue: number };
};

// The 10 launch categories. Genres and platforms are general descriptions;
// always confirm current platform details on the official site before publishing.
export const games: Game[] = [
  { slug: "gta-6", name: "GTA 6", genre: "Open-world action", platforms: "Console", blurb: "Official updates, trailers and open-world analysis.", official: "https://www.rockstargames.com/VI", art: { variant: "city", hue: 320 } },
  { slug: "minecraft", name: "Minecraft", genre: "Sandbox survival", platforms: "PC, console, mobile", blurb: "Builds, survival guides, updates and creator spotlights.", official: "https://www.minecraft.net", art: { variant: "blocks", hue: 140 } },
  { slug: "fortnite", name: "Fortnite", genre: "Battle royale", platforms: "PC, console, mobile", blurb: "Season changes, building drills and competitive play.", official: "https://www.fortnite.com", art: { variant: "orbs", hue: 260 } },
  { slug: "valorant", name: "Valorant", genre: "Tactical shooter", platforms: "PC, console", blurb: "Agent guides, aim routines and pro scene coverage.", official: "https://playvalorant.com", art: { variant: "shards", hue: 350 } },
  { slug: "pubg", name: "PUBG", genre: "Battle royale", platforms: "PC, console, mobile", blurb: "Rotations, loot paths and tournament coverage.", official: "https://www.pubg.com", art: { variant: "grid", hue: 35 } },
  { slug: "free-fire", name: "Free Fire", genre: "Mobile battle royale", platforms: "Mobile", blurb: "Settings, characters and mobile esports.", official: "https://ff.garena.com", art: { variant: "orbs", hue: 20 } },
  { slug: "call-of-duty", name: "Call of Duty", genre: "First-person shooter", platforms: "PC, console", blurb: "Loadouts, modes and competitive news.", official: "https://www.callofduty.com", art: { variant: "grid", hue: 200 } },
  { slug: "ea-sports-fc", name: "EA Sports FC", genre: "Football", platforms: "PC, console", blurb: "Tactics, Ultimate Team tips and match analysis.", official: "https://www.ea.com/games/ea-sports-fc", art: { variant: "shards", hue: 160 } },
  { slug: "roblox", name: "Roblox", genre: "Creation platform", platforms: "PC, console, mobile", blurb: "Experiences, creator tools and safety guides.", official: "https://www.roblox.com", art: { variant: "blocks", hue: 0 } },
  { slug: "apex-legends", name: "Apex Legends", genre: "Hero battle royale", platforms: "PC, console", blurb: "Legend guides, team play and ALGS coverage.", official: "https://www.ea.com/games/apex-legends", art: { variant: "shards", hue: 10 } },
];

export const extraCategories = [
  { slug: "industry", name: "Industry" },
  { slug: "gear", name: "Gear" },
];

export function categoryName(slug: string) {
  return games.find((g) => g.slug === slug)?.name ?? extraCategories.find((c) => c.slug === slug)?.name ?? slug;
}

export function getGame(slug: string) {
  return games.find((g) => g.slug === slug);
}
