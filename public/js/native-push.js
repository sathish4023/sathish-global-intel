/**
 * Phase 4: Capacitor Android Native Push & Notification Channel Bridge
 * Safely no-ops in standard desktop/mobile browsers and activates automatically inside the Android APK.
 */

export const ANDROID_CHANNELS = [
  { id: 'l1_critical_v2', name: 'L1 Critical Alerts (Red Siren)', description: 'Major disasters, quakes, TN cyclones, war', importance: 5, visibility: 1, lights: true, lightColor: '#ef4444', vibration: true },
  { id: 'l2_important_v2', name: 'L2 Important Intel (Amber)', description: 'AI models, major launches, Watchlist', importance: 4, visibility: 1, lights: true, lightColor: '#f59e0b', vibration: true },
  { id: 'entertainment_v2', name: 'Movies & Launches (Purple)', description: 'TMDB T-7, T-1, and Release Day alerts', importance: 4, visibility: 1, lights: true, lightColor: '#c084fc', vibration: true },
  { id: 'tamil_nadu_v2', name: 'Tamil Nadu Local (Emerald)', description: 'District weather, Chennai news, Tamil cinema', importance: 4, visibility: 1, lights: true, lightColor: '#10b981', vibration: true },
  { id: 'space_v2', name: 'Space & Asteroids (Blue)', description: 'ISRO/NASA launches, asteroids, solar storms', importance: 3, visibility: 1, lights: true, lightColor: '#38bdf8', vibration: true },
  { id: 'l3_digest_v2', name: 'L3 Daily Digest (8:00 IST Silent)', description: 'Silent daily briefing', importance: 2, visibility: 0, lights: false, vibration: false }
];

export async function initNativePush({ onOpenItem = () => {} } = {}) {
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) {
    return { native: false, channelsRegistered: 0 };
  }

  let channelsRegistered = 0;
  const LocalNotifications = Cap.Plugins?.LocalNotifications;
  if (LocalNotifications) {
    try {
      await LocalNotifications.requestPermissions();
      for (const ch of ANDROID_CHANNELS) {
        await LocalNotifications.createChannel(ch);
        channelsRegistered++;
      }
      LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
        const itemId = ev?.notification?.extra?.item_id;
        if (itemId) onOpenItem(itemId);
      });
    } catch {}
  }

  const FirebaseMessaging = Cap.Plugins?.FirebaseMessaging;
  if (FirebaseMessaging) {
    try {
      await FirebaseMessaging.requestPermissions();
      for (const topic of ['l1', 'l2', 'entertainment', 'tamil_nadu', 'space']) {
        await FirebaseMessaging.subscribeToTopic({ topic });
      }
      FirebaseMessaging.addListener('notificationActionPerformed', (ev) => {
        const itemId = ev?.notification?.data?.item_id;
        if (itemId) onOpenItem(itemId);
      });
    } catch {}
  }

  return { native: true, channelsRegistered };
}
