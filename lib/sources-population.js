/**
 * Phase 5: World Bank 200+ Country Population Engine
 * - Uses official World Bank API v2 (100% free, zero API key required):
 *     SP.POP.TOTL    (Total population)
 *     SP.DYN.CBRT.IN (Crude birth rate per 1,000 people)
 *     SP.DYN.CDRT.IN (Crude death rate per 1,000 people)
 * - Computes real-time births/sec, deaths/sec, and net/sec for live ticking clocks.
 */

const SECONDS_PER_YEAR = 365.2425 * 24 * 3600;

export const BASELINE_COUNTRIES = [
  { iso2: 'in', name: 'India', region: 'South Asia', population: 1476625576, birth_rate: 16.3, death_rate: 7.6 },
  { iso2: 'cn', name: 'China', region: 'East Asia', population: 1412914089, birth_rate: 6.4, death_rate: 8.6 },
  { iso2: 'us', name: 'United States', region: 'North America', population: 349035494, birth_rate: 11.0, death_rate: 8.9 },
  { iso2: 'id', name: 'Indonesia', region: 'Southeast Asia', population: 286950000, birth_rate: 15.8, death_rate: 7.4 },
  { iso2: 'pk', name: 'Pakistan', region: 'South Asia', population: 256400000, birth_rate: 26.2, death_rate: 6.8 },
  { iso2: 'ng', name: 'Nigeria', region: 'Sub-Saharan Africa', population: 238700000, birth_rate: 33.4, death_rate: 11.2 },
  { iso2: 'br', name: 'Brazil', region: 'Latin America', population: 213800000, birth_rate: 12.6, death_rate: 7.1 },
  { iso2: 'bd', name: 'Bangladesh', region: 'South Asia', population: 176200000, birth_rate: 17.5, death_rate: 5.7 },
  { iso2: 'ru', name: 'Russia', region: 'Europe & Central Asia', population: 143500000, birth_rate: 8.7, death_rate: 12.6 },
  { iso2: 'et', name: 'Ethiopia', region: 'Sub-Saharan Africa', population: 136400000, birth_rate: 31.1, death_rate: 6.4 },
  { iso2: 'mx', name: 'Mexico', region: 'Latin America', population: 132400000, birth_rate: 14.5, death_rate: 6.6 },
  { iso2: 'jp', name: 'Japan', region: 'East Asia', population: 122600000, birth_rate: 6.0, death_rate: 12.7 },
  { iso2: 'eg', name: 'Egypt', region: 'Middle East & North Africa', population: 118800000, birth_rate: 21.3, death_rate: 5.9 },
  { iso2: 'ph', name: 'Philippines', region: 'Southeast Asia', population: 117300000, birth_rate: 19.6, death_rate: 6.5 },
  { iso2: 'vn', name: 'Vietnam', region: 'Southeast Asia', population: 101900000, birth_rate: 14.2, death_rate: 6.4 },
  { iso2: 'tr', name: 'Turkey', region: 'Europe & Central Asia', population: 87900000, birth_rate: 13.8, death_rate: 6.1 },
  { iso2: 'de', name: 'Germany', region: 'Europe & Central Asia', population: 84200000, birth_rate: 8.3, death_rate: 12.1 },
  { iso2: 'gb', name: 'United Kingdom', region: 'Europe & Central Asia', population: 69600000, birth_rate: 9.8, death_rate: 9.6 },
  { iso2: 'fr', name: 'France', region: 'Europe & Central Asia', population: 66700000, birth_rate: 10.1, death_rate: 9.8 },
  { iso2: 'np', name: 'Nepal', region: 'South Asia', population: 29900000, birth_rate: 19.8, death_rate: 6.3 },
  { iso2: 'lk', name: 'Sri Lanka', region: 'South Asia', population: 22100000, birth_rate: 13.1, death_rate: 7.4 },
  { iso2: 'au', name: 'Australia', region: 'East Asia & Pacific', population: 27400000, birth_rate: 11.2, death_rate: 6.9 },
  { iso2: 'ca', name: 'Canada', region: 'North America', population: 41600000, birth_rate: 9.2, death_rate: 8.3 },
  { iso2: 'sg', name: 'Singapore', region: 'Southeast Asia', population: 6080000, birth_rate: 8.4, death_rate: 5.8 }
];

