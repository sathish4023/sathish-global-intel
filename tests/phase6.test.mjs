import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripGreetingPrefix, buildDeterministicGroundedAnswer, answerGroundedQuestion } from '../lib/voice-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
console.log('Running Sathish Global Intel v4 — Phase 6 Tests...\n');

// TEST 1: Strict Zero-Greeting & Never-"Boss" Enforcement
assert.equal(stripGreetingPrefix('Hi Sathish! There are 2 earthquakes today.'), 'There are 2 earthquakes today.');
assert.equal(stripGreetingPrefix('Hello Boss, sure! Avengers releases today in India.'), 'Avengers releases today in India.');
assert.equal(stripGreetingPrefix('Good morning! Chennai weather is clear.'), 'Chennai weather is clear.');
console.log('✅ PASS 1: Zero-greeting stripper removes "Hi Sathish", "Boss", and filler openers cleanly');

// TEST 2: Database-Grounded Answers (Movies & Quakes)
const sampleDb = [
  { id: 'q1', tier: 'L1', category: 'disasters', title: 'M 5.7 Earthquake — Sichuan, China', summary: 'Confirmed by 3 sources.' },
  { id: 'm1', tier: 'L2', category: 'movies', title: 'Avengers: Doomsday — Releases Today', extra: { launch_date_india: '2026-12-17' } }
];
const quakeAns = buildDeterministicGroundedAnswer('Any earthquakes?', sampleDb);
const movieAns = buildDeterministicGroundedAnswer('When does Avengers launch?', sampleDb);
assert.ok(quakeAns.includes('Sichuan'), 'Must ground quake answer in DB items');
assert.ok(movieAns.includes('2026-12-17'), 'Must ground movie launch date in DB items');
console.log('✅ PASS 2: Voice/Ask engine answers directly from live database items');

// TEST 3: Never Invents Data When Empty
const emptyAns = buildDeterministicGroundedAnswer('Any big news?', []);
assert.ok(/No signals/i.test(emptyAns), 'Must clearly state when no signals are stored');
console.log('✅ PASS 3: Never invents fake events when database is empty');

// TEST 4: Offline/No-Key Graceful Fallback in answerGroundedQuestion
const res = await answerGroundedQuestion('What is in L1?', sampleDb, { apiKey: '' });
assert.ok(res.answer.includes('Level 1'), 'Local grounded fallback must report L1 status');
assert.ok(!/^hi\b|^hello\b|boss/i.test(res.answer), 'Reply must have zero greeting and no "Boss"');
console.log('✅ PASS 4: Grounded Q&A falls back smoothly without GEMINI_API_KEY and enforces zero greeting');

// TEST 5: Android APK Workflow Includes Mic & Notification Permissions
const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'build-android-apk.yml'), 'utf-8');
assert.ok(wf.includes('RECORD_AUDIO'), 'APK workflow must inject RECORD_AUDIO permission');
assert.ok(wf.includes('MODIFY_AUDIO_SETTINGS'), 'APK workflow must inject MODIFY_AUDIO_SETTINGS permission');
assert.ok(wf.includes('POST_NOTIFICATIONS'), 'APK workflow must inject POST_NOTIFICATIONS permission');
assert.ok(wf.includes('@capacitor-community/speech-recognition'), 'APK workflow must install native speech recognition plugin');
console.log('✅ PASS 5: Android APK workflow injects RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, POST_NOTIFICATIONS & native speech plugin');

console.log('\n🎉 ALL 5 PHASE 6 TESTS PASSED!');
