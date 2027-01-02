# Pluto's business model: memory and Pro

*Written 2026-12-30 from the owner's monetization research (a privacy-first memory for AI tools: free tier limited by retrievals, a subscription that keeps monitoring going, monitoring stops when it lapses). **The owner accepted it on 2026-12-31**; nothing of it is built, and the open decisions at the end are still open. What to sell first is argued again in `PAID_USE_CASE.md`. It replaces the price table in `REVENUE_PLAN.md`; the 90-day test there stays, updated below. Tags: [Certain], [Likely], [Guessing]. Competitor prices were read on their own pages on 2026-12-30.*

## The uncomfortable part

1. **The thing you want to charge for is free elsewhere.** [Certain] claude-mem saves chats from Claude Code, Codex, Cursor and others, is open source, and shows 124,600 GitHub stars. SpecStory saves chats from 12 coding tools; its extensions, command line and cloud are all marked free.
2. **SpecStory moved its price tag.** [Certain] Its pricing page now sells RunStory, a tool that checks whether the AI's work really runs, from $39 a month. A third-party page in December still listed a $25 plan for the saved chats. My reading: saving chats did not carry the business. [Guessing]
3. **A count of retrievals can't be the limit.** [Certain on the price, Likely on the effect] Supermemory charges $5 per *million* searches, so 50 searches are worth $0.00025. Pieces, the closest paid product, advertises unlimited. And one coding agent can make dozens of lookups in an afternoon, so the free month would end on day one, in the middle of someone's work.
4. **There is no audience yet.** [Certain] The 0.7.4 files have been downloaded 12 times in 26 days, your own tests included. No price fixes that.

## What the research got right

- **Monitoring as the subscription.** Pieces charges $18.99 a month for watching your work on your own device and has no free plan. Rize charges $12.99, and $28.99 for the version that makes client reports. People do pay for a record that keeps itself.
- **Stop when it lapses, never lock the past.** Rize does exactly this: after cancelling you keep your account and can export, and "new activity is not tracked".
- **A fixed fee rather than pay-per-use.** The papers it cites say a flat fee wins when each extra use costs next to nothing, which is the case for a search on the user's own disk (Wu and Banker, 2010, as the research file reports it; I have not re-read the paper). That argues against its own suggestion of 1,000 credits a month.

Missing from it: competitor prices (added below), any test of what people would pay, and what exactly one "retrieval" is.

## The model

> **Pluto keeps what you and your AI did, project by project. Tomorrow you start where you stopped, and on Friday the client page is already written.**

