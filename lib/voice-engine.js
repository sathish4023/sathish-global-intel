/**
 * Phase 6: Database-Grounded Voice & Ask Engine
 * - STRICT ZERO GREETING: First words must ALWAYS be the direct answer.
 * - Never calls Sathish "Boss".
 * - Grounded strictly in the live database items (never invents events).
 */

export function stripGreetingPrefix(text = '') {
  if (!text) return '';
  let clean = String(text).trim();
  const greetingRe = /^(?:(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|greetings|welcome(?:\s+back)?)\b[\s,!.:-]*(?:sathish|boss|sir|friend)?[\s,!.:-]*|(?:sure|certainly|of\s+course|here(?:'s|\s+is)\s+(?:what|the)\s+[^:.]*?)[\s,!.:-]+)/i;
  // Strip up to 2 leading greeting/filler clauses
  for (let i = 0; i < 2; i++) {
    const next = clean.replace(greetingRe, '').trim();
    if (next === clean || !next) break;
    clean = next;
  }
  // Remove any stray "Boss" address
  clean = clean.replace(/\bBoss\b,?\s*/gi, '').trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : '';
}

export function buildDeterministicGroundedAnswer(question, items = []) {
  const q = String(question || '').toLowerCase();
  const list = Array.isArray(items) ? items : [];

  if (!list.length) {
    return 'No signals are currently stored in the feed. Tap Refresh to pull live updates.';
  }

  const l1 = list.filter(i => i.tier === 'L1' || i.tier === 1);
  const launches = list.filter(i => i.extra?.launch_date_india || i.launch_date_india);

  if (/quake|earth|tsunami|cyclone|disaster|volcano|flood/i.test(q)) {
    const dis = list.filter(i => i.category === 'disasters');
    if (!dis.length) return 'No active natural disaster alerts are in the current window.';
    const top = dis.slice(0, 2).map(d => `${d.title} (${d.tier})`).join('; ');
    return `${dis.length} natural disaster signal${dis.length > 1 ? 's' : ''} tracked. Top: ${top}.`;
  }

  if (/tamil|chennai|coimbatore|madurai|weather|rain|csk/i.test(q)) {
    const tn = list.filter(i => i.category === 'tamil_nadu' || /tamil|chennai/i.test(`${i.title} ${i.region}`));
    if (!tn.length) return 'No Tamil Nadu alerts are active right now.';
    return `${tn.length} Tamil Nadu update${tn.length > 1 ? 's' : ''} tracked. Latest: ${tn[0].title}.`;
  }

  if (/movie|avengers|dune|launch|bike|car|phone|mobile|release/i.test(q)) {
    if (!launches.length) return 'No upcoming India launch or release dates are currently stored.';
    const top = launches.slice(0, 3).map(l => `${l.title} (${l.extra?.launch_date_india || l.launch_date_india})`).join('; ');
    return `${launches.length} India launch/release date${launches.length > 1 ? 's' : ''} tracked: ${top}.`;
  }

  if (/space|isro|nasa|asteroid|solar|iss/i.test(q)) {
    const sp = list.filter(i => i.category === 'space');
    if (!sp.length) return 'No space or asteroid alerts are active right now.';
    return `${sp.length} space signal${sp.length > 1 ? 's' : ''} tracked. Latest: ${sp[0].title}.`;
  }

  if (l1.length > 0) {
    return `${l1.length} Level 1 critical alert${l1.length > 1 ? 's' : ''} active right now. Highest priority: ${l1[0].title}. ${list.length} total signals tracked.`;
  }
  return `Zero Level 1 critical alerts right now. ${list.length} total signals tracked, led by: ${list[0].title}.`;
}

export async function answerGroundedQuestion(question, items = [], { apiKey = process.env.GEMINI_API_KEY, fetchImpl = fetch } = {}) {
  const cleanQ = String(question || '').trim();
  if (!cleanQ) return { answer: 'Ask about any active disaster, Tamil Nadu update, launch date, or space event.', model: 'local' };

  const fallback = stripGreetingPrefix(buildDeterministicGroundedAnswer(cleanQ, items));
  if (!apiKey) {
    return { answer: fallback, model: 'grounded-local' };
  }

  const contextLines = items.slice(0, 25).map((it, idx) => {
    const dt = it.extra?.launch_date_india ? ` | India Date: ${it.extra.launch_date_india}` : '';
    const price = it.extra?.price_inr ? ` | Price: ${it.extra.price_inr}` : '';
    return `${idx + 1}. [${it.tier}] [${it.category}] ${it.title}${dt}${price} — ${(it.summary || '').slice(0, 140)}`;
  }).join('\n');

  const systemInstruction = `You are Sathish's personal global intelligence co-pilot (concise JARVIS style, friendly peer).
STRICT RULES:
1. ZERO GREETING. Never say "Hi Sathish", "Hello", "Hey", "Good morning", "Sure", or "Boss". Start immediately with the direct answer in sentence 1.
2. Answer ONLY from the LIVE DATABASE SIGNALS provided below. Never invent events, dates, or numbers. If the database does not contain an answer, say so in one short sentence.
3. Keep the reply under 3 concise sentences so it sounds natural when spoken aloud.`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: `LIVE DATABASE SIGNALS:\n${contextLines || 'None'}\n\nQUESTION: ${cleanQ}` }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 220 }
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return { answer: fallback, model: 'grounded-local' };
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return { answer: fallback, model: 'grounded-local' };
    return { answer: stripGreetingPrefix(raw), model: 'gemini-2.5-flash' };
  } catch {
    return { answer: fallback, model: 'grounded-local' };
  }
}
