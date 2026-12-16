/**
 * Gemini 2.5 Flash structured launch-date & product extractor.
 * - Uses process.env.GEMINI_API_KEY strictly on the server (never exposed to browser).
 * - Enforces strict JSON schema output (gemini-api-dev best practice).
 * - Falls back cleanly to a deterministic regex parser when GEMINI_API_KEY is unset or offline.
 */

const MONTH_MAP = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12'
};

export function extractLaunchRegex(item, nowDate = new Date()) {
  const text = `${item.title || ''} ${item.summary || ''}`;
  const isLaunch = /\b(launch|launches|launching|release|releases|releasing|unveil|debuts|opens in india|coming soon|arrives|announced)\b/i.test(text);

  let launchDate = null;
  const isoMatch = text.match(/\b(202\d-\d{2}-\d{2})\b/);
  if (isoMatch) {
    launchDate = isoMatch[1];
  } else {
    const dmy = text.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s*(202\d))?\b/i);
    const mdy = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s*(202\d))?\b/i);
    if (dmy) {
      const day = dmy[1].padStart(2, '0');
      const mon = MONTH_MAP[dmy[2].toLowerCase()];
      const yr = dmy[3] || String(nowDate.getUTCFullYear());
      if (mon) launchDate = `${yr}-${mon}-${day}`;
    } else if (mdy) {
      const mon = MONTH_MAP[mdy[1].toLowerCase()];
      const day = mdy[2].padStart(2, '0');
      const yr = mdy[3] || String(nowDate.getUTCFullYear());
      if (mon) launchDate = `${yr}-${mon}-${day}`;
    }
  }

  const priceMatch = text.match(/(?:₹|Rs\.?\s?|INR\s?)\s?[\d,.]+(?:\s?(?:lakh|lakhs|crore|cr|k))?/i);
  const priceInr = priceMatch ? priceMatch[0].trim() : null;
  const isIndia = /\b(india|indian|chennai|bengaluru|delhi|mumbai|₹|rs\.?|lakh|ex-showroom)\b/i.test(text);

  return {
    is_launch: Boolean(isLaunch || launchDate),
    product_name: (item.title || '').split(/[:—–|-]/)[0].trim().slice(0, 80),
    launch_date_india: launchDate,
    price_inr: priceInr,
    is_india_relevant: isIndia,
    extractor: 'regex-fallback'
  };
}

export async function extractLaunchWithGemini(item, { apiKey = process.env.GEMINI_API_KEY, nowDate = new Date() } = {}) {
  const fallback = extractLaunchRegex(item, nowDate);
  if (!apiKey) return fallback;

  const prompt = `Extract product or movie launch details for India from this headline and summary.
Return JSON only matching the schema. If no launch date is stated, set launch_date_india to null.
Today's date (IST): ${nowDate.toISOString().slice(0, 10)}.
Headline: ${item.title || ''}
Summary: ${item.summary || ''}`;

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          is_launch: { type: 'BOOLEAN' },
          product_name: { type: 'STRING' },
          launch_date_india: { type: 'STRING', nullable: true },
          price_inr: { type: 'STRING', nullable: true },
          is_india_relevant: { type: 'BOOLEAN' }
        },
        required: ['is_launch', 'product_name', 'is_india_relevant']
      }
    }
  };

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return fallback;
    const parsed = JSON.parse(rawText);
    return {
      is_launch: Boolean(parsed.is_launch),
      product_name: parsed.product_name || fallback.product_name,
      launch_date_india: parsed.launch_date_india || fallback.launch_date_india,
      price_inr: parsed.price_inr || fallback.price_inr,
      is_india_relevant: Boolean(parsed.is_india_relevant ?? fallback.is_india_relevant),
      extractor: 'gemini-2.5-flash'
    };
  } catch {
    return fallback;
  }
}

export function computeCountdownDays(dateStr, nowDate = new Date()) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const target = new Date(`${dateStr}T00:00:00+05:30`);
  if (Number.isNaN(target.getTime())) return null;
  // Deterministic IST (UTC+05:30) calendar day math — works identically across all Node/browser locales
  const istNowStr = new Date(nowDate.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const todayIst = new Date(`${istNowStr}T00:00:00+05:30`);
  return Math.round((target.getTime() - todayIst.getTime()) / (24 * 3600 * 1000));
}
