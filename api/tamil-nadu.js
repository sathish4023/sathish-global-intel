import { fetchTamilNaduWeather, TN_RSS_FEEDS, fetchTamilNaduRssFeed } from '../lib/sources-tamilnadu.js';
import { getYouTubeChannels, getAllItems } from '../lib/db.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
  try {
    const [weatherRes, rssSettled, ytChannels, cachedItems] = await Promise.all([
      fetchTamilNaduWeather().catch(err => ({ weatherCards: [], items: [], error: err.message })),
      Promise.allSettled(TN_RSS_FEEDS.map(f => fetchTamilNaduRssFeed(f))),
      getYouTubeChannels(),
      getAllItems()
    ]);

    const rssItems = [];
    rssSettled.forEach(r => {
      if (r.status === 'fulfilled') rssItems.push(...(r.value.items || []));
    });

    const cachedTn = cachedItems.filter(i => i.category === 'tamil_nadu');
    const byId = new Map();
    [...cachedTn, ...(weatherRes.items || []), ...rssItems].forEach(it => byId.set(it.id, it));

    return res.status(200).json({
      ok: true,
      checked_at: new Date().toISOString(),
      weather: weatherRes.weatherCards || [],
      youtube_channels: ytChannels,
      items: Array.from(byId.values()).sort((a, b) => new Date(b.event_time) - new Date(a.event_time))
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Tamil Nadu feed error' });
  }
}
