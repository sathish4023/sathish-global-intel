import { getJson, setJson } from '../lib/store.js';

export default async function handler(req, res) {
  const eventId = req.query?.id || req.body?.id;
  if (!eventId) return res.status(400).json({ error: 'Missing event id' });

  const cacheKey = `sgi:brief:${eventId}`;
  const cached = await getJson(cacheKey, null);
  if (cached) return res.status(200).json({ cached: true, brief: cached });

  const events = (await getJson('sgi:events', [])) || [];
  const ev = events.find(e => e.id === eventId) || req.body?.event;
  if (!ev) return res.status(404).json({ error: 'Event not found' });

  let brief = null;
  if (process.env.GEMINI_API_KEY) {
    try {
      const prompt = `You are JARVIS, an analytical global intelligence engine for Sathish in Bengaluru, India. Never invent facts. If sources disagree, explicitly note it. Return strict JSON with keys: what_happened, why_it_matters, who_is_affected, what_next. Event: ${JSON.stringify(ev)}`;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      });
      const data = await r.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) brief = JSON.parse(text);
    } catch (e) { /* deterministic fallback below */ }
  }

  if (!brief) {
    brief = {
      what_happened: `${ev.title} reported in ${ev.region || ev.country || 'Global'} (${(ev.sources || []).length} source(s)).`,
      why_it_matters: `Scored ${ev.score}/100 (${ev.tier}) based on ${(ev.reasons || ['global signal rules']).join(', ')}.`,
      who_is_affected: `Populations, infrastructure, and markets linked to ${ev.country || ev.region || 'the affected region'}.`,
      what_next: 'Monitoring official agencies for verified follow-up updates; you will only be alerted again if severity changes materially.'
    };
  }

  await setJson(cacheKey, brief, 604800);
  return res.status(200).json({ cached: false, brief });
}
