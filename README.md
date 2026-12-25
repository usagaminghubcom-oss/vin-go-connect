# VIN GO

Phone-first web app where video editors/cameramen and clients find each other and chat. Runs fully in the browser on GitHub Pages — no server, no login, no API key.

Live: https://usagaminghubcom-oss.github.io/vin-go-connect/

Made by Rohan Thakare.

## What is in the app (v2 — premium update)

- **First-entry gate**: on entering the app it asks **"तुम्ही क्लायंट आहात का एडिटर?"** with two big choices — क्लायंट (मला काम करून हवं) and एडिटर (मी काम करतो). The choice is remembered on the phone and can be changed later in the profile.
- **Home**: greeting with your photo and tick, gradient hero with live counts (editors / jobs / chats), the two role cards, a one-line quick post box, and the live feed of posts.
- **+ post button**: a big **+** in the header and the bottom nav opens the composer — post either "काम हवंय" (job) or "काम देतो" (work showcase), with optional budget and city. Every post is visible to everyone and shows the author's tick, name, photo, role and city.
- **Verified ticks**: editors get a **red tick** when their profile is complete and they have shown work (name, city, a skill, a rate, at least one portfolio video); clients get a **yellow tick** when name and city are filled. The tick shows on posts, editor cards, profiles, the chat list and the chat header. A checklist card in the profile says what is still missing.
- **Profile**: photo upload (avatar, resized in the browser, shown everywhere), name, city, role, skills, rate, bio, portfolio of videos (YouTube/Instagram link or uploaded video) and a saved-state chip that says **"सेव्ह झालं"** (or "बदल सेव्ह नाहीत" while there are unsaved changes). Shareable profile link.
- **Explore**: segmented list of editor profiles and jobs; each editor card shows photo, tick, name, city, skills, rate and portfolio count.
- **Chat list + chat room**: real-time 1-to-1 chat with online dot, unread badge, quick starter lines and suggested message from a job post. **In chat you can send a video** with the camera button next to the message box; the video plays inline in the chat.
- **Languages**: मराठी (default), हिंदी, English — switch from the top bar or profile.
- **Brand**: the VIN GO icon and wordmark in the header, favicon, app icon (PWA manifest + apple-touch), and the share preview (og-cover.jpg, 480×252). No tagline line under the logo.
- **Look**: dark premium theme — violet → pink → amber gradients, animated glow background, glass cards, gradient borders, glowing ticks and buttons; phone-first layout.

## How the sync works (no server)

Static files on GitHub Pages cannot talk to each other on their own, so the app uses a **free public MQTT broker over WebSocket** (no account, no key):

- Broker list, tried in order until one connects: `broker.emqx.io:8084`, `mqtt.eclipseprojects.io:443`, `broker.hivemq.com:8884`, `test.mosquitto.org:8081`, `broker.connectmq.com:8084` (all `wss://`, path `/mqtt`).
- Topics under one namespace (`vingo/v1/em7k9q2/`): `post/<id>`, `profile/<uid>`, `presence/<uid>`, `dm/<to>/<from>/<msgId>`. Every message is **retained**, so a new phone that opens the app receives the latest posts, profiles and its own chat history from the broker.
- A phone only subscribes to `dm/<its own id>/+/+` and `dm/+/<its own id>/+`, so other people's chats are not delivered to it.
- Everything is mirrored locally (localStorage + IndexedDB for local videos/photos). Writes made while offline wait in an outbox and go out as soon as the broker connects. The status pill in the header shows Live / Connecting / Offline.
- Identity is the device: a random 12-character ID is created on first open and kept in localStorage (no account or password).

## What works

- First-entry client/editor question, remembered on the phone.
- Posting jobs and work showcases (header +, bottom-nav +, quick one-line box), deleting your own posts, live feed visible to all.
- Verified ticks (red for editors, yellow for clients) on posts, profiles, editor cards and chats, with a profile checklist for what is missing.
- Photo/avatar upload, saved-state chip ("सेव्ह झालं"), editor profiles with skills, rate, bio, portfolio links (YouTube thumbnails, Instagram links, direct video/image URLs), uploads, shareable `#/u/<id>` profile link.
- Real-time text chat between two different phones/browsers when the broker is reachable; unread counts, online dot, message history kept by the broker + local cache.
- **Video in chat**: pick a video (up to 60 MB) with the camera button; it uploads to a free file host and plays inline for the other person.
- Follow/language switching, offline outbox, offline app shell (service worker), installable PWA with the VIN GO icon.

## What still needs a server (known limits)

- **Public data**: anything published goes through a public broker and is readable by anyone who knows the app's namespace. Never post passwords, OTPs, bank or money details. Chats are not end-to-end encrypted.
- **Ticks are self-declared**: the tick is computed in the app from the profile fields (complete profile + work shown). There is no server checking identity, so a technically savvy person could fake the data. Real KYC/verification needs a backend.
- **Testing-grade broker**: public brokers are free and shared; they can restart, drop retained messages, or rate-limit. The app survives it (local cache + re-publish own data on connect), but old posts/chats from other people can be lost after a broker wipe.
- **Video/photo uploads**: there is no app-owned storage. Uploads go from the browser to a free anonymous file host (catbox.moe, fallback tmpfiles.org which keeps files for about an hour). If both refuse or are blocked, the file is saved only on the uploader's phone (marked "फोनवर") and the other person sees a placeholder. YouTube/Instagram links always work for everyone.
- **No real accounts**: identity is per device/browser. Clearing data or using another phone creates a new identity; there is no login to recover a profile.
- **No moderation / payments**: anyone can post as any name. Real accounts, private chats, moderation and payments need a real backend (e.g. Supabase or Firebase) — the next step if VIN GO grows.
- **Chat is not push-notified**: messages arrive while the app is open (or next time it opens). Background push needs a server.

## Files

- `index.html` — shell, meta + share preview tags, hidden file inputs (media, avatar, chat video)
- `styles.css` — premium dark theme, gradient accent, phone-first layout
- `app.js` — all logic (state, sync, gate, ticks, uploads, views)
- `i18n.js` — all text in mr / hi / en
- `mqtt-lite.js` — tiny built-in MQTT 3.1.1 over WebSocket client (no dependency)
- `sw.js` — service worker (offline shell)
- `manifest.webmanifest` — PWA manifest
- `icons/` — app icon (192 webp, 512 png, apple-touch png, favicons) and wordmark cut from Rohan's VIN GO logo
- `og-cover.jpg` — share preview (icon + wordmark on dark gradient)
- `tests/logic.test.js` — Node unit tests (`node tests/logic.test.js`)

## Test

```
node tests/logic.test.js    # 41 checks: links, chat ids, ticks, avatars, chat video, i18n, brokers
node tests/mqtt.test.js     # 29 checks: MQTT packet codec + fake-broker flow
```
