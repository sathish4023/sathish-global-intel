export const CATEGORIES = [
  { id: 'disasters', name: 'Natural Disasters', color: '#ef4444', weight: 1.3, subtags: ['Earthquake', 'Cyclone', 'Tsunami', 'Flood', 'Volcano', 'Wildfire'] },
  { id: 'wars', name: 'War & Conflict', color: '#fb7185', weight: 1.25, subtags: ['Escalation', 'Nuclear', 'Ceasefire', 'Defense'] },
  { id: 'world_politics', name: 'World Politics', color: '#f97316', weight: 1.0, subtags: ['Summit', 'Elections', 'Sanctions', 'Treaty'] },
  { id: 'india_politics', name: 'India Politics & Economy', color: '#f59e0b', weight: 1.15, subtags: ['Parliament', 'RBI', 'Policy', 'Infrastructure'] },
  { id: 'tech_ai', name: 'Technology & AI', color: '#38bdf8', weight: 1.2, subtags: ['AI Model', 'Breakthrough', 'Big Tech', 'Chips'] },
  { id: 'mobiles', name: 'Mobiles & Gadgets', color: '#818cf8', weight: 1.0, subtags: ['Launch', 'Leak', 'Review', 'Price Drop'] },
  { id: 'cars', name: 'Cars & EVs', color: '#2dd4bf', weight: 0.95, subtags: ['India Launch', 'EV', 'Safety Recall', 'Concept'] },
  { id: 'bikes', name: 'Bikes', color: '#34d399', weight: 0.95, subtags: ['Launch', 'Review', 'Royal Enfield', 'EV Bike'] },
  { id: 'space', name: 'Space', color: '#60a5fa', weight: 1.1, subtags: ['ISRO', 'NASA', 'Launch', 'Exoplanet', 'Asteroid', 'Solar Storm'] },
  { id: 'science_health', name: 'Science & Health', color: '#4ade80', weight: 0.95, subtags: ['WHO', 'Medical', 'Physics', 'Climate'] },
  { id: 'economy', name: 'Economy & Markets', color: '#eab308', weight: 1.1, subtags: ['Central Bank', 'Oil', 'Gold', 'Crypto', 'Crash'] },
  { id: 'movies', name: 'Movies & OTT', color: '#c084fc', weight: 1.05, subtags: ['Release Date', 'Trailer', 'Box Office', 'OTT', 'Tamil Cinema'] },
  { id: 'sports', name: 'Sports', color: '#22d3ee', weight: 0.9, subtags: ['India Cricket', 'IPL', 'CSK', 'F1', 'Finals'] },
  { id: 'cyber', name: 'Cybersecurity', color: '#f43f5e', weight: 1.15, subtags: ['Zero-Day', 'Ransomware', 'Data Breach', 'Outage'] },
  { id: 'tamil_nadu', name: 'Tamil Nadu', color: '#10b981', weight: 1.2, subtags: ['Chennai', 'Weather', 'Govt', 'Tamil Cinema', 'Tech YouTube'] }
];

export const DISASTER_COLORS = {
  Earthquake: '#ef4444', // Crimson
  Tsunami: '#ec4899',    // Magenta-Pink
  Cyclone: '#a855f7',    // Vivid Violet
  Flood: '#06b6d4',      // Cyan
  Volcano: '#f97316',    // Volcanic Orange
  Wildfire: '#f59e0b'    // Amber Flame
};

export const DEFAULT_WATCHLIST = [
  { keyword: 'Avengers', category: 'movies', min_tier: 'L2' },
  { keyword: 'Dune', category: 'movies', min_tier: 'L2' },
  { keyword: 'ISRO', category: 'space', min_tier: 'L2' },
  { keyword: 'iPhone', category: 'mobiles', min_tier: 'L2' },
  { keyword: 'Royal Enfield', category: 'bikes', min_tier: 'L2' },
  { keyword: 'Chennai', category: 'tamil_nadu', min_tier: 'L2' }
];
