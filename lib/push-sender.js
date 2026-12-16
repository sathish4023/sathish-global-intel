import { resolveChannelForItem, shouldDispatchPush } from './notifications.js';

/**
 * Phase 4: Server-Side Background Push Dispatcher
 * - Supports Firebase Cloud Messaging (FCM) via FCM_SERVER_KEY env var
 * - Supports zero-config ntfy.sh fallback via NTFY_TOPIC env var (works on Android immediately!)
 * - Secrets live ONLY in Vercel environment variables, never in client HTML.
 */

const APP_BASE_URL = process.env.APP_PUBLIC_URL || 'https://sathish-global-intel.vercel.app';

export function buildPushPayload(item, channel) {
  const openUrl = `${APP_BASE_URL}/?open=${encodeURIComponent(item.id || item.canonical_key || '')}`;
  const tagPrefix = channel.id === 'l1_critical_v2' ? '[L1 CRITICAL]' : channel.id === 'entertainment_v2' ? '[LAUNCH / MOVIE]' : channel.id === 'tamil_nadu_v2' ? '[TAMIL NADU]' : '[L2 INTEL]';

  return {
    title: `${tagPrefix} ${item.title}`,
    body: (item.summary || `${item.country || 'Global'} • Score ${item.score || 80}/100`).slice(0, 220),
    channel_id: channel.id,
    topic: channel.topic,
    color: channel.color,
    vibration: channel.vibration,
    ntfyPriority: channel.ntfyPriority,
    openUrl,
    data: {
      item_id: String(item.id || item.canonical_key || ''),
      channel_id: channel.id,
      tier: String(item.tier || 'L2'),
      category: String(item.category || 'disasters'),
      open_url: openUrl
    }
  };
}

export async function sendPushNotification(item, {
  fcmKey = process.env.FCM_SERVER_KEY,
  ntfyTopic = process.env.NTFY_TOPIC,
  ntfyBase = process.env.NTFY_BASE_URL || 'https://ntfy.sh',
  fetchImpl = fetch
} = {}) {
  const channel = resolveChannelForItem(item);
  const payload = buildPushPayload(item, channel);
  const results = [];

  if (fcmKey) {
    try {
      const fcmRes = await fetchImpl('https://fcm.googleapis.com/fcm/send', {
        method: 'POST',
        headers: {
          Authorization: `key=${fcmKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          to: `/topics/${payload.topic}`,
          priority: channel.importance >= 5 ? 'high' : 'normal',
          notification: {
            title: payload.title,
            body: payload.body,
            android_channel_id: payload.channel_id,
            color: payload.color,
            sound: channel.sound || 'default'
          },
          data: payload.data
        }),
        signal: AbortSignal.timeout(6000)
      });
      results.push({ provider: 'fcm', ok: fcmRes.ok, status: fcmRes.status });
    } catch (e) {
      results.push({ provider: 'fcm', ok: false, error: e.message });
    }
  }

  if (ntfyTopic) {
    try {
      const ntfyRes = await fetchImpl(`${ntfyBase.replace(/\/$/, '')}/${encodeURIComponent(ntfyTopic)}`, {
        method: 'POST',
        headers: {
          Title: payload.title,
          Priority: String(payload.ntfyPriority),
          Tags: channel.id === 'l1_critical_v2' ? 'rotating_light,warning' : channel.id === 'entertainment_v2' ? 'clapper' : 'satellite',
          Click: payload.openUrl
        },
        body: payload.body,
        signal: AbortSignal.timeout(6000)
      });
      results.push({ provider: 'ntfy', ok: ntfyRes.ok, status: ntfyRes.status });
    } catch (e) {
      results.push({ provider: 'ntfy', ok: false, error: e.message });
    }
  }

  if (!fcmKey && !ntfyTopic) {
    results.push({ provider: 'dry-run', ok: true, note: 'Set FCM_SERVER_KEY or NTFY_TOPIC in Vercel env vars to deliver to phone' });
  }

  return { payload, channel: channel.id, results };
}

export async function dispatchNewAlerts(items, { pushedIds = new Set(), nowDate = new Date(), maxPerPoll = 5, sendImpl = sendPushNotification } = {}) {
  const dispatched = [];
  const skipped = [];

  for (const item of items) {
    if (dispatched.length >= maxPerPoll) break;
    const check = shouldDispatchPush(item, { pushedIds, nowDate });
    if (!check.send) {
      skipped.push({ id: item.id, reason: check.reason });
      continue;
    }
    const res = await sendImpl(item);
    pushedIds.add(item.id);
    if (item.canonical_key) pushedIds.add(item.canonical_key);
    dispatched.push({ id: item.id, channel: res.channel, results: res.results });
  }

  return { dispatched, skipped };
}
