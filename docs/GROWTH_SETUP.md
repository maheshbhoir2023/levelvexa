# LevelVexa — Growth Center setup (Phase 6)

SEO, Search Console, Google Analytics, social media, newsletter, ads, reports and the AI Growth Assistant. Finish [SUPABASE_SETUP.md](SUPABASE_SETUP.md) and [NEWS_AUTOMATION.md](NEWS_AUTOMATION.md) first. You find everything under **Admin → Growth Center**.

Every connection is optional. Without it, the page says **Not connected** or **Not measured**. No number is ever made up.

## Rules that the system enforces

- A social post or newsletter leaves the website only after an admin approved exactly this version. A later change needs a new approval. The database checks this, not only the screen.
- A post counts as published only when the platform returned its number, or when you entered the real link of the post.
- A reader gets a newsletter only after confirming the email address. Product offers are sent only to readers who ticked that box.
- Google Analytics and ads load only after the visitor allowed them.
- The AI only gives advice, with its evidence. It cannot post, send or spend money.

## 1. Run the migrations

In the Supabase **SQL Editor**, run these files from `supabase/migrations`, after 001 to 015:

1. `20261220001600_growth_and_marketing.sql`
2. `20261220001700_growth_schedule_cron.sql`, only when the website is online. It uses the two Vault secrets from [NEWS_AUTOMATION.md](NEWS_AUTOMATION.md).

Check: `select jobname, schedule from cron.job;` must show `levelvexa-growth`.

## 2. Environment variables

Add them in `.env.local`, and in the project settings of your host. Never add `NEXT_PUBLIC_` to these names, and never send the values in a chat or email. **After a change, deploy again.**

| Variable | Used for |
|----------|----------|
| `GOOGLE_SITE_VERIFICATION` | Proof of ownership for Search Console (only the code, not the whole tag) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_KEY` | Reading Search Console and Analytics |
| `GSC_SITE_URL` | `sc-domain:levelvexa.com`, or `https://levelvexa.com/` for a URL property |
| `GA_MEASUREMENT_ID` | `G-...`, counts visits on the website |
| `GA4_PROPERTY_ID` | Number of the property, for the dashboard |
| `ADSENSE_PUBLISHER_ID` | `pub-...`, creates `/ads.txt` and the ownership tag |
| `ADSENSE_ACCOUNT_ID`, `ADSENSE_OAUTH_CLIENT_ID`, `ADSENSE_OAUTH_CLIENT_SECRET`, `ADSENSE_OAUTH_REFRESH_TOKEN` | Reading AdSense earnings |
| `FACEBOOK_PAGE_ID`, `META_PAGE_ACCESS_TOKEN` | Publishing on your Facebook Page |
| `INSTAGRAM_ACCOUNT_ID` | Publishing on Instagram (also needs the Meta token) |
| `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET` | Publishing on X |
| `PINTEREST_APP_ID`, `PINTEREST_APP_SECRET`, `PINTEREST_REFRESH_TOKEN`, `PINTEREST_BOARD_ID` | Publishing on Pinterest |
| `EMAIL_PROVIDER` | Email service. Empty = `resend` |
| `EMAIL_PROVIDER_API_KEY` | Key of the email service (the same as for notifications) |
| `NEWSLETTER_FROM_EMAIL` | Sender, for example `LevelVexa <news@levelvexa.com>` |
| `EMAIL_WEBHOOK_SECRET` | Checks the delivery reports (`whsec_...`) |

The newsletter sign-up and the automation also need the robot login (`NEWS_ROBOT_EMAIL`, `NEWS_ROBOT_PASSWORD`) and `CRON_SECRET`. AI texts need `ANTHROPIC_API_KEY`; without it you get simple drafts made from the article.

## 3. Google Search Console

