# Sathish Global Intel v4 — Phase 3

## What's New in Phase 3 (on top of Phases 1 & 2)
1. **Dedicated Tamil Nadu Intelligence Desk (`lib/sources-tamilnadu.js` + `/api/tamil-nadu.js`)**:
   - **Live 6-City Open-Meteo Weather & Cyclone Radar** (100% free, zero API key): Chennai, Coimbatore, Madurai, Trichy, Salem, and Bengaluru. Automatically escalates coastal gale winds (`>= 65 km/h`) or extreme rain (`>= 100 mm/24h`) to **RED** alerts and thunderstorms / heavy rain (`>= 40 mm`) to **ORANGE** alerts.
   - **Local Tamil Nadu RSS Feeds**: The Hindu Tamil Nadu, The Hindu Chennai, Indian Express Chennai, and Tamil Cinema news.
   - **Sub-tabs inside the TAMIL NADU page**: `All TN`, `Chennai`, `Weather`, `Tamil Cinema`, `Govt`, `CSK & Sports`, and `YouTube`.
2. **YouTube `@handle` Channel RSS Monitor (`lib/sources-youtube.js` + `/api/youtube.js`)**:
   - Add any YouTube channel by `@handle` (e.g. `@ISROOfficial`, `@TamilTechOfficial`, `@MarquesBrownlee`, `@AutocarIndia`) or `UC...` Channel ID.
   - Automatically resolves `@handle` -> `UC...` Channel ID server-side and polls YouTube's official free Atom RSS feed (`youtube.com/feeds/videos.xml?channel_id=...`) with **zero YouTube API quota cost**.
3. **Full Interactive UI (`public/index.html`)**:
   - Live 6-city weather strip with color-coded storm badges on the **TAMIL NADU** page.
   - Built-in **YouTube `@handle` Channel Manager** right inside **TAMIL NADU** so you can add or remove channels in one tap.
