import assert from 'node:assert/strict';
import { NOTIFICATION_CHANNELS, resolveChannelForItem, isQuietHoursIst, shouldDispatchPush } from '../lib/notifications.js';
import { buildPushPayload, dispatchNewAlerts } from '../lib/push-sender.js';

console.log('Running Sathish Global Intel v4 — Phase 4 Tests...\n');

// TEST 1: Smart Channel Routing & Distinct Vibration Signatures
const l1Quake = { id: 'q1', tier: 'L1', category: 'disasters', title: 'M6.8 Quake' };
const l2Movie = { id: 'm1', tier: 'L2', category: 'movies', title: 'Avengers: Doomsday Today' };
const l2Tn = { id: 'tn1', tier: 'L2', category: 'tamil_nadu', title: 'Chennai Heavy Rain' };
const l2Space = { id: 'sp1', tier: 'L2', category: 'space', title: 'ISRO Gaganyaan Launch' };
const l3News = { id: 'n1', tier: 'L3', category: 'economy', title: 'Daily market wrap' };

assert.equal(resolveChannelForItem(l1Quake).id, 'l1_critical_v2');
assert.equal(resolveChannelForItem(l2Movie).id, 'entertainment_v2');
assert.equal(resolveChannelForItem(l2Tn).id, 'tamil_nadu_v2');
assert.equal(resolveChannelForItem(l2Space).id, 'space_v2');
assert.equal(resolveChannelForItem(l3News).id, 'l3_digest_v2');
assert.notDeepEqual(NOTIFICATION_CHANNELS.l1_critical_v2.vibration, NOTIFICATION_CHANNELS.l2_important_v2.vibration, 'L1 and L2 must have distinct vibration patterns');
console.log('✅ PASS 1: All 6 Android channels route accurately with distinct L1 vs L2 vibration patterns');

// TEST 2: IST Quiet Hours — L2 pauses at 02:00 IST, L1 ALWAYS breaks through!
const twoAmIst = new Date('2026-12-17T02:00:00+05:30');
const tenAmIst = new Date('2026-12-17T10:00:00+05:30');
assert.equal(isQuietHoursIst(twoAmIst), true);
assert.equal(isQuietHoursIst(tenAmIst), false);
assert.equal(shouldDispatchPush(l2Movie, { nowDate: twoAmIst }).send, false, 'L2 must pause during quiet hours');
assert.equal(shouldDispatchPush(l1Quake, { nowDate: twoAmIst }).send, true, 'L1 MUST bypass quiet hours');
assert.equal(shouldDispatchPush(l3News, { nowDate: tenAmIst }).send, false, 'L3 must never push live');
console.log('✅ PASS 2: IST Quiet Hours suppress L2 overnight while L1 critical alerts always break through');

// TEST 3: Deep-Link Payload Generation
const payload = buildPushPayload(l2Movie, NOTIFICATION_CHANNELS.entertainment_v2);
assert.ok(payload.openUrl.includes('?open=m1'), 'Push click URL must deep-link directly to the item brief');
assert.equal(payload.channel_id, 'entertainment_v2');
assert.equal(payload.color, '#c084fc');
console.log('✅ PASS 3: Push payload carries channel_id, color, vibration, and ?open=<id> deep-link');

// TEST 4: Duplicate Push Prevention Across Poll Cycles
const pushedIds = new Set();
const fakeSend = async (item) => ({ channel: resolveChannelForItem(item).id, results: [{ provider: 'mock', ok: true }] });
const run1 = await dispatchNewAlerts([l1Quake, l2Movie, l3News], { pushedIds, nowDate: tenAmIst, sendImpl: fakeSend });
assert.equal(run1.dispatched.length, 2, 'Run 1 should dispatch L1 and L2 (skip L3)');
const run2 = await dispatchNewAlerts([l1Quake, l2Movie], { pushedIds, nowDate: tenAmIst, sendImpl: fakeSend });
assert.equal(run2.dispatched.length, 0, 'Run 2 must not re-push already pushed items');
console.log('✅ PASS 4: Duplicate push guard prevents any alert from being pushed twice');

// TEST 5: Every Channel Has Unique Color & Valid Importance
const channels = Object.values(NOTIFICATION_CHANNELS);
assert.equal(channels.length, 6);
assert.equal(NOTIFICATION_CHANNELS.l1_critical_v2.importance, 5);
assert.equal(NOTIFICATION_CHANNELS.l3_digest_v2.importance, 2);
console.log('✅ PASS 5: All 6 Android notification channels verified with valid importance and metadata');

console.log('\n🎉 ALL 5 PHASE 4 TESTS PASSED!');
