import { getJson } from '../lib/store.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  const health = await getJson('sgi:health', { checked_at: null, sources: {} });
  const list = Object.values(health.sources || {});
  const healthyCount = list.filter(s => s.status === 'HEALTHY').length;
  return res.status(200).json({
    checked_at: health.checked_at,
    summary: `${healthyCount}/${list.length || 9} sources healthy`,
    sources: health.sources || {}
  });
}
