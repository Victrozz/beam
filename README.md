# Beam

Tiny files, photos, text and links between Windows laptops and phones, yours and your friends'.

## Got an invite?

1. Open the invite link on your **Windows laptop**. It explains everything and has a **Download Beam** button (or grab **Beam-Setup.exe** from [Releases](https://github.com/Victrozz/beam/releases/latest)).
2. Run `Beam-Setup.exe`. If Windows says *"Windows protected your PC"*, click **More info → Run anyway**. Beam isn't signed with a paid certificate, that's all.
3. Setup asks for the invite link, your name, and then shows a QR code to connect your phone. About two minutes.

Your phone doesn't install anything from a store: Beam on the phone is a web app you add to your Home Screen, on iPhone from Safari (setup walks you through it, and then asks you to turn on notifications). Notifications work on iPhone (iOS 16.4+) and Android.

## Using it

**Laptop → phone or friend**
- **Copy, then press Ctrl+Alt+B.** Your phone and a glass marble for each friend come down from the top edge, already holding what you copied (text, a screenshot, files). Click who gets it, press their number, or press **Enter** for whoever you sent to last. To write instead, point at someone and click the pencil, right-click them, or just start typing: it goes to whoever is lit.
- **Or drag anything to the top of the screen.** They peek in while you drag, and pop out when you come close. Drop it on whoever gets it. Until you head up there they let everything through, and Settings → **Pop out when I drag something** turns it off.
- One check means sent, two that it reached them (never that they read it). Things for a friend reach both their laptop and their phone. Folders are zipped.
- **Pull the row down** (the handle under it, the mouse wheel or ↓), press **Ctrl+Alt+B** again, or click the tray icon to open the Beam window: everything sent and received, friends and settings. You can write there too, or drop files on whoever gets them.
- Launching Beam again does the same as the shortcut, so a key of your laptop set to open Beam works too.
- Or right-click a file → **Send to → My phone (Beam)** / **Diego (Beam)** / … On Windows 11 that's under *Show more options*.

**Phone → laptop or friend**
- Beam on the phone opens with your laptop and your friends. The button on the right of each one sends them photos or files straight away; tap their name for the conversation, to write, paste or use the camera.
- Hold something in a conversation to copy, save or delete it. Everything there is gone after 24 hours.
- From any app's Share button: set it up once in **Settings → Add Beam to the Share button** (iPhone).
- To look around without writing to anyone, open Beam's address with `?demo` at the end: made-up friends, and nothing leaves the page (`server/public/demo.js`).

**Receiving**
- It floats in as a bubble at the upper right. Answer it right there, copy it, drag it out, or double-click to open it. It leaves by itself once you've had time to read it; hover to hold it, click to keep it. Text is also copied to the clipboard automatically.
- Three hopping dots show while a friend is writing back, in a conversation you have open. Beam only says that they're writing, never what, and only to friends.
- If you miss it, their marble waits at the right edge for 5 minutes: click it to see the message, or throw it off the screen. Everything stays in the Beam window either way, where files can also be **saved to Downloads**.
- In full screen, while presenting or with Do not disturb on, it's a normal Windows notification instead.

**Friends**
- You can send things to your friends: whoever invited you, the people you invited, and anyone who accepts your friend request. To bring in someone new: **+ Add friends**, at the end of your friends → **Invite a friend**. It copies a link that works once, for 14 days. Send it to them.
- You only see each other's names, never which devices a friend has or whether they're on.
- **+ Add friends** also lists everyone on your Beam server. **Add** sends a friend request, which they accept or not, on the laptop or the phone. **Remove** works both ways: neither can send to the other.
- Whoever runs the server also gets the **Friends manager** there, on the laptop: who is friends with whom, to connect or disconnect any two without a request, and which version of Beam each one's laptop has. The server keeps only that version, not when they connected. It also shows how Beam is going on each laptop: how many drags, how long the bubbles took to come out, whether they let go before, errors, and the basics of the laptop (Windows, memory, graphics). Never what was sent, a file's name or who it was for. The server keeps each laptop's last report for 30 days, and anyone can turn it off in **Settings → Help fix Beam**, which deletes it.
- Change your name in **Settings → Your name**, and the language in **Settings → Language**: Spanish or English, for your laptop and your phone at once. New accounts start in Spanish.
- New phone or second laptop? **Settings → Pair a phone → Show code**. A laptop's setup accepts that 6-digit code too ("Already use Beam on another device?").

## How it works

```
 Beam.exe (Electron, tray) ──HTTPS──▶ Cloudflare Worker + Durable Object (free) ──Web Push──▶ phone web app
         ▲                              accounts, invites, items for 24 h (SQLite)               │
         └───── WebSocket (polling fallback) ◀──────────────────── HTTPS / iOS Shortcut ◀────────┘
```

| folder | what |
|---|---|
| `server/` | Cloudflare Worker: API, accounts and invites (`src/index.js`), push notifications (`src/push.js`), the phone web app and the invite page (`public/`) |
| `desktop/` | Windows app: `main.js` (tray, hotkey, send queue, receiving, setup), `float.js` with `ui/pieces.*` and `ui/chat.*` (what pops out of the top edge, and the bubbles), `native.js` (noticing drags in any program), `health.js` (how it's going on this laptop), `practice.js` (Echo), `ui/panel.*` (the Beam window), `ui/setup.*` (first-run setup), `build/` (installer hooks) |

Every account has its own tokens (one per device, stored hashed). Items are addressed to one of your own devices (`laptop` or `phone`) or to a friend (`any`: every device they have) and are deleted from the server 24 hours after they're sent. On the laptop, everything lives in `%LOCALAPPDATA%\Beam`: `config.json` (server + sign-in), `Inbox\` (received files, kept 30 days) and `history.json`. The app itself installs to `%LOCALAPPDATA%\Programs\Beam`, no admin rights needed.

## Running your own server

1. `cd server`, `npm install`, then `npx wrangler deploy`.
2. Set a long random key: `npx wrangler secret put TOKEN`. That key is the first account (yours). Optionally deploy once with `--var OWNER_NAME:YourName` to name it.
3. In `desktop/package.json` set `beamServer` to your worker's URL, and in `server/public/join.js` point `DOWNLOAD` at your own releases, and in `server/src/index.js` `RELEASES`.
4. Build and install on your laptop: `powershell -ExecutionPolicy Bypass -File desktop\install.ps1`. In setup, paste your `TOKEN` as the invite to sign in as the owner. Then invite friends from **+ Add friends**.

## Trying things out

Settings → **Practice friend** adds Echo, who lives only on your laptop: nothing you send there touches the server or anyone else. Echo types and answers; write *photo* to get one, or *away* to see what happens when someone isn't there (`desktop/practice.js`).

## Graphics

Settings → **Graphics** has two versions and **Auto**, which picks one. **Full** is glass that shows what's behind it, and things float. **Light** is plain glass that stands still and doesn't use the graphics chip. Auto goes light with under 8 GB of memory or 4 processor threads or fewer, on battery saver, without a usable graphics chip, or for good once the laptop has failed to keep up.

Even in full, nothing is redrawn continuously: Beam takes one picture of the screen when something pops up (and again if you switch windows), draws each piece of glass from it once (`paintGlass` in `ui/kit.js`), and moves it as a flat image. The picture is only used for that and never leaves the page. Drags aren't looked for either: Windows tells Beam when one starts.

## Releasing

- Server or phone app: `cd server`, then `npx wrangler deploy`.
- Windows app: bump `version` in `desktop/package.json`, then push a tag like `v3.1.1`. GitHub Actions builds `Beam-Setup.exe` and attaches it to the release with `latest.yml`. It then calls the server's `/api/released`, which looks up the latest version and tells every connected laptop, so 3.5.0 and later start updating right away. Installed copies (3.1.0 and later) also check when they start and every 6 hours. They download it in the background and install it silently the next time Beam is idle (panel closed, nothing sending), then start again. Settings → About shows the status and has **Check now** / **Restart now**. Invite links always download the latest setup, and running it over an old install keeps your sign-in and history.
- Tests: `cd server && npm test` (push encryption vs the RFC 8291 vector), and with `npx wrangler dev` running, `node test/live.test.mjs` (arrivals and "writing…") and `node test/friends.test.mjs` (accounts, invites, pairing, sending between friends; with `RELEASES=http://127.0.0.1:8099` in `.dev.vars`, also announcing versions).

## When things go wrong

| You see | What it means |
|---|---|
| **Connected (slow)** in the panel | The network blocks live connections. Beam checks every 20 s instead. |
| **not notified** on a sent item | That phone has notifications off. Open Beam on the phone → Settings → Turn on. |
| One check, **waiting** on a sent item, or **Laptop offline** on the phone | Items wait on the server for up to 24 h and arrive when your friend opens Beam, or your laptop is back. |
| Laptop **Offline** while the phone works (e.g. on Movistar during football matches) | The ISP is blocking Cloudflare's addresses. Beam (3.1.1+) reaches the server through another Cloudflare address within about 20 s (`desktop/route.js`) and goes back once the block ends. |
| **Failed · …** on an item | Hover it and click retry. Sends interrupted by shutting down are marked failed too. |
| Hotkey doesn't work | Another app took it. Change it in Beam → Settings → Shortcut. |
| Invite says expired | Invites work once, for 14 days. Ask for a new one. |
