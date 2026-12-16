import { CATEGORIES, DEFAULT_WATCHLIST } from './categories.js';

export const PRIORITY_CITIES = [
  { name: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707, pop: 11900000, tnCoast: true },
  { name: 'Bengaluru', country: 'India', lat: 12.9716, lng: 77.5946, pop: 13600000 },
  { name: 'Coimbatore', country: 'India', lat: 11.0168, lng: 76.9558, pop: 2900000 },
  { name: 'Madurai', country: 'India', lat: 9.9252, lng: 78.1198, pop: 1800000 },
  { name: 'Delhi', country: 'India', lat: 28.6139, lng: 77.2090, pop: 32900000 },
  { name: 'Mumbai', country: 'India', lat: 19.0760, lng: 72.8777, pop: 21300000 },
  { name: 'Kathmandu', country: 'Nepal', lat: 27.7172, lng: 85.3240, pop: 1570000 },
  { name: 'Islamabad', country: 'Pakistan', lat: 33.6844, lng: 73.0479, pop: 1230000 },
  { name: 'Chengdu', country: 'China', lat: 30.5728, lng: 104.0668, pop: 21100000 },
  { name: 'Beijing', country: 'China', lat: 39.9042, lng: 116.4074, pop: 21800000 },
  { name: 'Tokyo', country: 'Japan', lat: 35.6895, lng: 139.6917, pop: 37100000 },
  { name: 'Jakarta', country: 'Indonesia', lat: -6.2088, lng: 106.8456, pop: 11200000 },
  { name: 'Istanbul', country: 'Turkey', lat: 41.0082, lng: 28.9784, pop: 15800000 },
  { name: 'Los Angeles', country: 'USA', lat: 34.0522, lng: -118.2437, pop: 12500000 }
];

export function haversineKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some(v => typeof v !== 'number' || Number.isNaN(v))) return Infinity;
  const R = 6371;
  const rad = d => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function titleSimilarity(a = '', b = '') {
  const tok = s => new Set(s.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 3));
  const sa = tok(a), sb = tok(b);
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / Math.min(sa.size, sb.size);
}

