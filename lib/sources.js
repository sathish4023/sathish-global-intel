async function fetchWithRetry(url, { timeoutMs = 8000, retries = 1, headers = {} } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const t0 = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'SathishGlobalIntel/3.0 (JARVIS-Engine)', ...headers },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      return { text, latencyMs: Date.now() - t0 };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export async function fetchAllUpstreamSources({ sinceIso = null, customFetchers = null } = {}) {
  const now = new Date();
  const nowIso = now.toISOString();
  const start72h = new Date(now.getTime() - 72 * 3600 * 1000).toISOString();
  const nasaKey = process.env.NASA_API_KEY || 'DEMO_KEY';

  const jobs = customFetchers || [
    {
      id: 'usgs',
      name: 'USGS Earthquakes (FDSN)',
      fn: async () => {
        const params = new URLSearchParams({ format: 'geojson', minmagnitude: '4.5', starttime: start72h });
        if (sinceIso) params.set('updatedafter', sinceIso);
        const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?${params.toString()}`;
        const { text, latencyMs } = await fetchWithRetry(url);
        const json = JSON.parse(text);
        const events = (json.features || []).map(f => ({
          id: `usgs-${f.id}`,
          title: `M${Number(f.properties.mag || 0).toFixed(1)} Earthquake — ${f.properties.place || 'Unknown'}`,
          category: 'disasters',
          subtype: 'earthquake',
          magnitude: Number(f.properties.mag || 0),
          depth_km: Number(f.geometry?.coordinates?.[2] ?? 10),
          pager: f.properties.alert || null,
          sig: Number(f.properties.sig || 0),
          tsunami: f.properties.tsunami === 1,
          lat: Number(f.geometry?.coordinates?.[1] ?? 0),
          lng: Number(f.geometry?.coordinates?.[0] ?? 0),
          country: (f.properties.place || '').split(',').pop().trim() || 'Global',
          region: f.properties.place || 'Global',
          event_time: new Date(f.properties.time || Date.now()).toISOString(),
          first_seen: nowIso,
          official: true,
          url: f.properties.url || 'https://earthquake.usgs.gov/',
          sources: [{ name: 'USGS', time: new Date(f.properties.time || Date.now()).toISOString(), url: f.properties.url }]
        }));
        return { events, latencyMs };
      }
    },
    {
      id: 'emsc',
      name: 'EMSC Seismic Portal',
      fn: async () => {
        const url = `https://www.seismicportal.eu/fdsnws/event/1/query?limit=50&minmag=4.5&format=json`;
        const { text, latencyMs } = await fetchWithRetry(url);
        const json = JSON.parse(text);
        const events = (json.features || []).map(f => ({
          id: `emsc-${f.id}`,
          title: `M${Number(f.properties.mag || 0).toFixed(1)} Earthquake — ${f.properties.flynn_region || 'Global'}`,
          category: 'disasters',
          subtype: 'earthquake',
          magnitude: Number(f.properties.mag || 0),
          depth_km: Number(f.properties.depth ?? 10),
          lat: Number(f.properties.lat ?? f.geometry?.coordinates?.[1] ?? 0),
          lng: Number(f.properties.lon ?? f.geometry?.coordinates?.[0] ?? 0),
          country: f.properties.flynn_region || 'Global',
          region: f.properties.flynn_region || 'Global',
          event_time: new Date(f.properties.time || Date.now()).toISOString(),
          first_seen: nowIso,
          official: true,
          url: `https://www.emsc-csem.org/Earthquake_information/earthquake.php?id=${f.properties.source_id || ''}`,
          sources: [{ name: 'EMSC', time: f.properties.time || nowIso }]
        }));
        return { events, latencyMs };
      }
    },
    {
      id: 'cenc',
      name: 'CENC China Quakes (Wolfx)',
      fn: async () => {
        const { text, latencyMs } = await fetchWithRetry('https://api.wolfx.jp/cenc_eqlist.json');
        const json = JSON.parse(text);
        const events = Object.values(json)
          .filter(item => item && typeof item === 'object' && item.magnitude)
          .map((q, idx) => ({
            id: `cenc-${q.EventID || idx}`,
            title: `M${Number(q.magnitude).toFixed(1)} Earthquake — ${q.location || 'China Region'}`,
            category: 'disasters',
            subtype: 'earthquake',
            magnitude: Number(q.magnitude),
            depth_km: Number(q.depth || 10),
            lat: Number(q.latitude || 0),
            lng: Number(q.longitude || 0),
            country: 'China',
            region: q.location || 'China',
            event_time: q.time ? new Date(q.time.replace(' ', 'T') + '+08:00').toISOString() : nowIso,
            first_seen: nowIso,
            official: true,
            url: 'https://news.ceic.ac.cn/',
            sources: [{ name: 'CENC', time: q.time || nowIso }]
          }));
        return { events, latencyMs };
      }
    },
    {
      id: 'gdacs',
      name: 'GDACS Global Disasters',
      fn: async () => {
        const url = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ;TC;FL;VO&alertlevel=Orange;Red';
        const { text, latencyMs } = await fetchWithRetry(url);
        const json = JSON.parse(text);
        const events = (json.features || []).slice(0, 20).map(f => ({
          id: `gdacs-${f.properties.eventtype}-${f.properties.eventid}`,
          title: `GDACS ${f.properties.alertlevel}: ${f.properties.name || f.properties.htmldescription || 'Major Disaster'}`,
          category: 'disasters',
          subtype: f.properties.eventtype === 'EQ' ? 'earthquake' : 'hazard',
          gdacs_alert: f.properties.alertlevel || 'Orange',
          magnitude: f.properties.severitydata?.severity ? Number(f.properties.severitydata.severity) : undefined,
          lat: Number(f.geometry?.coordinates?.[1] ?? 0),
          lng: Number(f.geometry?.coordinates?.[0] ?? 0),
          country: f.properties.country || 'Global',
          region: f.properties.country || 'Global',
          event_time: f.properties.fromdate ? new Date(f.properties.fromdate).toISOString() : nowIso,
          first_seen: nowIso,
          official: true,
          url: f.properties.url?.report || 'https://www.gdacs.org/',
          sources: [{ name: 'GDACS', time: f.properties.fromdate || nowIso }]
        }));
        return { events, latencyMs };
      }
    },
    {
      id: 'eonet',
      name: 'NASA EONET v3',
      fn: async () => {
        const { text, latencyMs } = await fetchWithRetry('https://eonet.gsfc.nasa.gov/api/v3/events?limit=15&status=open');
        const json = JSON.parse(text);
        const events = (json.events || []).map(ev => {
          const g = ev.geometry?.[0];
          const coords = Array.isArray(g?.coordinates) ? g.coordinates : [0, 20];
          return {
            id: `eonet-${ev.id}`,
            title: `NASA EONET: ${ev.title}`,
            category: 'disasters',
            subtype: 'hazard',
            lat: Number(coords[1] ?? 20),
            lng: Number(coords[0] ?? 0),
            country: ev.categories?.[0]?.title || 'Global',
            region: ev.categories?.[0]?.title || 'Global',
            event_time: g?.date || nowIso,
            first_seen: nowIso,
            official: true,
            url: ev.sources?.[0]?.url || 'https://eonet.gsfc.nasa.gov/',
            sources: [{ name: 'NASA EONET', time: g?.date || nowIso }]
          };
        });
        return { events, latencyMs };
      }
    },
    {
      id: 'spaceflight',
      name: 'Spaceflight News (ISRO/NASA/ESA)',
      fn: async () => {
        const { text, latencyMs } = await fetchWithRetry('https://api.spaceflightnewsapi.net/v4/articles/?limit=10');
        const json = JSON.parse(text);
        const events = (json.results || []).map(a => ({
          id: `space-${a.id}`,
          title: a.title,
          summary: a.summary || '',
          category: 'space',
          lat: 13.7199,
          lng: 80.2304,
          country: /ISRO/i.test(a.title) ? 'India' : 'Global Space',
          region: a.news_site || 'Aerospace',
          event_time: a.published_at || nowIso,
          first_seen: nowIso,
          official: false,
          url: a.url,
          sources: [{ name: a.news_site || 'Spaceflight News', time: a.published_at || nowIso, url: a.url }]
        }));
        return { events, latencyMs };
      }
    },
    {
      id: 'exoplanets',
      name: 'NASA Exoplanet Archive',
      fn: async () => {
        const url = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=select+top+5+pl_name,hostname,disc_year,discoverymethod,pl_rade,rowupdate+from+ps+where+default_flag=1+order+by+rowupdate+desc&format=json';
        const { text, latencyMs } = await fetchWithRetry(url, { timeoutMs: 9000 });
        const rows = JSON.parse(text);
        const events = (rows || []).map(r => ({
          id: `exo-${(r.pl_name || '').replace(/\s+/g, '-')}`,
          title: `Exoplanet Confirmed: ${r.pl_name} orbiting ${r.hostname} (${r.discoverymethod || 'Survey'})`,
          summary: `Radius: ${r.pl_rade ? r.pl_rade + ' R⊕' : 'Measured'} • Discovery year: ${r.disc_year || 'Recent'} • Updated ${r.rowupdate || ''}`,
          category: 'space',
          subtype: 'exoplanet',
          lat: 34.1478,
          lng: -118.1445,
          country: 'Deep Space',
          region: 'NASA Exoplanet Archive',
          event_time: r.rowupdate ? new Date(r.rowupdate).toISOString() : nowIso,
          first_seen: nowIso,
          official: true,
          url: 'https://exoplanetarchive.ipac.caltech.edu/',
          sources: [{ name: 'NASA Exoplanet Archive', time: r.rowupdate || nowIso }]
        }));
        return { events, latencyMs };
      }
    },
    {
      id: 'nasa_donki',
      name: 'NASA DONKI Solar Storms',
      fn: async () => {
        const startDate = start72h.slice(0, 10);
        const url = `https://api.nasa.gov/DONKI/FLR?startDate=${startDate}&api_key=${encodeURIComponent(nasaKey)}`;
        const { text, latencyMs } = await fetchWithRetry(url);
        const rows = JSON.parse(text);
        const events = (Array.isArray(rows) ? rows : []).slice(-5).map(flr => ({
          id: `donki-${flr.flrID}`,
          title: `NASA DONKI Solar Flare (${flr.classType || 'M-Class'}): Peak ${flr.peakTime || ''}`,
          summary: `Active region ${flr.activeRegionNum || 'Solar Disk'} • Source location ${flr.sourceLocation || 'Sun'}.`,
          category: 'space',
          subtype: 'solar',
          lat: 28.5729,
          lng: -80.6490,
          country: 'Solar System',
          region: 'NASA DONKI',
          event_time: flr.peakTime || nowIso,
          first_seen: nowIso,
          official: true,
          url: flr.link || 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/',
          sources: [{ name: 'NASA DONKI', time: flr.peakTime || nowIso }]
        }));
        return { events, latencyMs };
      }
    },
    {
      id: 'gdelt',
      name: 'GDELT 2.0 Global News',
      fn: async () => {
        const url = 'https://api.gdeltproject.org/api/v2/doc/doc?query=(%22AI%22%20OR%20war%20OR%20cyberattack%20OR%20%22Federal%20Reserve%22%20OR%20OPEC%20OR%20ISRO)%20sourcelang:english&mode=artlist&format=json&maxrecords=15&timespan=24h&sort=datedesc';
        const { text, latencyMs } = await fetchWithRetry(url, { timeoutMs: 9000 });
        const json = JSON.parse(text);
        const events = (json.articles || []).map((a, idx) => ({
          id: `gdelt-${a.seendate || idx}-${idx}`,
          title: a.title || 'Global Signal',
          category: /ai|openai|google|anthropic|nvidia|cyber/i.test(a.title || '') ? 'ai-tech' : /war|missile|nato|nuclear/i.test(a.title || '') ? 'wars' : /fed|opec|bank|market/i.test(a.title || '') ? 'economy' : 'politics',
          lat: 28.6139,
          lng: 77.2090,
          country: a.sourcecountry || 'Global',
          region: a.sourcecountry || 'Global',
          event_time: nowIso,
          first_seen: nowIso,
          official: false,
          url: a.url,
          sources: [{ name: a.domain || 'GDELT', time: a.seendate || nowIso, url: a.url }]
        }));
        return { events, latencyMs };
      }
    }
  ];

  const settled = await Promise.allSettled(jobs.map(async j => {
    const res = await j.fn();
    return { id: j.id, name: j.name, ...res };
  }));

  const allEvents = [];
  const health = {};

  settled.forEach((res, idx) => {
    const meta = jobs[idx];
    if (res.status === 'fulfilled') {
      allEvents.push(...(res.value.events || []));
      health[meta.id] = {
        name: meta.name,
        status: 'HEALTHY',
        last_success: nowIso,
        latency_ms: res.value.latencyMs ?? 0,
        count: (res.value.events || []).length,
        error: null
      };
    } else {
      health[meta.id] = {
        name: meta.name,
        status: 'DEGRADED',
        last_success: null,
        latency_ms: null,
        count: 0,
        error: res.reason?.message || 'Upstream fetch failed'
      };
    }
  });

  return { events: allEvents, health, checked_at: nowIso };
}
