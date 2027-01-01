# The vault: what it protects, and what it can't (TR-08)

*Written 2026-12-31, before the code, and checked against it on 2027-01-01. For the owner to read before putting a real password in it. The Windows and Mac parts are written but have not run on a real computer yet: **try it with made-up values first.***

*The design is the table in `ROADMAP_2026-12.md`, section P5e. Nothing here has been checked by an outside expert.*

## In one paragraph
The vault keeps passwords and keys in one encrypted file, `vault.bin`, next to Pluto's database but never inside it. The key to that file is random and is kept by Windows (Credential Manager) or macOS (Keychain), not on disk beside the file. You can add a password of your own. A value leaves the vault in only three ways, each of them something you click: **show**, **copy**, or **write a .env file**. Names, projects and dates are *not* secret and are stored in the normal database, so **never put a secret in a name or in a setup step**.

## Who it protects you from

| Someone who has… | Can they read a value? |
|---|---|
| your Pluto database, an export, a backup, a log or a crash report | **No.** Values are never written there |
| a copy of `vault.bin` alone, no vault password set | **No.** The key is random and not in the file |
| a copy of `vault.bin` alone, vault password set | **Only by guessing your password.** Each guess is made slow (Argon2id, 64 MB of memory), so a long password holds and a short one does not |
| your whole disk, no vault password set | **If they also know or crack your Windows or Mac login password, yes.** Turn on BitLocker or FileVault |
| an assistant connected to Pluto (MCP) | **No.** No assistant tool can reach the vault. A rotation reminder shows the *name* |
| your PC, unlocked, while you are away, no vault password | **Yes, with a few clicks.** The 15 minute lock without a password is one click to open. Lock Windows, or set a vault password |
| your PC, unlocked, vault password set and vault locked | **No** |

## Every way out, and what closes it

| Way out | What closes it |
|---|---|
| Database, search, export, database backups | Only names, projects, dates and setup steps are stored there. A test stores a unique value, uses every feature, then searches all of these for it |
| Logs, crash reports, error messages | Values live in a type that prints as `<redacted>`; error messages are fixed sentences. The same test searches them |
| A changed or damaged file | Every value is sealed on its own and the whole file is sealed again, so one changed byte, a removed entry or two swapped entries is noticed and the file is refused. Putting back an *older complete* copy of the file is not noticed |
| Memory | The key is wiped when the vault locks: after 15 minutes without use, when the PC sleeps or its screen locks (on a Mac, on waking up, not before the sleep), when you press Lock, and when Pluto quits. Values are unlocked one at a time and wiped after use |
| The page you look at | It receives a value only when you press Show. It can't be selected, so it isn't copied by hand without the marks below. It drops it after 30 seconds, when the vault locks, when you leave the page and when the window is put away. Copy never sends the value through the page |
| Other Pluto windows (the pet, notes) | They are refused every vault command |
| The clipboard | Cleared after 30 seconds if it still holds that value, also when the vault locks or Pluto quits. The copy is marked so that Windows' clipboard history, the cloud clipboard and Pluto's own history skip it. **Another clipboard program can ignore that mark** |
| The `.env` file | Written only after you see the path and the names that change. It is a plain, readable file: that is what your tools need. Pluto warns when Git already tracks it or doesn't ignore it, makes it readable only by you, and won't write through a link that points elsewhere. It is written beside the old one first, as `.env.pluto-new`; a power cut at that moment can leave that file in the project folder, and Pluto removes it the next time it looks. On a drive that can't limit who reads a file (many USB sticks) Pluto refuses to write it |
| A power cut while saving | The new file is written beside the old one and swapped in at the end; the previous version is kept as `vault.bin.bak`. After you delete a value or change the vault password, that copy is replaced as well |
| "Delete all data" | Deletes the vault, its backup and its key too, and says so |
| Importing an export | Brings back the names, without values |

## What it does not protect against
- **Malware running as you.** A program in your account can read what you can: it can ask Windows for the key, watch the keyboard, or copy the screen. No app can stop that. Your antivirus and care about what you install do.
- **A screenshot, screen sharing or someone looking**, while a value is shown.
- **An administrator of your PC**, or a company that manages it.
- **What happens after a value leaves**: a `.env` on disk, a value pasted into a chat.
- **Traces.** Showing or typing a value passes it through the window's own browser engine, which Pluto can't wipe. Windows may also write memory to disk when it hibernates or runs low. Deleted files can be recovered from some disks. BitLocker or FileVault covers these.
- **Names and sizes.** Which names you have, how many, and roughly how long a value is (in steps of 64 characters) can be seen without the key.

## When you lose something

| What happened | Vault password set | No vault password |
|---|---|---|
| Windows reinstalled, `vault.bin` copied back to the data folder | Opens with the password | **Gone for good.** Windows' key went with the old Windows |
| New PC, same story | Opens with the password | Gone |
| An administrator *reset* your Windows password (you changing it yourself is fine) | Opens with the password | May be gone: Windows can lose what it kept |
| You forgot the vault password | **Gone for good** | — |
| `vault.bin` damaged or deleted | Pluto offers the previous copy, `vault.bin.bak` | The same |

In none of these does Pluto quietly start an empty vault. It says the vault can't be opened and why, and starts again only when you type a word to confirm. **An export does not contain vault values**, so keep important passwords somewhere else too: the vault is a convenience for your projects, not your only copy.

## Choices made here that the owner can change
1. **With a vault password on, the key is taken out of Credential Manager.** The design says the key is "also" wrapped with the password. Leaving the plain key with Windows as well would let any program in your account skip the password. Cost: the password is then the only way in.
2. **The 15 minutes start again each time you use a value.** Choices: 5, 15, 30 or 60.
3. **Setting, changing or removing the password makes a new key** and encrypts everything again, so an old copy of the file with the old password opens only the old copy.
4. **On a Mac** the Keychain may ask for permission again after an update, because Pluto is not signed yet. Not tested on a Mac.
