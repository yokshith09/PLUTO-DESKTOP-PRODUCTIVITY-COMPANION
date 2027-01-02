"""Build the website's HTML pages from one shared head, header and footer.

Run from the repository root: python3 scripts/site-pages.py
Each page's own content lives in scripts/site-pages/<name>.html (not deployed); the finished pages
are written to website/<name>.html and committed, so the site itself needs no build step.
"""
from __future__ import annotations

import html
import json
import re
import shutil
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BODIES = ROOT / "scripts" / "site-pages"
OUT = ROOT / "website"
# The version people can download now (the newest GitHub release that isn't a draft). Change it when a
# release is published, then run this script; src/website.test.ts fails if a page names another version.
VERSION = "0.7.4"
# Approved characters that are not in the app yet, in the order the page shows them. Their words come
# from the briefs; the pictures are made by scripts/site-coming.py.
# In the order invites unlock them: the owner's own numbers (a test compares it with the app and the server).
COMING = [("collection-1", i) for i in ("linklings", "patch", "glitchbit", "scrib", "zip", "puddle", "mushi", "jelli", "astro")] + [
    ("collection-2", i) for i in ("gilly", "lumi", "waddles", "prickles", "ember", "sunny", "moony", "echo", "mallow", "nib", "wobble")]
FEW = ("waddles", "patch", "ember", "jelli", "moony", "mushi")

# The payment test (M-PROOF, desktop-pet-docs/PAID_USE_CASE.md). Owner: fill in BOTH payment links
# and the date together, then run this script. Until then the page exists but nothing links to it,
# search engines are told to skip it, and nobody can pay. The prices are on the payment company's
# page too: they must be the same there.
PAY = {"limits": "", "worklog": ""}
READY_BY = ""  # the day both are promised for, e.g. "2027-04-30"; refund everybody if it is missed


def selling(pay: dict[str, str] | None = None, ready_by: str | None = None) -> bool:
    """Whether the offers are open. Half-filled settings stop the build: never take money without a date."""
    pay = PAY if pay is None else pay
    ready_by = READY_BY if ready_by is None else ready_by
    filled = [bool(v) for v in pay.values()] + [bool(ready_by)]
    if not any(filled):
        return False
    if not all(filled):
        raise SystemExit("Early offers: fill in both payment links and READY_BY, or none of them.")
    if any(not re.fullmatch(r"https://[^\s\"<>]+", v) for v in pay.values()):
        raise SystemExit("Early offers: a payment link must start with https://")
    date.fromisoformat(ready_by)
    return True


def early(body: str) -> str:
    """The early offers page: with Buy buttons when open, and plainly not for sale before that."""
    if selling():
        d = date.fromisoformat(READY_BY)
        when = f"{d.day} {d.strftime('%B %Y')}"
        buy = {k: f'<a class="btn" href="{html.escape(v)}" data-offer="{k}" rel="noopener">Buy early</a>' for k, v in PAY.items()}
        note = f"<b>Neither is ready yet.</b> Both are promised for {when}. If yours isn't there by then, or we stop building it, you get all your money back without having to ask."
    else:
        buy = {k: '<p class="fine">Not for sale yet.</p>' for k in PAY}
        note = '<b>Neither is ready, and neither is for sale yet.</b> The delivery date will stand here first. <a href="pricing.html#waitlist">Join the waitlist</a> to hear about it.'
    # Counted only while it is open: that is also when the privacy page says so.
    count = f' data-offer-count="{COUNTER}/v1/offer"' if selling() else ""
    return body.replace("{{COUNT}}", count).replace("{{NOTE}}", note).replace("{{BUY_LIMITS}}", buy["limits"]).replace("{{BUY_WORKLOG}}", buy["worklog"])


