// Major populated hubs (>=500k pop) across Sathish's priority regions
export const POPULATED_CITIES = [
  { name: 'Bengaluru', country: 'India', lat: 12.9716, lng: 77.5946, pop: 13600000 },
  { name: 'Delhi', country: 'India', lat: 28.6139, lng: 77.2090, pop: 32900000 },
  { name: 'Mumbai', country: 'India', lat: 19.0760, lng: 72.8777, pop: 21300000 },
  { name: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707, pop: 11900000 },
  { name: 'Kolkata', country: 'India', lat: 22.5726, lng: 88.3639, pop: 15300000 },
  { name: 'Kathmandu', country: 'Nepal', lat: 27.7172, lng: 85.3240, pop: 1570000 },
  { name: 'Islamabad', country: 'Pakistan', lat: 33.6844, lng: 73.0479, pop: 1230000 },
  { name: 'Karachi', country: 'Pakistan', lat: 24.8607, lng: 67.0011, pop: 17200000 },
  { name: 'Chengdu', country: 'China', lat: 30.5728, lng: 104.0668, pop: 21100000 },
  { name: 'Beijing', country: 'China', lat: 39.9042, lng: 116.4074, pop: 21800000 },
  { name: 'Shanghai', country: 'China', lat: 31.2304, lng: 121.4737, pop: 29200000 },
  { name: 'Tokyo', country: 'Japan', lat: 35.6895, lng: 139.6917, pop: 37100000 },
  { name: 'Osaka', country: 'Japan', lat: 34.6937, lng: 135.5023, pop: 19000000 },
  { name: 'Jakarta', country: 'Indonesia', lat: -6.2088, lng: 106.8456, pop: 11200000 },
  { name: 'Istanbul', country: 'Turkey', lat: 41.0082, lng: 28.9784, pop: 15800000 },
  { name: 'Ankara', country: 'Turkey', lat: 39.9334, lng: 32.8597, pop: 5400000 },
  { name: 'Los Angeles', country: 'USA', lat: 34.0522, lng: -118.2437, pop: 12500000 },
  { name: 'San Francisco', country: 'USA', lat: 37.7749, lng: -122.4194, pop: 3300000 },
  { name: 'New York', country: 'USA', lat: 40.7128, lng: -74.0060, pop: 18900000 },
  { name: 'Taipei', country: 'Taiwan', lat: 25.0330, lng: 121.5654, pop: 7000000 },
  { name: 'Manila', country: 'Philippines', lat: 14.5995, lng: 120.9842, pop: 14600000 }
];

export const DEFAULT_TIER_SETTINGS = {
  quakeL1AnywhereMag: 6.5,
  quakeL1AlertMag: 6.0,
  quakeL1PopulatedMag: 5.0,
  quakeShallowDepthKm: 70,
  quakePopulatedRadiusKm: 120,
  quakeL2PopulatedMag: 5.5,
  priorityCountries: ['China', 'India', 'Nepal', 'Pakistan', 'Japan', 'Indonesia', 'Turkey'],
  maxPushesPerHour: 5,
  quietHoursEnabled: false,
  quietStartIst: 23,
  quietEndIst: 7,
  promoteAtSourceCount: 3
};