export function scoreAndTierItem(item, { watchlist = DEFAULT_WATCHLIST, categoryWeights = {}, nowMs = Date.now() } = {}) {
  const catMeta = CATEGORIES.find(c => c.id === item.category) || { weight: 1.0 };
  const weight = Number(categoryWeights[item.category] ?? catMeta.weight ?? 1.0);
  const srcCount = Math.max(1, new Set((item.sources || []).map(s => s.name)).size);
  const text = `${item.title || ''} ${item.summary || ''} ${item.region || ''} ${item.country || ''}`.toLowerCase();

  // 1. Watchlist check (guaranteed >= L2, never suppressed)
  const matchedWatch = watchlist.find(w => {
    const kw = (typeof w === 'string' ? w : w.keyword || '').toLowerCase();
    return kw && text.includes(kw);
  });

  // 2. Recency decay (0-18 pts)
  const ageHrs = Math.max(0, (nowMs - new Date(item.event_time || nowMs).getTime()) / 3600000);
  const recencyPts = Math.max(0, Math.round(18 * Math.exp(-ageHrs / 24)));

  // 3. Multi-source + Global Reach (0-28 pts)
  const sourcePts = Math.min(18, srcCount * 6);
  const reachPts = Math.min(10, Number(item.extra?.global_reach || 0));

  // 4. Domain Impact & Tier Classification
  let tier = 'SUPPRESSED';
  let impactPts = 10;
  const reasons = [];

  if (item.category === 'disasters' && (item.subtags || []).includes('Earthquake')) {
    const mag = Number(item.extra?.magnitude || 0);
    const depth = Number(item.extra?.depth_km ?? 15);
    const pager = (item.extra?.pager || '').toLowerCase();
    const tsunami = Boolean(item.extra?.tsunami);
    const gdacs = (item.extra?.gdacs_alert || '').toLowerCase();
    const nearCity = PRIORITY_CITIES.find(c => haversineKm(item.lat, item.lng, c.lat, c.lng) <= 120);
    const priorityReg = ['india', 'china', 'nepal', 'pakistan', 'japan', 'indonesia', 'turkey'].some(c => text.includes(c));
    const isCencEmsc = (item.sources || []).some(s => /CENC|EMSC/i.test(s.name));

    if (
      mag >= 6.5 ||
      (mag >= 6.0 && (['yellow', 'orange', 'red'].includes(pager) || tsunami)) ||
      (mag >= 5.0 && depth < 70 && nearCity) ||
      gdacs === 'red' ||
      (isCencEmsc && mag >= 5.0 && priorityReg)
    ) {
      tier = 'L1'; impactPts = 52;
      reasons.push(nearCity ? `Shallow M${mag.toFixed(1)} near ${nearCity.name}` : `High-impact M${mag.toFixed(1)} seismic alert`);
    } else if ((mag >= 5.5 && priorityReg) || gdacs === 'orange') {
      tier = 'L2'; impactPts = 36;
      reasons.push(`M${mag.toFixed(1)} in populated/priority region`);
    } else if (mag >= 5.0 && priorityReg) {
      tier = 'L3'; impactPts = 22;
      reasons.push(`Moderate M${mag.toFixed(1)} regional quake`);
    } else {
      tier = 'SUPPRESSED'; impactPts = 5;
      reasons.push(`Remote M${mag.toFixed(1)} (PAGER ${pager || 'none'}) suppressed`);
    }
  } else if (item.category === 'disasters') {
    const gdacs = (item.extra?.gdacs_alert || '').toLowerCase();
    const nearTnCoast = haversineKm(item.lat, item.lng, 13.0827, 80.2707) <= 450;
    if (gdacs === 'red' || /tsunami warning|super cyclone|major eruption/i.test(text) || (nearTnCoast && /cyclone|landfall/i.test(text))) {
      tier = 'L1'; impactPts = 50; reasons.push(nearTnCoast ? 'Tamil Nadu / India coast hazard' : 'GDACS Red / Major hazard');
    } else if (gdacs === 'orange' || /cyclone|flood|volcano|wildfire/i.test(text)) {
      tier = 'L2'; impactPts = 34; reasons.push('Active natural hazard alert');
    } else {
      tier = 'L3'; impactPts = 20; reasons.push('Monitored environmental event');
    }
  } else if (item.category === 'space') {
    const missLd = Number(item.extra?.miss_distance_ld ?? 99);
    const diamM = Number(item.extra?.diameter_m ?? 0);
    const torino = Number(item.extra?.torino ?? 0);
    if (torino >= 2 || /g4|g5|extreme geomagnetic/i.test(text)) {
      tier = 'L1'; impactPts = 50; reasons.push('Planetary defense / G4+ solar storm');
    } else if ((missLd < 1.0 && diamM > 30) || /x-class|isro|nasa milestone|artemis|gaganyaan|starship/i.test(text)) {
      tier = 'L2'; impactPts = 36; reasons.push(missLd < 1.0 ? `Close asteroid flyby (${missLd.toFixed(2)} LD)` : 'Major space mission / solar flare');
    } else if (missLd <= 5.0 || /exoplanet|launch|esa|spacex|asteroid/i.test(text)) {
      tier = 'L3'; impactPts = 22; reasons.push('Space digest update');
    } else {
      tier = 'SUPPRESSED'; impactPts = 6;
    }
  } else if (item.category === 'movies') {
    const pop = Number(item.extra?.popularity ?? item.extra?.tmdb_popularity ?? 0);
    const daysToRelease = item.extra?.countdown_days ?? item.extra?.days_to_release;
    const forceL2 = item.extra?.force_tier === 'L2';
    if (forceL2 || pop >= 100 || (typeof daysToRelease === 'number' && [0, 1, 7].includes(daysToRelease))) {
      tier = 'L2'; impactPts = 40; reasons.push('Global entertainment release milestone');
    } else {
      tier = 'L3'; impactPts = 22; reasons.push('Movies & OTT update');
    }
  } else {
    const isNoise = /minor local|ordinary celebrity|gossip|small local shop/i.test(text);
    const isL1 = /war outbreak|war escalation|nuclear threat|head of state|president dies|prime minister dies|huge cyberattack|ransomware hits|strait of hormuz/i.test(text);
    const isIndiaLaunch = ['mobiles', 'cars', 'bikes'].includes(item.category) && item.extra?.is_launch && Boolean(item.extra?.launch_date_india);
    const isL2 = isIndiaLaunch || /google|openai|anthropic|meta ai|gemini|central bank|federal reserve|rbi|interest rate|opec|billion-dollar|acquisition|iphone|samsung flagship|royal enfield|india launch/i.test(text);
    if (isNoise && !isL1) { tier = 'SUPPRESSED'; impactPts = 5; }
    else if (isL1) { tier = 'L1'; impactPts = 50; reasons.push('Critical global shock'); }
    else if (isL2) { tier = 'L2'; impactPts = 36; reasons.push(isIndiaLaunch ? 'Major India product launch' : 'High-priority industry signal'); }
    else { tier = 'L3'; impactPts = 20; reasons.push('Daily digest signal'); }
  }

  // Watchlist guarantee: at least min_tier (default L2), never suppressed
  if (matchedWatch) {
    const rank = { L1: 1, L2: 2, L3: 3, SUPPRESSED: 4 };
    const minTier = typeof matchedWatch === 'string' ? 'L2' : (matchedWatch.min_tier || 'L2');
    const kw = typeof matchedWatch === 'string' ? matchedWatch : matchedWatch.keyword;
    if (rank[tier] > rank[minTier]) {
      tier = minTier;
    }
    impactPts += 12;
    reasons.push(`Watchlist match: "${kw}"`);
  }

  // Multi-source promotion when 3+ independent sources agree
  if (srcCount >= 3) {
    if (tier === 'L3') { tier = 'L2'; reasons.push(`Promoted by ${srcCount} sources`); }
    else if (tier === 'L2') { tier = 'L1'; reasons.push(`Promoted by ${srcCount} sources`); }
  }

  const rawScore = (sourcePts + reachPts + recencyPts + impactPts) * weight;
  const score = Math.min(100, Math.max(1, Math.round(rawScore)));
  const wlLabel = matchedWatch ? (typeof matchedWatch === 'string' ? matchedWatch : matchedWatch.keyword) : null;
  return { ...item, tier, score, source_count: srcCount, extra: { ...(item.extra || {}), reasons, watchlist_match: wlLabel } };
}

