import assert from 'node:assert/strict';
import { dedupeAndRankItems } from '../lib/engine.js';
import { pollPhase1Sources } from '../lib/sources.js';
import { setUserItemState, getUserStates } from '../lib/db.js';

console.log('Running Sathish Global Intel v4 — Phase 1 Tests...\n');

// Test 1: China M5.4 quake from USGS + EMSC + CENC -> 1 merged L1 card with 3 sources
{
  const t = Date.now();
  const res = dedupeAndRankItems([
    { id: 'u1', canonical_key: 'u1', category: 'disasters', subtags: ['Earthquake'], title: 'M5.4 Quake Sichuan, China', country: 'China', lat: 30.65, lng: 103.95, event_time: new Date(t).toISOString(), sources: [{ name: 'USGS' }], extra: { magnitude: 5.4, depth_km: 12 } },
    { id: 'e1', canonical_key: 'e1', category: 'disasters', subtags: ['Earthquake'], title: 'M5.3 Quake Sichuan, China', country: 'China', lat: 30.62, lng: 103.98, event_time: new Date(t + 15000).toISOString(), sources: [{ name: 'EMSC' }], extra: { magnitude: 5.3, depth_km: 14 } },
    { id: 'c1', canonical_key: 'c1', category: 'disasters', subtags: ['Earthquake'], title: 'M5.5 Quake Sichuan, China', country: 'China', lat: 30.66, lng: 103.94, event_time: new Date(t + 25000).toISOString(), sources: [{ name: 'CENC' }], extra: { magnitude: 5.5, depth_km: 11 } }
  ]);
  assert.equal(res.length, 1);
  assert.equal(res[0].source_count, 3);
  assert.equal(res[0].tier, 'L1');
  console.log('✅ PASS 1: China M5.x quake from USGS+EMSC+CENC merged into 1 L1 card with 3 sources');
}

// Test 2: Remote-Pacific M5.1 (PAGER green, no tsunami) -> SUPPRESSED
{
  const [res] = dedupeAndRankItems([
    { id: 'p1', canonical_key: 'p1', category: 'disasters', subtags: ['Earthquake'], title: 'M5.1 South Pacific Ocean', country: 'Ocean', lat: -34.0, lng: -145.0, event_time: new Date().toISOString(), sources: [{ name: 'USGS' }], extra: { magnitude: 5.1, depth_km: 35, pager: 'green', tsunami: false } }
  ]);
  assert.equal(res.tier, 'SUPPRESSED');
  console.log('✅ PASS 2: Remote-Pacific M5.1 with PAGER green suppressed');
}

// Test 3: Watchlist guarantees Avengers / Dune >= L2 (never suppressed)
{
  const [res] = dedupeAndRankItems([
    { id: 'm1', canonical_key: 'm1', category: 'movies', subtags: ['Release Date'], title: 'Avengers: Doomsday opens in India on 17 Dec 2026', country: 'India', event_time: new Date().toISOString(), sources: [{ name: 'TMDB' }], extra: { tmdb_popularity: 95, days_to_release: 1 } }
  ]);
  assert.equal(res.tier, 'L2');
  assert.equal(res.extra.watchlist_match, 'Avengers');
  console.log('✅ PASS 3: Watchlist guarantees Avengers: Doomsday is L2 and never suppressed');
}

// Test 4: Seen tick auto-expires after 7 days; Saved never expires
{
  await setUserItemState({ deviceId: 'dev1', itemId: 'item-a', state: 'seen', active: true });
  await setUserItemState({ deviceId: 'dev1', itemId: 'item-b', state: 'saved', active: true });
  const nowStates = await getUserStates('dev1', Date.now());
  assert.equal(nowStates.length, 2);
  const after8Days = await getUserStates('dev1', Date.now() + 8 * 24 * 3600 * 1000);
  assert.equal(after8Days.length, 1);
  assert.equal(after8Days[0].state, 'saved');
  console.log('✅ PASS 4: Seen state auto-expires after 7 days while Saved never expires');
}

// Test 5: Killing 1 API keeps others HEALTHY & flags dead source DEGRADED
{
  const polled = await pollPhase1Sources({
    customJobs: [
      { id: 'usgs', category: 'disasters', name: 'USGS', run: async () => ({ items: [{ id: 'ok1' }], latencyMs: 30 }) },
      { id: 'dead', category: 'space', name: 'Dead API', run: async () => { throw new Error('HTTP 503'); } }
    ]
  });
  assert.equal(polled.health.usgs.status, 'HEALTHY');
  assert.equal(polled.health.dead.status, 'DEGRADED');
  console.log('✅ PASS 5: Fault isolation keeps healthy APIs working and marks dead source DEGRADED');
}

console.log('\n🎉 ALL 5 PHASE 1 TESTS PASSED!');
