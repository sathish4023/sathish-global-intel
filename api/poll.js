import { fetchAllUpstreamSources } from '../lib/sources.js';
import { mergeAndRankEvents, shouldDispatchPush, DEFAULT_TIER_SETTINGS } from '../lib/engine.js';
import { getJson, setJson, pruneByRetention } from '../lib/store.js';
import { sendBackgroundPush } from '../lib/push.js';

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized poll request' });
  }

  const prevEvents = (await getJson('sgi:events', [])) || [];
  const pushLog = (await getJson('sgi:push_log', [])) || [];
  const lastCursor = await getJson('sgi:last_poll', null);

  const { events: freshRaw, health, checked_at } = await fetchAllUpstreamSources({ sinceIso: lastCursor });
  const prevById = new Map(prevEvents.map(e => [e.id, e]));

  const combined = mergeAndRankEvents([...prevEvents, ...freshRaw], DEFAULT_TIER_SETTINGS);
  const retained = pruneByRetention(combined);

  const pushedNow = [];
  for (const ev of retained) {
    const prev = prevById.get(ev.id);
    const decision = shouldDispatchPush(ev, prev, pushLog, DEFAULT_TIER_SETTINGS);
    if (decision.send) {
      const delivery = await sendBackgroundPush(ev, { isUpdate: decision.isUpdate });
      ev.pushed = true;
      pushLog.push(Date.now());
      pushedNow.push({ id: ev.id, tier: ev.tier, isUpdate: decision.isUpdate, delivery });
    } else if (prev?.pushed) {
      ev.pushed = true;
    }
  }

  await setJson('sgi:events', retained, 604800);
  await setJson('sgi:health', { checked_at, sources: health }, 86400);
  await setJson('sgi:push_log', pushLog.slice(-50), 86400);
  await setJson('sgi:last_poll', checked_at, 86400);

  return res.status(200).json({
    ok: true,
    checked_at,
    total_stored: retained.length,
    pushed_count: pushedNow.length,
    pushed: pushedNow,
    health
  });
}
