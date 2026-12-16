import { fetchTmdbMovies } from './sources-movies.js';
import { PHASE2_RSS_FEEDS, fetchSingleRssFeed } from './sources-rss.js';
import { fetchTamilNaduWeather, TN_RSS_FEEDS, fetchTamilNaduRssFeed } from './sources-tamilnadu.js';
import { fetchYouTubeChannelRss, DEFAULT_YOUTUBE_CHANNELS } from './sources-youtube.js';

async function fetchSafe(url, { timeoutMs = 8000, retries = 1 } = {}) {
  let err;
  for (let i = 0; i <= retries; i++) {
    const t0 = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'SathishGlobalIntel/4.0' },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { text: await res.text(), latencyMs: Date.now() - t0 };
    } catch (e) { err = e; }
  }
  throw err;
}

function buildPhase1Jobs({ sinceIso, nowIso, start72h, todayStr, nasaKey }) {
  return [
    {
      id: 'usgs', category: 'disasters', name: 'USGS Earthquakes (FDSN)',
      run: async () => {
        const p = new URLSearchParams({ format: 'geojson', minmagnitude: '4.5', starttime: start72h });
        if (sinceIso) p.set('updatedafter', sinceIso);
        const { text, latencyMs } = await fetchSafe(`https://earthquake.usgs.gov/fdsnws/event/1/query?${p}`);
        const j = JSON.parse(text);
        const items = (j.features || []).map(f => ({
          id: `usgs-${f.id}`, canonical_key: `usgs-${f.id}`, category: 'disasters', subtags: ['Earthquake'],
          title: `M${Number(f.properties.mag || 0).toFixed(1)} Earthquake — ${f.properties.place || 'Unknown'}`,
          summary: `Depth ${Math.round(f.geometry?.coordinates?.[2] ?? 10)} km • PAGER: ${f.properties.alert || 'none'} • Sig: ${f.properties.sig || 0}`,
          url: f.properties.url || 'https://earthquake.usgs.gov/',
          country: (f.properties.place || '').split(',').pop().trim(), region: f.properties.place,
          lat: Number(f.geometry?.coordinates?.[1] ?? 0), lng: Number(f.geometry?.coordinates?.[0] ?? 0),
          event_time: new Date(f.properties.time || Date.now()).toISOString(),
          sources: [{ name: 'USGS', time: new Date(f.properties.time || Date.now()).toISOString(), url: f.properties.url }],
          extra: { magnitude: Number(f.properties.mag || 0), depth_km: Number(f.geometry?.coordinates?.[2] ?? 10), pager: f.properties.alert, sig: f.properties.sig, tsunami: f.properties.tsunami === 1, disaster_type: 'Earthquake' }
        }));
        return { items, latencyMs };
      }
    },
    {
      id: 'emsc', category: 'disasters', name: 'EMSC Seismic Portal',
      run: async () => {
        const { text, latencyMs } = await fetchSafe('https://www.seismicportal.eu/fdsnws/event/1/query?format=json&limit=50&minmag=4.5');
        const j = JSON.parse(text);
        const items = (j.features || []).map(f => ({
          id: `emsc-${f.id}`, canonical_key: `emsc-${f.id}`, category: 'disasters', subtags: ['Earthquake'],
          title: `M${Number(f.properties.mag || 0).toFixed(1)} Earthquake — ${f.properties.flynn_region || 'Global'}`,
          summary: `Depth ${Math.round(f.properties.depth ?? 10)} km via EMSC`,
          url: 'https://www.emsc-csem.org/',
          country: f.properties.flynn_region, region: f.properties.flynn_region,
          lat: Number(f.properties.lat ?? 0), lng: Number(f.properties.lon ?? 0),
          event_time: new Date(f.properties.time || Date.now()).toISOString(),
          sources: [{ name: 'EMSC', time: f.properties.time || nowIso }],
          extra: { magnitude: Number(f.properties.mag || 0), depth_km: Number(f.properties.depth ?? 10), disaster_type: 'Earthquake' }
        }));
        return { items, latencyMs };
      }
    },
    {
      id: 'cenc', category: 'disasters', name: 'CENC China Quakes',
      run: async () => {
        const { text, latencyMs } = await fetchSafe('https://api.wolfx.jp/cenc_eqlist.json');
        const j = JSON.parse(text);
        const items = Object.values(j).filter(q => q && q.magnitude).map((q, i) => ({
          id: `cenc-${q.EventID || i}`, canonical_key: `cenc-${q.EventID || i}`, category: 'disasters', subtags: ['Earthquake'],
          title: `M${Number(q.magnitude).toFixed(1)} Earthquake — ${q.location || 'China'}`,
          summary: `Depth ${q.depth || 10} km • China Earthquake Networks Center`,
          url: 'https://news.ceic.ac.cn/', country: 'China', region: q.location || 'China',
          lat: Number(q.latitude || 0), lng: Number(q.longitude || 0),
          event_time: q.time ? new Date(q.time.replace(' ', 'T') + '+08:00').toISOString() : nowIso,
          sources: [{ name: 'CENC', time: q.time || nowIso }],
          extra: { magnitude: Number(q.magnitude), depth_km: Number(q.depth || 10), disaster_type: 'Earthquake' }
        }));
        return { items, latencyMs };
      }
    },
    {
      id: 'gdacs', category: 'disasters', name: 'GDACS Alerts (Orange/Red)',
      run: async () => {
        const { text, latencyMs } = await fetchSafe('https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO&alertlevel=Orange;Red');
        const j = JSON.parse(text);
        const typeMap = { EQ: 'Earthquake', TC: 'Cyclone', FL: 'Flood', VO: 'Volcano' };
        const items = (j.features || []).slice(0, 25).map(f => {
          const dtype = typeMap[f.properties.eventtype] || 'Cyclone';
          return {
            id: `gdacs-${f.properties.eventtype}-${f.properties.eventid}`,
            canonical_key: `gdacs-${f.properties.eventtype}-${f.properties.eventid}`,
            category: 'disasters', subtags: [dtype],
            title: `GDACS ${f.properties.alertlevel} ${dtype}: ${f.properties.name || f.properties.country || 'Active Hazard'}`,
            summary: f.properties.htmldescription || `GDACS ${f.properties.alertlevel} alert`,
            url: f.properties.url?.report || 'https://www.gdacs.org/',
            country: f.properties.country || 'Global', region: f.properties.country || 'Global',
            lat: Number(f.geometry?.coordinates?.[1] ?? 0), lng: Number(f.geometry?.coordinates?.[0] ?? 0),
            event_time: f.properties.fromdate ? new Date(f.properties.fromdate).toISOString() : nowIso,
            sources: [{ name: 'GDACS', time: f.properties.fromdate || nowIso }],
            extra: { gdacs_alert: f.properties.alertlevel, disaster_type: dtype }
          };
        });
        return { items, latencyMs };
      }
    },
    {
      id: 'eonet', category: 'disasters', name: 'NASA EONET v3',
      run: async () => {
        const { text, latencyMs } = await fetchSafe('https://eonet.gsfc.nasa.gov/api/v3/events?limit=15&status=open');
        const j = JSON.parse(text);
        const items = (j.events || []).map(ev => {
          const cat = ev.categories?.[0]?.title || 'Wildfire';
          const dtype = /volcan/i.test(cat) ? 'Volcano' : /storm|cyclon/i.test(cat) ? 'Cyclone' : /flood/i.test(cat) ? 'Flood' : 'Wildfire';
          const coords = ev.geometry?.[0]?.coordinates || [0, 20];
          return {
            id: `eonet-${ev.id}`, canonical_key: `eonet-${ev.id}`, category: 'disasters', subtags: [dtype],
            title: `NASA EONET [${dtype}]: ${ev.title}`, summary: `Open satellite-tracked ${cat}`,
            url: ev.sources?.[0]?.url || 'https://eonet.gsfc.nasa.gov/', country: cat, region: cat,
            lat: Number(coords[1] ?? 20), lng: Number(coords[0] ?? 0),
            event_time: ev.geometry?.[0]?.date || nowIso,
            sources: [{ name: 'NASA EONET', time: ev.geometry?.[0]?.date || nowIso }],
            extra: { disaster_type: dtype }
          };
        });
        return { items, latencyMs };
      }
    },
    {
      id: 'nasa_neows', category: 'space', name: 'NASA NeoWs Asteroids',
      run: async () => {
        const { text, latencyMs } = await fetchSafe(`https://api.nasa.gov/neo/rest/v1/feed?start_date=${todayStr}&end_date=${todayStr}&api_key=${encodeURIComponent(nasaKey)}`);
        const j = JSON.parse(text);
        const neos = j.near_earth_objects?.[todayStr] || [];
        const items = neos.map(neo => {
          const approach = neo.close_approach_data?.[0] || {};
          const ld = Number(approach.miss_distance?.lunar || 99);
          const km = Math.round(Number(approach.miss_distance?.kilometers || 0));
          const minM = Math.round(neo.estimated_diameter?.meters?.estimated_diameter_min || 0);
          const maxM = Math.round(neo.estimated_diameter?.meters?.estimated_diameter_max || 0);
          const vel = Number(approach.relative_velocity?.kilometers_per_second || 0).toFixed(1);
          return {
            id: `neo-${neo.id}-${todayStr}`, canonical_key: `neo-${neo.id}-${todayStr}`, category: 'space', subtags: ['Asteroid'],
            title: `Asteroid ${neo.name} Flyby: ${ld.toFixed(2)} LD (${km.toLocaleString()} km)`,
            summary: `Est. diameter ${minM}-${maxM} m • Speed ${vel} km/s • PHA: ${neo.is_potentially_hazardous_asteroid ? 'Yes' : 'No'}`,
            url: neo.nasa_jpl_url || 'https://cneos.jpl.nasa.gov/', country: 'Near-Earth Space', region: 'NASA JPL',
            lat: 28.5729, lng: -80.6490, event_time: nowIso,
            sources: [{ name: 'NASA NeoWs', time: nowIso }],
            extra: { miss_distance_ld: ld, diameter_m: maxM, velocity_kms: Number(vel) }
          };
        });
        return { items, latencyMs };
      }
    },
    {
      id: 'spaceflight', category: 'space', name: 'Spaceflight News v4',
      run: async () => {
        const { text, latencyMs } = await fetchSafe('https://api.spaceflightnewsapi.net/v4/articles/?limit=10');
        const j = JSON.parse(text);
        const items = (j.results || []).map(a => ({
          id: `space-${a.id}`, canonical_key: `space-${a.id}`, category: 'space', subtags: [/ISRO/i.test(a.title) ? 'ISRO' : 'Launch'],
          title: a.title, summary: a.summary || '', url: a.url, image_url: a.image_url || null,
          country: /ISRO/i.test(a.title) ? 'India' : 'Global Space', region: a.news_site || 'Aerospace',
          lat: 13.7199, lng: 80.2304, event_time: a.published_at || nowIso,
          sources: [{ name: a.news_site || 'Spaceflight News', time: a.published_at || nowIso, url: a.url }],
          extra: {}
        }));
        return { items, latencyMs };
      }
    },
    {
      id: 'gdelt', category: 'world_politics', name: 'GDELT 2.0 Global News',
      run: async () => {
        const url = 'https://api.gdeltproject.org/api/v2/doc/doc?query=(AI%20OR%20war%20OR%20cyberattack%20OR%20ISRO%20OR%20%22Tamil%20Nadu%22%20OR%20Avengers%20OR%20Dune)%20sourcelang:english&mode=artlist&format=json&maxrecords=15&timespan=24h&sort=datedesc';
        const { text, latencyMs } = await fetchSafe(url, { timeoutMs: 9000, retries: 0 });
        const j = JSON.parse(text);
        const items = (j.articles || []).map((a, idx) => {
          const t = (a.title || '').toLowerCase();
          const category = /tamil nadu|chennai/i.test(t) ? 'tamil_nadu' : /avengers|dune|movie|box office/i.test(t) ? 'movies' : /ai|openai|google|anthropic/i.test(t) ? 'tech_ai' : /cyber|ransomware/i.test(t) ? 'cyber' : /war|missile|nuclear/i.test(t) ? 'wars' : 'world_politics';
          return {
            id: `gdelt-${a.seendate || idx}-${idx}`, canonical_key: `gdelt-${a.seendate || idx}-${idx}`, category, subtags: ['Global Wire'],
            title: a.title || 'Global Signal', summary: `Via ${a.domain || 'GDELT'} (${a.sourcecountry || 'Global'})`,
            url: a.url, image_url: a.socialimage || null, country: a.sourcecountry || 'Global', region: a.sourcecountry || 'Global',
            lat: 13.0827, lng: 80.2707, event_time: nowIso,
            sources: [{ name: a.domain || 'GDELT', time: a.seendate || nowIso, url: a.url }],
            extra: { global_reach: 6 }
          };
        });
        return { items, latencyMs };
      }
    }
  ];
}

