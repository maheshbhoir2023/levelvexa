// DEMO CONTENT — community posts, upcoming titles and store categories are samples for Phase 1.
// Upcoming game names below are fictional placeholders, not real announcements.

export const site = {
  name: "LevelVexa",
  url: "https://levelvexa.com",
  tagline: "Your Gaming Universe. One Destination.",
  description:
    "LevelVexa is a gaming media platform for news, guides, reviews, esports, community and gaming gear.",
};

export const nav = [
  { href: "/", label: "Home" },
  { href: "/news", label: "Gaming News" },
  { href: "/games", label: "Games" },
  { href: "/reviews", label: "Reviews" },
  { href: "/esports", label: "Esports" },
  { href: "/community", label: "Community" },
  { href: "/store", label: "Gaming Store" },
];

export const discussions = [
  { title: "What is your go-to warm-up before ranked?", game: "Valorant", replies: 48, author: "demo_aimlab" },
  { title: "Share your best survival base layouts", game: "Minecraft", replies: 112, author: "demo_blockbuilder" },
  { title: "Budget phone settings that actually work", game: "Free Fire", replies: 76, author: "demo_mobilepro" },
  { title: "Which formation are you using this season?", game: "EA Sports FC", replies: 39, author: "demo_tactician" },
  { title: "Best callout habits for random squads", game: "Apex Legends", replies: 27, author: "demo_ringwatcher" },
];

export const activity = [
  { who: "demo_pixelqueen", what: "started a discussion in Roblox", when: "5 min ago" },
  { who: "demo_zonereader", what: "replied to PUBG rotation tips", when: "12 min ago" },
  { who: "demo_buildfast", what: "shared a Fortnite drill clip", when: "26 min ago" },
  { who: "demo_clutchking", what: "joined the Call of Duty group", when: "41 min ago" },
];

export const upcoming = [
  { title: "Project Nova", genre: "Sci-fi action RPG", date: "Q1 2027", platforms: ["PC", "PS5", "Xbox"], hue: 270, variant: "orbs" as const },
  { title: "Neon Drift Racing", genre: "Arcade racing", date: "March 2027", platforms: ["PC", "Switch"], hue: 200, variant: "grid" as const },
  { title: "Hollow Crown", genre: "Dark fantasy", date: "Q2 2027", platforms: ["PC", "PS5"], hue: 330, variant: "city" as const },
  { title: "Starline Tactics", genre: "Turn-based strategy", date: "2027", platforms: ["PC", "Mobile"], hue: 180, variant: "shards" as const },
];

export const storeCategories = [
  {
    slug: "headphones",
    name: "Gaming Headphones",
    icon: "headphones" as const,
    tips: ["Comfort for long sessions", "Clear detachable mic", "Wired vs wireless latency"],
  },
  {
    slug: "keyboards",
    name: "Gaming Keyboards",
    icon: "keyboard" as const,
    tips: ["Switch type and feel", "Full size, TKL or 60%", "On-board memory"],
  },
  {
    slug: "mouse",
    name: "Gaming Mouse",
    icon: "mouse" as const,
    tips: ["Weight and shape", "Sensor accuracy", "Grip style fit"],
  },
  {
    slug: "chairs",
    name: "Gaming Chairs",
    icon: "chair" as const,
    tips: ["Lumbar support", "Adjustable armrests", "Breathable material"],
  },
  {
    slug: "controllers",
    name: "Gaming Controllers",
    icon: "controller" as const,
    tips: ["Platform compatibility", "Back paddles", "Battery life"],
  },
];

export const retailers = ["Amazon", "Flipkart", "Myntra"];

export const footerLinks = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms" },
  { href: "/copyright-policy", label: "Copyright Policy" },
  { href: "/affiliate-disclosure", label: "Affiliate Disclosure" },
];
