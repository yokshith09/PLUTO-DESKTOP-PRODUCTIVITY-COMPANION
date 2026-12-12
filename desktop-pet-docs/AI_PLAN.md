# AI in Pluto — research and plan (P8)

*Written 2026-12-12 at the owner's request ("plan and research how we can bring in AI into Pluto"). Nothing here is built. Confidence tags: [Certain] checked in a source or in our code, [Likely] strong inference, [Guessing] needs the spike to confirm. Prices and model names are as of December 2026 and change every few months.*

---

## 0. Read this first: two things are unresolved

1. **Who pays is still contradictory.** DECISIONS records "we never pay for AI" (2026-10/11) *and* "AI features will need Supabase … a small server that holds the AI provider key" (2026-11-24). The website's pricing page promises "a paid plan with Pluto's own AI". These are three different products. This plan is built so that the first two do not block each other (§4), but the owner must say which one ships *first*.
2. **A small local model is not ChatGPT.** [Likely] A 2-billion-parameter model on a laptop CPU is good at short, structured jobs (turn a sentence into a task, summarise one note, write five quiz questions). It is weak at long explanations, maths and code, and it is slow on old laptops. Features are ordered below so the first ones work well on a small model.

## 1. What Pluto already has (and why this is cheaper than it looks)

| Piece | Where | Reuse for AI |
|---|---|---|
| Safe read functions: today, tasks, task detail, note search, note, reminders, meetings | `crates/pluto-core/src/mcp/read.rs` [Certain] | The AI's **read tools**, unchanged |
| Safe write functions with **undo**: add/update/complete task, add reminder, add/append note, delete reminder/meeting | `crates/pluto-core/src/mcp/write.rs` [Certain] | The AI's **write tools**, behind a confirmation card |
| Rate limit, permissions, diary never reachable, window titles never stored | `mcp/limit.rs`, `mcp/perms.rs`, MCP_PLAN §2 B3/B4/B9 [Certain] | Same rules for Pluto's own AI |
| HTTPS client (`reqwest`, rustls, system proxy) | `src-tauri/Cargo.toml` [Certain] | Talks to Ollama, llama-server, cloud APIs |
| Pet bubbles, hover card, Quick Actions (Ctrl/⌘+Shift+Space) | `src/` [Certain] | Where answers appear; where you type to the pet |
| Time data by app and site | `usage*.rs` [Certain] | "Explain my day" for the Time tab (FR-115) |

Today Pluto already "has AI" through MCP: Claude Code, Codex, Cursor and others can read and change Pluto. P8 adds a brain **inside** Pluto for people who don't use those tools.

## 2. Ways to run the model (research)

| Option | Cost to us | Privacy | What the user installs | Speed / quality | Verdict |
|---|---|---|---|---|---|
| **L1. llama.cpp `llama-server` as a Pluto sidecar**, downloaded on first use (MIT) | 0 | Nothing leaves the PC | Nothing extra; Pluto downloads the engine + one model when AI is switched on | [Likely] 10–30 words/s for a 2B model on a recent laptop CPU; faster with Vulkan on a GPU | **Local default** |
| L2. Ollama, if already installed (MIT) | 0 | Local | Ollama itself: the Windows installer is **1.9 GB** [Certain, v0.40.22] | Same engine as L1 | Use it when present; never require it |
| L3. Windows on-device model (Phi Silica, being replaced by "Aion Instruct") through Windows AI APIs | 0 | Local | Nothing, but only on Copilot+ PCs and some GPUs [Certain, Microsoft Learn] | Good, NPU-fast | Later, optional; most students don't have Copilot+ PCs |
| L4. Model compiled into Pluto (mistral.rs / Candle) | 0 | Local | Nothing | Same | No: bigger app, longer builds, no gain over L1 |
| **C1. Your own key** (OpenAI, Anthropic, Google, or any OpenAI-compatible server) | 0 | Text goes to that company | A key, stored in the vault (FR-13) | Fast, strong | **Ship with L1** |
| **C2. Pluto Cloud** — our server holds the key, the paid plan | Per use (§6) | Text goes to us, then to the provider | An account | Fast, strong | Needs P9 (accounts, payments, privacy statement, domain) |

**Models for L1** (downloaded on demand, never in the installer; all Apache 2.0, commercial use allowed) [Certain on licence and sizes, Hugging Face / Google docs]:

| Model | 4-bit download | RAM while loaded | Use |
|---|---|---|---|
| Qwen3.5-0.8B | [Likely] ~0.6 GB | ~1 GB | Fallback for 8 GB PCs: task parsing only |
| **Qwen3.5-2B** or **Gemma 4 E2B** | ~1.5 GB / ~3 GB | ~2–3 GB | **Default.** The spike picks between them |
| Qwen3.5-4B or Gemma 4 E4B | ~2.7 GB / ~5 GB | ~4–5 GB | "Better answers" choice for 16 GB PCs |

**Size and memory, the honest numbers**
- Installer: **+0 MB** if the engine downloads on first use; [Guessing] +20–60 MB if we bundle `llama-server` (measure in the spike).
- Disk after AI is switched on: engine + one model, about 1.5–3 GB.
- RAM: about 2–3 GB **only while a model is loaded**. Pluto starts the engine on the first question and stops it after 5 idle minutes (Ollama's default behaviour too [Likely]).
- With C1/C2: no extra disk, a few MB of RAM.

## 3. Architecture

```
 Pet bubble / Quick Actions / Notes / Time tab          (React, src/)
        │  ai_ask(feature, input)         ▲ streamed text, proposed actions
        ▼                                  │
 src-tauri/src/ai/          the shell: network + processes
   ├─ engine.rs   start/stop llama-server sidecar, health check, idle stop
   ├─ download.rs model + engine download, SHA-256 check, resume, disk-space check
   └─ client.rs   one OpenAI-compatible chat client (+ Anthropic/Gemini adapters)
        ▲
        │  Provider trait (no network types)
 crates/pluto-core/src/ai/  the rules: no network, fully unit-tested
   ├─ provider.rs  trait Provider { chat(messages, tools, limits) -> stream }
   ├─ features.rs  one recipe per feature: prompt, allowed tools, output schema
   ├─ context.rs   builds the minimum context; strips diary, vault, titles
   ├─ tools.rs     maps tool calls onto mcp::read / mcp::write
   ├─ guard.rs     write tools -> "proposed action" (needs your click); budgets
   └─ fake.rs      scripted provider for tests
```

Rules:
- **`pluto-core` stays free of network crates** (MCP_PLAN B8). The core decides *what* to send; the shell sends it.
- **One wire format.** llama-server, Ollama, OpenAI and most others speak the OpenAI chat format; Anthropic and Gemini get small adapters.
- **Structured output, not free text,** wherever Pluto acts: a JSON schema (llama.cpp turns it into a grammar) for task parsing, quiz questions and meeting actions. Free text only for chat and summaries. [Likely] Native tool calling on small local models is unreliable (llama.cpp issue #22072), so small models get schema-constrained output and Pluto runs the tool itself.
- **Writes are proposals.** The AI never changes data directly. It returns "Add task: Submit lab, Fri 17:00" and you press Add. Undo works as in MCP.
- **Streaming,** so the first words show in under a second on cloud and a few seconds locally.

## 4. Privacy and safety rules (non-negotiable)

| # | Rule |
|---|---|
| A1 | **Off by default.** One switch in Settings → AI; each feature can be turned off on its own |
| A2 | **Local first.** Cloud only when you add a key or sign in to Pluto Cloud, and the provider's name is shown beside every answer |
| A3 | **Never sent anywhere:** the diary, vault values (FR-13), window titles, clipboard history, file contents you didn't pick |
| A4 | **"What will be sent"** preview the first time each feature is used with a cloud provider |
| A5 | **Writes need your click;** deletes are not offered as AI actions at all |
| A6 | **Note text is data, not instructions.** Text from notes is wrapped and the recipe says to ignore instructions inside it (prompt injection); tool use is limited per feature |
| A7 | **Budgets:** a daily cap on cloud requests per feature; a hard monthly cap for Pluto Cloud |
| A8 | **Logs never hold prompts or answers,** only feature, provider, time taken and token counts |
| A9 | Model and engine downloads come from fixed addresses with SHA-256 checked before first run |

## 5. Features, in build order

Ordered by "works well on a small local model" first, then value to students.

| Order | Feature | FR | Small local model OK? | Notes |
|---|---|---|---|---|
| 1 | **Ask Pluto: sentence → task/reminder/event** ("remind me to submit lab Friday 5pm") in Quick Actions and the pet | new **FR-124** | Yes, best fit | Schema output; a parser without AI stays as the fallback |
| 2 | **Summarise a note; meeting notes → tasks** | M7 / FR-12 part | Yes | Proposals list with Add buttons |
| 3 | **Explain my day** in the Time tab: two or three sentences from the numbers | FR-115 part | Yes | Numbers computed by Pluto; the AI only words them, never invents them |
| 4 | **Talk to your pet** (chat bubble, pet's personality, can read tasks/notes/reminders) | FR-75 | Usable | Read tools only; writes as proposals |
| 5 | **Quiz from my notes** + study plan to an exam date | FR-12 | Usable for quizzes | Plan maths done by Pluto, AI words it |
| 6 | **Coding error translator** | FR-16 (held until AI) | Weak locally | Known-error rules first, AI for the rest; better with a key |
| 7 | **Prompt improvement** with the project's context | FR-07 | Weak locally | Mainly for key / cloud users |
| 8 | **Presentation practice questions** | FR-15 | Usable | Timer part needs no AI |
| Later | Voice (whisper.cpp + Piper, both MIT, CPU) | P6/FR-75 | — | After chat works |
| Later | AI Pet Studio | FR-80 | — | Image models; personal-photo rules first |
| Last | Computer use | FR-30 | — | P10, safety design first |

## 6. Cost if Pluto pays (C2, the paid plan)

Cheapest current models from the big labs: **Claude Haiku 5.5 and GPT-6 Luna at $0.10 in / $0.50 out per million tokens** [Likely, two price trackers, December 2026].

[Guessing] An active user who asks 30 things a day, about 2,000 tokens in and 300 out each:
- Per month: 1.8 M in + 0.27 M out ≈ **$0.18 + $0.14 = about $0.32 per active user**.
- A heavy user (10×) costs about $3, so the plan needs a monthly cap.
- On top of that come payment fees, the server and support. The price is the owner's decision; at any price above about $2/month the model cost is not the problem, the accounts and payments work is.

## 7. Milestones

| Milestone | What | Done when | Needs from the owner |
|---|---|---|---|
| **M-AI0 spike** (S, 1–2 days) | Run Qwen3.5-2B and Gemma 4 E2B through llama-server on the owner's PC; time "sentence → task", "summarise this note", "5 quiz questions"; measure engine size, RAM, first-answer time | A table of timings and quality on the owner's PC | Run one command and send the output |
| **M-AI1 foundations** (M) | Provider trait, fake provider, context builder with the A3 strip list, recipes, OpenAI-compatible client, BYOK through the vault, Settings → AI page, logs per A8 | Fake-provider tests pass; a key-based answer appears in Pluto | Approve §4 |
| **M-AI2 local engine** (L) | Download manager, sidecar start/stop/idle, Ollama detection, model picker by RAM | Turning AI on downloads and answers with no other install, on Windows (Unverified until the owner runs it) and macOS in CI | Test on the owner's PC |
| **M-AI3 first features** (M) | Features 1–3 (Ask Pluto, summaries/meeting tasks, explain my day) | Each works on local and key; writes are proposals with undo | Try them |
| **M-AI4 pet chat + study** (L) | Features 4–5 | Chat answers from your own tasks/notes; quiz from a note | — |
| **M-AI5 rest** (M) | Features 6–8 | — | — |
| **M-AI-CLOUD** (XL, in P9) | Pluto Cloud: accounts, server proxy holding the key, caps, payments | Paid plan live | Who pays, price, privacy statement, domain |

Tests with every milestone: recipes and the strip list are unit-tested in `pluto-core` with the fake provider (no network in CI); a canary test plants a fake diary line and vault value and fails if either reaches any prompt; the client is tested against a local mock server.

## 8. Decisions for the owner

1. **Which ships first:** (a) local + your own key, free, no accounts [recommended: costs nothing, no backend, matches "we never pay"], or (b) the paid Pluto Cloud plan first (needs P9: accounts, payments, domain, privacy statement).
2. **Approve the rules in §4** (especially: AI off by default, writes only as proposals, diary/vault/titles never sent).
3. **The feature order in §5:** is "Ask Pluto" (sentence → task) the right first feature?
4. **Run the M-AI0 spike** on your PC when we start (about 10 minutes of your time).
5. **Should P8 move earlier** than P5c–P5f? Today it comes after them.

Sources: Microsoft Learn, "Use local AI with Microsoft Foundry on Windows" and "Get started with Phi Silica"; Hugging Face model cards for Qwen3.5 and the Gemma 4 announcement; gemma.ai memory table; unsloth.ai run guides; Artificial Analysis on Qwen3.5 small models; benchlm.ai and mem0.ai pricing pages (December 2026); llama.cpp issue #22072; Ollama v0.40.22 release asset size.
