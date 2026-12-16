# Sathish Global Intel v4 — Phase 1

## What is included in Phase 1
1. **Database (`db/schema.sql` + `lib/db.js`)**:
   - 6 Supabase Postgres tables (`sources`, `items`, `watchlist`, `user_state`, `push_log`, `population_cache`).
   - Automatic fallback adapter: Supabase REST -> Upstash Redis -> in-memory store.
   - Automatic 7-day `seen` expiry while `saved` items never expire.
2. **Backend APIs & Importance Engine (`/api/*` + `lib/*`)**:
   - `/api/poll`, `/api/events?since=...`, `/api/user-state`, `/api/health`.
   - 0–100 Importance Engine (`lib/engine.js`) with cross-source quake merging (USGS + EMSC + CENC China within ~65s, ~105km, ~0.55 mag), NASA NeoWs/EONET, GDACS, Spaceflight News v4, and server-side GDELT DOC 2.0 (zero browser 429 errors).
   - 15 categories (`lib/categories.js`) + starter Watchlist (`Avengers`, `Dune`, `ISRO`, `iPhone`, `Royal Enfield`, `Chennai`).
3. **Frontend (`public/index.html`)**:
   - Mobile 5-tab bottom bar (`NOW`, `CATEGORIES`, `TAMIL NADU`, `MAP`, `SPACE 3D`) + `More` drawer (`Archive`, `Population`, `Sources`, `Settings`, `System`).
   - One-tap **Seen** tick (moves to collapsed Seen drawer), **Pin**, **Save**, **"NEW since last visit"** divider, per-category **`NEW (n)`** counters, saved filter presets, and **IndexedDB** offline cache.
   - **Color-Coded Live Natural Disaster & Global Radar Map** (distinct colors for Earthquake, Tsunami, Cyclone, Flood, Volcano, Wildfire, Conflict, Space/AI).
   - Zero "Boss" or "Hi Sathish" greeting anywhere; offline fallback cards explicitly badged `SAMPLE`.

## Quick Setup
1. Upload all files in this zip to your GitHub repository (`sathish4023/sathish-global-intel`).
   - *Note*: GitHub's web drag-and-drop uploader skips hidden dot-folders like `.github/`. If needed, update `.github/workflows/poll-every-5m.yml` and `.github/workflows/build-android-apk.yml` using GitHub's **Add file -> Create new file** button.
2. In Supabase SQL Editor, run `db/schema.sql`.
3. In Vercel Project Settings -> Environment Variables, add the keys listed in `.env.example` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `POLL_SECRET`, `NASA_API_KEY`). Never put API keys in `public/index.html`.
4. Run `node tests/phase1.test.mjs` locally or in CI to verify all 5 Phase 1 tests pass.
