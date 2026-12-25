# VIN GO

Phone-first web app where video editors/cameramen and clients find each other and chat. Runs fully in the browser on GitHub Pages — no server, no login, no API key.

Live: https://usagaminghubcom-oss.github.io/vin-go-connect/

Made by Rohan Thakare.

## What is in the app

- **Home**: VIN GO icon + wordmark, two big cards — "मला एडिटर हवा / I need an editor" (Client) and "मला काम हवा / I am an editor" (Editor) — a one-line post box with the round + button, and the live feed of posts below.
- **Composer (+ in the bottom nav)**: post either "एडिटर हवा" (job, optional budget and city) or "माझं काम" (editor showcase).
- **Explore**: segmented list of editor profiles and jobs; each editor card shows name, city, skills, rate and portfolio count.
- **Chat list + chat room**: real-time 1-to-1 chat between two users; unread badge, online dot, quick starter lines, suggested message when opening a chat from a job post.
- **Profile**: name, city, role, skills (10 chips, incl. Cameraman), rate (₹ per video/reel/day), bio, and a portfolio of videos — add by YouTube/Instagram/video URL, or upload a video from the phone (up to 60 MB). Shareable profile link. Settings: language, ID, "how this app works", clear local data.
- **Languages**: मराठी (default), हिंदी, English — switch from the top bar.
- **Brand**: the VIN GO icon and wordmark in the header, favicon, app icon (PWA manifest, 192/512 + apple-touch), and the share preview (og-cover.jpg, 1200×630). No tagline line under the logo.

## How the sync works (no server)

Static files on GitHub Pages cannot talk to each other on their own, so the app uses a **free public MQTT broker over WebSocket** (no account, no key):

- Broker list, tried in order until one connects: `broker.emqx.io:8084`, `mqtt.eclipseprojects.io:443`, `broker.hivemq.com:8884`, `test.mosquitto.org:8081`, `broker.connectmq.com:8084` (all `wss://`, path `/mqtt`).
- Topics under one namespace (`vingo/v1/em7k9q2/`): `post/<id>`, `profile/<uid>`, `presence/<uid>`, `dm/<to>/<from>/<msgId>`. Every message is **retained**, so a new phone that opens the app receives the latest posts, profiles and its own chat history from the broker.
- A phone only subscribes to `dm/<its own id>/+/+` and `dm/+/<its own id>/+`, so other people's chats are not delivered to it.
- Everything is mirrored locally (localStorage + IndexedDB for local videos). Writes made while offline wait in an outbox and go out as soon as the broker connects. The status pill in the header shows Live / Connecting / Offline.
- Identity is the device: a random 12-character ID is created on first open and kept in localStorage (no account or password).

## What works

- Posting jobs and editor showcases, deleting your own posts, live feed.
- Editor profiles with skills, rate, bio, portfolio links (YouTube thumbnails, Instagram links, direct video/image URLs), uploads, shareable `#/u/<id>` profile link.
- Real-time chat between two different phones/browsers when the broker is reachable; unread counts, online dot, message history kept by the broker + local cache.
- Follow/language switching, offline outbox, offline app shell (service worker), installable PWA with the VIN GO icon.

## What cannot work without a server (known limits)

- **Public data**: anything published goes through a public broker and is readable by anyone who knows the app's namespace. Never post passwords, OTPs, bank or money details. Chats are not end-to-end encrypted.
- **Testing-grade broker**: public brokers are free and shared; they can restart, drop retained messages, or rate-limit. The app is built to survive it (local cache + re-publish own data on connect), but old posts/chats from other people can be lost after a broker wipe.
- **Video uploads**: there is no app-owned storage. Uploads are sent to a free anonymous file host (catbox.moe) from the browser; if that is blocked or refuses, the video is saved only on the uploader's phone (shown with a note) and other people see a placeholder. Links to YouTube/Instagram always work for everyone.
- **No real accounts**: identity is per device/browser. Clearing data or using another phone creates a new identity; there is no login to recover a profile.
- **No moderation / payments / verification**: anyone can post as any name. Real accounts, private chats, moderation and payments need a real backend (e.g. Supabase or Firebase) — the next step if VIN GO grows.
- **Chat is not push-notified**: messages arrive while the app is open (or next time it opens). Background push needs a server.

## Files

- `index.html` — shell, meta + share preview tags
- `styles.css` — dark theme, gradient accent, phone-first layout
- `app.js` — all logic (state, sync, views)
- `i18n.js` — all text in mr / hi / en
- `mqtt-lite.js` — tiny built-in MQTT 3.1.1 over WebSocket client (no dependency)
- `sw.js` — service worker (offline shell)
- `manifest.webmanifest` — PWA manifest
- `icons/` — app icon (192/512 webp, apple-touch png, favicons) and wordmark cut from the Rohan's VIN GO logo
- `og-cover.jpg` — share preview (icon + wordmark on dark gradient)
- `tests/logic.test.js` — Node unit tests (`node tests/logic.test.js`)

## Test

```
node tests/logic.test.js    # 30 checks: links, chat ids, sanitising, i18n, brokers
node tests/mqtt.test.js     # 29 checks: MQTT packet codec + fake-broker flow
```
