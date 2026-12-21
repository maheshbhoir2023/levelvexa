# LevelVexa — AI news automation setup (Phases 3 and 5)

Finish [SUPABASE_SETUP.md](SUPABASE_SETUP.md) first: the website must be connected to Supabase and you must be able to sign in at `/admin/login`.

## How it works

Every day, research starts at 8:00 AM IST and checking and writing at 9:00 AM IST. You can change both times. Eight agents work one after the other:

1. **Research.** Claude searches the web for news from the last 48 hours about your active categories: the 10 games, PlayStation, Xbox, PC Gaming, Nintendo, Esports and general gaming updates. Switch a category off under **Categories** to leave it out. Headlines from RSS feeds and NewsAPI (optional) help it. Only pages on your trusted sites are used.
2. **First duplicate check.** A story is skipped if its page was used before, or if a similar headline exists from the last 45 days.
3. **Source verification.** Claude opens the pages and collects facts, each with a word-for-word quote. The website checks that every quote is really on the page. A story needs **one official source or two different press sites**, at least three confirmed facts and a known, recent publication date. Otherwise it is marked **Needs review**. Every story gets a confidence score from 0 to 100. If the sources contradict each other about the main point, or the score is below 60, the story also goes to **Needs review**.
4. **Writing.** Claude writes the article from the confirmed facts only. Invented numbers and text that is too close to a source are shown to you as warnings.
5. **SEO.** The headline, web address, description and tags are improved, and links to your own pages are suggested. A suggestion that adds an unconfirmed number, repeats keywords or changes the story is not used.
6. **Second duplicate check.** The finished text is compared with your existing articles. This happens before the picture, so you do not pay for a picture that is not used.
7. **Picture.** An original 16:9 cover is made and uploaded. Its description, provider, model and prompt are saved with the article. If this fails, the article is kept as a draft and you get a notification.
8. **Approval.** The article goes to **Pending Approval**. You approve it, then you publish or schedule it.

The **scheduling** agent publishes approved articles at the time you chose. The **monitoring** agent watches failures, missing research and the budget.

The target is up to 10 articles a day. On a quiet day there are fewer, and a daily report says why.

The robot has its own login with the role `automation`. The database does not let it edit, approve, schedule or publish anything.

## Setup

### 1. Run the migrations

In the Supabase **SQL Editor**, run these files from `supabase/migrations` in this order:

1. `20261220000700_news_automation.sql` (skip it if you have already run it)
2. `20261220000900_news_agents.sql`
3. `20261220001100_news_topics_and_images.sql`
4. `20261220001400_ai_automation_center.sql`

File 015 comes later, in step 6.

### 2. Create the robot's login

1. **Authentication → Users → Add user → Create new user.** Use an email address you control that is **not** your admin email, and a long random password. Tick **Auto Confirm User**.
2. Run this in the SQL Editor with that email:

```sql
update public.profiles set role = 'automation', display_name = 'LevelVexa Desk'
where email = 'robot@levelvexa.com';
```

`LevelVexa Desk` is the author name readers see.

### 3. Get a Claude API key

Create a key at <https://platform.claude.com>. This is a paid service, separate from a Claude subscription. Set a monthly spend limit there before you start. Web search must be allowed for your organisation.

### 4. Add the environment variables

Add these to `.env.local` on your computer and to your hosting settings (for example Vercel):

