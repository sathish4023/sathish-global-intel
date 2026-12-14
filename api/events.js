import { fetchAllUpstreamSources } from '../lib/sources.js';
import { mergeAndRankEvents, DEFAULT_TIER_SETTINGS } from '../lib/engine.js';
import { getJson, setJson, pruneByRetention } from '../lib/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
  let events = await getJson('sgi:events', null);
  let healthBundle = await getJson('sgi:health', null);

  // Cold-start live fetch if Redis/memory is empty
  if (!events || events.length === 0) {
    const fetched = await fetchAllUpstreamSources();
    events = pruneByRetention(mergeAndRankEvents(fetched.events, DEFAULT_TIER_SETTINGS));
    healthBundle = { checked_at: fetched.checked_at, sources: fetched.health };
    await setJson('sgi:events', events, 604800);
    await setJson('sgi:health', healthBundle, 86400);
  }

  const since = req.query?.since ? new Date(req.query.since).getTime() : 0;
  const filtered = since ? events.filter(e => new Date(e.first_seen || e.event_time).getTime() > since) : events;

  return res.status(200).json({
    checked_at: healthBundle?.checked_at || new Date().toISOString(),
    health: healthBundle?.sources || {},
    count: filtered.length,
    events: filtered
  });
}
