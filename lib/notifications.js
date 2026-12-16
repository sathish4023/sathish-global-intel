/**
 * Phase 4: Android Notification Channels, Distinct Vibration Patterns & Channel Routing
 * - Distinct vibration signatures let Sathish tell L1 from L2 in his pocket on silent/vibrate.
 * - Versioned channel IDs (_v2) ensure Android applies updated sound/vibration rules cleanly.
 */

export const NOTIFICATION_CHANNELS = {
  l1_critical_v2: {
    id: 'l1_critical_v2',
    topic: 'l1',
    name: 'L1 Critical Alerts (Red Siren)',
    description: 'Major earthquakes, tsunamis, Tamil Nadu cyclones, war escalation, nuclear threats.',
    importance: 5, // IMPORTANCE_MAX
    color: '#ef4444',
    vibration: [0, 500, 150, 500, 150, 700], // Urgent triple-long pulse
    sound: 'siren_l1',
    ntfyPriority: 5,
    bypassQuietHours: true
  },
  l2_important_v2: {
    id: 'l2_important_v2',
    topic: 'l2',
    name: 'L2 Important Intel (Amber Pulse)',
    description: 'Major AI model releases, India launches, RBI/Fed moves, Watchlist matches.',
    importance: 4, // IMPORTANCE_HIGH
    color: '#f59e0b',
    vibration: [0, 220, 140, 220], // Crisp double-pulse
    sound: 'pulse_l2',
    ntfyPriority: 4,
    bypassQuietHours: false
  },
  entertainment_v2: {
    id: 'entertainment_v2',
    topic: 'entertainment',
    name: 'Movies & Entertainment Countdowns',
    description: 'TMDB blockbuster release countdowns (T-7, T-1, Release Day in India).',
    importance: 4,
    color: '#c084fc',
    vibration: [0, 140, 90, 140, 90, 140], // Playful triple short tap
    sound: 'chime_ent',
    ntfyPriority: 3,
    bypassQuietHours: false
  },
  tamil_nadu_v2: {
    id: 'tamil_nadu_v2',
    topic: 'tamil_nadu',
    name: 'Tamil Nadu Local & Weather',
    description: 'Chennai & TN district rain/cyclone alerts, local news, Tamil cinema, CSK.',
    importance: 4,
    color: '#10b981',
    vibration: [0, 300, 120, 180], // Long-short local signature
    sound: 'chime_tn',
    ntfyPriority: 4,
    bypassQuietHours: false
  },
  space_v2: {
    id: 'space_v2',
    topic: 'space',
    name: 'Space, ISRO & Asteroids',
    description: 'ISRO/NASA launches, close asteroid flybys, solar storms.',
    importance: 3,
    color: '#38bdf8',
    vibration: [0, 180, 120, 280], // Short-long orbital signature
    sound: 'ping_space',
    ntfyPriority: 3,
    bypassQuietHours: false
  },
  l3_digest_v2: {
    id: 'l3_digest_v2',
    topic: 'l3',
    name: 'L3 Daily Digest (8:00 IST Silent)',
    description: 'Silent morning summary — never interrupts.',
    importance: 2, // IMPORTANCE_LOW (silent)
    color: '#10b981',
    vibration: [],
    sound: null,
    ntfyPriority: 2,
    bypassQuietHours: false
  }
};

export function resolveChannelForItem(item) {
  const tier = item.tier === 1 || item.tier === 'L1' ? 'L1' : item.tier === 2 || item.tier === 'L2' ? 'L2' : 'L3';
  if (tier === 'L1') return NOTIFICATION_CHANNELS.l1_critical_v2;
  if (tier === 'L3') return NOTIFICATION_CHANNELS.l3_digest_v2;

  // L2 routing by specialized category channel
  if (item.category === 'movies') return NOTIFICATION_CHANNELS.entertainment_v2;
  if (item.category === 'tamil_nadu') return NOTIFICATION_CHANNELS.tamil_nadu_v2;
  if (item.category === 'space') return NOTIFICATION_CHANNELS.space_v2;
  return NOTIFICATION_CHANNELS.l2_important_v2;
}

export function isQuietHoursIst(nowDate = new Date(), { startHour = 23, endHour = 7 } = {}) {
  const istMs = nowDate.getTime() + 5.5 * 3600 * 1000;
  const istHour = new Date(istMs).getUTCHours();
  if (startHour > endHour) {
    return istHour >= startHour || istHour < endHour;
  }
  return istHour >= startHour && istHour < endHour;
}

export function shouldDispatchPush(item, { pushedIds = new Set(), nowDate = new Date(), quietHours = { enabled: true, startHour: 23, endHour: 7 } } = {}) {
  const tier = item.tier === 1 || item.tier === 'L1' ? 'L1' : item.tier === 2 || item.tier === 'L2' ? 'L2' : 'L3';
  if (tier === 'L3') return { send: false, reason: 'L3 digest is never pushed live' };
  if (pushedIds.has(item.id) || pushedIds.has(item.canonical_key)) {
    return { send: false, reason: 'Already pushed' };
  }

  const channel = resolveChannelForItem(item);
  if (quietHours.enabled && !channel.bypassQuietHours && isQuietHoursIst(nowDate, quietHours)) {
    return { send: false, reason: 'Suppressed during IST quiet hours (L1 still breaks through)' };
  }

  return { send: true, channel };
}
