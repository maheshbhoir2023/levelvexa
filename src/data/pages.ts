/**
 * Footer pages. Legal pages are starter templates only: have them reviewed
 * by a qualified professional before launch.
 */
export const infoPages: Record<string, { title: string; intro: string; description?: string; sections: { h: string; p: string }[] }> = {
  about: {
    title: "About LevelVexa",
    description: "LevelVexa is a gaming media platform. Read what we publish, how our editors check every article, and how the website earns money.",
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
      { h: "Information we collect", p: "We collect the information you choose to give us, such as your email address for the newsletter. If you allow it, we also collect statistics about how the site is used." },
      { h: "How we use it", p: "We use your information to run the site, send emails you asked for, improve our content and keep the community safe." },
      { h: "Newsletter", p: "For the newsletter we store your email address, your choices, the words you agreed to and the time of your confirmation. We send nothing except one confirmation email before you confirm. If the email service supports it, we record whether an email was delivered, opened or clicked, so that we can improve it. Every email has an unsubscribe link and a link to your choices. A sign-up without confirmation is deleted after 30 days. Our email service (Resend) delivers the emails for us." },
      { h: "Statistics with Google Analytics", p: "Only if you allow statistics, we load Google Analytics. Google then sets cookies and receives the pages you visit, your approximate region and your device type. Advertising functions of Google Analytics are switched off. We also measure how fast our pages load. These speed values contain no information about you and are deleted after 90 days." },
      { h: "Advertising with Google AdSense", p: "Only if you allow advertising, we load ads from Google AdSense on some pages. Google and other vendors use cookies to show ads based on your visits to this and other websites. You can switch off personalised ads in the Google Ads Settings at adssettings.google.com, and read how Google uses data at policies.google.com/technologies/partner-sites." },
      { h: "Your privacy choice on this website", p: "We remember your answer in a cookie for 6 months. You can change it at any time with the button Privacy choices at the bottom of every page. If your browser sends a Global Privacy Control or Do Not Track signal, we load neither Google Analytics nor ads." },
      { h: "Store links and click counting", p: "When you press a View Deal button, we record the product, the shop, the time and, if known, the page or campaign you came from. We do not record your name, email address or IP address with the click. This tells us which products are useful." },
      { h: "Anonymous visit number", p: "Only if you press Allow in the store, we add a random number to your clicks, so that we can count visits instead of single clicks. It is kept in a cookie for 30 minutes and cannot identify you. We do not use it if your browser sends a Global Privacy Control or Do Not Track signal. You can change your choice at any time with the button Store privacy choice at the bottom of every store page." },
      { h: "Affiliate shops and cookies", p: "After you press View Deal you are on the website of the shop, for example Amazon, Flipkart or Myntra. The shop and its affiliate network can set their own cookies, so that a purchase can be credited to LevelVexa, and their own privacy policies apply. We do not set cookies for them, and we receive only summary reports without names." },
      { h: "How long we keep clicks", p: "Click records are deleted after 13 months." },
      { h: "Payments", p: "LevelVexa does not sell products and never asks for payment details. You pay only on the website of the shop." },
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
    intro: "LevelVexa participates in affiliate marketing programs. We may earn a commission when you purchase through qualifying links on our website, at no additional cost to you.",
    sections: [
      { h: "How it works", p: "The View Deal buttons in our store are affiliate links. They open the website of a shop. If you buy there, the shop may pay us a commission. The price for you stays the same." },
      { h: "Prices", p: "We show a price only if it comes from the shop, from its authorised feed or from a check by our editors, together with the time of the last update. Older prices are hidden. The price on the website of the shop at the time of purchase always applies." },
      { h: "Our promise", p: "Commissions never influence our reviews or recommendations. We only recommend products we believe are worth considering." },
    ],
  },
  "affiliate-terms": {
    title: "Affiliate Terms",
    intro: "How our gaming store works and who is responsible for what. Template: review with a legal professional before launch.",
    sections: [
      { h: "We are not the seller", p: "LevelVexa shows products of other shops. There is no shopping cart or checkout on our website. Your contract for a purchase is with the shop, which is responsible for payment, delivery, returns, refunds and warranty." },
      { h: "Prices and availability", p: "Prices, discounts and availability can change at any time. The details on the website of the shop at the time of purchase apply. If no current price is available, we show none." },
      { h: "Discounts", p: "A discount is the difference between two prices supplied by the same source. We do not calculate discounts from our own estimates." },
      { h: "Product pictures", p: "Product pictures come from the official interfaces of the shops or are used with permission. Otherwise we show our own illustrations." },
      { h: "Brands", p: "Product names, brands and shop names belong to their owners. Showing a product does not mean that the brand or the shop supports LevelVexa." },
      { h: "Questions about a link", p: "If a link does not work or a detail is wrong, write to contact@levelvexa.com." },
    ],
  },
};