| Variable | Needed? | Value |
|----------|---------|-------|
| `ANTHROPIC_API_KEY` | Yes | The Claude API key |
| `NEWS_ROBOT_EMAIL`, `NEWS_ROBOT_PASSWORD` | Yes | The login from step 2 |
| `CRON_SECRET` | For the schedule | Random text, at least 32 characters. Create one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ANTHROPIC_MODEL` | No | Default `claude-opus-5-5` |
| `IMAGE_PROVIDER` | No | `openai` (AI pictures) or `artwork` (free abstract covers). Empty: `openai` if a key is set, otherwise `artwork` |
| `IMAGE_PROVIDER_API_KEY` | For AI pictures | OpenAI API key from <https://platform.openai.com> |
| `IMAGE_MODEL`, `IMAGE_QUALITY` | No | Defaults `gpt-image-2.6-flare` and `medium`. Do not use `gpt-image-2`: OpenAI switches it off on 10 February 2027 |
| `NEWS_API_KEY` | No | Key from <https://newsapi.org>. Its free plan is for development only and must not be used on a live website |

These are secrets. Never put `NEXT_PUBLIC_` in front of them, and never commit `.env.local`. A Supabase secret (service role) key is **not** needed.

### 5. Try it

Restart the website, open **Admin → AI Automation Center** and click **Start automation now**. It takes a while, because each article is checked and written one after the other. This works on your own computer too; keep the website running until it finishes. For a cheap first test, set the daily target to 1 in the Automation Settings tab.

### 6. Switch on the daily schedule (after the website is online)

1. Run `20261220001500_automation_schedule_cron.sql` in the SQL Editor. It replaces files 008 and 010: skip those two if you have not run them.
2. Store the website address and the secret, so the database can call the website:

```sql
select vault.create_secret('https://your-domain.com', 'levelvexa_site_url');
select vault.create_secret('the same value as CRON_SECRET', 'levelvexa_automation_secret');
```

3. In **Admin → AI Automation Center**, click **Resume automation**.

The database checks every 5 minutes what is due, so no browser has to be open. If research fails, it is tried again after 30 minutes, up to 3 times a day. Articles are then written one at a time, every 5 minutes. A failed article is tried up to 3 times and continues after its last finished step.

### 7. Email alerts (optional)

Notifications always appear in the dashboard. To get emails about new articles, failures, budget warnings and the daily report, create an account at <https://resend.com>, verify your domain and set:

| Variable | Example |
|----------|---------|
| `EMAIL_PROVIDER_API_KEY` | The Resend key |
| `NOTIFY_FROM_EMAIL` | `LevelVexa <news@your-domain.com>` |
| `NOTIFY_ADMIN_EMAIL` | `you@example.com` (separate several addresses with commas) |

## The dashboard tabs

| Tab | Use it to |
|-----|-----------|
| Overview | See today's numbers, start the automation or only research, pause or resume |
| AI Agents | See each agent's status and last job, enable or disable it, open its logs |
| Research History | See what each research job found, and its cost |
| Stories | Review every story, its facts and why it was skipped |
| News Drafts | Open, approve or reject articles |
| Generated Images | Preview, approve, regenerate, replace or delete pictures. A new picture is used only after you approve it |
| Verification Reports | See confidence, sources and contradictions of every checked story |
| Publishing Calendar | Schedule, move or cancel approved articles by day, week or month. **Schedule all approved** uses your publishing times |
| Failed Jobs | Retry failed stories, jobs, pictures and publishing |
| API Usage | See the estimated cost per day, agent and article |
| Agent Logs | See every step of every agent: times, status, retries, cost and errors |
| Automation Settings | Set the times, daily target, budget, trusted sources and RSS feeds, and see which services are set up |

### If you disable an agent

Research, verification, writing or duplicate check: their work stops and stories wait, because no check may be skipped. SEO: articles keep the writer's own texts. Image: articles are saved as drafts without a picture. Scheduling: scheduled articles wait. Monitoring: no warnings, but the budget still holds.

## Costs

Set a daily and a monthly budget in **Automation Settings** (default: $10 and $200). You get a warning at 80%. At the limit no new paid job starts. A story that is already being written is finished, so the cost can go over by about one article.

Every checked story costs something, even if it is rejected. All costs shown are estimates from public list prices. Your real bills are in the Claude Console and at the image provider. Set a spend limit there too.

## Before you approve an article

- Read the **Fact check** box on the article page, especially the yellow warnings.
- Open the source and compare dates, prices and names.
- Look at the picture and headline in **Preview**. AI pictures can contain mistakes, or look like a real logo or character.

The checks catch invented quotes and numbers, but they cannot catch every wrong or misleading sentence.

## Problems

| What you see | What to do |
|--------------|------------|
| "Set these environment variables first" | Add the variables and restart the website |
| "The automation tables are not complete" | Run the migrations in step 1 |
| "The news robot could not sign in" | Check the robot's email and password, and that the user is confirmed |
| "does not have the role 'automation'" | Run the SQL in step 2 again |
| "The Claude API key is missing or invalid" | Create a new key and update `ANTHROPIC_API_KEY` |
| "The image provider answered with error 401" | Check `IMAGE_PROVIDER_API_KEY`, then click **Create picture again** |
| Many stories "Needs review" | Add more trusted sources in the Automation Settings tab |
| "The daily API budget is used up" | Wait until midnight IST or raise the budget |
| Nothing happens at the set time | Run `select * from cron.job;` and `select * from net._http_response order by created desc limit 5;`. Status 401 means the two secrets are different; 503 means a variable is missing on the server |
| A job stops after 5 minutes on Vercel | The story goes back in the queue and is tried again, up to 3 times |

## Tests

```bash
npm run test:db     # database rules, including the robot's permissions
npm run test:news   # feeds, dates, source checks, copying, duplicates and images
```
