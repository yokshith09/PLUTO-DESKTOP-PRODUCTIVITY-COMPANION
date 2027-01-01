# The owner's list of 2026-12-31

*Everything asked for in one message, so nothing gets lost. Each line has a definition, a "done when", and its state. Tick it here first, then in `FEATURE_STATUS.md`. States: Not started, In progress, Built (code and tests, not yet watched on a real PC), Planned (a plan is written), Dropped, On hold.*

**Order:** this list first. Then phase PM (Memory and Pro). P6, P7 and P8 wait.

## Asked for

| # | What the owner asked | What it means | Done when | State |
|---|---|---|---|---|
| 1 | "merge the PR" | Pull request 10 into `main` | Merged | **Done 2026-12-31** (`9eb2dc5`) |
| 2 | "any other direction … a real use case that people actually pay for, go find it" | Research with evidence of payment, not of interest: what people buy today, at what price, and which of it Pluto is close to | A ranked answer with sources, one recommendation, and what would prove it wrong | **Done**: `PAID_USE_CASE.md`. Waits for the owner's yes or no to the test |
| 3 | "I agree with the business plan you gave" | `BUSINESS_MODEL.md` is accepted: free searches what is still on the computer, Pro keeps it; $9 or ₹399; $39 founding offer | Recorded in `DECISIONS.md` | **Done** |
| 4 | "complete the characters part: build them, make them move" | All twenty approved characters, each with the nine regular rows and one special of its own, as packs in the app | 20 packs pass `pack.py check`, are in the installer, play in the app, and have been looked at row by row | **Built**, Unverified on a real PC. Eleven are in the installer, nine wait for the invites page. Axie needs a new name first |
| 5 | "make this a highly reusable and accurate skill" | A new character goes from a brief to a finished pack with commands anyone can run, with checks that catch mistakes | The skill made all twenty with the same commands; its tests pass | **Done** (the tests run in CI) |
| 6 | "Hours tab in a project: do this" | A tab on a project's page: time spent on it, by day and week, from what Pluto already records | Numbers have tests; empty and dark states work | **Built**, Unverified. Counts the focus timer on the project's tasks, nothing guessed |
| 7 | "one research agent: can we put this into the Microsoft Store, I heard Microsoft handles signing free" | Cost, account type, which package kind gets free signing, and which Pluto features the Store's rules would break | A yes or no with sources, a list of blockers, steps for the owner | **Done**: `MICROSOFT_STORE.md`. Yes, after changes; free signing is only for one package kind |
| 8 | P5c Updates and reliability | FR-27 clean shutdown and restart, FR-36 automatic updates with Pluto's own key, FR-35 what's new | See `ROADMAP_2026-12.md`, P5c | **Built**, Unverified. Updates stay off until the owner makes the key (`UPDATES.md`) |
| 9 | PT Time analytics | FR-115: a Time tab that explains itself | See `ROADMAP_2026-12.md`, Time analytics | **Built**, Unverified |
| 10 | P5e Developer workspace | FR-14 setup checklist, FR-118 environment templates, FR-13 encrypted vault, FR-119 rotation reminders | See `ROADMAP_2026-12.md`, P5e; the vault's canary tests pass | **Built**, Unverified. Read `VAULT_THREAT_MODEL.md` before putting a real key in |
| 11 | P9 Online: "prepare a plan to build and complete this section" | Sign-in for friends, study groups, sharing characters and group projects, and to know how many people use Pluto | `ONLINE_PLAN.md` with milestones, data list, privacy wording, costs | **Planned**: the plan is written; building waits for the owner's answers in it |

## Dropped (owner, 2026-12-31)

- More than one pet at once.
- Commit dots per project.

## On hold (owner, 2026-12-31)

- **P6 Voice**, **P7 Reach** (Linux, Hindi and Telugu).
- **P8 Pluto's own AI.** When it is built it belongs to the paid plan, and it must work with models on the user's own computer.

## After this list

**PM Memory and Pro**, in the order in `BUSINESS_MODEL.md`.

## Where the message pulls in two directions

| Point | Why it matters | How it is handled until the owner says otherwise |
|---|---|---|
| Sign-in, a count of users, and "we don't take or track any data" | A sign-in *is* data: an account name at least. The sentence would be untrue, and an untrue privacy claim is worse than none | The app stays fully usable without an account. The plan (#11) lists exactly what the server stores and says that sentence instead |
| P8 is "included in the paid plan" and also "hold for now" | It can't be both now | On hold; marked as Pro for later |
| "Hours tabs in a project" | The old line was "Exams, Questions and Hours tabs" | Only Hours is built. Exams and Questions stay not started |
| The vault (#10) was waiting for the owner's yes to its design | It holds real passwords and keys | Built to the design of 2026-12-12 in `ROADMAP_2026-12.md`; the owner reads that page before relying on it |

## Rules that hold for everyone working on this

- No version bump and no release build without the owner's yes.
- Nothing is "Complete" until someone has watched it on a real PC; until then it is "Built, Unverified".
- Keys and passwords (update signing key, server keys) are made by the owner and never pass through Claude or this public repository.
