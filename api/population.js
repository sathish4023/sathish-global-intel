import { fetchWorldBankPopulation, getBaselinePopulation } from '../lib/sources-population.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=86400');
  try {
    const data = await fetchWorldBankPopulation();
    return res.status(200).json({ ok: true, checked_at: new Date().toISOString(), ...data });
  } catch (err) {
    const fallback = getBaselinePopulation();
    return res.status(200).json({
      ok: true,
      checked_at: new Date().toISOString(),
      fallback_reason: err.message,
      ...fallback
    });
  }
}