function buildPhase2Jobs({ watchlist }) {
  return [
    { id: 'tmdb_movies', category: 'movies', name: 'TMDB Movies & India Releases', run: () => fetchTmdbMovies({ watchlist }) },
    ...PHASE2_RSS_FEEDS.map(feed => ({ id: feed.id, category: feed.category, name: feed.name, run: () => fetchSingleRssFeed(feed) }))
  ];
}

function buildPhase3Jobs({ youtubeChannels = DEFAULT_YOUTUBE_CHANNELS } = {}) {
  return [
    { id: 'tn_weather', category: 'tamil_nadu', name: 'Open-Meteo Tamil Nadu Weather', run: () => fetchTamilNaduWeather() },
    ...TN_RSS_FEEDS.map(feed => ({ id: feed.id, category: 'tamil_nadu', name: feed.name, run: () => fetchTamilNaduRssFeed(feed) })),
    ...youtubeChannels.map(ch => ({
      id: `yt_${ch.channel_id}`,
      category: ch.category || 'tamil_nadu',
      name: `YouTube: ${ch.name}`,
      run: () => fetchYouTubeChannelRss(ch)
    }))
  ];
}

async function runJobs(jobs) {
  const nowIso = new Date().toISOString();
  const settled = await Promise.allSettled(jobs.map(j => j.run()));
  const items = [];
  const health = {};
  settled.forEach((res, i) => {
    const job = jobs[i];
    if (res.status === 'fulfilled') {
      items.push(...(res.value.items || []));
      health[job.id] = {
        name: job.name, category: job.category, status: 'HEALTHY', last_ok: nowIso, last_error: null,
        count: (res.value.items || []).length, latency_ms: res.value.latencyMs ?? null
      };
    } else {
      health[job.id] = {
        name: job.name, category: job.category, status: 'DEGRADED', last_ok: null,
        last_error: res.reason?.message || 'Fetch error', count: 0, latency_ms: null
      };
    }
  });
  return { items, health, checked_at: nowIso };
}

export async function pollPhase1Sources({ sinceIso = null, customJobs = null } = {}) {
  const nowIso = new Date().toISOString();
  const start72h = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
  const todayStr = nowIso.slice(0, 10);
  const nasaKey = process.env.NASA_API_KEY || 'DEMO_KEY';
  return runJobs(customJobs || buildPhase1Jobs({ sinceIso, nowIso, start72h, todayStr, nasaKey }));
}

export async function pollAllSources({ sinceIso = null, watchlist = [], youtubeChannels = DEFAULT_YOUTUBE_CHANNELS, customJobs = null } = {}) {
  const nowIso = new Date().toISOString();
  const start72h = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
  const todayStr = nowIso.slice(0, 10);
  const nasaKey = process.env.NASA_API_KEY || 'DEMO_KEY';
  const jobs = customJobs || [
    ...buildPhase1Jobs({ sinceIso, nowIso, start72h, todayStr, nasaKey }),
    ...buildPhase2Jobs({ watchlist }),
    ...buildPhase3Jobs({ youtubeChannels })
  ];
  return runJobs(jobs);
}
