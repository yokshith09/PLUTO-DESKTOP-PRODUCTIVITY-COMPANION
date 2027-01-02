# Can Pluto go into the Microsoft Store?

*Checked 31 December 2026 against the code at `0a44dd5`. Built since: see the next section.*

## Built on 2 January 2027 (owner: "we will submit to Microsoft Store")

All eight "must" rows below are in the code. The website copy and the Store copy are the same program: Pluto asks Windows while running whether it was installed as a package (`src-tauri/src/store.rs`).

| Need | How it works now |
|---|---|
| Your data | The Store copy keeps its data in its own folder. Its first start copies everything from the website copy (notes, tasks, characters, vault) and leaves the original alone. After that the two don't share anything, so **keep only one** |
| Assistants and git hooks | They get a fixed command that stays the same after an update. After moving from the website copy, press Connect once for each assistant |
| Settings files in AppData (Claude app, VS Code) | An existing file is changed where it is. If there is none yet, Pluto says so and shows the text to paste, instead of claiming it is connected |
| Open at login | Uses the package's own start-up task. If you switched it off in Task Manager, only you can switch it on again |
| Version | One major higher in the Store: 0.8.0 is 1.8.0.0 there |
| Package | `.github/workflows/store.yml` and `scripts/store/`. Made with Windows' own MakeAppx, not `winapp`: one tool less |
| Self-update | Off in the Store copy; Settings says the Store does it |
| Notifications | In the package's own name |

**How it is tested:** every pull request that touches this builds a test package on a Windows machine, installs it beside the website copy's data, starts it, tries each row, then installs the next version over it and tries again (`scripts/store/check.mjs`). **Nobody has used it on a normal PC yet**, and real assistants have not been connected to it.

**Know before you submit:**

- **Removing the Store copy deletes its notes.** Windows does that for every Store app. Export first.
- The first version in the Store should be one you have tried yourself.
- Not done, from the "should" rows: a switch for the daily count, hiding brightness, and a message when WebView2 is missing.

**What you do:** steps 1 to 5 in "Your steps". Then, in Partner Center, open *Product identity* and copy four values into GitHub (Settings → Secrets and variables → Actions → Variables):

| Variable | In Partner Center |
|---|---|
| `STORE_IDENTITY_NAME` | Package/Identity/Name |
| `STORE_PUBLISHER` | Package/Identity/Publisher (starts with `CN=`) |
| `STORE_PUBLISHER_NAME` | Package/Properties/PublisherDisplayName |
| `STORE_DISPLAY_NAME` | The name you reserved |

They are not secret. Then Actions → **Store package** → Run workflow, download `pluto-store-package`, and upload the `.msix` in it. Microsoft signs it.

## Yes, with work first

