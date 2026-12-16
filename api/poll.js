import { pollAllSources } from '../lib/sources.js';
import { dedupeAndRankItems } from '../lib/engine.js';
import { getAllItems, upsertItems, saveSourceHealth, getWatchlist, getYouTubeChannels, purgeExpiredRecords } from '../lib/db.js';
import { dispatchNewAlerts } from '../lib/push-sender.js';

const pushedCache = new Set();

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  purgeExpiredRecords();
  const [existing, watchlist, youtubeChannels] = await Promise.all([
    getAllItems(),
    getWatchlist(),
    getYouTubeChannels()
  ]);

  const existingIds = new Set(existing.map(i => i.canonical_key || i.id));
  const { items: fresh, health, checked_at } = await pollAllSources({ watchlist, youtubeChannels });
  const ranked = dedupeAndRankItems([...existing, ...fresh], { watchlist }).filter(i => i.tier !== 'SUPPRESSED');
  await upsertItems(ranked);
  await saveSourceHealth(health);

  // Dispatch background push only for newly discovered L1 & L2 signals
  const newlyDiscovered = ranked.filter(i => !existingIds.has(i.canonical_key || i.id));
  const pushSummary = await dispatchNewAlerts(newlyDiscovered, { pushedIds: pushedCache });

  return res.status(200).json({
    ok: true,
    checked_at,
    stored: ranked.length,
    pushed: pushSummary.dispatched.length,
    push_details: pushSummary.dispatched,
    health
  });
}
