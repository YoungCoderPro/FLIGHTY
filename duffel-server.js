/* ============================================================
   SkyDeal live-fare backend (Duffel)
   ------------------------------------------------------------
   A tiny zero-dependency Node server (needs Node 18+ for fetch).
   It holds your Duffel API key SERVER-SIDE and exposes one
   endpoint the SkyDeal frontend can call:

       GET /api/search?origin=ORD&destination=ADD&departDate=2026-09-01
                        &returnDate=2026-09-15&adults=1&cabin=economy

   The browser never sees your key. Run it alongside Live Server.

   SETUP
     1. Get a Duffel token (test first): starts with duffel_test_
     2. Set it as an environment variable named DUFFEL_TOKEN
        (see the run commands in the README / setup guide).
     3. node server/duffel-server.js
     4. In js/config.js set LIVE_BACKEND: "http://localhost:4000"
   ============================================================ */

const http = require("http");

const PORT = process.env.PORT || 4000;
const TOKEN = process.env.DUFFEL_TOKEN || "";
/* Duffel pins its API with a version header. "v2" is the current
   major line; if Duffel bumps it, update this one string. */
const DUFFEL_VERSION = process.env.DUFFEL_VERSION || "v2";

/* Which frontend origins may call this server. Live Server usually
   serves on 5500 (VS Code) or 5501. Add yours if it differs. */
const ALLOWED_ORIGINS = new Set([
  "http://127.0.0.1:5500", "http://localhost:5500",
  "http://127.0.0.1:5501", "http://localhost:5501"
]);

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

/* Call Duffel: create an offer request and get offers back inline. */
async function duffelSearch({ origin, destination, departDate, returnDate, adults, cabin }) {
  const slices = [{ origin, destination, departure_date: departDate }];
  if (returnDate) slices.push({ origin: destination, destination: origin, departure_date: returnDate });

  const passengers = Array.from({ length: Math.max(1, +adults || 1) }, () => ({ type: "adult" }));

  const body = {
    data: {
      slices,
      passengers,
      cabin_class: cabin || "economy"
    }
  };

  const resp = await fetch("https://api.duffel.com/air/offer_requests?return_offers=true", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${TOKEN}`,
      "Duffel-Version": DUFFEL_VERSION,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify(body)
  });

  const text = await resp.text();
  if (!resp.ok) {
    let msg = `Duffel error ${resp.status}`;
    try { msg += ": " + (JSON.parse(text).errors?.[0]?.message || text.slice(0, 200)); } catch { }
    throw new Error(msg);
  }

  const json = JSON.parse(text);
  const offers = json.data?.offers || [];

  /* Normalize into the same shape SkyDeal's frontend already expects. */
  return offers.map(o => {
    const seg0 = o.slices?.[0]?.segments || [];
    const stops = Math.max(0, seg0.length - 1);
    const durationMin = isoDurationToMin(o.slices?.[0]?.duration);
    const first = seg0[0], last = seg0[seg0.length - 1];
    return {
      carrier: o.owner?.iata_code || "??",
      carrierName: o.owner?.name || "Unknown",
      price: Math.round(+o.total_amount),
      currency: o.total_currency || "USD",
      stops,
      via: stops === 0 ? "Nonstop" : `${stops} stop${stops > 1 ? "s" : ""}`,
      durationMin,
      departTime: first?.departing_at?.slice(11, 16) || "--:--",
      departDateActual: first?.departing_at?.slice(0, 10) || departDate,
      arriveTime: last?.arriving_at?.slice(11, 16) || "--:--",
      link: null,               // Duffel offers are booked via API, no public deep link
      demo: false,
      live: true,               // truly live, not cached
      fetchedAt: new Date().toISOString()
    };
  }).sort((a, b) => a.price - b.price);
}

function isoDurationToMin(iso) {
  if (!iso) return 0;
  // e.g. "PT16H45M"
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?/.exec(iso);
  if (!m) return 0;
  return (+(m[1] || 0)) * 60 + (+(m[2] || 0));
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, hasToken: !!TOKEN, mode: TOKEN.startsWith("duffel_live_") ? "live" : TOKEN.startsWith("duffel_test_") ? "test" : "unset" }));
  }

  if (url.pathname === "/api/search") {
    if (!TOKEN) {
      res.writeHead(500, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "No DUFFEL_TOKEN set on the server. See setup guide." }));
    }
    const p = Object.fromEntries(url.searchParams);
    if (!p.origin || !p.destination || !p.departDate) {
      res.writeHead(400, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: "origin, destination and departDate are required" }));
    }
    try {
      const offers = await duffelSearch(p);
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ offers }));
    } catch (e) {
      res.writeHead(502, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ error: e.message }));
    }
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => {
  const mode = TOKEN.startsWith("duffel_live_") ? "LIVE (real fares, real money on bookings)"
             : TOKEN.startsWith("duffel_test_") ? "TEST (sandbox — fake 'Duffel Airways' data)"
             : "NO TOKEN SET";
  console.log(`\n  SkyDeal live-fare backend running`);
  console.log(`  → http://localhost:${PORT}`);
  console.log(`  → Duffel mode: ${mode}`);
  console.log(`  → Health check: http://localhost:${PORT}/health\n`);
  if (!TOKEN) console.log("  ⚠  Set DUFFEL_TOKEN before searching. See the setup guide.\n");
});