# name: (title, description, body class, nav key)
PAGES = {
    "index": ("Pluto: a desktop pet for your tasks, focus and time",
              "Pluto is a small desktop companion that keeps your tasks, focus, time and notes in one place. Free for Windows and macOS, with no account. Everything stays on your computer.",
              "home", ""),
    "features": ("Features: Pluto",
                 "Everything Pluto does today: your day in one view, focus, time tracking, notes, projects, a private diary, and the companion itself. Plus what is coming next.",
                 "page", "features"),
    "characters": ("Pet library: Pluto",
                   "Meet the five companions: Pluto the bear, Mochi, Pip, Bolt and Ghosty. See every move, and dress them up with nine accessories and six outfits.",
                   "page", "characters"),
    "assistants": ("Assistants: Pluto",
                   "Pluto works with Claude Code, Codex, Cursor, OpenCode and other coding assistants: they read your day and add tasks, and the pet tells you when a chat finishes or needs you.",
                   "page", "assistants"),
    "pricing": ("Pricing: Pluto",
                "Pluto is free today, with no account. A paid plan is being planned; join the waitlist.",
                "page", "pricing"),
    "early": ("Early offers: Pluto",
              "Two things we could build next for people who work with AI coding tools. Neither is ready. Tell us which one is worth your money.",
              "page", ""),
    "privacy": ("Privacy: Pluto",
                "Pluto keeps your day on your computer: no account, your tasks, notes and diary never uploaded, a diary locked with your password. Here is exactly what it stores, what it reads and what it goes online for.",
                "page", "privacy"),
    "download": ("Download Pluto",
                 "Download Pluto for Windows or macOS. Free, no account. How to install it and what to expect the first time you open it.",
                 "page", "download"),
    "help": ("Help: Pluto",
             "Help with Pluto: installing it, a pet that disappeared, time that isn't counted, a forgotten diary password, moving to a new computer, and how to write to us.",
             "page", "help"),
    "404": ("Page not found: Pluto", "This page drifted out of orbit.", "page", ""),
}

NAV = [("features", "Features"), ("characters", "Pet library"), ("assistants", "Assistants"), ("pricing", "Pricing"), ("privacy", "Privacy"), ("help", "Help")]

COLOURS = [
    ("periwinkle", "Periwinkle", "oklch(0.52 0.19 262)"),
    ("indigo", "Twilight Indigo", "oklch(0.5 0.2 275)"),
    ("ultraviolet", "Ultraviolet", "oklch(0.5 0.22 295)"),
    ("amethyst", "Midnight Amethyst", "oklch(0.52 0.21 288)"),
    ("copper", "Copper", "oklch(0.53 0.15 48)"),
]

# Where people write to us (owner 2027-01-02).
MAIL = "pluto.desktop@gmail.com"
RELEASES = "https://github.com/yokshith09/PLUTO-DESKTOP-PRODUCTIVITY-COMPANION/releases/latest"
# Download buttons go through the counting server (server/, owner's Cloudflare account): it counts
# the click, then sends the installer itself (no GitHub page in between).
COUNTER = "https://pluto-api.desktop-productivty.workers.dev"
DL_WINDOWS = f"{COUNTER}/d/windows"
DL_MAC = f"{COUNTER}/d/mac"


# What the privacy page says once the offers page is open and counted.
OFFERS_PRIVACY = '''      <div class="prose-block" id="offers" data-reveal>
        <h2>The early offers page</h2>
        <p>Our server counts how often <a href="early.html">that page</a> is opened and how often each Buy button is pressed: one number per day, with no cookie, no address and nothing about who it was. Buying happens on the payment company's own page; your card details never reach us.</p>
      </div>

'''

EARLY_LINK = '''
    <p class="early-link" data-reveal>Working with Claude Code or Codex? <a href="early.html">Two things you can buy early</a>.</p>
'''


def header(current: str) -> str:
    links = "\n".join(
        f'        <a href="{key}.html"{" aria-current=\"page\"" if key == current else ""}>{label}</a>' for key, label in NAV
    )
    swatches = "\n".join(
        f'        <label title="{name}"><input type="radio" name="colour" value="{key}" aria-label="{name}"{" checked" if key == "periwinkle" else ""}><span style="--sw: {sw}"></span></label>'
        for key, name, sw in COLOURS
    )
    return f'''  <header class="top">
    <a class="brand" href="index.html" aria-label="Pluto home"><img src="icon.png" alt="" width="32" height="32"><span>Pluto</span></a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav"><span aria-hidden="true"></span><b class="sr">Menu</b></button>
    <nav id="site-nav" aria-label="Main">
      <div class="nav-links">
{links}
      </div>
      <fieldset class="colours" id="colours">
        <legend>Colour of this page (the same five colours as the app)</legend>
{swatches}
      </fieldset>
      <a class="btn btn-small" href="download.html"{" aria-current=\"page\"" if current == "download" else ""}>Download</a>
    </nav>
  </header>'''


