import { computeCountdownDays } from './gemini-extract.js';

/**
 * TMDB Global Entertainment & India Release Countdown Engine.
 * - Reads TMDB_API_KEY strictly from process.env (server-side only).
 * - Any movie in TMDB trending top 5 OR popularity >= popularityThreshold OR matching Watchlist
 *   automatically receives L2 countdown alerts at:
 *     - T-7 days before India release
 *     - T-1 day before India release
 *     - Release day (T-0, India date)
 */

export function buildMovieReleaseItem(movie, {
  rank = 99,
  popularityThreshold = Number(process.env.TMDB_POPULARITY_THRESHOLD || 100),
  watchlist = [],
  nowDate = new Date()
} = {}) {
  const title = movie.title || movie.original_title || 'Untitled Film';
  const releaseDate = movie.release_date || null;
  const daysUntil = computeCountdownDays(releaseDate, nowDate);
  const pop = Number(movie.popularity || 0);
  const wlMatch = watchlist.some(w => {
    const kw = (typeof w === 'string' ? w : w.keyword || '').toLowerCase();
    return kw && title.toLowerCase().includes(kw);
  });

  const isGlobalEvent = rank <= 5 || pop >= popularityThreshold || wlMatch;
  const isAlertMilestone = daysUntil === 7 || daysUntil === 1 || daysUntil === 0;

  let countdownLabel = '';
  if (daysUntil === 0) countdownLabel = 'RELEASES TODAY IN INDIA';
  else if (daysUntil === 1) countdownLabel = 'OPENS TOMORROW IN INDIA (T-1)';
  else if (daysUntil === 7) countdownLabel = 'OPENS IN 7 DAYS (T-7)';
  else if (typeof daysUntil === 'number' && daysUntil > 0 && daysUntil <= 30) countdownLabel = `IN ${daysUntil} DAYS`;
  else if (typeof daysUntil === 'number' && daysUntil < 0 && daysUntil >= -7) countdownLabel = 'NOW IN THEATRES';

  const subtags = ['Release Date'];
  if (movie.original_language === 'ta') subtags.push('Tamil Cinema');
  if (movie.original_language === 'hi') subtags.push('Bollywood');
  if (movie.original_language === 'en') subtags.push('Hollywood');
  if (countdownLabel) subtags.push(countdownLabel);

  const shouldPromoteL2 = isGlobalEvent && (isAlertMilestone || rank <= 3 || wlMatch);

  return {
    id: `tmdb-movie-${movie.id}${isAlertMilestone ? `-t${daysUntil}` : ''}`,
    canonical_key: `tmdb-movie-${movie.id}`,
    category: 'movies',
    subtags,
    title: countdownLabel ? `${title} — ${countdownLabel} (${releaseDate})` : `${title} (${releaseDate || 'TBA'})`,
    summary: movie.overview || `TMDB popularity ${Math.round(pop)} • Vote avg ${movie.vote_average || 'N/A'} • India release ${releaseDate || 'TBA'}.`,
    url: `https://www.themoviedb.org/movie/${movie.id}`,
    image_url: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
    country: 'India',
    region: movie.original_language === 'ta' ? 'Tamil Nadu / India' : 'India Theatres',
    lat: 13.0827,
    lng: 80.2707,
    event_time: nowDate.toISOString(),
    sources: [{ name: 'TMDB', time: nowDate.toISOString(), url: `https://www.themoviedb.org/movie/${movie.id}` }],
    extra: {
      tmdb_id: movie.id,
      popularity: pop,
      trending_rank: rank,
      launch_date_india: releaseDate,
      countdown_days: daysUntil,
      is_launch: Boolean(releaseDate),
      is_global_entertainment_event: isGlobalEvent,
      force_tier: shouldPromoteL2 ? 'L2' : null
    }
  };
}

export async function fetchTmdbMovies({
  apiKey = process.env.TMDB_API_KEY,
  watchlist = [],
  nowDate = new Date()
} = {}) {
  if (!apiKey) {
    throw new Error('TMDB_API_KEY not configured in Vercel env vars');
  }

  const base = 'https://api.themoviedb.org/3';
  const urls = [
    `${base}/trending/movie/week?api_key=${encodeURIComponent(apiKey)}&language=en-US`,
    `${base}/movie/upcoming?api_key=${encodeURIComponent(apiKey)}&region=IN&language=en-US`,
    `${base}/movie/now_playing?api_key=${encodeURIComponent(apiKey)}&region=IN&language=en-US`
  ];

  const t0 = Date.now();
  const responses = await Promise.allSettled(
    urls.map(u => fetch(u, { signal: AbortSignal.timeout(7000) }).then(r => {
      if (!r.ok) throw new Error(`TMDB HTTP ${r.status}`);
      return r.json();
    }))
  );

  const byId = new Map();
  responses.forEach((res, idx) => {
    if (res.status !== 'fulfilled') return;
    const results = res.value?.results || [];
    results.forEach((movie, pos) => {
      const rank = idx === 0 ? pos + 1 : 99;
      const existing = byId.get(movie.id);
      if (!existing || rank < existing.rank) {
        byId.set(movie.id, { movie, rank });
      }
    });
  });

  if (byId.size === 0) {
    throw new Error('TMDB returned 0 movies');
  }

  const items = Array.from(byId.values())
    .slice(0, 25)
    .map(({ movie, rank }) => buildMovieReleaseItem(movie, { rank, watchlist, nowDate }));

  return { items, latencyMs: Date.now() - t0 };
}
