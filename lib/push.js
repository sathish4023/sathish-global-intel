export async function sendBackgroundPush(ev, { isUpdate = false } = {}) {
  const topic = ev.tier === 'L1' ? 'l1' : 'l2';
  const prefix = isUpdate ? `UPDATE • ${ev.tier}` : (ev.tier === 'L1' ? 'CRITICAL L1' : 'IMPORTANT L2');
  const title = `${prefix} — ${ev.country || ev.region || 'Global'}`;
  const body = ev.title;
  const results = [];

  // 1. Firebase Cloud Messaging (FCM) via firebase-admin when FIREBASE_SERVICE_ACCOUNT_JSON is set
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const admin = (await import('firebase-admin')).default;
      if (!admin.apps.length) {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
        admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
      }
      const msgId = await admin.messaging().send({
        topic,
        notification: { title, body },
        data: { eventId: String(ev.id), tier: ev.tier, url: String(ev.url || '') },
        android: {
          priority: ev.tier === 'L1' ? 'high' : 'normal',
          notification: { channelId: ev.tier === 'L1' ? 'l1_critical' : 'l2_important', sound: 'default' }
        }
      });
      results.push({ provider: 'fcm', ok: true, id: msgId });
    } catch (err) {
      results.push({ provider: 'fcm', ok: false, error: err.message });
    }
  }

  // 2. ntfy.sh fallback (zero-config mobile push when NTFY_TOPIC is set in Vercel env)
  if (process.env.NTFY_TOPIC) {
    try {
      const res = await fetch(`https://ntfy.sh/${encodeURIComponent(process.env.NTFY_TOPIC)}`, {
        method: 'POST',
        headers: {
          Title: title,
          Priority: ev.tier === 'L1' ? 'urgent' : 'high',
          Tags: ev.tier === 'L1' ? 'rotating_light,earth_asia' : 'zap,globe_with_meridians',
          Click: ev.url || 'https://sathish-global-intel.vercel.app/'
        },
        body: `${body}\nConfirmed by ${(ev.sources || []).length} source(s).`
      });
      results.push({ provider: 'ntfy', ok: res.ok });
    } catch (err) {
      results.push({ provider: 'ntfy', ok: false, error: err.message });
    }
  }

  return results;
}
