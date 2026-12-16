import { getAllItems } from '../lib/db.js';
import { answerGroundedQuestion } from '../lib/voice-engine.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST required' });
  }
  try {
    const { question = '', client_items = [] } = req.body || {};
    const dbItems = await getAllItems();
    const items = dbItems.length ? dbItems : (Array.isArray(client_items) ? client_items : []);
    const result = await answerGroundedQuestion(question, items);
    return res.status(200).json({ ok: true, ...result, grounded_count: items.length });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Ask endpoint failed' });
  }
}