export function haversineKm(lat1, lon1, lat2, lon2) {
  if ([lat1, lon1, lat2, lon2].some(v => typeof v !== 'number' || Number.isNaN(v))) return Infinity;
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestCity(lat, lng) {
  let nearest = null;
  let minDist = Infinity;
  for (const c of POPULATED_CITIES) {
    const d = haversineKm(lat, lng, c.lat, c.lng);
    if (d < minDist) {
      minDist = d;
      nearest = { ...c, distanceKm: Math.round(d) };
    }
  }
  return nearest;
}

export function classifyEvent(ev, settings = DEFAULT_TIER_SETTINGS) {
  let tier = 'SUPPRESSED';
  let score = 20;
  const reasons = [];

  if (ev.category === 'disasters' && ev.subtype === 'earthquake') {
    const mag = Number(ev.magnitude || 0);
    const depth = Number(ev.depth_km ?? 10);
    const pager = (ev.pager || '').toLowerCase();
    const tsunami = Boolean(ev.tsunami);
    const gdacs = (ev.gdacs_alert || '').toLowerCase();
    const sig = Number(ev.sig || 0);
    const nearest = findNearestCity(ev.lat, ev.lng);
    const nearMajorCity = nearest && nearest.distanceKm <= settings.quakePopulatedRadiusKm;
    const isPriorityRegion = settings.priorityCountries.some(c =>
      `${ev.country || ''} ${ev.region || ''} ${ev.title || ''}`.toLowerCase().includes(c.toLowerCase())
    );
    const isCencOrEmsc = (ev.sources || []).some(s => /CENC|EMSC/i.test(s.name));

    score = Math.min(100, Math.round(mag * 11 + (tsunami ? 25 : 0) + (nearMajorCity ? 18 : 0) + (isPriorityRegion ? 12 : 0) + (sig > 600 ? 15 : 0)));

    if (
      mag >= settings.quakeL1AnywhereMag ||
      (mag >= settings.quakeL1AlertMag && (['yellow', 'orange', 'red'].includes(pager) || tsunami)) ||
      (mag >= settings.quakeL1PopulatedMag && depth < settings.quakeShallowDepthKm && nearMajorCity) ||
      gdacs === 'red' ||
      (isCencOrEmsc && mag >= settings.quakeL1PopulatedMag && isPriorityRegion)
    ) {
      tier = 'L1';
      if (mag >= settings.quakeL1AnywhereMag) reasons.push(`Major M${mag.toFixed(1)} quake`);
      if (tsunami) reasons.push('Tsunami flag active');
      if (['yellow', 'orange', 'red'].includes(pager)) reasons.push(`PAGER ${pager.toUpperCase()}`);
      if (nearMajorCity) reasons.push(`${nearest.distanceKm} km from ${nearest.name}`);
      if (isCencOrEmsc && isPriorityRegion) reasons.push(`Priority region (${ev.country || ev.region})`);
    } else if (
      (mag >= settings.quakeL2PopulatedMag && (isPriorityRegion || nearMajorCity)) ||
      gdacs === 'orange' ||
      (mag >= 5.5 && pager === 'yellow')
    ) {
      tier = 'L2';
      reasons.push(`M${mag.toFixed(1)} in populated/priority region`);
    } else if (mag >= 5.0 && (isPriorityRegion || nearMajorCity)) {
      tier = 'L3';
      reasons.push(`Moderate M${mag.toFixed(1)} regional quake`);
    } else {
      tier = 'SUPPRESSED';
      reasons.push(`Remote/low-impact M${mag.toFixed(1)} (PAGER ${pager || 'none'})`);
    }
  } else if (ev.category === 'disasters') {
    const gdacs = (ev.gdacs_alert || '').toLowerCase();
    const t = (ev.title || '').toLowerCase();
    if (gdacs === 'red' || /tsunami warning|category 4|category 5|super cyclone|major eruption/i.test(t)) {
      tier = 'L1'; score = 92; reasons.push('High-impact natural hazard');
    } else if (gdacs === 'orange' || /cyclone|hurricane|volcano|severe storm|flood/i.test(t)) {
      tier = 'L2'; score = 74; reasons.push('Active disaster alert');
    } else {
      tier = 'L3'; score = 52; reasons.push('Monitored environmental event');
    }
  } else {
    const t = `${ev.title || ''} ${ev.summary || ''}`.toLowerCase();
    const isNoise = /minor|regional phone|budget phone|local company|new branch|small ai tool|celebrity|gossip|box office/i.test(t);
    const isL1 = /war outbreak|war escalation|nuclear threat|missile strike|head of state|president dies|prime minister dies|infrastructure-wide cyberattack|ransomware hits|strait of hormuz|tsunami warning/i.test(t);
    const isL2 = /google|openai|anthropic|meta ai|microsoft|nvidia|apple|isro|nasa|esa|federal reserve|rbi|interest rate|opec|billion-dollar|acquisition|market crash|solar storm|x-class flare/i.test(t);
    const isSpaceOrTech = /exoplanet|asteroid|launch|spacecraft|orbit|lunar|mars|ai model|semiconductor|cyber/i.test(t);

    if (isNoise && !isL1) {
      tier = 'SUPPRESSED'; score = 15; reasons.push('Noise suppressed');
    } else if (isL1) {
      tier = 'L1'; score = 95; reasons.push('Critical geopolitical/security shock');
    } else if (isL2) {
      tier = 'L2'; score = 78; reasons.push('High-priority AI/Space/Economy signal');
    } else if (isSpaceOrTech) {
      tier = 'L3'; score = 58; reasons.push('Space/Tech daily digest');
    } else {
      tier = 'SUPPRESSED'; score = 25; reasons.push('Below global signal threshold');
    }
  }

  // Promote tier when 3+ independent sources agree
  const uniqueSourceCount = new Set((ev.sources || []).map(s => s.name)).size;
  if (uniqueSourceCount >= settings.promoteAtSourceCount) {
    if (tier === 'L3') { tier = 'L2'; reasons.push(`Promoted by ${uniqueSourceCount} independent sources`); }
    else if (tier === 'L2') { tier = 'L1'; reasons.push(`Promoted by ${uniqueSourceCount} independent sources`); }
    score = Math.min(100, score + 10);
  }

  const confidence = Math.min(99, Math.max(65, 72 + uniqueSourceCount * 9 + (ev.official ? 8 : 0)));
  return { ...ev, tier, score, confidence, reasons };
}

/**
 * Merge duplicate earthquakes across USGS + EMSC + CENC:
 * within ~60s, ~100km, and ~0.5 magnitude => ONE event with merged sources[].
 */
export function mergeAndRankEvents(rawEvents, settings = DEFAULT_TIER_SETTINGS) {
  const merged = [];

  for (const item of rawEvents) {
    let matched = null;
    if (item.subtype === 'earthquake') {
      const tItem = new Date(item.event_time).getTime();
      matched = merged.find(existing => {
        if (existing.subtype !== 'earthquake') return false;
        const dt = Math.abs(new Date(existing.event_time).getTime() - tItem);
        const dist = haversineKm(existing.lat, existing.lng, item.lat, item.lng);
        const dMag = Math.abs(Number(existing.magnitude || 0) - Number(item.magnitude || 0));
        return dt <= 65000 && dist <= 105 && dMag <= 0.55;
      });
    } else {
      const normTitle = (item.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 52);
      matched = merged.find(existing =>
        existing.id === item.id ||
        (normTitle.length > 18 && (existing.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 52) === normTitle)
      );
    }

    if (matched) {
      const existingNames = new Set(matched.sources.map(s => s.name));
      for (const s of item.sources || []) {
        if (!existingNames.has(s.name)) matched.sources.push(s);
      }
      if (item.magnitude && Number(item.magnitude) > Number(matched.magnitude || 0)) {
        matched.magnitude = item.magnitude;
      }
      if (item.pager && !matched.pager) matched.pager = item.pager;
      if (item.tsunami) matched.tsunami = true;
      if (item.gdacs_alert && !matched.gdacs_alert) matched.gdacs_alert = item.gdacs_alert;
      if (item.sig && Number(item.sig) > Number(matched.sig || 0)) matched.sig = item.sig;
      if (new Date(item.first_seen) < new Date(matched.first_seen)) matched.first_seen = item.first_seen;
    } else {
      merged.push({
        ...item,
        sources: [...(item.sources || [])]
      });
    }
  }

  const tierOrder = { L1: 1, L2: 2, L3: 3, SUPPRESSED: 4 };
  return merged
    .map(ev => classifyEvent(ev, settings))
    .sort((a, b) => (tierOrder[a.tier] - tierOrder[b.tier]) || (b.score - a.score) || (new Date(b.event_time) - new Date(a.event_time)));
}

export function shouldDispatchPush(ev, previousRecord, recentPushTimestamps = [], settings = DEFAULT_TIER_SETTINGS, nowMs = Date.now()) {
  if (ev.tier !== 'L1' && ev.tier !== 'L2') return { send: false, reason: 'Tier does not push' };

  // Quiet hours check (IST = UTC + 5:30), L1 overrides quiet hours if critical
  if (settings.quietHoursEnabled && ev.tier === 'L2') {
    const istHour = new Date(nowMs + 5.5 * 3600 * 1000).getUTCHours();
    const inQuiet = settings.quietStartIst > settings.quietEndIst
      ? (istHour >= settings.quietStartIst || istHour < settings.quietEndIst)
      : (istHour >= settings.quietStartIst && istHour < settings.quietEndIst);
    if (inQuiet) return { send: false, reason: 'Quiet hours active for L2' };
  }

  // Max 5 pushes per hour
  const oneHourAgo = nowMs - 3600 * 1000;
  const lastHourCount = recentPushTimestamps.filter(ts => ts >= oneHourAgo).length;
  if (lastHourCount >= settings.maxPushesPerHour) {
    return { send: false, reason: `Rate limit reached (${settings.maxPushesPerHour}/hr)` };
  }

  // Duplicate suppression unless material change (e.g., magnitude jump >= 0.5 or tier escalated to L1)
  if (previousRecord && previousRecord.pushed) {
    const magDelta = Math.abs(Number(ev.magnitude || 0) - Number(previousRecord.magnitude || 0));
    const tierEscalated = previousRecord.tier !== 'L1' && ev.tier === 'L1';
    if (magDelta >= 0.5 || tierEscalated) {
      return { send: true, isUpdate: true, reason: 'Material update (magnitude/tier escalated)' };
    }
    return { send: false, reason: 'Already pushed (duplicate suppressed)' };
  }

  return { send: true, isUpdate: false, reason: `New ${ev.tier} signal` };
}
