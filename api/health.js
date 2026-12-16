import { getSourceHealth } from '../lib/db.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
  const health = await getSourceHealth();
  const vals = Object.values(health);
  const okCount = vals.filter(v => v.status === 'HEALTHY').length;
  return res.status(200).json({ summary: `${okCount}/${vals.length || 8} sources healthy`, sources: health });
}
