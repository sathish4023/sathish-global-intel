import { parseFeedXml } from './rss-parser.js';

/**
 * Phase 3: Dedicated Tamil Nadu Intelligence Desk
 * - Live Open-Meteo district weather & rain/cyclone alerts (100% free, no key required)
 * - The Hindu Tamil Nadu, The Hindu Chennai, Indian Express Chennai, and Tamil Cinema RSS
 */

export const TN_CITIES = [
  { id: 'chennai', name: 'Chennai', region: 'Coastal TN', lat: 13.0827, lng: 80.2707, coastal: true },
  { id: 'coimbatore', name: 'Coimbatore', region: 'West TN', lat: 11.0168, lng: 76.9558, coastal: false },
  { id: 'madurai', name: 'Madurai', region: 'South TN', lat: 9.9252, lng: 78.1198, coastal: false },
  { id: 'trichy', name: 'Trichy', region: 'Central TN', lat: 10.7905, lng: 78.7047, coastal: false },
  { id: 'salem', name: 'Salem', region: 'North-West TN', lat: 11.6643, lng: 78.1460, coastal: false },
  { id: 'bengaluru', name: 'Bengaluru', region: 'Neighbour Hub', lat: 12.9716, lng: 77.5946, coastal: false }
];

export const TN_RSS_FEEDS = [
  {
    id: 'tn_hindu_state',
    name: 'The Hindu — Tamil Nadu',
    url: 'https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss',
    defaultSubtag: 'Govt'
  },
  {
    id: 'tn_hindu_chennai',
    name: 'The Hindu — Chennai',
    url: 'https://www.thehindu.com/news/cities/chennai/feeder/default.rss',
    defaultSubtag: 'Chennai'
  },
  {
    id: 'tn_ie_chennai',
    name: 'Indian Express — Chennai',
    url: 'https://indianexpress.com/section/cities/chennai/feed/',
    defaultSubtag: 'Chennai'
  },
  {
    id: 'tn_hindu_movies',
    name: 'The Hindu — Cinema (TN)',
    url: 'https://www.thehindu.com/entertainment/movies/feeder/default.rss',
    defaultSubtag: 'Tamil Cinema',
    filterRegex: /tamil|kollywood|chennai|vijay|ajith|rajinikanth|kamal|suriya|dhanush|lokesh|maniratnam|ar rahman|anirudh/i
  }
];

export function describeWmoCode(code) {
  const c = Number(code);
  if (c === 0) return 'Clear Sky';
  if (c <= 3) return 'Partly Cloudy';
  if (c === 45 || c === 48) return 'Fog / Haze';
  if (c >= 51 && c <= 57) return 'Drizzle';
  if (c >= 61 && c <= 65) return 'Rain';
  if (c >= 80 && c <= 82) return 'Heavy Showers';
  if (c >= 95) return 'Thunderstorm Alert';
  return 'Cloudy';
}

export function evaluateCityWeatherAlert(city, current, daily) {
  const tempC = Number(current?.temperature_2m ?? 0);
  const windKmh = Number(current?.wind_speed_10m ?? 0);
  const code = Number(current?.weather_code ?? 0);
  const rain24hMm = Number(daily?.precipitation_sum?.[0] ?? 0);
  const maxWindKmh = Number(daily?.wind_speed_10m_max?.[0] ?? windKmh);

  let alertLevel = 'NORMAL';
  let alertReason = null;

  if ((city.coastal && maxWindKmh >= 65) || rain24hMm >= 100) {
    alertLevel = 'RED';
    alertReason = city.coastal && maxWindKmh >= 65
      ? `Coastal Cyclone/Gale Gusts (${Math.round(maxWindKmh)} km/h) in ${city.name}`
      : `Extreme Heavy Rain (${Math.round(rain24hMm)} mm/24h) in ${city.name}`;
  } else if (maxWindKmh >= 45 || rain24hMm >= 40 || code >= 95) {
    alertLevel = 'ORANGE';
    alertReason = code >= 95
      ? `Thunderstorm warning active in ${city.name}`
      : `Heavy rain/wind watch (${Math.round(rain24hMm)} mm, ${Math.round(maxWindKmh)} km/h) in ${city.name}`;
  }

  return {
    id: city.id,
    name: city.name,
    region: city.region,
    coastal: city.coastal,
    lat: city.lat,
    lng: city.lng,
    temp_c: Math.round(tempC * 10) / 10,
    wind_kmh: Math.round(windKmh),
    rain_24h_mm: Math.round(rain24hMm * 10) / 10,
    condition: describeWmoCode(code),
    weather_code: code,
    alert_level: alertLevel,
    alert_reason: alertReason
  };
}

