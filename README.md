# SkyDeal ✈️ — flight deal tracker

A flight deal tracker that runs as a plain static site — no build tools, no
framework, no server required. Open it with the free **Live Server** extension
in VS Code and it works.

Real cached fares via the free Travelpayouts/Aviasales Data API, plus a stack
of free & keyless companions: OpenStreetMap (map), Open-Meteo (weather +
timezones), Frankfurter / open.er-api.com (currency), and OpenSky Network
(live aircraft).

---

## Folder structure (keep it exactly like this)

```
skydeal/
├── index.html          ← open this with Live Server
├── proxy.js            ← OPTIONAL local CORS proxy (only if needed)
├── README.md
├── css/
│   └── styles.css
└── js/
    ├── config.js       ← your token goes here
    ├── demo-data.js    ← sample data + airport registry + guides
    ├── api.js          ← all external API calls
    ├── store.js        ← favorites/history/trips (localStorage)
    ├── recommender.js  ← deal scoring engine
    ├── tools.js        ← weather, jet lag, currency, packing, carbon, layover
    ├── widgets.js      ← charts, compare, share card, CSV, board
    ├── map.js          ← Leaflet world map, arcs, live sky, roulette
    └── app.js          ← wires everything together
```

The `css/` and `js/` subfolders matter — `index.html` loads files by those
paths.

## Run it

1. Put the whole `skydeal` folder somewhere and open it in VS Code.
2. Install the **Live Server** extension (free).
3. Right-click `index.html` → **Open with Live Server**.

With no token the site runs in **Demo Mode**: everything works, but fare
numbers are clearly-labeled samples. Weather, currency, the map and live-sky
aircraft are real even in demo mode — those APIs need no key.

## Get real fares (free, ~5 minutes)

1. Sign up at **travelpayouts.com** (free, no credit card).
2. In the dashboard, connect the **Aviasales** program.
3. Copy your API token from *Programs → Aviasales → Tools → API*
   (travelpayouts.com/programs/100/tools/api).
4. Open `js/config.js` and paste it: `TOKEN: "your-token-here"`.
5. Reload the page — the demo banner disappears.

**If searches fail with a CORS/network error:** run `node proxy.js` in the
skydeal folder (needs Node.js, no packages), then set `USE_PROXY: true` in
`js/config.js`.

## What's inside

**Map** — favorite routes as animated great-circle arcs; "cheap-heat" layer
coloring destinations by fare from your home airport; live-sky layer showing
real aircraft overhead (OpenSky); tap two airports to search; spin-the-globe
roulette.

**Search & scoring** — autocomplete, traveler presets (budget / comfort /
speed), tunable recommendation weights, deal meter vs. the route's price
spread, price-vs-duration scatter with the Pareto-efficient frontier, airline
scorecard, flexible-date heatmap, compare mode, CSV export, shareable PNG
fare card, cross-check links to Google Flights / Skyscanner / Kayak.

**Your data (all local, nothing leaves your browser)** — favorite routes &
airports, recent searches, personal price history (every real search records
a snapshot, building your own price-over-time chart per route), trip board
with countdowns, passport stats (km + countries from your favorites).

**Deal radar** — one-click sweep of all favorites showing today's lowest fare
vs. *your* recorded typical; weekend-getaway finder (next Fri–Sun under a
price cap); "anywhere mode" listing the cheapest destinations from home.

**Watchlist** — target prices, manual or timed auto-checks while the page is
open, optional browser notifications on target hits.

**Traveler tools** — 7-day destination weather, jet-lag analyzer with real
timezone offsets, currency converter (handles ETB and other non-ECB
currencies via fallback), packing-list generator from the actual forecast,
carbon estimate, layover risk analyzer.

## Honest data caveats (by design, shown in the UI)

- Travelpayouts fares are **real but cached** — collected from recent
  Aviasales searches, typically 48 hours to ~7 days old. Great for spotting
  deals and trends; always verify via the built-in cross-check links before
  booking. Every price in the UI is labeled with its source.
- Demo-mode numbers are **never** saved into your personal price history.
- Auto-check and notifications only run **while the page is open** — a static
  site has no server to check in the background.
- Carbon and jet-lag figures are estimates and labeled as such.
- OpenSky's free tier is rate-limited; if the live sky won't load, wait a
  minute and refresh.

## Free resources used

| What | Service | Key needed |
|---|---|---|
| Cached fares, autocomplete, month matrix, anywhere mode | Travelpayouts / Aviasales Data API | free token |
| Map tiles | OpenStreetMap via Leaflet 1.9.4 (cdnjs) | no |
| Weather + timezones | Open-Meteo | no |
| Currency | Frankfurter (ECB) → open.er-api.com fallback | no |
| Live aircraft | OpenSky Network | no |
| Fonts | Google Fonts (Outfit, IBM Plex) | no |