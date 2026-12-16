# Sathish Global Intel v4 — Phase 2

## What's New in Phase 2 (on top of Phase 1)
1. **TMDB Global Entertainment & India Release Countdown Engine (`lib/sources-movies.js`)**:
   - Fetches TMDB Trending + Upcoming (India `region=IN`) + Now Playing.
   - Automatically triggers **Level 2** countdown alerts at **T-7 days**, **T-1 day**, and **Release Day (India date)** for top-5 trending movies, high-popularity movies (`>= TMDB_POPULARITY_THRESHOLD`), or Watchlist matches (such as `Avengers: Doomsday` on 17 Dec 2026 and `Dune: Part Three` on 18 Dec 2026).
2. **17 Multi-Category RSS & Atom Feeds (`lib/rss-parser.js` + `lib/sources-rss.js`)**:
   - **Mobiles & Gadgets**: GSMArena, 91mobiles India, The Verge
   - **Cars & EVs**: Autocar India, Electrek
   - **Bikes**: BikeWale India, RideApart
   - **Technology & AI**: Google AI Blog, TechCrunch AI
   - **World & India Politics / Economy**: BBC World, Al Jazeera, The Hindu National, Livemint Markets
   - **Movies & OTT Companion**: Variety Film
   - **Sports**: ESPNcricinfo India
   - **Cybersecurity**: The Hacker News
   - **Science & Health**: ScienceDaily
3. **Gemini 2.5 Flash Launch-Date & Price Extractor (`lib/gemini-extract.js`)**:
   - Uses strict JSON schema output on the server (`GEMINI_API_KEY` env var only) to extract India launch dates and INR pricing for mobiles, cars, bikes, and movies, with an automatic regex fallback when no key is set.
4. **Launch Calendar & Server-Synced Watchlist (`api/watchlist.js` + `public/index.html`)**:
   - New **India Launch Calendar** toggle inside **CATEGORIES** and active countdown strip on **NOW**.
   - Full `/api/watchlist` CRUD synced to Supabase / Upstash + IndexedDB offline cache.

## Vercel Environment Variables to Add for Phase 2
- `TMDB_API_KEY` (free from themoviedb.org)
- `GEMINI_API_KEY` (free tier from aistudio.google.com)
- Optional: `TMDB_POPULARITY_THRESHOLD=100`