export function computeVitalRates(row) {
  const pop = Number(row.population || 0);
  const birthRate = Number(row.birth_rate ?? 15.0);
  const deathRate = Number(row.death_rate ?? 7.8);
  const annualBirths = (pop * birthRate) / 1000;
  const annualDeaths = (pop * deathRate) / 1000;
  const birthsPerSec = annualBirths / SECONDS_PER_YEAR;
  const deathsPerSec = annualDeaths / SECONDS_PER_YEAR;
  const netPerSec = birthsPerSec - deathsPerSec;
  const growthPct = Math.round(((birthRate - deathRate) / 10) * 100) / 100;

  return {
    iso2: String(row.iso2 || '').toLowerCase(),
    name: row.name,
    region: row.region || 'Global',
    population: Math.round(pop),
    birth_rate: Math.round(birthRate * 10) / 10,
    death_rate: Math.round(deathRate * 10) / 10,
    births_per_sec: Number(birthsPerSec.toFixed(4)),
    deaths_per_sec: Number(deathsPerSec.toFixed(4)),
    net_per_sec: Number(netPerSec.toFixed(4)),
    growth_pct: growthPct,
    flag_url: row.iso2 ? `https://flagcdn.com/w40/${String(row.iso2).toLowerCase()}.png` : null
  };
}

export function sortCountriesIndiaFirst(countries) {
  const ranked = [...countries].sort((a, b) => b.population - a.population);
  ranked.forEach((c, idx) => { c.world_rank = idx + 1; });
  const indiaIdx = ranked.findIndex(c => c.iso2 === 'in');
  if (indiaIdx > 0) {
    const [india] = ranked.splice(indiaIdx, 1);
    ranked.unshift(india);
  }
  return ranked;
}

async function fetchWorldBankIndicator(indicator) {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=400&mrv=1`;
  const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`World Bank ${indicator} HTTP ${res.status}`);
  const json = await res.json();
  const rows = Array.isArray(json) && Array.isArray(json[1]) ? json[1] : [];
  const map = new Map();
  for (const r of rows) {
    const iso2 = r.country?.id;
    if (!iso2 || iso2.length !== 2 || r.value === null || r.value === undefined) continue;
    // Skip World Bank aggregate codes (1A, 1W, 4E, 7E, 8S, EU, OE, X*, Z*)
    if (/^[0-9]|^(EU|OE|XC|XD|XE|XF|XG|XH|XI|XJ|XL|XM|XN|XO|XP|XQ|XT|XU|XY|Z4|Z7|ZF|ZG|ZH|ZI|ZJ|ZQ|ZT)$/i.test(iso2)) continue;
    map.set(iso2.toLowerCase(), { iso2: iso2.toLowerCase(), name: r.country.value, value: Number(r.value), year: r.date });
  }
  return map;
}

export async function fetchWorldBankPopulation() {
  const t0 = Date.now();
  const [popMap, birthMap, deathMap] = await Promise.all([
    fetchWorldBankIndicator('SP.POP.TOTL'),
    fetchWorldBankIndicator('SP.DYN.CBRT.IN'),
    fetchWorldBankIndicator('SP.DYN.CDRT.IN')
  ]);

  const rows = [];
  for (const [iso2, entry] of popMap.entries()) {
    if (!entry.value || entry.value < 1000) continue;
    rows.push(computeVitalRates({
      iso2,
      name: entry.name,
      region: 'World Bank',
      population: entry.value,
      birth_rate: birthMap.get(iso2)?.value ?? 15.0,
      death_rate: deathMap.get(iso2)?.value ?? 7.8
    }));
  }

  const countries = sortCountriesIndiaFirst(rows);
  const worldTotal = countries.reduce((acc, c) => acc + c.population, 0);
  const worldNetPerSec = Number(countries.reduce((acc, c) => acc + c.net_per_sec, 0).toFixed(3));
  const worldBirthsPerSec = Number(countries.reduce((acc, c) => acc + c.births_per_sec, 0).toFixed(3));
  const worldDeathsPerSec = Number(countries.reduce((acc, c) => acc + c.deaths_per_sec, 0).toFixed(3));

  return {
    source: 'World Bank API v2',
    country_count: countries.length,
    world: {
      population: worldTotal,
      births_per_sec: worldBirthsPerSec,
      deaths_per_sec: worldDeathsPerSec,
      net_per_sec: worldNetPerSec
    },
    countries,
    latencyMs: Date.now() - t0
  };
}

export function getBaselinePopulation() {
  const countries = sortCountriesIndiaFirst(BASELINE_COUNTRIES.map(computeVitalRates));
  return {
    source: 'Baseline Estimate (Dec 2026)',
    is_sample: true,
    country_count: countries.length,
    world: {
      population: 8331822498,
      births_per_sec: 1.5747,
      deaths_per_sec: 0.7420,
      net_per_sec: 0.8327
    },
    countries
  };
}
