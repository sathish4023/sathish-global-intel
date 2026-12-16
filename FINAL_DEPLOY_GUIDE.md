# Sathish Global Intel v4 — Final Deployment & Android APK Guide

Everything in this ZIP is production-ready for **Vercel** (web + serverless `/api/*` backend) and **Capacitor Android APK** (built automatically via GitHub Actions).

---

## Step 1: Upload to GitHub

1. Unzip `sathish-global-intel-v4-final.zip` on your computer.
2. Open your repo: `https://github.com/sathish4023/sathish-global-intel`
3. Push all files to the `main` branch using Git:
   ```bash
   git add .
   git commit -m "Sathish Global Intel v4 FINAL (Phases 1-6)"
   git push origin main
   ```
   *(If uploading via the GitHub web interface instead of Git CLI: note that browser drag-and-drop skips hidden folders like `.github/`. Add `.github/workflows/build-android-apk.yml` and `.github/workflows/poll-every-5m.yml` via **Add file → Create new file** if they are not already present.)*

---

## Step 2: Set Up Database (Supabase Free Tier)

1. Open your Supabase project → **SQL Editor**.
2. Paste and run the contents of `db/schema.sql`.
3. Copy your **Project URL** (`SUPABASE_URL`) and **Service Role Key** (`SUPABASE_SERVICE_ROLE_KEY`).

---

## Step 3: Add Server-Only Secrets in Vercel

Open `https://vercel.com/sathish-global-intel/sathish-global-intel` → **Settings → Environment Variables**, add these (never put them in `public/index.html`):

| Variable | Purpose | Required? |
|---|---|---|
| `SUPABASE_URL` | Event history, Seen/Saved state, Watchlist | Recommended |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side DB read/write | Recommended |
| `GEMINI_API_KEY` | `/api/ask` voice/text Q&A + launch-date extraction | Recommended |
| `TMDB_API_KEY` | Movies & OTT release countdowns (T-7, T-1, Release Day) | Recommended |
| `TMDB_POPULARITY_THRESHOLD` | Default `100` | Optional |
| `NASA_API_KEY` | NASA NeoWs & DONKI space weather (defaults to `DEMO_KEY`) | Optional |
| `FCM_SERVER_KEY` | Native Android FCM push (L1/L2) | Optional |
| `NTFY_TOPIC` | Instant fallback push channel (e.g. `sathish-intel-private`) | Optional |
| `APP_PUBLIC_URL` | `https://sathish-global-intel.vercel.app` | Recommended |
| `CRON_SECRET` | Protects `/api/poll` from unauthorized triggers | Recommended |

Click **Redeploy** (or push to `main` — Vercel auto-deploys `https://sathish-global-intel.vercel.app`).

---

## Step 4: Enable 5-Minute Background Polling

1. In GitHub repo → **Settings → Secrets and variables → Actions**, add:
   - `POLL_URL` = `https://sathish-global-intel.vercel.app/api/poll`
   - `CRON_SECRET` = *(same secret you added in Vercel)*
2. `.github/workflows/poll-every-5m.yml` will automatically fetch, score, deduplicate, store, and push L1/L2 alerts every 5 minutes.

---

## Step 5: Download Your Android APK

1. Open `https://github.com/sathish4023/sathish-global-intel/actions`.
2. Click **Build Android APK** → click the latest green run (or click **Run workflow** manually).
3. Scroll down to **Artifacts** and download **`sathish-global-intel-v4-apk`**.
4. Unzip it on your Android phone and tap `app-debug.apk` to install.
   - Includes your custom dark radar app icon (`assets/app-icon.png`), microphone permissions (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`), vibration/notification permissions, and 6 distinct alert channels.
