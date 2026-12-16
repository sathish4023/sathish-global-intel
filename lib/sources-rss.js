import { parseFeedXml } from './rss-parser.js';
import { extractLaunchRegex, extractLaunchWithGemini, computeCountdownDays } from './gemini-extract.js';

/**
 * Phase 2 Multi-Category RSS & Official Feed Registry.
 * Covers Mobiles, Cars & EVs, Bikes, Tech & AI, World/India Politics, Economy,
 * Movies & OTT (RSS companion to TMDB), Sports, Cybersecurity, Science & Health.
 */

export const PHASE2_RSS_FEEDS = [
  // Mobiles & Gadgets
  { id: 'rss_gsmarena', name: 'GSMArena', category: 'mobiles', defaultSubtag: 'Launch', country: 'Global', url: 'https://www.gsmarena.com/rss-news-reviews.php3', extractLaunch: true },
  { id: 'rss_91mobiles', name: '91mobiles India', category: 'mobiles', defaultSubtag: 'India Launch', country: 'India', url: 'https://www.91mobiles.com/hub/feed/', extractLaunch: true },
  { id: 'rss_verge', name: 'The Verge Tech', category: 'mobiles', defaultSubtag: 'Review', country: 'USA', url: 'https://www.theverge.com/rss/index.xml', extractLaunch: true },

  // Cars & EVs
  { id: 'rss_autocar_in', name: 'Autocar India Cars', category: 'cars', defaultSubtag: 'India Launch', country: 'India', url: 'https://www.autocarindia.com/RSS/rss.ashx?type=News', extractLaunch: true },
  { id: 'rss_electrek', name: 'Electrek EVs', category: 'cars', defaultSubtag: 'EV', country: 'Global', url: 'https://electrek.co/feed/', extractLaunch: true },

  // Bikes
  { id: 'rss_bikewale', name: 'BikeWale India', category: 'bikes', defaultSubtag: 'Launch', country: 'India', url: 'https://www.bikewale.com/rss/news/', extractLaunch: true },
  { id: 'rss_rideapart', name: 'RideApart Bikes', category: 'bikes', defaultSubtag: 'Review', country: 'Global', url: 'https://www.rideapart.com/rss/news/all/', extractLaunch: true },

  // Technology & AI
  { id: 'rss_google_ai', name: 'Google AI Blog', category: 'tech_ai', defaultSubtag: 'AI Model', country: 'USA', url: 'https://blog.google/technology/ai/rss/', extractLaunch: true },
  { id: 'rss_techcrunch_ai', name: 'TechCrunch AI', category: 'tech_ai', defaultSubtag: 'AI Model', country: 'USA', url: 'https://techcrunch.com/category/artificial-intelligence/feed/', extractLaunch: true },

  // World & India Politics + Economy
  { id: 'rss_bbc_world', name: 'BBC World News', category: 'world_politics', defaultSubtag: 'Summit', country: 'Global', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', extractLaunch: false },
  { id: 'rss_aljazeera', name: 'Al Jazeera World', category: 'wars', defaultSubtag: 'Escalation', country: 'Global', url: 'https://www.aljazeera.com/xml/rss/all.xml', extractLaunch: false },
  { id: 'rss_hindu_nat', name: 'The Hindu National', category: 'india_politics', defaultSubtag: 'Policy', country: 'India', url: 'https://www.thehindu.com/news/national/feeder/default.rss', extractLaunch: false },
  { id: 'rss_livemint', name: 'Livemint Markets', category: 'economy', defaultSubtag: 'Central Bank', country: 'India', url: 'https://www.livemint.com/rss/markets', extractLaunch: false },

  // Movies & OTT (RSS companion when TMDB key is missing or for trade/box-office news)
  { id: 'rss_variety', name: 'Variety Film', category: 'movies', defaultSubtag: 'Box Office', country: 'Global', url: 'https://variety.com/v/film/feed/', extractLaunch: true },

  // Sports
  { id: 'rss_cricinfo', name: 'ESPNcricinfo India', category: 'sports', defaultSubtag: 'India Cricket', country: 'India', url: 'https://www.espncricinfo.com/rss/content/story/feeds/6.xml', extractLaunch: false },

  // Cybersecurity
  { id: 'rss_hackernews', name: 'The Hacker News', category: 'cyber', defaultSubtag: 'Zero-Day', country: 'Global', url: 'https://feeds.feedburner.com/TheHackersNews', extractLaunch: false },

  // Science & Health
  { id: 'rss_sciencedaily', name: 'ScienceDaily Top', category: 'science_health', defaultSubtag: 'Medical', country: 'Global', url: 'https://www.sciencedaily.com/rss/top/science.xml', extractLaunch: false }
];

function inferSubtag(feed, title) {
  const t = (title || '').toLowerCase();
  if (feed.category === 'mobiles') {
    if (/price drop|discount|deal/i.test(t)) return 'Price Drop';
    if (/leak|rumor|render/i.test(t)) return 'Leak';
    if (/review|hands-on/i.test(t)) return 'Review';
    return 'Launch';
  }
  if (feed.category === 'cars') {
    if (/recall/i.test(t)) return 'Safety Recall';
    if (/ev|electric|battery/i.test(t)) return 'EV';
    return 'India Launch';
  }
  if (feed.category === 'bikes') {
    if (/royal enfield/i.test(t)) return 'Royal Enfield';
    if (/electric|ev/i.test(t)) return 'EV Bike';
    return 'Launch';
  }
  if (feed.category === 'movies') {
    if (/trailer|teaser/i.test(t)) return 'Trailer';
    if (/box office|gross|collection/i.test(t)) return 'Box Office';
    if (/netflix|prime|hotstar|ott|streaming/i.test(t)) return 'OTT';
    return 'Release Date';
  }
  if (feed.category === 'cyber') {
    if (/ransomware/i.test(t)) return 'Ransomware';
    if (/breach|leaked/i.test(t)) return 'Data Breach';
    if (/outage|down/i.test(t)) return 'Outage';
    return 'Zero-Day';
  }
  return feed.defaultSubtag;
}

export async function normalizeRssEntries(feed, entries, { useGemini = false, nowDate = new Date() } = {}) {
  const out = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const subtag = inferSubtag(feed, e.title);
    let launchMeta = { is_launch: false, launch_date_india: null, price_inr: null, is_india_relevant: feed.country === 'India' };

    if (feed.extractLaunch) {
      // Call Gemini Flash only on top 2 launch-like items per feed to stay fast & within free tier
      const regexQuick = extractLaunchRegex(e, nowDate);
      if (useGemini && i < 2 && regexQuick.is_launch) {
        launchMeta = await extractLaunchWithGemini(e, { nowDate });
      } else {
        launchMeta = regexQuick;
      }
    }

    const countdownDays = launchMeta.launch_date_india
      ? computeCountdownDays(launchMeta.launch_date_india, nowDate)
      : null;

    const hashKey = `${feed.id}-${(e.guid || e.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}`;
    out.push({
      id: hashKey,
      canonical_key: hashKey,
      category: feed.category,
      subtags: [subtag],
      title: e.title,
      summary: e.summary || `${feed.name} update`,
      url: e.url || feed.url,
      image_url: e.imageUrl || null,
      country: launchMeta.is_india_relevant ? 'India' : feed.country,
      region: launchMeta.is_india_relevant ? 'India' : feed.country,
      lat: launchMeta.is_india_relevant ? 20.5937 : null,
      lng: launchMeta.is_india_relevant ? 78.9629 : null,
      event_time: e.publishedAt || nowDate.toISOString(),
      sources: [{ name: feed.name, time: e.publishedAt || nowDate.toISOString(), url: e.url || feed.url }],
      extra: {
        is_launch: launchMeta.is_launch,
        product_name: launchMeta.product_name || null,
        launch_date_india: launchMeta.launch_date_india || null,
        price_inr: launchMeta.price_inr || null,
        countdown_days: countdownDays,
        extractor: launchMeta.extractor || null
      }
    });
  }
  return out;
}

export async function fetchSingleRssFeed(feed, { timeoutMs = 7000, useGemini = Boolean(process.env.GEMINI_API_KEY) } = {}) {
  const t0 = Date.now();
  const res = await fetch(feed.url, {
    headers: { 'User-Agent': 'SathishGlobalIntel/4.0 (+https://sathish-global-intel.vercel.app)' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const parsed = parseFeedXml(xml, { maxItems: 8 });
  const items = await normalizeRssEntries(feed, parsed, { useGemini });
  return { items, latencyMs: Date.now() - t0 };
}
