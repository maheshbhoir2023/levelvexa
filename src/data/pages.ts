/**
 * Footer pages. Legal pages are starter templates only: have them reviewed
 * by a qualified professional before launch.
 */
export const infoPages: Record<string, { title: string; intro: string; sections: { h: string; p: string }[] }> = {
  about: {
    title: "About LevelVexa",
    intro: "Your Gaming Universe. One Destination.",
    sections: [
      { h: "What we do", p: "LevelVexa brings gaming news, guides, reviews, esports, community and gear recommendations together in one place for players around the world." },
      { h: "Editorial standards", p: "Every article is reviewed and approved by an editor before it is published. We link to official sources and clearly label rumours and opinion." },
      { h: "Independence", p: "Our coverage is not for sale. Affiliate links help fund the site but never decide what we write or how we score products." },
    ],
  },
  contact: {
    title: "Contact",
    intro: "Story tips, partnerships, corrections or feedback: we would love to hear from you.",
    sections: [
      { h: "General and editorial", p: "Email: contact@levelvexa.com (set up this mailbox before launch)." },
      { h: "Corrections", p: "If you spot an error in an article, email us with the article link and we will review it promptly." },
      { h: "Partnerships", p: "For advertising and brand partnerships, email partners@levelvexa.com." },
    ],
  },
  "privacy-policy": {
    title: "Privacy Policy",
    intro: "Template: review with a legal professional before launch.",
    sections: [
      { h: "Information we collect", p: "We collect the information you choose to give us, such as your email address for the newsletter or account details, and basic analytics about how the site is used." },
      { h: "How we use it", p: "We use your information to run the site, send emails you asked for, improve our content and keep the community safe." },
      { h: "Cookies and affiliates", p: "Partner retailers may set cookies when you click an affiliate link so that a purchase can be credited to LevelVexa." },
      { h: "Your choices", p: "You can unsubscribe from emails at any time and request access to or deletion of your data by contacting us." },
    ],
  },
  terms: {
    title: "Terms of Use",
    intro: "Template: review with a legal professional before launch.",
    sections: [
      { h: "Using the site", p: "By using LevelVexa you agree to use it lawfully and respectfully, and to follow our community guidelines." },
      { h: "User content", p: "You are responsible for what you post. We may remove content that breaks our rules." },
      { h: "No warranty", p: "Content is provided for information and entertainment. Prices and availability shown for products can change at any time." },
    ],
  },
  "copyright-policy": {
    title: "Copyright Policy",
    intro: "We respect the rights of creators and expect our users to do the same.",
    sections: [
      { h: "Our content", p: "Articles and original artwork on LevelVexa are owned by LevelVexa unless stated otherwise." },
      { h: "Third-party material", p: "Game names, logos and screenshots belong to their respective owners and are used for news reporting, commentary and review." },
      { h: "Reporting infringement", p: "If you believe content on LevelVexa infringes your copyright, email copyright@levelvexa.com with details and we will respond promptly." },
    ],
  },
  "affiliate-disclosure": {
    title: "Affiliate Disclosure",
    intro: "Some links on LevelVexa are affiliate links.",
    sections: [
      { h: "How it works", p: "When you buy a product through certain links on our site, such as links to Amazon, Flipkart or Myntra, we may earn a small commission at no extra cost to you." },
      { h: "Amazon Associates", p: "As an Amazon Associate, LevelVexa earns from qualifying purchases. (Add this statement once you are approved for the Amazon Associates program.)" },
      { h: "Our promise", p: "Commissions never influence our reviews or recommendations. We only recommend products we believe are worth considering." },
    ],
  },
};