export async function fetchTamilNaduWeather({ nowDate = new Date() } = {}) {
  const t0 = Date.now();
  const lats = TN_CITIES.map(c => c.lat).join(',');
  const lngs = TN_CITIES.map(c => c.lng).join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=temperature_2m,weather_code,wind_speed_10m&daily=precipitation_sum,wind_speed_10m_max&timezone=Asia%2FKolkata&forecast_days=1`;

  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const data = await res.json();
  const list = Array.isArray(data) ? data : [data];

  const weatherCards = TN_CITIES.map((city, idx) => {
    const entry = list[idx] || {};
    return evaluateCityWeatherAlert(city, entry.current, entry.daily);
  });

  // Convert RED/ORANGE city weather alerts into feed items so they hit NOW & Map
  const alertItems = weatherCards
    .filter(w => w.alert_level === 'RED' || w.alert_level === 'ORANGE')
    .map(w => ({
      id: `tn-weather-${w.id}-${nowDate.toISOString().slice(0, 10)}`,
      canonical_key: `tn-weather-${w.id}-${nowDate.toISOString().slice(0, 10)}`,
      category: 'tamil_nadu',
      subtags: ['Weather', w.name],
      title: `Tamil Nadu Weather ${w.alert_level} Alert: ${w.alert_reason}`,
      summary: `${w.name} (${w.region}): ${w.temp_c}°C, ${w.condition}, ${w.rain_24h_mm} mm 24h rain, ${w.wind_kmh} km/h wind.`,
      url: 'https://mausam.imd.gov.in/',
      country: 'India',
      region: `${w.name}, Tamil Nadu`,
      lat: w.lat,
      lng: w.lng,
      event_time: nowDate.toISOString(),
      sources: [{ name: 'Open-Meteo TN', time: nowDate.toISOString(), url: 'https://open-meteo.com/' }],
      extra: {
        disaster_type: w.wind_kmh >= 55 ? 'Cyclone' : 'Flood',
        gdacs_alert: w.alert_level === 'RED' ? 'Red' : 'Orange',
        weather_alert: w.alert_level
      }
    }));

  return { weatherCards, items: alertItems, latencyMs: Date.now() - t0 };
}

export function classifyTamilNaduSubtag(title = '', fallback = 'Chennai') {
  const t = title.toLowerCase();
  if (/cyclone|rain|flood|imd|monsoon|weather|heatwave|reservoir/i.test(t)) return 'Weather';
  if (/csk|chennai super kings|dhoni|ipl|cricket|chess|gukesh|praggnanandhaa/i.test(t)) return 'CSK & Sports';
  if (/cinema|movie|kollywood|vijay|ajith|rajini|kamal|suriya|dhanush|box office|trailer/i.test(t)) return 'Tamil Cinema';
  if (/cm |stalin|assembly|govt|government|metro|airport|budget|tneb|tangedco|police/i.test(t)) return 'Govt';
  if (/coimbatore|madurai|trichy|salem|tirunelveli|vellore|hosur/i.test(t)) return 'TN Cities';
  return fallback;
}

export async function fetchTamilNaduRssFeed(feed, { timeoutMs = 7000, nowDate = new Date() } = {}) {
  const t0 = Date.now();
  const res = await fetch(feed.url, {
    headers: { 'User-Agent': 'SathishGlobalIntel/4.0' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const entries = parseFeedXml(xml, { maxItems: 10 }).filter(e => {
    if (!feed.filterRegex) return true;
    return feed.filterRegex.test(`${e.title} ${e.summary}`);
  });

  const items = entries.map(e => {
    const subtag = classifyTamilNaduSubtag(e.title, feed.defaultSubtag);
    const key = `${feed.id}-${(e.guid || e.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}`;
    return {
      id: key,
      canonical_key: key,
      category: 'tamil_nadu',
      subtags: [subtag],
      title: e.title,
      summary: e.summary || `${feed.name} local update`,
      url: e.url || feed.url,
      image_url: e.imageUrl || null,
      country: 'India',
      region: 'Tamil Nadu',
      lat: 13.0827,
      lng: 80.2707,
      event_time: e.publishedAt || nowDate.toISOString(),
      sources: [{ name: feed.name, time: e.publishedAt || nowDate.toISOString(), url: e.url || feed.url }],
      extra: { tn_local: true }
    };
  });

  return { items, latencyMs: Date.now() - t0 };
}
