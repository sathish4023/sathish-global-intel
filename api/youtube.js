import { getYouTubeChannels, addYouTubeChannel, removeYouTubeChannel } from '../lib/db.js';
import { resolveYouTubeHandle } from '../lib/sources-youtube.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const channels = await getYouTubeChannels();
      return res.status(200).json({ ok: true, channels });
    }

    if (req.method === 'POST') {
      const { handle, channel_id = null, name = null, category = 'tamil_nadu' } = req.body || {};
      if (!handle && !channel_id) {
        return res.status(400).json({ error: 'handle or channel_id is required' });
      }
      let resolved;
      if (channel_id) {
        resolved = { handle: handle || channel_id, channel_id, name: name || handle || channel_id };
      } else {
        resolved = await resolveYouTubeHandle(handle);
      }
      const channels = await addYouTubeChannel({ ...resolved, category });
      return res.status(200).json({ ok: true, added: resolved, channels });
    }

    if (req.method === 'DELETE') {
      const key = String(req.query?.handle || req.query?.channel_id || req.body?.handle || '').trim();
      if (!key) return res.status(400).json({ error: 'handle or channel_id is required' });
      const channels = await removeYouTubeChannel(key);
      return res.status(200).json({ ok: true, channels });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'YouTube channel error' });
  }
}
