import { DEFAULT_WATCHLIST } from './categories.js';
import { DEFAULT_YOUTUBE_CHANNELS } from './sources-youtube.js';

const mem = {
  items: new Map(),
  sources: new Map(),
  watchlist: [...DEFAULT_WATCHLIST],
  youtubeChannels: [...DEFAULT_YOUTUBE_CHANNELS],
  userState: new Map(),
  pushLog: []
};

function hasSupabase() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function hasUpstash() {
  return Boolean((process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) && (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN));
}

async function sbFetch(path, options = {}) {
  const url = `${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
      ...(options.headers || {})
    }
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  const txt = await res.text();
  return txt ? JSON.parse(txt) : [];
}

async function redisCmd(args) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return (await res.json()).result;
}

export async function getAllItems({ sinceIso = null } = {}) {
  try {
    if (hasSupabase()) {
      const q = sinceIso ? `items?last_seen=gt.${encodeURIComponent(sinceIso)}&order=event_time.desc&limit=450` : 'items?order=event_time.desc&limit=450';
      return await sbFetch(q);
    }
    if (hasUpstash()) {
      const raw = await redisCmd(['GET', 'sgi_v4:items']);
      const list = raw ? JSON.parse(raw) : [];
      return sinceIso ? list.filter(i => new Date(i.last_seen) > new Date(sinceIso)) : list;
    }
  } catch (e) {}
  const arr = Array.from(mem.items.values());
  return sinceIso ? arr.filter(i => new Date(i.last_seen) > new Date(sinceIso)) : arr;
}

export async function upsertItems(items) {
  const nowIso = new Date().toISOString();
  const purgeIso = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  const normalized = items.map(it => ({
    ...it,
    first_seen: it.first_seen || nowIso,
    last_seen: nowIso,
    purge_at: it.purge_at || purgeIso
  }));

  normalized.forEach(it => mem.items.set(it.canonical_key, it));

  try {
    if (hasSupabase() && normalized.length) {
      await sbFetch('items?on_conflict=canonical_key', { method: 'POST', body: JSON.stringify(normalized) });
    } else if (hasUpstash()) {
      const existing = await getAllItems();
      const map = new Map(existing.map(i => [i.canonical_key, i]));
      normalized.forEach(i => map.set(i.canonical_key, i));
      await redisCmd(['SET', 'sgi_v4:items', JSON.stringify(Array.from(map.values()).slice(0, 600)), 'EX', '2592000']);
    }
  } catch (e) {}

  return normalized;
}

export async function saveSourceHealth(healthMap) {
  Object.entries(healthMap).forEach(([id, h]) => mem.sources.set(id, { id, ...h }));
  try {
    if (hasUpstash()) await redisCmd(['SET', 'sgi_v4:health', JSON.stringify(healthMap), 'EX', '86400']);
  } catch (e) {}
}

export async function getSourceHealth() {
  try {
    if (hasUpstash()) {
      const raw = await redisCmd(['GET', 'sgi_v4:health']);
      if (raw) return JSON.parse(raw);
    }
  } catch (e) {}
  return Object.fromEntries(mem.sources.entries());
}

export async function getWatchlist() {
  try {
    if (hasSupabase()) return await sbFetch('watchlist?select=*');
    if (hasUpstash()) {
      const raw = await redisCmd(['GET', 'sgi_v4:watchlist']);
      if (raw) return JSON.parse(raw);
    }
  } catch (e) {}
  return mem.watchlist;
}

export async function addWatchlistKeyword({ keyword, category = null, min_tier = 'L2' }) {
  const clean = String(keyword || '').trim();
  if (!clean) return getWatchlist();
  if (!mem.watchlist.some(w => w.keyword.toLowerCase() === clean.toLowerCase())) {
    mem.watchlist.push({ keyword: clean, category, min_tier });
  }
  try {
    if (hasSupabase()) {
      await sbFetch('watchlist?on_conflict=keyword', { method: 'POST', body: JSON.stringify([{ keyword: clean, category, min_tier }]) });
    } else if (hasUpstash()) {
      await redisCmd(['SET', 'sgi_v4:watchlist', JSON.stringify(mem.watchlist)]);
    }
  } catch (e) {}
  return getWatchlist();
}

export async function removeWatchlistKeyword(keyword) {
  const clean = String(keyword || '').trim().toLowerCase();
  mem.watchlist = mem.watchlist.filter(w => w.keyword.toLowerCase() !== clean);
  try {
    if (hasSupabase()) {
      await sbFetch(`watchlist?keyword=ilike.${encodeURIComponent(keyword.trim())}`, { method: 'DELETE' });
    } else if (hasUpstash()) {
      await redisCmd(['SET', 'sgi_v4:watchlist', JSON.stringify(mem.watchlist)]);
    }
  } catch (e) {}
  return getWatchlist();
}

export async function getYouTubeChannels() {
  try {
    if (hasUpstash()) {
      const raw = await redisCmd(['GET', 'sgi_v4:yt_channels']);
      if (raw) return JSON.parse(raw);
    }
  } catch (e) {}
  return mem.youtubeChannels;
}

export async function addYouTubeChannel({ handle, channel_id, name, category = 'tamil_nadu' }) {
  const cleanId = String(channel_id || '').trim();
  const cleanHandle = String(handle || cleanId).trim();
  if (!cleanId) return getYouTubeChannels();
  if (!mem.youtubeChannels.some(c => c.channel_id === cleanId || c.handle.toLowerCase() === cleanHandle.toLowerCase())) {
    mem.youtubeChannels.push({ handle: cleanHandle, channel_id: cleanId, name: name || cleanHandle, category });
  }
  try {
    if (hasUpstash()) await redisCmd(['SET', 'sgi_v4:yt_channels', JSON.stringify(mem.youtubeChannels)]);
  } catch (e) {}
  return getYouTubeChannels();
}

export async function removeYouTubeChannel(handleOrId) {
  const clean = String(handleOrId || '').trim().toLowerCase();
  mem.youtubeChannels = mem.youtubeChannels.filter(c => c.handle.toLowerCase() !== clean && c.channel_id.toLowerCase() !== clean);
  try {
    if (hasUpstash()) await redisCmd(['SET', 'sgi_v4:yt_channels', JSON.stringify(mem.youtubeChannels)]);
  } catch (e) {}
  return getYouTubeChannels();
}

export async function setUserItemState({ deviceId, itemId, state, active = true }) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAt = state === 'seen' ? new Date(now + 7 * 24 * 3600 * 1000).toISOString() : null;
  const key = `${deviceId}:${itemId}:${state}`;

  if (active) {
    mem.userState.set(key, { device_id: deviceId, item_id: itemId, state, updated_at: nowIso, expires_at: expiresAt });
  } else {
    mem.userState.delete(key);
  }

  try {
    if (hasSupabase()) {
      if (active) {
        await sbFetch('user_state?on_conflict=device_id,item_id,state', {
          method: 'POST',
          body: JSON.stringify([{ device_id: deviceId, item_id: itemId, state, updated_at: nowIso, expires_at: expiresAt }])
        });
      } else {
        await sbFetch(`user_state?device_id=eq.${encodeURIComponent(deviceId)}&item_id=eq.${encodeURIComponent(itemId)}&state=eq.${encodeURIComponent(state)}`, { method: 'DELETE' });
      }
    }
  } catch (e) {}

  return { device_id: deviceId, item_id: itemId, state, active, expires_at: expiresAt };
}

export async function getUserStates(deviceId, nowMs = Date.now()) {
  try {
    if (hasSupabase()) {
      const rows = await sbFetch(`user_state?device_id=eq.${encodeURIComponent(deviceId)}`);
      return rows.filter(r => !r.expires_at || new Date(r.expires_at).getTime() > nowMs);
    }
  } catch (e) {}
  return Array.from(mem.userState.values())
    .filter(r => r.device_id === deviceId && (!r.expires_at || new Date(r.expires_at).getTime() > nowMs));
}

export function purgeExpiredRecords(nowMs = Date.now()) {
  for (const [k, row] of mem.userState.entries()) {
    if (row.expires_at && new Date(row.expires_at).getTime() <= nowMs) mem.userState.delete(k);
  }
  const savedItemIds = new Set(Array.from(mem.userState.values()).filter(r => r.state === 'saved').map(r => r.item_id));
  for (const [k, item] of mem.items.entries()) {
    if (!savedItemIds.has(item.id) && item.purge_at && new Date(item.purge_at).getTime() <= nowMs) {
      mem.items.delete(k);
    }
  }
}
