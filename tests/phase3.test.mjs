import assert from 'node:assert/strict';
import { TN_CITIES, evaluateCityWeatherAlert, classifyTamilNaduSubtag } from '../lib/sources-tamilnadu.js';
import { extractChannelIdFromHtml, buildYouTubeFeedUrl, normalizeYouTubeEntries } from '../lib/sources-youtube.js';
import { parseFeedXml } from '../lib/rss-parser.js';
import { addYouTubeChannel, removeYouTubeChannel, getYouTubeChannels } from '../lib/db.js';

console.log('Running Sathish Global Intel v4 — Phase 3 Tests...\n');

// TEST 1: Open-Meteo Tamil Nadu Weather & Cyclone Alert Classifier
const chennai = TN_CITIES.find(c => c.id === 'chennai');
const madurai = TN_CITIES.find(c => c.id === 'madurai');
const redAlert = evaluateCityWeatherAlert(chennai, { temperature_2m: 26.4, wind_speed_10m: 58, weather_code: 95 }, { precipitation_sum: [85], wind_speed_10m_max: [74] });
const orangeAlert = evaluateCityWeatherAlert(madurai, { temperature_2m: 29.1, wind_speed_10m: 22, weather_code: 63 }, { precipitation_sum: [52], wind_speed_10m_max: [30] });
const normalWeather = evaluateCityWeatherAlert(madurai, { temperature_2m: 31.2, wind_speed_10m: 12, weather_code: 1 }, { precipitation_sum: [0], wind_speed_10m_max: [15] });
assert.equal(redAlert.alert_level, 'RED', 'Coastal Chennai 74 km/h gale must be RED');
assert.equal(orangeAlert.alert_level, 'ORANGE', '52 mm 24h rain must be ORANGE');
assert.equal(normalWeather.alert_level, 'NORMAL', 'Clear sky must be NORMAL');
console.log('✅ PASS 1: Tamil Nadu Open-Meteo weather classifier detects RED cyclone/gale & ORANGE heavy rain alerts');

// TEST 2: Tamil Nadu Sub-Tag Classifier
assert.equal(classifyTamilNaduSubtag('CSK unveils retention squad ahead of IPL 2027'), 'CSK & Sports');
assert.equal(classifyTamilNaduSubtag('Lokesh Kanagaraj next Tamil cinema teaser drops'), 'Tamil Cinema');
assert.equal(classifyTamilNaduSubtag('IMD issues heavy rain warning for Chennai & Delta'), 'Weather');
assert.equal(classifyTamilNaduSubtag('Chennai Metro Phase 2 corridor opens'), 'Govt');
console.log('✅ PASS 2: Tamil Nadu sub-tag router accurately classifies Weather, Cinema, Govt, and CSK & Sports');

// TEST 3: YouTube @handle HTML -> UC Channel ID Extractor
const sampleYtHtml = `<html><head><title>Tamil Tech - YouTube</title><meta itemprop="channelId" content="UC_TestChannel123456789012"></head></html>`;
const cid = extractChannelIdFromHtml(sampleYtHtml);
assert.equal(cid, 'UC_TestChannel123456789012');
assert.equal(buildYouTubeFeedUrl(cid), 'https://www.youtube.com/feeds/videos.xml?channel_id=UC_TestChannel123456789012');
console.log('✅ PASS 3: YouTube @handle HTML resolver extracts UC channel_id & builds zero-quota Atom feed URL');

// TEST 4: YouTube Atom XML Feed Parser & Normalizer
const sampleAtom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>yt:video:abc123XYZ</id>
    <title>ISRO Gaganyaan Orbital Module Test Breakdown</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ"/>
    <published>2026-12-16T14:00:00+00:00</published>
  </entry>
</feed>`;
const parsedAtom = parseFeedXml(sampleAtom);
assert.equal(parsedAtom.length, 1);
const ytItems = normalizeYouTubeEntries({ handle: '@ISROOfficial', name: 'ISRO Official', channel_id: 'UCw5hEVOTfz_AfzsNFwyNlNg', category: 'space' }, parsedAtom);
assert.equal(ytItems[0].category, 'space');
assert.ok(ytItems[0].title.includes('[YouTube • ISRO Official]'));
console.log('✅ PASS 4: YouTube Atom RSS feed parses cleanly into normalized video signal cards');

// TEST 5: YouTube Channel CRUD Persistence
await addYouTubeChannel({ handle: '@ChennaiSuperKings', channel_id: 'UC_CSK_Test12345678901234', name: 'CSK Official', category: 'tamil_nadu' });
let channels = await getYouTubeChannels();
assert.ok(channels.some(c => c.handle === '@ChennaiSuperKings'));
await removeYouTubeChannel('@ChennaiSuperKings');
channels = await getYouTubeChannels();
assert.ok(!channels.some(c => c.handle === '@ChennaiSuperKings'));
console.log('✅ PASS 5: YouTube channel CRUD persists and removes @handle channels cleanly');

console.log('\n🎉 ALL 5 PHASE 3 TESTS PASSED!');