export function dedupeAndRankItems(rawItems, opts = {}) {
  const merged = [];

  for (const item of rawItems) {
    const tItem = new Date(item.event_time || Date.now()).getTime();
    const isQuake = item.category === 'disasters' && (item.subtags || []).includes('Earthquake');

    const match = merged.find(ex => {
      if (ex.canonical_key === item.canonical_key) return true;
      const dt = Math.abs(new Date(ex.event_time || Date.now()).getTime() - tItem);
      if (isQuake && ex.category === 'disasters' && (ex.subtags || []).includes('Earthquake')) {
        const dist = haversineKm(ex.lat, ex.lng, item.lat, item.lng);
        const dMag = Math.abs(Number(ex.extra?.magnitude || 0) - Number(item.extra?.magnitude || 0));
        return dt <= 65000 && dist <= 105 && dMag <= 0.55;
      }
      return dt <= 3600000 && titleSimilarity(ex.title, item.title) >= 0.65;
    });

    if (match) {
      const seenNames = new Set((match.sources || []).map(s => s.name));
      for (const s of item.sources || []) {
        if (!seenNames.has(s.name)) match.sources.push(s);
      }
      if ((item.extra?.magnitude || 0) > (match.extra?.magnitude || 0)) match.extra.magnitude = item.extra.magnitude;
      if (item.extra?.tsunami) match.extra.tsunami = true;
      if (item.extra?.pager && !match.extra?.pager) match.extra.pager = item.extra.pager;
      if (item.extra?.gdacs_alert && !match.extra?.gdacs_alert) match.extra.gdacs_alert = item.extra.gdacs_alert;
      if (item.extra?.launch_date_india && !match.extra?.launch_date_india) match.extra.launch_date_india = item.extra.launch_date_india;
    } else {
      merged.push({ ...item, sources: [...(item.sources || [])], extra: { ...(item.extra || {}) } });
    }
  }

  const tierRank = { L1: 1, L2: 2, L3: 3, SUPPRESSED: 4 };
  return merged
    .map(m => scoreAndTierItem(m, opts))
    .sort((a, b) => (tierRank[a.tier] - tierRank[b.tier]) || (b.score - a.score) || (new Date(b.event_time) - new Date(a.event_time)));
}
