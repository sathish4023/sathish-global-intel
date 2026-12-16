# Sathish Global Intel v4 — Phase 4 (Android Notification Channels & Background Push)

## 6 Distinct Android Notification Channels
Even when your phone is on **silent or vibrate**, you can tell what arrived from the vibration signature alone:
- **`l1_critical_v2` (Red Siren — MAX importance)**: Urgent triple-long pulse `[500, 150, 500, 150, 700]ms`. Always bypasses overnight IST Quiet Hours (23:00–07:00).
- **`l2_important_v2` (Amber — HIGH importance)**: Crisp double-pulse `[220, 140, 220]ms`. Pauses during Quiet Hours.
- **`entertainment_v2` (Purple — Movies & Launches)**: Playful triple short tap `[140, 90, 140, 90, 140]ms`.
- **`tamil_nadu_v2` (Emerald — Tamil Nadu Local)**: Long-short local signature `[300, 120, 180]ms`.
- **`space_v2` (Sky Blue — Space & Asteroids)**: Short-long orbital signature `[180, 120, 280]ms`.
- **`l3_digest_v2` (Silent 8:00 IST Daily Summary)**: Silent, zero vibration.

## Background Push Setup (2 Easy Options)
1. **Zero-Config Fastest Option (`ntfy.sh`)**:
   - Install the free **ntfy** app on Android, pick a private topic name (e.g. `sathish-intel-9941`), and set `NTFY_TOPIC=sathish-intel-9941` in Vercel Environment Variables.
   - Every 5-minute `/api/poll` run pushes new L1/L2 alerts to your phone immediately, and tapping a notification opens `/?open=<item_id>` directly to that event's brief.
2. **Native APK Firebase Cloud Messaging (`FCM`)**:
   - Add `FCM_SERVER_KEY` in Vercel Environment Variables. The Capacitor bridge (`public/js/native-push.js`) automatically registers all 6 Android channels and subscribes to topics `l1`, `l2`, `entertainment`, `tamil_nadu`, and `space`.
