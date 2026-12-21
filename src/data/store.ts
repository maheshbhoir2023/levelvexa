import type { ProductKind } from "@/components/ProductIcon";
import type { StoreProduct } from "@/lib/store/rules";

export const STORE_HEADLINE = "Gear Up. Game Better.";

export const AFFILIATE_DISCLOSURE =
  "LevelVexa participates in affiliate marketing programs. We may earn a commission when you purchase through qualifying links on our website, at no additional cost to you.";

/** Icons and buying tips per category. Names and descriptions come from the database when it is connected. */
export const storeCategories: { slug: string; name: string; description: string; icon: ProductKind; tips: string[] }[] = [
  { slug: "headphones", name: "Gaming Headphones", icon: "headphones", description: "Wired and wireless headsets for team chat and immersive sound.", tips: ["Comfort for long sessions", "Clear detachable mic", "Wired vs wireless latency"] },
  { slug: "keyboards", name: "Gaming Keyboards", icon: "keyboard", description: "Mechanical, optical and compact keyboards for work and play.", tips: ["Switch type and feel", "Full size, TKL or 60%", "On-board memory"] },
  { slug: "mouse", name: "Gaming Mouse", icon: "mouse", description: "Light, accurate mice for every grip and every game.", tips: ["Weight and shape", "Sensor accuracy", "Grip style fit"] },
  { slug: "chairs", name: "Gaming Chairs", icon: "chair", description: "Supportive seats for long sessions.", tips: ["Lumbar support", "Adjustable armrests", "Breathable material"] },
  { slug: "monitors", name: "Gaming Monitors", icon: "monitor", description: "High refresh rate and high resolution displays.", tips: ["Refresh rate your PC can reach", "Response time and panel type", "Adaptive sync support"] },
  { slug: "controllers", name: "Gaming Controllers", icon: "controller", description: "Gamepads for PC, console and mobile.", tips: ["Platform compatibility", "Back paddles", "Battery life"] },
  { slug: "laptops", name: "Gaming Laptops", icon: "laptop", description: "Portable machines that can run modern games.", tips: ["Graphics chip and its power limit", "Cooling and fan noise", "Upgradable memory and storage"] },
  { slug: "accessories", name: "Gaming Accessories", icon: "accessory", description: "Mouse pads, stands, cables, lights and other extras.", tips: ["Size of your desk", "Build quality", "Compatibility with your setup"] },
  { slug: "fashion", name: "Gaming Fashion", icon: "fashion", description: "Clothing and everyday items for players.", tips: ["Official licence of the brand", "Size chart of the shop", "Return policy"] },
];

export const categoryExtras = (slug: string) => storeCategories.find((c) => c.slug === slug) ?? { icon: "accessory" as const, tips: [] as string[] };

/**
 * DEMO PRODUCTS. Invented examples that show the layout until real products are added.
 * They have no price, no discount and no shop link on purpose, and every card is labelled "Demo".
 */
const demo: [category: string, name: string, description: string, featured?: boolean][] = [
  ["headphones", "Demo Wireless Headset", "Example of a wireless headset with a detachable microphone.", true],
  ["headphones", "Demo Wired Headset", "Example of a light wired headset for PC and console."],
  ["keyboards", "Demo Compact Keyboard", "Example of a 75% mechanical keyboard.", true],
  ["keyboards", "Demo Full Size Keyboard", "Example of a full size keyboard with a number pad."],
  ["mouse", "Demo Lightweight Mouse", "Example of a light mouse for fast aim.", true],
  ["mouse", "Demo Ergonomic Mouse", "Example of a mouse shaped for a palm grip."],
  ["chairs", "Demo Gaming Chair", "Example of a chair with lumbar support."],
  ["monitors", "Demo 27 Inch Monitor", "Example of a monitor with a high refresh rate.", true],
  ["controllers", "Demo Wireless Controller", "Example of a controller with back buttons."],
  ["laptops", "Demo Gaming Laptop", "Example of a laptop with a dedicated graphics chip."],
  ["accessories", "Demo Desk Mat", "Example of a large desk mat."],
  ["accessories", "Demo Headset Stand", "Example of a stand with cable holder."],
  ["accessories", "Demo Controller Dock", "Example of a charging dock for two controllers."],
  ["fashion", "Demo Gaming T-Shirt", "Example of a cotton t-shirt with a gaming print."],
];

export const demoProducts: StoreProduct[] = demo.map(([category, name, description, featured], i) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return {
    id: slug,
    slug,
    name,
    brand: "Demo Brand",
    description,
    category,
    categoryName: storeCategories.find((c) => c.slug === category)!.name,
    store: "Demo Store",
    provider: "demo",
    storeDisclosure: null,
    image: null,
    imageSource: null,
    price: null,
    originalPrice: null,
    discount: null,
    currency: "INR",
    availability: "unknown",
    priceSource: null,
    priceAt: null,
    featured: !!featured,
    trendingRank: 0,
    createdAt: new Date(Date.UTC(2026, 11, 20 - i)).toISOString(),
    isDemo: true,
  };
});
