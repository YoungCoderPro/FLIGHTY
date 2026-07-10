/* ============================================================
   SkyDeal API layer — Travelpayouts / Aviasales Data API (free)
   ------------------------------------------------------------
   Endpoints used (all free with a Travelpayouts token):
   - autocomplete.travelpayouts.com/places2      airport search (no token, CORS-open)
   - api.travelpayouts.com/aviasales/v3/prices_for_dates   real cached fares
   - api.travelpayouts.com/v2/prices/month-matrix          per-day prices (flex dates)

   The token is passed as a query param (not a custom header) to avoid a
   CORS preflight. If direct calls are still blocked, set USE_PROXY in
   config.js and run `node proxy.js`.

   Every returned object is tagged { demo:false } and search results carry
   a fetchedAt timestamp so the UI can show source + age.
   ============================================================ */

const Api = (() => {
  const cache = new Map();

  function wrap(url) {
    return CONFIG.USE_PROXY ? CONFIG.PROXY_URL + encodeURIComponent(url) : url;
  }

  async function getJSON(url, useCache = true) {
    if (useCache) {
      const hit = cache.get(url);
      if (hit && Date.now() - hit.t < 5 * 60_000) return hit.data; // 5-min cache
    }
    const res = await fetch(wrap(url));
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const data = await res.json();
    if (useCache) cache.set(url, { t: Date.now(), data });
    return data;
  }

  /* ---- Airport / city autocomplete (no token, CORS-friendly) ---- */
  async function searchLocations(keyword) {
    const url = `https://autocomplete.travelpayouts.com/places2?locale=en&types[]=airport&types[]=city&term=${encodeURIComponent(keyword)}`;
    const data = await getJSON(url);
    return (Array.isArray(data) ? data : [])
      .filter(p => p.code)
      .slice(0, 8)
      .map(p => ({
        iata: p.code,
        city: p.city_name || p.name,
        name: p.name,
        country: p.country_name || "",
        lat: p.coordinates?.lat, lon: p.coordinates?.lon
      }));
  }

  const min2 = (n) => Number.isFinite(n) ? n : 0;

  /* ---- Flight offers: real cached fares for a route + month ---- */
  async function searchOffers({ origin, dest, departDate, returnDate }) {
    const month = (departDate || "").slice(0, 7); // YYYY-MM
    const params = new URLSearchParams({
      origin, destination: dest,
      departure_at: month,
      currency: CONFIG.CURRENCY,
      market: CONFIG.MARKET,
      limit: CONFIG.MAX_RESULTS,
      sorting: "price",
      unique: "false",
      one_way: returnDate ? "false" : "true",
      token: CONFIG.TOKEN
    });
    if (returnDate) params.set("return_at", returnDate.slice(0, 7));
    const data = await getJSON(`https://api.travelpayouts.com/aviasales/v3/prices_for_dates?${params}`);
    if (!data.success) throw new Error(data.error || "API returned an error — check your token in js/config.js");
    const fetchedAt = new Date();

    return (data.data || []).map((o, i) => {
      const dep = new Date(o.departure_at);
      const durTo = min2(o.duration_to || o.duration);
      return {
        id: `${o.airline}-${o.flight_number}-${i}`,
        carrier: o.airline,
        carrierName: AIRLINE_NAMES[o.airline] || o.airline,
        stops: min2(o.transfers),
        via: min2(o.transfers) === 0 ? "Nonstop" : `${o.transfers} stop${o.transfers > 1 ? "s" : ""}`,
        durationMin: durTo,
        price: Math.round(o.price),
        currency: (o.currency || CONFIG.CURRENCY).toUpperCase(),
        departTime: isNaN(dep) ? "--:--" : dep.toTimeString().slice(0, 5),
        departDateActual: isNaN(dep) ? departDate : dep.toISOString().slice(0, 10),
        arriveTime: "",
        link: o.link ? "https://www.aviasales.com" + o.link : null,
        demo: false,
        fetchedAt
      };
    });
  }

  /* ---- Flexible dates: lowest price per day across the month ---- */
  async function monthMatrix({ origin, dest, departDate }) {
    const params = new URLSearchParams({
      origin, destination: dest,
      month: (departDate || "").slice(0, 7) + "-01",
      currency: CONFIG.CURRENCY,
      show_to_affiliates: "true",
      token: CONFIG.TOKEN
    });
    const data = await getJSON(`https://api.travelpayouts.com/v2/prices/month-matrix?${params}`);
    if (!data.success) throw new Error("No month data for this route");
    // Collapse to cheapest value per depart_date
    const byDate = {};
    (data.data || []).forEach(r => {
      const d = r.depart_date;
      if (!byDate[d] || r.value < byDate[d]) byDate[d] = r.value;
    });
    return Object.entries(byDate).map(([date, price]) => ({ date, price: Math.round(price) }));
  }

  /* ---- Anywhere mode: cheapest destinations from an origin ---- */
  async function cheapestAnywhere({ origin }) {
    const params = new URLSearchParams({
      origin, currency: CONFIG.CURRENCY, period_type: "month",
      page: 1, limit: 30, show_to_affiliates: "false",
      sorting: "price", token: CONFIG.TOKEN
    });
    const data = await getJSON(`https://api.travelpayouts.com/v2/prices/latest?${params}`);
    if (!data.success) throw new Error("No destination data for this origin");
    const seen = new Set();
    return (data.data || [])
      .filter(r => r.destination && !seen.has(r.destination) && seen.add(r.destination))
      .map(r => ({
        destination: r.destination,
        price: Math.round(r.value),
        departDate: r.depart_date,
        transfers: r.number_of_changes ?? 0,
        demo: false
      }))
      .sort((a, b) => a.price - b.price);
  }

  /* ============================================================
     Keyless free companions (work in demo mode too — they are
     not fare data): Open-Meteo weather/timezone, Frankfurter FX,
     OpenSky live aircraft. All CORS-open, no tokens.
     ============================================================ */

  /* ---- Weather + timezone at coordinates (Open-Meteo, free) ---- */
  async function weather(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
      `&current=temperature_2m,weather_code&timezone=auto&forecast_days=7`;
    return getJSON(url);
  }

  /* ---- Currency conversion (Frankfurter, free, ECB rates) ---- */
  async function fxConvert(amount, from, to) {
    if (from === to) return { amount, rate: 1 };
    const data = await getJSON(`https://api.frankfurter.app/latest?amount=${amount}&from=${from}&to=${to}`);
    const val = data.rates?.[to];
    if (val === undefined) throw new Error("Currency not supported");
    return { amount: val, rate: val / amount, date: data.date };
  }

  /* ---- Live aircraft in a bounding box (OpenSky Network, free) ---- */
  async function liveSky(lamin, lomin, lamax, lomax) {
    const url = `https://opensky-network.org/api/states/all?lamin=${lamin}&lomin=${lomin}&lamax=${lamax}&lomax=${lomax}`;
    const data = await getJSON(url, false); // never cache live positions
    return (data.states || []).map(s => ({
      callsign: (s[1] || "").trim() || s[0],
      country: s[2], lon: s[5], lat: s[6],
      altitude: s[7], velocity: s[9], heading: s[10] || 0,
      onGround: s[8]
    })).filter(p => p.lat && p.lon && !p.onGround);
  }

  /* ---- Live fares via your own Duffel backend (optional) ----
     Calls the tiny Node server in server/duffel-server.js, which
     holds the Duffel key server-side and returns offers already
     normalized to SkyDeal's shape. */
  async function searchOffersLive({ origin, dest, departDate, returnDate, adults }) {
    const base = CONFIG.LIVE_BACKEND.replace(/\/$/, "");
    const params = new URLSearchParams({ origin, destination: dest, departDate, adults: adults || 1 });
    if (returnDate) params.set("returnDate", returnDate);
    const resp = await fetch(`${base}/api/search?${params}`);
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || `Backend error ${resp.status}`);
    return data.offers || [];
  }

  return { searchLocations, searchOffers, searchOffersLive, monthMatrix, cheapestAnywhere, weather, fxConvert, liveSky };
})();