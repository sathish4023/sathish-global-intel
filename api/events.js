import { pollAllSources } from '../lib/sources.js';
import { dedupeAndRankItems } from '../lib/engine.js';
import { getAllItems, upsertItems, saveSourceHealth, getSourceHealth, getWatchlist, getYouTubeChannels, getUserStates } from '../lib/db.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
  const since = req.query?.since || null;
  const deviceId = req.query?.device_id || 'default';

  let items = await getAllItems({ sinceIso: since });
  let health = await getSourceHealth();
  const [watchlist, youtubeChannels] = await Promise.all([getWatchlist(), getYouTubeChannels()]);

  if (!items.length && !since) {
    const polled = await pollAllSources({ watchlist, youtubeChannels });
    items = dedupeAndRankItems(polled.items, { watchlist }).filter(i => i.tier !== 'SUPPRESSED');
    health = polled.health;
    await upsertItems(items);
    await saveSourceHealth(health);
  }

  const userStates = await getUserStates(deviceId);
  const launchCalendar = items
    .filter(i => i.extra?.launch_date_india)
    .sort((a, b) => String(a.extra.launch_date_india).localeCompare(String(b.extra.launch_date_india)))
    .slice(0, 40);

  return res.status(200).json({
    checked_at: new Date().toISOString(),
    cursor: new Date().toISOString(),
    count: items.length,
    items,
    launch_calendar: launchCalendar,
    watchlist,
    youtube_channels: youtubeChannels,
    user_state: userStates,
    health
  });
}
