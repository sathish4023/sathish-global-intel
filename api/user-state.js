import { setUserItemState, getUserStates } from '../lib/db.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const deviceId = req.query?.device_id || 'default';
    return res.status(200).json({ states: await getUserStates(deviceId) });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { device_id = 'default', item_id, item_ids, state, active = true } = req.body || {};
  if (!['seen', 'saved', 'pinned'].includes(state)) return res.status(400).json({ error: 'Invalid state' });

  if (Array.isArray(item_ids)) {
    const results = await Promise.all(item_ids.map(id => setUserItemState({ deviceId: device_id, itemId: id, state, active })));
    return res.status(200).json({ ok: true, count: results.length });
  }
  if (!item_id) return res.status(400).json({ error: 'Missing item_id' });
  const row = await setUserItemState({ deviceId: device_id, itemId: item_id, state, active });
  return res.status(200).json({ ok: true, row });
}
