# Security

## Reporting a problem
Please **don't open a public issue** for a security problem. Use GitHub's private report instead: this repository → **Security** → **Report a vulnerability**. Include what you found, how to reproduce it, and which Pluto version. No GitHub account? Write to pluto.desktop@gmail.com with "Security" in the subject. Please don't send your `pluto.db` file, passwords or keys.

You'll get an answer within 7 days. Fixes for confirmed problems go into the next release, and the report is credited unless you'd rather not be named.

## What Pluto is
A local-first desktop app. Your tasks, notes, time tracking and diary stay on your computer. Pluto goes online by itself for three things only, and none of them carries your content:

- an anonymous daily count (a random install number, the version, Windows or macOS);
- the calendar links you add yourself, which it downloads;
- in versions that can update themselves, a look for a newer version once a day: it asks GitHub for one public file (`latest.json` of the latest release). GitHub sees your IP address, as any website does; Pluto adds nothing about you, not even its own version. Switch it off in Settings → Updates.

Signing in (Settings, Profile, Account) is optional and **not open yet**. Once it is, and only if you use it, your email address goes to our account server and to Resend, which delivers the code; afterwards opening Profile asks that server whether you are still signed in. The key that keeps you signed in is in Windows Credential Manager or the Mac's Keychain. Details: `desktop-pet-docs/SIGN_IN.md`.

## Updates
Update packages are signed. Pluto carries the public key and installs a package only if the signature fits, was made for exactly that version, and that version is newer than the one you have. It downloads and restarts only when you say so. The private key is held by the owner and is never in this repository. Details: `desktop-pet-docs/UPDATES.md`.

## Supported versions
Only the latest release gets security fixes.

## More detail
`desktop-pet-docs/SECURITY_REVIEW_2026-12-04.md`: what Pluto protects, how, and what it doesn't.