1. Open [Search Console](https://search.google.com/search-console), add the domain and confirm it (DNS entry, or the code in `GOOGLE_SITE_VERIFICATION`).
2. Under **Sitemaps**, submit `sitemap.xml` and `news-sitemap.xml`.
3. In [Google Cloud](https://console.cloud.google.com), create a project. Switch on the **Google Search Console API** and the **Google Analytics Data API**.
4. Create a **service account** and a JSON key. Copy `client_email` and `private_key` into the two variables. Keep the `\n` marks in the key.
5. In Search Console → **Settings → Users and permissions**, add the service account email as a user. **Restricted** is enough for the numbers; the index check needs **Full**.

Google's numbers are about 3 days old. The index status is checked for up to 15 articles a day.

## 4. Google Analytics 4

1. Create a property and a web data stream on [Google Analytics](https://analytics.google.com). Copy the measurement ID.
2. In **Admin → Property access management**, add the service account email as **Viewer**.
3. Copy the property number into `GA4_PROPERTY_ID`.
4. In the data stream, open **Enhanced measurement**. Leave **Form interactions** off.

Only visitors who allow statistics are counted, so the real number of readers is higher.

## 5. Social media

Publishing by hand always works: copy the text, download the text and picture, open the platform, then enter the link of the post.

To publish approved posts automatically, add the keys, then open **Growth Center → Automation Settings** and tick **Publish approved posts automatically**.

| Platform | What you need |
|----------|---------------|
| Facebook | A Page and an app on [Meta for Developers](https://developers.facebook.com). Page token with `pages_manage_posts` and `pages_read_engagement`. |
| Instagram | A professional account connected to the Page. Also `instagram_basic` and `instagram_content_publish`. The article needs a picture. |
| X | An app with read and write access on the [X developer portal](https://developer.x.com). Paid per post. |
| Pinterest | A business account and an app with access to create pins on [Pinterest Developers](https://developers.pinterest.com). The refresh token must be renewed before it ends (60 days). |
| YouTube | Always by hand: a Short needs a finished video. You get script, title, description, hashtags and a thumbnail idea. |

Meta and Pinterest can ask for a review of your app before it may post in public.

If a platform gives no clear answer, the post is **not** sent again automatically. Look at the platform first: it may be online already.

## 6. Newsletter

1. Create an account on [Resend](https://resend.com) and confirm your domain there (DNS entries SPF and DKIM; add a DMARC entry too).
2. Create a webhook to `https://levelvexa.com/api/newsletter/webhook` with the events delivered, opened, clicked, bounced, complained and suppressed. Copy its secret into `EMAIL_WEBHOOK_SECRET`.
3. Opens and clicks are counted only if you switch on tracking for the domain in Resend. The privacy policy already mentions it.
4. In **Growth Center → Automation Settings**, enter your **postal address**. Without it, no newsletter can be approved.
5. Sign up with your own address, confirm it, create a draft, press **Send a test to me**, then approve it.

The weekly draft is ready one day before its day. Upcoming releases are entered by you, each with the official link. Mails to one person never appear in the address field of another person.

## 7. AdSense

LevelVexa is prepared for AdSense. **It is not approved, and only Google decides that.** The page **Advertisements** has the readiness checklist with the current state.

1. Publish enough original articles, set `SHOW_DEMO_CONTENT=false`, and replace the marked samples in the community and upcoming games sections.
2. Apply on [AdSense](https://adsense.google.com) and set `ADSENSE_PUBLISHER_ID`.
3. For visitors from Europe, the UK and Switzerland, switch on Google's certified consent message (**Privacy & messaging**). The LevelVexa question does not replace it.
4. After the approval, create ad units and enter their numbers in **Advertisements**. Activate a place, then switch ads on.
5. Leave **Auto ads** off in AdSense, so that Google does not add more ads than you planned.
6. Earnings in the dashboard need a refresh token of the AdSense owner with the permission `adsense.readonly`. Service accounts do not work with AdSense.

Never click your own ads, and never ask visitors to click.

## 8. What runs automatically

| When | What |
|------|------|
| Every day, 7:30 AM IST or your own time | Drafts for new articles, daily report, SEO check, index status, reactions to posts, clean-up |
| Every week, first run after Sunday | Growth report, AI advice, weekly newsletter draft |
| Every month, first run of the month | Report with traffic, income and affiliate numbers, AI advice |
| Every 5 minutes | Sends approved posts and newsletters whose time has come |

A failed run is tried again later. All runs are under **Automation Settings**. The switch **Growth automation is on** stops everything, also approved posts and newsletters.

## 9. Running costs (December 2026)

| Service | Cost |
|---------|------|
| Search Console, Analytics, their interfaces, AdSense | Free |
| Facebook, Instagram, Pinterest interfaces | No fee per post known to us |
| X | $0.015 per post, **$0.20 per post with a link**. Our posts have a link: 10 a day are about $60 a month. Publishing by hand is free. ([price list](https://docs.x.com/x-api/getting-started/pricing)) |
| Resend | Free up to 3,000 emails a month and 100 a day. Pro: $20 a month for 50,000. ([prices](https://resend.com/pricing)) |
| Claude | Our estimate: 5 to 10 cents for the posts of one article, about 10 cents for a report, 10 to 30 cents for a review with web search. With 10 articles a day about $15 to $30 a month. The API budgets of Phase 5 also limit this. |

Prices change. Look at the price pages before you decide.

## 10. Privacy

- Newsletter addresses are visible only to admins. **Subscribers → Delete** removes a person completely, for example after a request.
- Sign-ups without confirmation are deleted after 30 days, page speed values after 90 days.
- Page speed values contain the page, the number and "phone or computer", nothing about the person.
- The privacy policy is a good start, but not legal advice. Let a lawyer check it.

## 11. Test after the setup

1. Test an article in Google's [Rich Results Test](https://search.google.com/test/rich-results).
2. Open `/sitemap.xml`, `/news-sitemap.xml`, `/robots.txt` and `/ads.txt`.
3. Press **No thanks**, then look in the network view of the browser: no request to Google. Press **Privacy choices → Allow**: Analytics starts.
4. Prepare posts for one article, approve one and publish it.
5. Test sign-up, confirmation, choices and unsubscribe with your own address.
6. Press **Run daily check now** and look at the log.

`npm run test:growth` and `npm run test:db` check the rules without any key.
