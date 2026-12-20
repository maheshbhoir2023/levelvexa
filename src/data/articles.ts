import type { ArtVariant } from "@/components/Artwork";

/**
 * DEMO CONTENT — shown only while the database has no published articles
 * (and SHOW_DEMO_CONTENT is not "false"). These are sample evergreen guides used to
 * show the layout; they are not news reports and make no claims about real announcements.
 *
 * Real articles come from Supabase (see src/lib/content.ts) and are only visible after
 * an admin approves and publishes them in the dashboard.
 */
export type ArticleType = "news" | "guide" | "review" | "esports";

export type Article = {
  slug: string;
  title: string;
  excerpt: string;
  category: string; // game/category slug
  type: ArticleType;
  author: string;
  date: string; // ISO date (demo) or ISO timestamp (database)
  body: string[]; // demo paragraphs; a string starting with "## " is a subheading
  sources: { label: string; url: string }[];
  art: { variant: ArtVariant; hue: number };
  status: "approved" | "pending";
  featured?: boolean;
  trending?: boolean;
  // database articles
  html?: string; // sanitized article HTML
  image?: string | null; // featured image URL
  categoryName?: string;
  readMinutes?: number;
  imageAlt?: string | null;
  tags?: string[];
  seoTitle?: string | null;
  metaDescription?: string | null;
  updatedAt?: string;
  isDemo?: boolean;
};

const desk = "LevelVexa Desk";