- **Microsoft does sign for free, but only one package kind: MSIX.** Pluto doesn't build one today; it makes `.exe` and `.msi`. [Certain] ([Microsoft: signing options](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/package-and-deploy/code-signing-options.md))
- **Listing today's `.exe` or `.msi` doesn't get free signing.** You must buy a certificate and sign the installer and every program file inside it. [Certain] ([Store policy 10.2.9](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/store-policies.md#102-security))
- **The free signature stays with the Store copy.** The download on your website would still show the "Windows protected your PC" (SmartScreen) warning. [Certain for the Store copy, Likely for the website] ([Microsoft: SmartScreen](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/package-and-deploy/smartscreen-reputation.md))

**Recommendation: Store and website, using MSIX in the Store.** Start the account now, because it is free and checking can take days. Don't submit until the "must" rows below are done.

## The two ways in

| | MSIX package | Listing the `.exe` / `.msi` |
|---|---|---|
| Signing | Free, by Microsoft | Your own certificate |
| Hosting | Microsoft | You, at a fixed link for each version |
| Updates | Windows checks every 24 hours | Pluto must update itself, and you give the Store each new link |
| Payments | Microsoft's or your own | Your own only |
| SmartScreen warning | None | None when installed from the Store |
| Changes to Pluto | Medium (table below) | Small, but needs the certificate |

[Certain] ([comparison](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/distribute-through-store/how-to-distribute-your-win32-app-through-microsoft-store.md), [signing options](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/package-and-deploy/code-signing-options.md))

## The account

- **Fee:** none, for a person or a company. An older Microsoft FAQ still says $99 for companies; the newer pages say it is waived. [Certain] ([open an account](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/partner-center/open-a-developer-account.md))
- **Choose Company if you will sell Pro.** An individual account is for apps "not in relation to their business, trade, or profession". Policy also requires a company account if the publisher name sounds like a business, as "Quorbit Technologies" does. [Certain] ([policy 10.14](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/store-policies.md#1014-account-type))
- **You can't switch later.** Changing from Individual to Company means opening a new account. The publisher name, account type and country are also fixed after sign-up. [Certain] ([account FAQ](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/faq/manage-your-account.md))
- **Checks:** a person shows a government ID and takes a selfie. A company needs a D-U-N-S number or official papers, plus an email on its own domain (not Gmail). Manual checks take about 2 to 5 working days. [Certain]
- **Name shown:** an individual publishes "under your own name". Whether a nickname is allowed is not stated. [Likely: legal name]
- **India:** customers in India can be sold to. [Certain] ([market list](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/publish-your-app/msix/market-selection.md)) Developers in India can sign up. [Likely: sign-up covers "nearly 200 markets", and Microsoft's old fee table had a rupee price]

## Selling

- Microsoft takes **15% on apps and 12% on games** if it handles the payment. With your own payment system, a non-game app keeps **100%**. [Certain] ([Store FAQ](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/faq/get-started-with-the-microsoft-store.md))
- Subscriptions may use either system. [Certain] (policy 10.8.6) So the licence-key plan in `BUSINESS_MODEL.md` fits. Don't list Pluto as a game.
- Microsoft handles refunds for its own payments. [Certain] With your own system, you or your seller of record do. [Likely]

## What must change for MSIX

Windows gives an MSIX app its own private copy of parts of the disk and registry. [Certain] ([how packaged apps run](https://github.com/MicrosoftDocs/msix-docs/blob/main/msix-src/desktop/desktop-to-uwp-behind-the-scenes.md)) That causes most of this list. The rules are Certain; their effect on Pluto is Likely until tested on a PC.

| Need | What goes wrong | Where | Fix | Size |
|---|---|---|---|---|
| Must | **Your notes could split or vanish.** Windows opens an existing `pluto.db` in place but puts new files, such as its `-wal` file, in the private area. The website copy can't see those. Uninstalling the Store copy deletes the private area | `src-tauri/src/lib.rs:429`, `mcp.rs:45`, `crates/pluto-core/src/db/mod.rs:38` | Choose one folder for the Store build, copy the database once with a proper backup, and never run both copies on one database | L |
| Must | **Assistants lose Pluto after an update.** Pluto writes its full program path into their settings and hooks. A Store app's folder is locked and its name changes with each version | `mcp.rs:1612` (`this_program`), `mcp.rs:1738` | Yes, an [app execution alias](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/desktop/modernize/desktop-to-uwp-extensions.md) is the answer: a fixed short command. Write that instead and repair old entries. Test it with every assistant and with Git hooks | M |
| Must | **Connect may say it worked when it didn't.** Settings under `%APPDATA%` (Claude app, VS Code, Devin) are saved through a new temporary file, which lands in the private area. Files such as `~/.claude.json` are outside it and fine | `mcp.rs:1203` (`places_in`), `mcp.rs:1385` (`write_safely`) | Write existing files directly after a backup, or show the text to paste | M |
| Must | **"Open at login" does nothing.** The registry entry is private, so Windows never sees it | `autostart.rs` (HKCU Run key) | Use the package's `StartupTask` | S |
| Must | **Version 0.7.4 is refused.** The first number can't be 0 and the fourth must be 0 | `tauri.conf.json` | A separate Store number, such as 1.7.4.0 ([rule](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/publish-your-app/msix/app-package-requirements.md)) | S |
| Must | **No MSIX is built** | `release.yml` | Add a step with Microsoft's `winapp` tool, declare `runFullTrust`, and explain why in the form | M |
| Must | **Self-update can't work**, because the package is read-only | Planned P5c; nothing in the code yet | Leave the updater out of the Store build | S |
| Must | **Notifications may not show.** The plugin sets its own app ID; a packaged app must use the one Windows gives it | `notify.rs`, via `tauri-plugin-notification` | Use the package's ID | S |
| Should | **Brightness uses PowerShell.** Microsoft says Store apps must also suit Windows in S mode, which blocks it. That page is from 2023 | `controls.rs:145` | Hide brightness in the Store build | S |
| Should | **The daily count is always on.** Policy wants opt-in before *personal* data is sent out. A random install number may not count as personal | `count.rs` | Add a question or a switch. This also supports your "we don't track" promise | S |
| Should | **Wi-Fi and Bluetooth switches** need the `radios` permission declared | `controls.rs:152` | One manifest line | S |
| Should | **WebView2**: a Store package can't run its installer. Windows 11 includes it; a few Windows 10 PCs don't | `tauri.conf.json` (`embedBootstrapper`) | Detect it and show a clear message | S |

Don't plan on the permission that switches the private area off (`unvirtualizedResources`). Microsoft says it is for certain PC games and "not intended to be used for other scenarios". [Certain] ([permissions list](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/uwp/packaging/app-capability-declarations.md))

This isn't only theory: the MSIX version of the Claude app has had [this private-folder problem](https://github.com/anthropics/claude-code/issues/47977).

**Probably fine as they are** [Likely, untested]: the tray, note windows, game mode, hang check, clipboard history, volume, the see-through pet, global shortcuts, the key-press counter, address-bar reading, app tracking and the assistant pipe with its access list. `runFullTrust` lets Pluto run with the user's normal rights. `spend.rs` only reads files outside the private area.

**Reviewers may ask about** app and website tracking, the keyboard hook and closing browser tabs (`tracking.rs`, `sites.rs`, `typing.rs`, `tabs.rs`). They are off by default, which helps. Explain each in the notes to reviewers.

**The listing itself** [Certain, [Store policies](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/store-policies.md)]:

- A privacy policy link is required for this kind of app. You have the page.
- A free age-rating questionnaire (IARC) is required.
- Product names like Claude, Codex and Cursor can't be search terms. Plain "works with" text without logos is probably fine. [Likely]
- P9 (sharing) needs terms and a report button. P8 (AI) needs an AI notice and a report button.

## How it would be built

Tauri makes only `.exe` and `.msi`; its [Store page](https://github.com/tauri-apps/tauri-docs/blob/v2/src/content/docs/distribute/microsoft-store.mdx) covers only that route. Microsoft publishes a [guide for packing a Tauri app as MSIX](https://github.com/microsoft/winappCli/blob/main/docs/guides/tauri.md). [Certain]

1. Build Pluto as today.
2. Copy the program **and the `packs` folder** into a clean folder.
3. `winapp init` once, then fill in the name and publisher from Partner Center.
4. Add the alias, `StartupTask`, `runFullTrust` and `radios`.
5. `winapp pack`, then test with a local certificate and the Windows App Certification Kit.
6. Upload it unsigned.

If you ever list the `.exe` instead, you need the offline WebView2 installer (about 127 MB bigger), the silent switch `/S`, and `bundle.publisher` set. Without that last one, Tauri takes the publisher name "pluto" from the app ID, which clashes with the product name. [Certain]

## Your steps

1. Decide: will Pro be sold in your own name or by Quorbit Technologies? I advise the company.
2. Find its official papers (registration, licence or tax filing) and set up an email on your own domain.
3. Go to `storedeveloper.microsoft.com`. Start there, because other pages may lead to the old paid sign-up.
4. Choose **Company**, upload the papers and wait for the email.
5. Reserve the name. "Pluto" may be taken, so have a second choice.
6. ~~Say yes to the "must" rows above.~~ Done 2 January 2027.
7. Test the Store build on your PC: old notes appear, login start works, assistants connect, and all three survive an update.
8. Fill in the listing, prices, privacy link and age questions. Press Submit.

**Waiting time:** Microsoft says up to three working days, and longer if it questions `runFullTrust`. [Certain] ([process](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/publish/publish-your-app/msix/app-certification-process.md)) Common failures are unfinished features, crashes offline, a missing privacy link, an unclear description and wrong age answers. Allow for one rejection.

## Cost, and signing the website copy

| Option | Price | Can you buy it? | Notes |
|---|---|---|---|
| **Store, MSIX** | Free | [Likely] yes | Best value |
| **SignPath Foundation** | Free | Only while everything is open source | Its [terms](https://signpath.org/terms) bar closed parts and paid dual licences, so a private Pro part would rule out that build. [Likely] |
| **Certum open source** | About €49 to €69 a year | India not confirmed | Prices conflict; check the [shop](https://shop.certum.eu/code-signing.html). [Likely] |
| **Standard (OV) certificate** | $150 to $300 a year | Yes | Warning fades as downloads grow. [Certain] |
| **EV certificate** | $400 or more a year | Yes | No longer skips the warning, so don't pay extra. [Certain] |
| **Microsoft Artifact Signing** (was Trusted Signing) | About $10 a month | **No.** India isn't listed for companies; individuals must be in the US or Canada | [Certain] ([country list](https://github.com/MicrosoftDocs/azure-docs/blob/main/articles/artifact-signing/quickstart.md)) |
| **winget** (install by command) | Free | Yes | [Certificate recommended, not required](https://github.com/MicrosoftDocs/windows-dev-docs/blob/docs/hub/apps/package-and-deploy/choose-distribution-path.md); reaches developers. It isn't signing. [Certain] |

No certificate removes the website warning on day one. So send most Windows visitors to the Store, and keep the direct download as the second choice.

## Not verified

- `learn.microsoft.com`, Microsoft's blogs, SignPath and Certum were blocked here. I read Microsoft's pages from its public GitHub copies. SignPath and Certum facts come from search summaries.
- The current App Developer Agreement (exact refund, payout and tax wording) and payouts to India.
- Whether the name "Pluto" is free in the Store.
- Whether every assistant can start Pluto through an alias. This is the first thing to test.
- Whether reviewers will accept the tracking, keyboard and tab-closing features.
