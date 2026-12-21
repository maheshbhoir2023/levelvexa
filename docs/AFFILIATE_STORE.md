# LevelVexa: affiliate store setup (Phase 4)

LevelVexa shows products and sends visitors to the shop. Visitors buy and pay there. LevelVexa never collects payment details.

Until the first real product is visible, the store shows demo products. They are labelled "Demo" and have no price and no shop link.

## Setup

### 1. Run the migrations

First finish the migrations of Phases 2 and 3 ([SUPABASE_SETUP.md](SUPABASE_SETUP.md), [NEWS_AUTOMATION.md](NEWS_AUTOMATION.md)). Then open **Supabase → SQL Editor** and run:

| File | What it does | When |
|---|---|---|
| `20261220001200_affiliate_store.sql` | Tables, security rules, 9 categories, 3 shops, picture storage | Now |
| `20261220001300_store_schedule_cron.sql` | Updates API prices and deletes old clicks | After the website is online |

### 2. Join the affiliate programs

You must apply yourself. LevelVexa cannot do it for you.

| Shop | Where | Good to know |
|---|---|---|
| Amazon India | <https://affiliate-program.amazon.in> | Read the [program policies](https://affiliate-program.amazon.in/help/operating/policies). They limit how Amazon content may appear next to other shops. Ask Amazon if your page design is allowed. |
| Flipkart | <https://affiliate.flipkart.com> | Section 22 of the [terms](https://affiliate.flipkart.com/terms-and-conditions) says that commission is paid for promotion on social media (Facebook, Instagram, Snapchat, YouTube). Ask Flipkart in writing if website links are paid. |
| Myntra | Through a network, for example [Cuelinks](https://www.cuelinks.com/campaigns/myntra-affiliate-program) | Myntra links come from the network, so you must add the link domain of the network (step 3). |

### 3. Set up each shop

Open **Admin → Affiliate Management → Affiliate Stores → Edit**:

1. **Status:** choose **Approved** only after the program has accepted you. Products of a shop are hidden until then.
2. **Tracking ID:** your Amazon tag (for example `name-21`) or Flipkart affiliate ID. Links with another ID are refused.
3. **Registered websites:** the only places "View Deal" can open. For a network, add the domain of its links. Use the domain you see in your own links.
4. **Disclosure text:** check it against the rules of the program.

### 4. API keys (optional)

Add these to `.env.local`, and to the settings of your web host. They are secrets: never add `NEXT_PUBLIC_` and never send them in a chat.

| Variable | Where it comes from |
|---|---|
| `AMAZON_CREATORS_CLIENT_ID`, `AMAZON_CREATORS_CLIENT_SECRET` | Amazon Associates account, Creators API. Amazon gives access only to accounts with enough recent sales (10 in the last 30 days when this was written). See the [API documentation](https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction). |
| `AMAZON_PARTNER_TAG` | Your Amazon tag |
| `FLIPKART_AFFILIATE_ID`, `FLIPKART_AFFILIATE_TOKEN` | Flipkart affiliate account, API token. See the [API documentation](https://affiliate.flipkart.com/api-docs/af_prod_ref.html). |

Without keys the store still works. Amazon and Flipkart products then show "See the current price" and no number.

The scheduled update also needs `CRON_SECRET`, `NEWS_ROBOT_EMAIL` and `NEWS_ROBOT_PASSWORD` from Phase 3.

### 5. Add products

**Add Product** → choose the shop and category, paste the affiliate link, and write your own short description. **Load details** fills in the name and link if the API is connected. Tick **Active** to show the product.

Pictures: upload only your own photos or pictures you have permission to use, and write down the reason. Do not save pictures from shop websites. Without a picture, the website shows its own illustration.

### 6. Switch on the schedule (after the website is online)

Run migration 013. It uses the two Vault secrets of the news schedule (`levelvexa_site_url`, `levelvexa_automation_secret`). If you have not saved them yet, follow the first lines of the file.

## Price rules

| Shop | Where a price can come from | Hidden after |
|---|---|---|
| Amazon, Flipkart | Only the official API. It cannot be typed in. | 24 hours at most |
| Other shops | A price file of the network, or a price an admin has just checked in the shop | The time set for the shop (2 to 168 hours) |

- Every price shows its date. The product page also shows the source.
- Public pages are cached, so prices are hidden one hour earlier than the limit.
- The discount is calculated from two supplied prices. It cannot be typed in.
- If an update fails, the old price stays only until it is too old.
- **Prices → Price is still correct** renews a typed price. Use it only after looking at the price in the shop.

## Files you can import

The first line must contain the column names.

Price file (**Prices**), not for Amazon and Flipkart:

```csv
sku,price,original_price,currency,availability
CH-1,900,1500,INR,in stock
```

Report of the shop or network (**Conversion Reports**):

```csv
date,product,clicks,conversions,commission,currency
2026-12-01,CH-1,10,1,120.50,INR
```

- `sku` and `product` are the product ID or the URL slug of the product.
- If one line of a report is wrong, nothing is saved, and you see which line to fix.
- Importing the same shop and day again replaces the old figures of that day.

## Clicks and privacy

- "View Deal" opens `/go/<product>`. The server checks the product, shop and website, saves the click and opens the saved link without changing it.
- Saved: product, shop, time, campaign. Not saved: IP address, name, email, device.
- A random visit number is saved only if the visitor allows it and the browser sends no privacy signal. It ends after 30 minutes.
- Clicks are deleted after 13 months (migration 013).
- For campaigns, share links such as `https://your-domain.com/store?utm_source=instagram`.
- Clicks are never turned into sales or commission. Those figures come only from imported reports.

## Problems

| You see | Do this |
|---|---|
| "The store tables are missing" | Run migration 012. |
| A product is not on the website | **Manage Products** shows the reason next to it. |
| "Too old, hidden" | Update the API prices, import a new file, or confirm the price. |
| "The store API answered with error 401 or 403" | The keys are wrong or the account has no API access yet. |
| "Not a registered website" | Add the domain in **Affiliate Stores**, but only if it belongs to the shop or your network. |

## Tests

```bash
npm run test:store   # links, filters, prices, files, API answers
npm run test:db      # database rules, including the store
```

The Amazon and Flipkart connections were tested with sample answers, not with real accounts. Check the first products yourself after you add the keys.

The privacy policy, affiliate disclosure and affiliate terms are drafts. Have them checked before you go live.
