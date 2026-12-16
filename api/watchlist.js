import { getWatchlist, addWatchlistKeyword, removeWatchlistKeyword } from '../lib/db.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const list = await getWatchlist();
      return res.status(200).json({ ok: true, watchlist: list });
    }

    if (req.method === 'POST') {
      const { keyword, category = null, min_tier = 'L2' } = req.body || {};
      const clean = String(keyword || '').trim();
      if (!clean) return res.status(400).json({ error: 'keyword is required' });
      const updated = await addWatchlistKeyword({ keyword: clean, category, min_tier });
      return res.status(200).json({ ok: true, watchlist: updated });
    }

    if (req.method === 'DELETE') {
      const keyword = String(req.query?.keyword || req.body?.keyword || '').trim();
      if (!keyword) return res.status(400).json({ error: 'keyword is required' });
      const updated = await removeWatchlistKeyword(keyword);
      return res.status(200).json({ ok: true, watchlist: updated });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Watchlist error' });
  }
}