Claude Code deletes its chats from your computer after 30 days unless you change a setting ([Anthropic's documentation](https://code.claude.com/docs/en/data-usage)); its users complain about it ([issue 62476](https://github.com/anthropics/claude-code/issues/62476)). That gives a line between free and paid that needs no meter:

| | Free | Pro |
|---|---|---|
| Everything in Pluto today | Yes | Yes |
| Search the AI chats **still on your computer** | Unlimited | Unlimited |
| Your assistant can look up an old chat (MCP) | Unlimited | Unlimited |
| **Background monitoring**: Pluto keeps each chat before the tool deletes it | No | **Yes** |
| Chats joined to your time, commits, tasks and meetings | No | Yes |
| Resume: open a project where you left it | 2 projects | All |
| Worklog: a client page as PDF or CSV | Preview | Yes |
| Said and done: "the AI said it was finished; no commit followed" | No | Yes |

**When Pro ends:** monitoring stops that day. Everything already kept stays readable, searchable and exportable, for good. Paying again starts monitoring again; chats deleted in between are gone, and Pluto says so.

**Your version, if you prefer it:** the same table with 50 lookups a month on Free. It only adds a counter, so it can be tried later without redoing anything. The risk is point 3 above.

**Where a meter does belong:** answers written by a model Pluto pays for (P8). Those cost real money each time. Rize meters only its AI, and says "time tracking never stops".

**Added by the owner on 2027-01-01:** seeing your Claude and Codex limits before they stop you, and making your own character step by step, belong in the paid plan. `REVENUE_RESEARCH.md` advises both as parts of it, not as the reason to buy.

## Prices

| | Price | Status |
|---|---|---|
| **Pro** | **$9 a month or $79 a year**; India ₹399 a month or ₹3,499 a year | [Guessing] until someone pays. Rule for India: see "Prices in India" below |
| **Founding offer** | **$39 for the first year**, first 200 people | Replaces "$39 for good": monitoring is a running promise, and a one-time payment doesn't fund it |
| **Sync between your computers** | Later, about $4 more | claude-mem charges $12 a month for this; needs a server and encryption |
| **Team** | Later, not before 5 companies ask | Needs accounts, a server and roles |

Why $9 and not the $12 in the research: claude-mem is free, Pieces is $18.99 with years of head start, and Pluto is unknown and unsigned. Why not $6: Worklog competes with Rize's $28.99 plan, not its $12.99 one (`REVENUE_PLAN.md` compared with the wrong plan).

**What it adds up to** [Certain, arithmetic on guessed prices and a fee of 5% + $0.50]: $9 leaves $8.05; $79 a year leaves $6.21 a month. **$1,000 a month takes about 125 monthly or 161 yearly customers.** If 2.5% of active people pay, that is 5,000 to 6,400 active people. If 10% of freelancers who bill by the hour pay, 1,250 to 1,600. Customers at the Indian price bring in about half as much, so count two of them for one here.

## Others, from their own pages

| Product | What it sells | Free part | Price | After you stop paying |
|---|---|---|---|---|
| [Pieces](https://pieces.app/pricing) | Memory of all your work, on your device | None, 7-day trial | $18.99 a month, $169.99 a year | Not stated on the page |
| [claude-mem](https://cmem.ai) | Memory for coding agents | All of it, open source | $12 a month for sync only | The local part keeps working |
| [SpecStory](https://specstory.com) | Saved coding chats | All of it | None now; RunStory from $39 | Does not apply |
| [Supermemory](https://supermemory.ai/pricing) | Hosted memory for apps | $5 of use a month | $19, $100, $399 a month | Not stated on the page |
| [Rize](https://rize.io/pricing.md) | Automatic time record and client reports | None, 7-day trial | $12.99; **$28.99 with client reports** | Old data stays, new activity isn't tracked |

**Why Pluto and not them** [Likely]: the memory tools know the chats and not the hours; the time trackers know the hours and not the chats. Pluto already has the hours, commits, tasks, meetings and projects. Joining them is the part no one on this list sells. The day Rize reads chat logs, that edge is thin.

## What it needs that Pluto doesn't have

| Must be settled | Why | My advice |
|---|---|---|
| **The licence is MIT and the code is public** | Anyone may copy the paid part and remove the check. Versions already out stay MIT | Keep today's app public. Put the Pro part in a private repository from its first line |
| **Chats contain secrets and other people's data** | API keys, client code, names | Off until switched on, for each app. Hide keys and passwords before saving. Separate file from your notes. Never uploaded |
| **The privacy page** | It says Pluto never keeps window titles or what is inside a window. Chats are "inside" | Rewrite it before the feature ships, not after |
| **"No account"** | A subscription must be checked somehow | A signed licence key. Pluto renews it over the internet once a month, sending only the key; 14 days' grace |
| **Automatic updates** | A paid app that can't fix itself makes refunds | P5c before Pro |
| **Signed installers** | Windows warns people away from the download | Before the first payment |

## Order of work

Milestones and features are in `FEATURE_STATUS.md` (phase PM) and FR-125 to FR-137 in `FEATURE_ROADMAP.md`.

1. **M-PROOF, no code.** Open the waitlist. Talk to 10 freelancers who use an AI coding tool. Make the Friday page by hand for 5. Put the founding offer up with a price on it.
2. **M-UPD.** Automatic updates and clean restart (already planned as P5c).
3. **M-MEM1, free.** Search Claude Code and Codex chats, hide secrets, let the assistant look up an old chat. This is also the reason to talk about Pluto.
4. **M-PRO.** Background monitoring, licence, payments.
5. **M-WORKLOG**, then **M-RESUME**, then **M-CHECK** (said and done).
6. **M-MEM2.** Cursor and the others. Sync and team only when paying people ask.

**Points to stop:**

| Check | Go on if | If not |
|---|---|---|
| Interviews | 5 of 10 describe the problem before you name it | Change who it is for |
| Friday page by hand | 3 of 5 ask for it again next week | Drop Worklog, sell memory alone or nothing |
| Founding offer, 3 weeks | 20 people pay | Under 10: stop before writing the licence code |
| After M-MEM1 | 20% of new installs are still active in week 2 | Fix that before anything paid |

## Decisions for the owner

1. **Free limit:** by what is kept (my advice) or by a count of lookups (yours)?
2. **First customer:** freelancers who use AI coding tools, yes or no?
3. **Pro code in a private repository**, yes or no? It must be settled before the first line of it.
4. **Price:** $9 and ₹399, founding offer $39 for the first year?
5. Seller of record and code signing (both need your accounts and money).
6. What waits: the twenty characters' animations, Time analytics, the vault and phone transfer all compete with this for the same hours. My advice is characters for launch, the rest after.

## Prices in India (corrected 2027-01-02)

The owner saw that the rupee prices didn't add up, and was right: they were two different guesses. Now there is **one rule: in India a price is a bit under half of the dollar price**, rounded to a usual number. One dollar was about ₹93.6 on 1 January 2027 ([rate](https://tradingeconomics.com/india/currency)).

| | Dollar price | The same in rupees | Was | **Now** | Discount |
|---|---|---|---|---|---|
| Pro, a month | $9 | ₹842 | ₹399 | **₹399** | 53% |
| Pro, a year | $79 | ₹7,394 | ₹3,499 | **₹3,499** | 53% |
| Strip, once | $9.99 | ₹935 | ₹299 | **₹449** | 52% |
| Founding offer, first year | $39 | ₹3,650 | none | **₹1,749** | 52% |

With the old numbers, buying once in India was cheaper than one month, while in dollars it was dearer. All of it stays [Guessing] until someone pays. The discount is a choice, not a fact: no discount at all is also an honest option, and the payment test can tell. The $6 and ₹249 in `REVENUE_PLAN.md` are older and no longer hold.
