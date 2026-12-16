import { sendPushNotification } from '../lib/push-sender.js';
import { NOTIFICATION_CHANNELS } from '../lib/notifications.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).json({
      ok: true,
      channels: Object.values(NOTIFICATION_CHANNELS),
      configured: {
        fcm: Boolean(process.env.FCM_SERVER_KEY),
        ntfy: Boolean(process.env.NTFY_TOPIC)
      }
    });
  }

  try {
    const { tier = 'L1', category = 'disasters' } = req.body || {};
    const testItem = {
      id: `test-push-${Date.now()}`,
      canonical_key: `test-push-${Date.now()}`,
      tier,
      category,
      title: tier === 'L1'
        ? 'Test L1 Critical Alert — Red Siren & Triple Pulse'
        : category === 'movies'
        ? 'Test Entertainment Countdown — Purple Triple Tap'
        : category === 'tamil_nadu'
        ? 'Test Tamil Nadu Local Alert — Emerald Pulse'
        : 'Test L2 Important Alert — Amber Double Pulse',
      summary: 'Sent from Sathish Global Intel v4 Settings to verify your phone sound & vibration channel.',
      country: 'India',
      score: tier === 'L1' ? 99 : 82
    };

    const result = await sendPushNotification(testItem);
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Push test failed' });
  }
}
