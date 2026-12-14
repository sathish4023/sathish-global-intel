import { getJson } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required' });
  const { message = '', clientEvents = [] } = req.body || {};
  const storedEvents = (await getJson('sgi:events', [])) || [];
  const contextEvents = (storedEvents.length ? storedEvents : clientEvents).slice(0, 20);

  if (process.env.GEMINI_API_KEY) {
    try {
      const sys = `You are JARVIS, Sathish's calm, sharp, friendly AI co-pilot in Bengaluru, India. Never call him Boss. Answer using ONLY the verified global events below plus established science/space knowledge. Be concise and direct.\nLive Events:\n${JSON.stringify(contextEvents.map(e => ({ tier: e.tier, title: e.title, region: e.region, time: e.event_time, sources: (e.sources || []).length })))}`;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: `${sys}\n\nSathish asks: ${message}` }] }] })
      });
      const data = await r.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reply) return res.status(200).json({ reply, mode: 'gemini-live' });
    } catch (e) { /* fallback below */ }
  }

  const l1 = contextEvents.filter(e => e.tier === 'L1');
  const l2 = contextEvents.filter(e => e.tier === 'L2');
  const reply = `Hey Sathish — I'm tracking ${l1.length} Critical (L1) and ${l2.length} Important (L2) signals right now. ${l1[0] ? `Top alert: ${l1[0].title}.` : 'All critical threat channels are currently quiet.'}`;
  return res.status(200).json({ reply, mode: 'local-intel' });
}
