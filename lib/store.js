const memStore = new Map();

function getRedisCreds() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function redisCmd(commandArgs) {
  const creds = getRedisCreds();
  if (!creds) return null;
  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs)
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  const data = await res.json();
  return data.result;
}

export async function getJson(key, fallback = null) {
  try {
    const creds = getRedisCreds();
    if (creds) {
      const raw = await redisCmd(['GET', key]);
      return raw ? JSON.parse(raw) : fallback;
    }
  } catch (e) { /* fall back to memory */ }
  return memStore.has(key) ? memStore.get(key) : fallback;
}

export async function setJson(key, value, ttlSec = 259200) {
  memStore.set(key, value);
  try {
    const creds = getRedisCreds();
    if (creds) {
      await redisCmd(['SET', key, JSON.stringify(value), 'EX', String(ttlSec)]);
    }
  } catch (e) { /* non-fatal in-memory fallback */ }
}

export function pruneByRetention(events, nowMs = Date.now()) {
  const h72 = 72 * 3600 * 1000;
  const d7 = 7 * 24 * 3600 * 1000;
  return events.filter(ev => {
    const age = nowMs - new Date(ev.event_time || ev.first_seen || nowMs).getTime();
    if (ev.tier === 'L1' || ev.tier === 'L2') return age <= h72;
    if (ev.tier === 'L3') return age <= d7;
    return false;
  });
}