const all: Article[] = [
  {
    slug: "what-makes-an-open-world-feel-alive",
    title: "What Makes an Open World Feel Alive? Inside the Design of Living Game Cities",
    excerpt: "Traffic, weather, crowds and routines: a look at the systems that turn a big map into a world players believe in.",
    category: "industry",
    type: "news",
    author: desk,
    date: "2026-12-20",
    featured: true,
    trending: true,
    status: "approved",
    art: { variant: "city", hue: 280 },
    body: [
      "A large map is not the same as a living world. The open worlds players remember are the ones where the city seems to carry on without them: people commute, shops open and close, and the weather changes how the streets feel.",
      "## Systems, not scripts",
      "Most living worlds are built from overlapping systems rather than hand-written scenes. A crowd system decides who walks where, a schedule system gives characters a daily routine, and a reaction system decides how they respond to the player. When those systems meet, small unplanned stories appear.",
      "## Density and detail",
      "Designers balance how many things are on screen against performance. Clever level-of-detail techniques let a street look busy up close while distant blocks use simpler versions, so the world stays full without slowing the game down.",
      "## Sound sells the space",
      "Audio does a lot of quiet work. Distant traffic, music leaking from a doorway and conversations that fade as you pass all tell the brain that the world extends beyond what is visible.",
      "When we review open-world games on LevelVexa, these are the questions we ask: does the world react, does it change over time, and does it still surprise you after twenty hours?",
    ],
    sources: [{ label: "Example reference: GDC Vault talks on open-world design", url: "https://gdcvault.com" }],
  },
  {
    slug: "minecraft-plan-your-first-survival-base",
    title: "Minecraft Base Building: Plan Your First Survival Home Like a Pro",
    excerpt: "Pick the right spot, light it up and leave room to grow. A simple plan for a base that lasts past the first night.",
    category: "minecraft",
    type: "guide",
    author: desk,
    date: "2026-12-20",
    trending: true,
    status: "approved",
    art: { variant: "blocks", hue: 140 },
    body: [
      "Your first survival base does not need to be beautiful. It needs to be safe, close to resources and easy to expand once you have better materials.",
      "## Choose the spot",
      "Look for flat ground near a mix of trees, stone and water. A spot between two biomes gives you more variety without long trips.",
      "## Light and wall it",
      "Hostile mobs spawn in darkness, so place torches generously around the base and keep a simple wall or fence around the area you use most.",
      "## Build to expand",
      "Leave space for farms, storage rooms and a crafting area. Planning a grid early saves you from tearing down walls later.",
    ],
    sources: [{ label: "Official Minecraft website", url: "https://www.minecraft.net" }],
  },
  {
    slug: "fortnite-building-and-editing-drills",
    title: "Fortnite Fundamentals: Building and Editing Drills for New Players",
    excerpt: "Short, repeatable drills that build muscle memory for walls, ramps and quick edits.",
    category: "fortnite",
    type: "guide",
    author: desk,
    date: "2026-12-19",
    trending: true,
    status: "approved",
    art: { variant: "orbs", hue: 260 },
    body: [
      "Building is a skill like aiming: it improves fastest with short, focused practice rather than long unfocused sessions.",
      "## Start with the basics",
      "Practise placing a wall, ramp and floor in the same order until it feels automatic. Speed comes after accuracy.",
      "## Add edits slowly",
      "Pick two edits, such as a window and a door, and repeat them until you can do them without looking at your hands.",
      "## Keep sessions short",
      "Ten to fifteen minutes of drills before playing matches is enough to see steady progress over a few weeks.",
    ],
    sources: [{ label: "Official Fortnite website", url: "https://www.fortnite.com" }],
  },
  {
    slug: "valorant-20-minute-aim-warm-up",
    title: "Valorant Aim Routine: A 20-Minute Warm-Up You Can Run Every Day",
    excerpt: "Crosshair placement, flicks and movement in one short routine you can do before ranked.",
    category: "valorant",
    type: "guide",
    author: desk,
    date: "2026-12-19",
    trending: true,
    status: "approved",
    art: { variant: "shards", hue: 350 },
    body: [
      "A warm-up is not about getting better in one day. It gets your hands and eyes ready so your first match plays like your tenth.",
      "## Five minutes: crosshair placement",
      "Walk through a custom map and keep your crosshair at head height on every corner you clear.",
      "## Ten minutes: the range",
      "Use the practice range to work on first-shot accuracy, then strafe-and-shoot drills.",
      "## Five minutes: a casual match",
      "Finish with a low-pressure mode so you carry the routine into real fights.",
    ],
    sources: [{ label: "Official Valorant website", url: "https://playvalorant.com" }],
  },
  {
    slug: "pubg-rotations-explained",
    title: "PUBG Rotations Explained: Reading the Zone Before It Moves",
    excerpt: "Good rotations win more games than good aim. How to plan your path across the map.",
    category: "pubg",
    type: "guide",
    author: desk,
    date: "2026-12-18",
    status: "approved",
    art: { variant: "grid", hue: 35 },
    body: [
      "The safe zone decides where every fight happens. Teams that move early and with a plan spend less time in the open.",
      "## Move with cover",
      "Plan routes that pass ridges, buildings and tree lines, even if they are longer.",
      "## Watch the edges",
      "Players arriving late tend to come from the same direction. Holding the edge of the zone lets you see them first.",
    ],
    sources: [{ label: "Official PUBG website", url: "https://www.pubg.com" }],
  },
  {
    slug: "free-fire-settings-for-budget-phones",
    title: "Free Fire on Budget Phones: Settings That Keep Matches Smooth",
    excerpt: "Graphics, frame rate and sensitivity choices that help lower-end phones keep up.",
    category: "free-fire",
    type: "guide",
    author: desk,
    date: "2026-12-18",
    trending: true,
    status: "approved",
    art: { variant: "orbs", hue: 20 },
    body: [
      "A steady frame rate matters more than pretty effects in a fast mobile shooter. These settings trade a little visual detail for smoother play.",
      "## Lower graphics, higher frame rate",
      "Choose the smoothest graphics preset your phone offers and turn on the high frame rate option if available.",
      "## Free up the phone",
      "Close background apps and keep the phone cool; heat causes many phones to slow down mid-match.",
      "## Tune sensitivity",
      "Change one sensitivity value at a time and test it in training before ranked games.",
    ],
    sources: [{ label: "Official Free Fire website", url: "https://ff.garena.com" }],
  },
  {
    slug: "call-of-duty-loadout-thinking",
    title: "Call of Duty Loadout Thinking: Building Around Your Playstyle",
    excerpt: "Stop copying meta builds blindly. Start from how you play and choose gear that supports it.",
    category: "call-of-duty",
    type: "guide",
    author: desk,
    date: "2026-12-17",
    status: "approved",
    art: { variant: "grid", hue: 200 },
    body: [
      "The best loadout is the one that fits the way you actually play. A slow, careful player and an aggressive one need different tools.",
      "## Know your range",
      "Track where most of your fights happen. Close-range players benefit from mobility; long-range players need stability.",
      "## Test before you commit",
      "Try a new setup for several matches before judging it. One bad game is not enough data.",
    ],
    sources: [{ label: "Official Call of Duty website", url: "https://www.callofduty.com" }],
  },
  {
    slug: "ea-sports-fc-formations-made-simple",
    title: "EA Sports FC Tactics Primer: Formations Made Simple",
    excerpt: "What width, depth and player roles really change, explained without the jargon.",
    category: "ea-sports-fc",
    type: "guide",
    author: desk,
    date: "2026-12-17",
    status: "approved",
    art: { variant: "shards", hue: 160 },
    body: [
      "Formations are a starting shape, not a magic answer. Understanding why a shape works helps you adjust during a match.",
      "## Width and depth",
      "A wider team stretches the opponent but leaves gaps in the middle. A deeper line is harder to run behind but invites pressure.",
      "## Roles over numbers",
      "Two teams using the same formation can play completely differently depending on the instructions given to each player.",
    ],
    sources: [{ label: "Official EA Sports FC website", url: "https://www.ea.com/games/ea-sports-fc" }],
  },
  {
    slug: "roblox-safety-settings-guide",
    title: "Roblox Safety Settings Every Parent and Player Should Know",
    excerpt: "Privacy, chat and spending controls in one place, so younger players can enjoy the platform safely.",
    category: "roblox",
    type: "guide",
    author: desk,
    date: "2026-12-16",
    trending: true,
    status: "approved",
    art: { variant: "blocks", hue: 0 },
    body: [
      "Roblox includes account controls for privacy, communication and spending. Reviewing them together is a good first step for any family.",
      "## Privacy and chat",
      "Decide who can message, join or find the account, and revisit those choices as players get older.",
      "## Spending controls",
      "Set spending limits and notifications so purchases never come as a surprise.",
      "Settings change over time, so always check the official help pages for the current options.",
    ],
    sources: [{ label: "Official Roblox website", url: "https://www.roblox.com" }],
  },
  {
    slug: "apex-legends-callouts-that-win-fights",
    title: "Apex Legends Team Play: Callouts That Win Fights",
    excerpt: "Clear, short communication turns three solo players into a squad. Here is a simple callout system.",
    category: "apex-legends",
    type: "guide",
    author: desk,
    date: "2026-12-16",
    status: "approved",
    art: { variant: "shards", hue: 10 },
    body: [
      "Good teams do not talk more; they talk more clearly. A shared callout style removes confusion in hectic fights.",
      "## Direction, distance, damage",
      "Give the direction first, then how far, then how hurt the enemy is. Keep it to one breath.",
      "## Use the ping system",
      "Pings are fast and work across languages. Combine them with short voice calls for the best results.",
    ],
    sources: [{ label: "Official Apex Legends website", url: "https://www.ea.com/games/apex-legends" }],
  },
  {
    slug: "how-levelvexa-covers-gta-6",
    title: "GTA 6 Hub: How LevelVexa Will Cover Official Updates",
    excerpt: "Our approach to one of the most anticipated games: official sources first, rumours clearly labelled.",
    category: "gta-6",
    type: "news",
    author: desk,
    date: "2026-12-15",
    trending: true,
    status: "approved",
    art: { variant: "city", hue: 320 },
    body: [
      "Big releases attract a flood of rumours. Our GTA 6 hub will separate confirmed information from speculation so readers always know what is official.",
      "## Official sources first",
      "Release details, trailers and platform information will be reported from the publisher's own channels and linked in every article.",
      "## Rumours are labelled",
      "When we discuss unconfirmed reports, the article will say so in the headline and the first paragraph.",
    ],
    sources: [{ label: "Official Rockstar Games page", url: "https://www.rockstargames.com/VI" }],
  },
  {
    slug: "how-esports-tournaments-work",
    title: "How Esports Tournaments Work: Formats, Brackets and Seeding",
    excerpt: "Single elimination, double elimination, Swiss: what the formats mean and why organisers choose them.",
    category: "valorant",
    type: "esports",
    author: desk,
    date: "2026-12-15",
    status: "approved",
    art: { variant: "orbs", hue: 220 },
    body: [
      "Tournament formats shape the story of an event. Knowing the format helps you understand why some matches matter more than others.",
      "## Elimination brackets",
      "In single elimination, one loss ends a team's run. Double elimination gives every team a second chance through a lower bracket.",
      "## Swiss and groups",
      "Swiss rounds pair teams with similar records, which produces closer matches before the playoffs.",
    ],
    sources: [{ label: "Example reference: official tournament rulebooks", url: "https://playvalorant.com" }],
  },
  {
    slug: "start-a-community-tournament-checklist",
    title: "Starting a Community Tournament: A Step-by-Step Checklist",
    excerpt: "Rules, schedules, brackets and streaming: everything you need to run a fair event for your friends or server.",
    category: "industry",
    type: "esports",
    author: desk,
    date: "2026-12-14",
    status: "approved",
    art: { variant: "grid", hue: 280 },
    body: [
      "Running a small tournament is a great way to grow a community. A little planning keeps it fair and fun.",
      "## Write the rules first",
      "Publish match format, map choices and what happens if someone disconnects before sign-ups open.",
      "## Keep a clear schedule",
      "Share check-in times and a bracket everyone can see, and leave buffer time between rounds.",
    ],
    sources: [],
  },
  {
    slug: "how-we-test-gaming-headsets",
    title: "How We Test Gaming Headsets: Our Review Checklist",
    excerpt: "Comfort, microphone clarity, positional audio and build quality: the checklist behind every headset review.",
    category: "gear",
    type: "review",
    author: desk,
    date: "2026-12-14",
    status: "approved",
    art: { variant: "orbs", hue: 300 },
    body: [
      "Every LevelVexa headset review follows the same checklist so scores can be compared fairly.",
      "## Comfort over hours",
      "We wear each headset through long sessions, with and without glasses.",
      "## Microphone and audio",
      "We record the microphone in a normal room and test positional audio in shooters where footsteps matter.",
    ],
    sources: [],
  },
  {
    slug: "how-we-test-mechanical-keyboards",
    title: "How We Test Mechanical Gaming Keyboards",
    excerpt: "Switch feel, latency, software and durability: what we measure and why it matters for players.",
    category: "gear",
    type: "review",
    author: desk,
    date: "2026-12-13",
    status: "approved",
    art: { variant: "shards", hue: 230 },
    body: [
      "Keyboards are personal, so our reviews explain how a board feels as well as how it performs.",
      "## Switches and sound",
      "We describe switch weight, travel and sound, and include recordings where possible.",
      "## Software and build",
      "We check whether settings can be saved to the keyboard itself and how the case and keycaps hold up.",
    ],
    sources: [],
  },
  {
    slug: "how-levelvexa-scores-games",
    title: "Review Policy: How LevelVexa Scores Games",
    excerpt: "What our scores mean, how long we play before reviewing and how we handle review copies.",
    category: "industry",
    type: "review",
    author: desk,
    date: "2026-12-13",
    status: "approved",
    art: { variant: "city", hue: 250 },
    body: [
      "Readers deserve to know how a score is reached. This page explains our review process.",
      "## Play time",
      "We finish the main content of a game, or play for a substantial number of hours in endless games, before scoring.",
      "## Transparency",
      "Every review states the platform used and whether the copy was provided by the publisher.",
    ],
    sources: [],
  },
  {
    slug: "how-to-read-patch-notes",
    title: "Patch Notes 101: How to Read Game Updates Like a Pro",
    excerpt: "Buffs, nerfs and hidden changes: a quick guide to understanding what an update really means for you.",
    category: "industry",
    type: "guide",
    author: desk,
    date: "2026-12-12",
    status: "approved",
    art: { variant: "grid", hue: 190 },
    body: [
      "Patch notes can be long and technical. A few habits make them easy to scan.",
      "## Start with your main",
      "Search the notes for the character, weapon or mode you use most, then read the general changes.",
      "## Look for numbers",
      "A small percentage change can matter a lot. Compare old and new values where they are listed.",
    ],
    sources: [],
  },
  {
    // Example of the approval workflow: this article is never shown until an admin approves it.
    slug: "pending-approval-example",
    title: "Example article waiting for admin approval",
    excerpt: "This draft demonstrates the approval rule and is hidden from the site.",
    category: "industry",
    type: "news",
    author: desk,
    date: "2026-12-20",
    status: "pending",
    art: { variant: "grid", hue: 0 },
    body: ["Hidden draft."],
    sources: [],
  },
];

/** Demo articles that pass the approval rule, newest first, labelled as demo. */
export const demoArticles: Article[] = all
  .filter((a) => a.status === "approved")
  .sort((a, b) => b.date.localeCompare(a.date))
  .map((a) => ({ ...a, isDemo: true }));

export function readingTime(a: Article) {
  if (a.readMinutes) return a.readMinutes;
  const words = a.body.join(" ").split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

export function relatedArticles(a: Article, pool: Article[], n = 3) {
  const same = pool.filter((x) => x.slug !== a.slug && (x.category === a.category || x.type === a.type));
  const rest = pool.filter((x) => x.slug !== a.slug && !same.includes(x));
  return [...same, ...rest].slice(0, n);
}

/** Featured story first, then trending picks (demo flags, or simply the next newest). */
export function pickHomepage(items: Article[]) {
  const featured = items.find((a) => a.featured) ?? items[0];
  let trending = items.filter((a) => a.trending && a !== featured).slice(0, 4);
  if (trending.length < 2) trending = items.filter((a) => a !== featured).slice(0, 4);
  return { featured, trending };
}

export const typeLabel: Record<ArticleType, string> = {
  news: "News",
  guide: "Guide",
  review: "Review",
  esports: "Esports",
};