FOOTER = f'''  <footer class="foot">
    <div class="foot-brand">
      <p class="foot-name"><img src="icon.png" alt="" width="28" height="28"> Pluto</p>
      <p>Small companion. Big universe.</p>
    </div>
    <nav class="foot-links" aria-label="More">
      <a href="features.html">Features</a>
      <a href="characters.html">Pet library</a>
      <a href="assistants.html">Assistants</a>
      <a href="pricing.html">Pricing</a>
      <a href="pricing.html#waitlist">Paid plan waitlist</a>
      <a href="privacy.html">Privacy</a>
      <a href="download.html">Download</a>
      <a href="help.html">Help</a>
      <a href="mailto:{MAIL}">Email us</a>
    </nav>
    <p class="foot-small"><img src="swayam-krushi-labs.png" alt="" width="22" height="22" loading="lazy">© 2026–2027 Swayam Krushi Labs</p>
  </footer>'''


def coming(ids: tuple[str, ...] | None = None) -> str:
    items = []
    for folder, i in COMING:
        if ids and i not in ids:
            continue
        b = json.loads((ROOT / "desktop-pet-docs/design" / folder / f"{i}.json").read_text(encoding="utf-8"))
        kind = html.escape(b["kind"][0].upper() + b["kind"][1:])
        special = "" if ids else f"<i>Special: {html.escape(b['special']['name'])}</i>"
        # Its own special, played on the card: the eight frames of the pack itself (site.js, newFriends).
        shutil.copyfile(ROOT / "packs" / i / "special.webp", OUT / "coming" / f"{i}-move.webp")
        name = html.escape(b["name"])
        number = "" if ids else f"{len(items) + 1}. "
        items.append((i, f'        <li><button type="button" class="pic" data-move="coming/{i}-move.webp" aria-label="Watch {name}: {html.escape(b["special"]["name"])}"><img src="coming/{i}.webp" alt="" width="220" height="220" loading="lazy" decoding="async"></button><b>{number}{name}</b><span>{kind}</span>{special}</li>'))
    if ids:
        items.sort(key=lambda x: ids.index(x[0]))
    return "\n".join(x[1] for x in items)


def page(name: str) -> str:
    title, desc, body_class, current = PAGES[name]
    body = (BODIES / f"{name}.html").read_text(encoding="utf-8").rstrip() + "\n"
    body = body.replace("{{MAIL}}", MAIL).replace("{{COUNTER}}", COUNTER).replace("{{RELEASES}}", RELEASES).replace("{{DL_WINDOWS}}", DL_WINDOWS).replace("{{DL_MAC}}", DL_MAC)
    body = body.replace("{{VERSION}}", VERSION).replace("{{COMING}}", coming()).replace("{{COMING_FEW}}", coming(FEW))
    if name == "early":
        body = early(body)
    body = body.replace("{{EARLY_LINK}}", EARLY_LINK if selling() else "").replace("{{OFFERS_PRIVACY}}", OFFERS_PRIVACY if selling() else "")
    robots = '\n  <meta name="robots" content="noindex">' if name == "early" and not selling() else ""
    planet = '\n  <script src="planet.js" type="module"></script>' if "<canvas" in body else ""
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{desc}">
  <meta name="theme-color" content="#151c33">{robots}
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="shots/today.webp">
  <link rel="icon" href="favicon.png">
  <link rel="preload" href="fonts/unbounded-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="styles.css">
  <script src="site.js" defer></script>{planet}
</head>
<body class="{body_class}">
  <a class="skip" href="#main">Skip to content</a>

{header(current)}

  <main id="main">
{body}  </main>

{FOOTER}
</body>
</html>
'''


if __name__ == "__main__":
    selling()  # stops here if only some of the offer settings are filled in
    for name in PAGES:
        (OUT / f"{name}.html").write_text(page(name), encoding="utf-8")
        print("wrote", f"website/{name}.html")
