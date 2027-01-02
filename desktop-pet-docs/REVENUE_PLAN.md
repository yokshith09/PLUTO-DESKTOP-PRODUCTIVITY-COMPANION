# How Pluto can earn money

*Written 2026-12-29 at the owner's request ("I need revenue from Pluto, help me achieve it", and an idea around context other than the ones already proposed). A proposal; nothing here is decided or built. Tags: [Certain], [Likely], [Guessing]. Prices of others were read that day from search results, not from their checkout pages.*

> **2026-12-30:** the prices and the order of work here are replaced by [`BUSINESS_MODEL.md`](BUSINESS_MODEL.md), after the owner made a private memory for AI tools the end goal. Two corrections: Rize's plan *with client reports* costs $28.99 a month, not $13 (that is the plan without them); and the website does not promise that nothing free becomes paid (it says Pluto today is free). It is still advised.

## Uncomfortable part first

1. **Pluto's problem is not a missing paid feature. It is that too few people use it.** [Likely] No plan turns a few dozen installs into an income. A rule of thumb for desktop software is 2-3 paying people per 100 active ones [Guessing], so $1,000 a month at about $4 each needs around 10,000 active people. The other way is a smaller group that pays more.
2. **Characters will not pay the bills.** Bongo Cat, for a time one of the most played things on Steam, sells cosmetics. Its maker said it earned about $4,050 in April 2025 and $2,800 by late June, and that it loses money. [Likely, [reported by Dexerto](https://jamtest.dexerto.com/gaming/one-of-steams-most-popular-games-is-actually-losing-the-devs-money-3220149) and [PC Gamer](https://www.pcgamer.com/gaming-industry/game-development/top-10-steam-game-bongo-cat-is-actually-losing-us-money-says-dev-which-is-fine-because-its-been-great-for-business-before-we-knocked-on-50-doors-now-they-are-coming-to-us)] The pet is why people come and tell a friend. That is worth a lot; it is not the product you charge for.
3. **Students are the wrong people to charge first.** They like Pluto, and they have the least money. Keep them free: they are the ones who spread it.
4. **An unsigned installer that Windows warns about, and a freeze that isn't confirmed fixed, cost more sales than any feature brings.** [Likely]

## The idea: context for *you*, not for the AI

Everybody is building memory for AI tools. Supermemory, Vilix, Mnemoverse, Membase and others already sell it for about $19-29 a month, several with free plans. ([comparison](https://dev.to/abhi_a_c8c6d876c38861c9ee/best-mcp-memory-servers-for-teams-in-2026-context-cloud-vs-mem0-vs-basic-memory-vs-claude-mem-vs-36f1)) That is a crowded place to start with no name.

The person with the bad memory is the one who comes back to a project after four days and spends twenty minutes finding their place.

### Pluto **Resume**

> You click the pet and choose *Client A*. Pluto opens the folder, the documents and the pages you use for it, and says: "Last time, Thursday, 1 h 40. You finished the login form. Open: the email check. The meeting with them is at 15:00. Claude Code is still waiting for you in this project."
> When you leave, it asks one question: "Where did you stop?" You type six words. That is all.

And the second half, which is what people pay for:

### Pluto **Worklog**

> Friday, one button: a clean page for the client. Days, hours, what was done, taken from the same record. You correct it, then export PDF or CSV. No screenshots, nothing uploaded.

**Why this and not the others**

| | Resume + Worklog | AI memory (option D) | Control tower for agents (option C) | Computer use |
|---|---|---|---|---|
| Who pays | Freelancers and consultants with 2-6 clients; the hours are money | Heavy AI users | Developers with several agents | Everyone, in theory |
| Do they pay today? | Yes: Rize costs about $13 a month, $10 on a yearly plan ([pricing](https://rize.io/pricing), [review](https://makerstack.co/reviews/rize-review/)) | Some; many free choices | Unproven | Large companies give it away |
| Needs a server or an AI bill | **No** | Maybe | No | Yes |
| How much of it Pluto has | Time by app and site, project spaces, launch sets, tasks, meetings, notes, git watcher, waiting chats | MCP server | Waiting chats, approvals, spend | Nothing |
| Biggest risk | Knowing which project an hour belongs to | No one notices you | Claude Code and Cursor add it themselves | It deletes something |

It also joins the parts Pluto already has into one sentence: **"Pluto remembers where you were."** Today the website lists fifteen features and no reason to pay.

**What it can't do, honestly**
- On Windows, Pluto can read the address only of the tab in front, not of the others (`src-tauri/src/tabs.rs`). So Resume opens the pages *you* pin to a project, not "every tab you had". Bringing back every tab would need a browser extension.
- Pluto does not store window titles, on purpose. So it can't guess the project from the title. It uses the project you picked, the folder, the git repository and the sites you pinned, and shows unassigned time for you to sort. If sorting takes over two minutes a day, people will stop. **This is the thing to test first.**
- It is a record you can edit, not proof. Don't sell it as proof.

## What to charge

| | Price | What |
|---|---|---|
| **Free, for ever** | 0 | Everything in Pluto today, the five characters, two projects in Resume |
| **Pluto Pro** | **$6 a month or $48 a year**; lower in India, about ₹249 a month (older; now $9 and ₹399, `BUSINESS_MODEL.md`) | Unlimited projects, Worklog with export, longer history. AI later at a higher price, because it costs money each time |
| **Founding offer** | **$39 once**, first 200 people, Pro for good (without AI) | Cash now, and 200 people who will tell you what is wrong. At most $7,800 before fees and tax |

- Half of Rize's price: you have no name yet. All prices are [Guessing] until someone pays.
- Nothing free today becomes paid.
- A licence key that works offline, no account. Someone will copy it; ignore that until it matters.
- **Taking payments:** a seller of record, which handles tax in each country. [Dodo Payments](https://dodopayments.com/compare/dodopayments-vs-paddle) aims at Indian sellers and [Paddle](https://dodopayments.com/blogs/paddle-vs-lemon-squeezy/) charges about 5% + 50 cents. Lemon Squeezy is reported to be closing (one source, a competitor; check). You need to open that account yourself, and an accountant should look at the tax.

**What it adds up to** [Certain, arithmetic on guessed prices]: at $48 a year, about $45 after fees, $1,000 a month takes about 265 people paying each year. With 2.5% paying, that is about 10,600 active users. With 10% of *freelancers who track time* paying, about 2,650. That is the reason to aim at them.

## Ninety days, with a point to stop

| Days | Do | Go on only if |
|---|---|---|
| 1-10 | Confirm the freeze fix on your PC. Buy code signing. Deploy the waitlist (`server/README.md`). Read the dashboard: how many installs are still active in week 2? | Week-2 use is 20% or more. If not, stop here and fix that: a paid plan on top of an app people leave earns nothing |
| 5-20 | Talk to **10 freelancers**. Ask how they billed last week, and see what they do. Do not show Pluto until the end | 5 of 10 describe this problem before you name it |
| 15-30 | **Do it by hand first.** For 5 of them, make the Friday page yourself from what Pluto already exports | 3 of 5 ask for it again the next week |
| 25-35 | Put the founding offer on the Pricing page with the price on the button. Refund anyone unhappy | **20 people pay in 3 weeks.** Fewer than 10: the idea or the price is wrong, go back to the interviews |
| 30-75 | Build Resume and Worklog. Smallest version first: pinned pages and files, "where did you stop?", project hours, PDF and CSV | Works on your own two projects for a week |
| 75-90 | Launch: Product Hunt, r/freelance, the nine characters as the reason to share, invites on | |

The waitlist form asks "What would you want most?" with these two choices first. One caution: people tick boxes easily. **A payment is the only real answer.**

## Where the other ideas go

- **Characters and invites:** growth, not income. Every two friends who use Pluto for three days unlock one for you; each friend gets one for joining.
- **Control tower for agents:** keep improving, free. It is what gets developers to talk about Pluto, and developers also freelance.
- **Shared AI memory:** half exists already through MCP. Offer it inside Pro, don't lead with it.
- **Pluto's own AI:** a second step, "write the summary for me" in Worklog. It is a clear use, a short text, and cheap.
- **Computer use:** no. Reasons in `FREEFALL_STUDY.md`.
- **Donations:** a link costs nothing and earns about nothing.

## Decisions for the owner

1. Freelancers first, yes or no? Everything else follows from it.
2. The founding offer: price, and whether "for good" is fine with you.
3. Which seller of record (your account, your bank).
4. Code signing: pay for it now? I'd say yes, before any offer.
