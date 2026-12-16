import { parseFeedXml } from './rss-parser.js';

/**
 * Phase 3: YouTube Channel RSS Monitor (@handle resolver + free Atom feed poller).
 * - Resolves @handle or channel URL -> UC... channel_id server-side.
 * - Polls https://www.youtube.com/feeds/videos.xml?channel_id=UC... with zero YouTube API quota cost.
 */

export const DEFAULT_YOUTUBE_CHANNELS = [
  { handle: '@ISROOfficial', name: 'ISRO Official', channel_id: 'UCw5hEVOTfz_AfzsNFwyNlNg', category: 'space' },
  { handle: '@MarquesBrownlee', name: 'MKBHD', channel_id: 'UCBJycsmduvYEL83R_U4JriQ', category: 'mobiles' },
  { handle: '@AutocarIndia', name: 'Autocar India', channel_id: 'UCjWs22xK8uQ4hK8f_3oJ-pA', category: 'cars' },
  { handle: '@TamilTechOfficial', name: 'Tamil Tech', channel_id: 'UC5aM5E5G0G5i5R5m5v5t5gQ', category: 'tamil_nadu' }
];

export function extractChannelIdFromHtml(html = '') {
  if (!html) return null;
  const patterns = [
    /"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{20,})"/,
    /itemprop="channelId"\s+content="(UC[a-zA-Z0-9_-]{20,})"/,
    /channel_id=(UC[a-zA-Z0-9_-]{20,})/,
    /"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{20,})"/
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) return m[1];
  }
  return null;
}

export async function resolveYouTubeHandle(input) {
  const clean = String(input || '').trim();
  if (!clean) throw new Error('YouTube handle or channel ID is required');

  // Direct UC... channel ID
  const directMatch = clean.match(/\b(UC[a-zA-Z0-9_-]{20,})\b/);
  if (directMatch) {
    return {
      handle: clean.startsWith('@') ? clean : directMatch[1],
      channel_id: directMatch[1],
      name: clean
    };
  }

  const handle = clean.startsWith('@')
    ? clean
    : clean.includes('youtube.com/@')
    ? '@' + clean.split('youtube.com/@')[1].split(/[/?#]/)[0]
    : '@' + clean.replace(/^@+/, '');

  const pageUrl = `https://www.youtube.com/${encodeURIComponent(handle)}`;
  const res = await fetch(pageUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SathishGlobalIntel/4.0)' },
    signal: AbortSignal.timeout(7000)
  });
  if (!res.ok) throw new Error(`Could not resolve ${handle} (HTTP ${res.status})`);
  const html = await res.text();
  const channelId = extractChannelIdFromHtml(html);
  if (!channelId) throw new Error(`Channel ID not found for ${handle}`);

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const name = titleMatch ? titleMatch[1].replace(/\s*-\s*YouTube\s*$/i, '').trim() : handle;

  return { handle, channel_id: channelId, name };
}

export function buildYouTubeFeedUrl(channelId) {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
}

export function normalizeYouTubeEntries(channel, entries, { nowDate = new Date() } = {}) {
  return entries.map(e => {
    const key = `yt-${channel.channel_id}-${(e.guid || e.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
    return {
      id: key,
      canonical_key: key,
      category: channel.category || 'tamil_nadu',
      subtags: ['YouTube', channel.handle || channel.name],
      title: `[YouTube • ${channel.name}] ${e.title}`,
      summary: e.summary || `New upload from ${channel.name} (${channel.handle})`,
      url: e.url || `https://www.youtube.com/channel/${channel.channel_id}`,
      image_url: e.imageUrl || null,
      country: channel.category === 'tamil_nadu' ? 'India' : 'Global',
      region: channel.category === 'tamil_nadu' ? 'Tamil Nadu' : 'YouTube',
      lat: channel.category === 'tamil_nadu' ? 13.0827 : null,
      lng: channel.category === 'tamil_nadu' ? 80.2707 : null,
      event_time: e.publishedAt || nowDate.toISOString(),
      sources: [{ name: `YouTube: ${channel.name}`, time: e.publishedAt || nowDate.toISOString(), url: e.url }],
      extra: { youtube_handle: channel.handle, youtube_channel_id: channel.channel_id }
    };
  });
}

export async function fetchYouTubeChannelRss(channel, { timeoutMs = 7000 } = {}) {
  const t0 = Date.now();
  const url = buildYouTubeFeedUrl(channel.channel_id);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'SathishGlobalIntel/4.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`YouTube RSS HTTP ${res.status}`);
  const xml = await res.text();
  const entries = parseFeedXml(xml, { maxItems: 5 });
  const items = normalizeYouTubeEntries(channel, entries);
  return { items, latencyMs: Date.now() - t0 };
}
