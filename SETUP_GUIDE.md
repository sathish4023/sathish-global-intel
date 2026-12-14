# Sathish Global Intel v3 (JARVIS Edition) — Setup Guide

## 1. Upload to GitHub & Auto-Deploy on Vercel
1. Unzip this package and upload all files (`api/`, `lib/`, `public/`, `tests/`, `package.json`, `vercel.json`, `capacitor.config.json`) to `github.com/sathish4023/sathish-global-intel`.
2. Vercel automatically deploys both the frontend and all `/api/*` serverless functions (`events`, `poll`, `health`, `brief`, `chat`).

## 2. Enable 72h/7d Cloud Storage + 24/7 Background Push (Vercel Env Vars)
In **Vercel → Project Settings → Environment Variables**, add:
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (free tier at upstash.com — stores 72h L1/L2 & 7d L3)
- `NTFY_TOPIC` (e.g. `sathish-jarvis-alerts-2026` — install the free **ntfy** app on Android and subscribe to that topic for instant lock-screen push even when the APK is closed!)
- *Optional FCM:* `FIREBASE_SERVICE_ACCOUNT_JSON` (for Firebase Cloud Messaging topics `l1` and `l2`)
- *Optional LLM:* `GEMINI_API_KEY` (powers live server-side AI Briefs & JARVIS Voice Co-Pilot)
- *Optional NASA:* `NASA_API_KEY` (free at api.nasa.gov)

## 3. Enable 5-Minute Background Polling
Add `.github/workflows/poll-every-5m.yml` via GitHub Actions so GitHub pings `https://sathish-global-intel.vercel.app/api/poll` every 5 minutes for free.

## 4. Run Acceptance Tests Locally
```bash
npm test
```
