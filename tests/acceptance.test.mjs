import assert from 'node:assert/strict';
import { mergeAndRankEvents, shouldDispatchPush, DEFAULT_TIER_SETTINGS } from '../lib/engine.js';
import { fetchAllUpstreamSources } from '../lib/sources.js';

console.log('Running Sathish Global Intel v3 (JARVIS) Acceptance Tests...\n');

// TEST 1: Replay recorded M5.4 Sichuan quake from CENC -> becomes L1 and triggers push
{
  const sichuan = [{
    id: 'cenc-sichuan-2026',
    title: 'M5.4 Earthquake — Sichuan, China (near Chengdu)',
    category: 'disasters',
    subtype: 'earthquake',
    magnitude: 5.4,
    depth_km: 12,
    lat: 30.65,
    lng: 103.95,
    country: 'China',
    region: 'Sichuan, China',
    event_time: new Date().toISOString(),
    first_seen: new Date().toISOString(),
    official: true,
    sources: [{ name: 'CENC', time: new Date().toISOString() }]
  }];
  const [ranked] = mergeAndRankEvents(sichuan);
  const push = shouldDispatchPush(ranked, null, []);
  assert.equal(ranked.tier, 'L1', 'Sichuan M5.4 near Chengdu must be L1');
  assert.equal(push.send, true, 'Sichuan M5.4 must dispatch push');
  console.log('✅ PASS Test 1: Sichuan M5.4 CENC quake -> L1 + Background Push triggered');
}

// TEST 2: Remote-Pacific M5.1 with PAGER green and no tsunami -> SUPPRESSED (no push)
{
  const pacific = [{
    id: 'usgs-pacific-51',
    title: 'M5.1 Earthquake — South Pacific Ocean',
    category: 'disasters',
    subtype: 'earthquake',
    magnitude: 5.1,
    depth_km: 35,
    pager: 'green',
    tsunami: false,
    lat: -32.4,
    lng: -145.2,
    country: 'Remote Ocean',
    region: 'South Pacific',
    event_time: new Date().toISOString(),
    first_seen: new Date().toISOString(),
    official: true,
    sources: [{ name: 'USGS', time: new Date().toISOString() }]
  }];
  const [ranked] = mergeAndRankEvents(pacific);
  const push = shouldDispatchPush(ranked, null, []);
  assert.equal(ranked.tier, 'SUPPRESSED', 'Remote Pacific M5.1 must be SUPPRESSED');
  assert.equal(push.send, false, 'Remote Pacific M5.1 must NOT push');
  console.log('✅ PASS Test 2: Remote-Pacific M5.1 (PAGER green, no tsunami) -> SUPPRESSED, zero push');
}

// TEST 3: Same quake from USGS + EMSC + CENC merges into ONE event with 3 sources
{
  const t0 = Date.now();
  const tri = [
    { id: 'usgs-1', title: 'M5.6 Quake — Yunnan, China', category: 'disasters', subtype: 'earthquake', magnitude: 5.6, depth_km: 14, lat: 25.05, lng: 102.71, country: 'China', region: 'Yunnan', event_time: new Date(t0).toISOString(), first_seen: new Date(t0).toISOString(), sources: [{ name: 'USGS', time: new Date(t0).toISOString() }] },
    { id: 'emsc-1', title: 'M5.5 Quake — Yunnan, China', category: 'disasters', subtype: 'earthquake', magnitude: 5.5, depth_km: 15, lat: 25.12, lng: 102.68, country: 'China', region: 'Yunnan', event_time: new Date(t0 + 20000).toISOString(), first_seen: new Date(t0 + 20000).toISOString(), sources: [{ name: 'EMSC', time: new Date(t0 + 20000).toISOString() }] },
    { id: 'cenc-1', title: 'M5.7 Quake — Yunnan, China', category: 'disasters', subtype: 'earthquake', magnitude: 5.7, depth_km: 12, lat: 25.02, lng: 102.75, country: 'China', region: 'Yunnan', event_time: new Date(t0 + 35000).toISOString(), first_seen: new Date(t0 + 35000).toISOString(), sources: [{ name: 'CENC', time: new Date(t0 + 35000).toISOString() }] }
  ];
  const merged = mergeAndRankEvents(tri);
  assert.equal(merged.length, 1, '3 reports of same quake must merge into 1 event');
  assert.equal(merged[0].sources.length, 3, 'Merged quake must contain all 3 sources');
  console.log('✅ PASS Test 3: USGS + EMSC + CENC same quake -> 1 merged card with 3 sources');
}

// TEST 4: Killing one API leaves the rest working and marks dead source DEGRADED
{
  const res = await fetchAllUpstreamSources({
    customFetchers: [
      { id: 'usgs', name: 'USGS', fn: async () => ({ events: [{ id: 'ok-1', title: 'OK', category: 'space', event_time: new Date().toISOString(), first_seen: new Date().toISOString(), sources: [{ name: 'USGS' }] }], latencyMs: 42 }) },
      { id: 'broken_api', name: 'Broken Feed', fn: async () => { throw new Error('HTTP 503 Timeout'); } }
    ]
  });
  assert.equal(res.health.usgs.status, 'HEALTHY');
  assert.equal(res.health.broken_api.status, 'DEGRADED');
  assert.match(res.health.broken_api.error, /503/);
  assert.equal(res.events.length, 1);
  console.log('✅ PASS Test 4: Killing 1 API keeps others HEALTHY & flags dead source DEGRADED');
}

// TEST 5: Duplicate suppression & Max 5 pushes/hour limit
{
  const ev = { id: 'dup-1', tier: 'L1', magnitude: 6.5 };
  const dupDecision = shouldDispatchPush(ev, { id: 'dup-1', tier: 'L1', magnitude: 6.5, pushed: true }, []);
  assert.equal(dupDecision.send, false, 'Must not push identical event twice');

  const updateDecision = shouldDispatchPush({ ...ev, magnitude: 7.2 }, { id: 'dup-1', tier: 'L1', magnitude: 6.5, pushed: true }, []);
  assert.equal(updateDecision.send, true, 'Must push UPDATE when magnitude changes >= 0.5');
  assert.equal(updateDecision.isUpdate, true);

  const now = Date.now();
  const fiveRecent = [now - 1000, now - 2000, now - 3000, now - 4000, now - 5000];
  const rateDecision = shouldDispatchPush({ id: 'new-6', tier: 'L1' }, null, fiveRecent, DEFAULT_TIER_SETTINGS, now);
  assert.equal(rateDecision.send, false, 'Must cap at max 5 pushes/hour');
  console.log('✅ PASS Test 5: Duplicate suppression, material UPDATE push, and 5/hr rate cap verified');
}

console.log('\n🎉 ALL 5 ACCEPTANCE TESTS PASSED!');
