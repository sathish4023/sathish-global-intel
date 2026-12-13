# Sathish Global Intel — 24/7 Backend + Android APK Package

## 1. Run the 24/7 Live 12-API Server (Local or Cloud)
```bash
npm install
cp .env.example .env   # Optional: add FRED, ACLED, or Event Registry keys
npm start
```
Open `http://localhost:4000` for the dashboard, `/api/events` for classified JSON signals, and `/api/status` for live feed health.

## 2. Build an Installable Android `.apk` (No Android Studio Needed)
1. Push this folder to a free GitHub repository (`main` branch).
2. Open the **Actions** tab → **Build Sathish Global Intel Android APK**.
3. Download `sathish-global-intel-apk` (`app-debug.apk`) and install it on your Android phone.
