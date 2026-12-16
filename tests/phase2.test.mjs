import assert from 'node:assert/strict';
import { buildMovieReleaseItem } from '../lib/sources-movies.js';
import { parseFeedXml } from '../lib/rss-parser.js';
import { extractLaunchRegex, computeCountdownDays } from '../lib/gemini-extract.js';
import { normalizeRssEntries, PHASE2_RSS_FEEDS } from '../lib/sources-rss.js';
import { dedupeAndRankItems } from '../lib/engine.js';
import { pollAllSources } from '../lib/sources.js';
import { addWatchlistKeyword, removeWatchlistKeyword, getWatchlist } from '../lib/db.js';

console.log('Running Sathish Global Intel v4 — Phase 2 Tests...\n');

const dec17Ist = new Date('2026-12-17T08:00:00+05:30');

// TEST 1: TMDB Global Entertainment Countdown Engine (Avengers: Doomsday today, Dune: Part Three tomorrow)
const avengers = buildMovieReleaseItem(
  { id: 1001, title: 'Avengers: Doomsday', release_date: '2026-12-17', popularity: 420, original_language: 'en' },
  { rank: 1, nowDate: dec17Ist }
);
const dune3 = buildMovieReleaseItem(
  { id: 1002, title: 'Dune: Part Three', release_date: '2026-12-18', popularity: 310, original_language: 'en' },
  { rank: 2, nowDate: dec17Ist }
);
const rankedMovies = dedupeAndRankItems([avengers, dune3], { nowMs: dec17Ist.getTime() });
assert.equal(rankedMovies.length, 2);
assert.equal(rankedMovies[0].tier, 'L2', 'Avengers: Doomsday must be L2 on release day');
assert.equal(rankedMovies[1].tier, 'L2', 'Dune: Part Three must be L2 at T-1 day');
assert.equal(avengers.extra.countdown_days, 0, 'Avengers countdown must be 0 days');
assert.equal(dune3.extra.countdown_days, 1, 'Dune 3 countdown must be 1 day');
console.log('✅ PASS 1: TMDB countdown triggers L2 for Avengers: Doomsday (T-0) & Dune: Part Three (T-1)');

// TEST 2: RSS 2.0 + Atom XML Parser (CDATA & HTML entities)
const sampleRss = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title><![CDATA[Royal Enfield Himalayan 650 India Launch Set for 22 Dec 2026 at ₹3.49 lakh]]></title>
    <link>https://www.bikewale.com/news/himalayan-650</link>
    <description><![CDATA[Royal Enfield confirms India launch &amp; pricing for the twin-cylinder adventure bike.]]></description>
    <pubDate>Thu, 17 Dec 2026 02:30:00 GMT</pubDate>
  </item>
</channel></rss>`;
const parsedRss = parseFeedXml(sampleRss);
assert.equal(parsedRss.length, 1);
assert.ok(parsedRss[0].title.includes('Royal Enfield Himalayan 650'));
assert.ok(parsedRss[0].summary.includes('India launch & pricing'));
console.log('✅ PASS 2: RSS 2.0 / Atom XML parser handles CDATA and HTML entities cleanly');

// TEST 3: Launch-Date & INR Price Extractor + Countdown Calculator
const extracted = extractLaunchRegex(parsedRss[0], dec17Ist);
assert.equal(extracted.is_launch, true);
assert.equal(extracted.launch_date_india, '2026-12-22');
assert.equal(extracted.price_inr, '₹3.49 lakh');
assert.equal(computeCountdownDays(extracted.launch_date_india, dec17Ist), 5);
const bikeFeed = PHASE2_RSS_FEEDS.find(f => f.id === 'rss_bikewale');
const normalizedBikes = await normalizeRssEntries(bikeFeed, parsedRss, { useGemini: false, nowDate: dec17Ist });
const rankedBikes = dedupeAndRankItems(normalizedBikes, { nowMs: dec17Ist.getTime() });
assert.equal(rankedBikes[0].tier, 'L2', 'Major India bike launch with date must be promoted to L2');
assert.equal(rankedBikes[0].extra.launch_date_india, '2026-12-22');
console.log('✅ PASS 3: Launch-date & INR price extractor populates Launch Calendar & promotes India launch to L2');

// TEST 4: Watchlist CRUD + Immediate Promotion
await addWatchlistKeyword({ keyword: 'GTA 6', category: 'tech_ai', min_tier: 'L2' });
let wl = await getWatchlist();
assert.ok(wl.some(w => w.keyword === 'GTA 6'), 'GTA 6 should be in watchlist');
const gtaItem = {
  id: 'rss-gta6', canonical_key: 'rss-gta6', category: 'tech_ai', subtags: ['Trailer'],
  title: 'GTA 6 Trailer 3 drops worldwide', summary: 'Rockstar Games reveals gameplay.',
  url: 'https://example.com/gta6', event_time: dec17Ist.toISOString(), sources: [{ name: 'IGN' }], extra: {}
};
const rankedGta = dedupeAndRankItems([gtaItem], { watchlist: wl, nowMs: dec17Ist.getTime() });
assert.equal(rankedGta[0].tier, 'L2', 'Watchlist keyword GTA 6 must guarantee >= L2');
await removeWatchlistKeyword('GTA 6');
wl = await getWatchlist();
assert.ok(!wl.some(w => w.keyword === 'GTA 6'), 'GTA 6 should be removed cleanly');
console.log('✅ PASS 4: Watchlist CRUD persists keywords and immediately promotes matching signals to L2');

// TEST 5: Phase 2 Fault Isolation (1 dead feed does not break healthy feeds)
const pollRes = await pollAllSources({
  customJobs: [
    { id: 'tmdb_movies', category: 'movies', name: 'TMDB', run: async () => { throw new Error('TMDB 503'); } },
    { id: 'rss_bikewale', category: 'bikes', name: 'BikeWale', run: async () => ({ items: normalizedBikes, latencyMs: 42 }) }
  ]
});
assert.equal(pollRes.health.tmdb_movies.status, 'DEGRADED');
assert.equal(pollRes.health.rss_bikewale.status, 'HEALTHY');
assert.equal(pollRes.items.length, 1);
console.log('✅ PASS 5: Phase 2 fault isolation keeps healthy RSS feeds live when TMDB is DEGRADED');

console.log('\n🎉 ALL 5 PHASE 2 TESTS PASSED!');
