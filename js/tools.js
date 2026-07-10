/* ============================================================
   SkyDeal traveler tools
   ------------------------------------------------------------
   Weather (Open-Meteo) · Jet lag helper · Currency (Frankfurter)
   Packing list generator · Carbon estimate · Layover risk analyzer
   All free/keyless. Estimates are labeled as estimates.
   ============================================================ */

const Tools = (() => {

  const WMO = { 0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Rime fog",
    51:"Light drizzle",53:"Drizzle",55:"Heavy drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",
    66:"Freezing rain",71:"Light snow",73:"Snow",75:"Heavy snow",77:"Snow grains",
    80:"Rain showers",81:"Showers",82:"Violent showers",85:"Snow showers",86:"Heavy snow showers",
    95:"Thunderstorm",96:"Thunderstorm + hail",99:"Severe thunderstorm" };

  const cToF = c => Math.round(c * 9 / 5 + 32);

  /* ---------- Weather card ---------- */
  async function weatherFor(iata) {
    const a = Store.registry.get(iata);
    if (!a?.lat) throw new Error(`No coordinates known for ${iata} — search it once so I can learn them.`);
    const w = await Api.weather(a.lat, a.lon);
    const days = w.daily.time.map((d, i) => ({
      date: d,
      hi: Math.round(w.daily.temperature_2m_max[i]),
      lo: Math.round(w.daily.temperature_2m_min[i]),
      rain: w.daily.precipitation_probability_max?.[i] ?? null,
      desc: WMO[w.daily.weather_code[i]] || "—"
    }));
    return {
      place: `${a.city} (${iata})`,
      now: { temp: Math.round(w.current.temperature_2m), desc: WMO[w.current.weather_code] || "—" },
      days,
      utcOffsetSec: w.utc_offset_seconds,
      tz: w.timezone
    };
  }

  /* ---------- Jet lag helper ---------- */
  async function jetlag(originIata, destIata) {
    const [o, d] = await Promise.all([weatherFor(originIata), weatherFor(destIata)]);
    const shiftH = Math.round((d.utcOffsetSec - o.utcOffsetSec) / 3600);
    const abs = Math.abs(shiftH);
    const dir = shiftH > 0 ? "east (clocks jump forward)" : shiftH < 0 ? "west (clocks fall back)" : "same zone";
    let severity, advice;
    if (abs <= 2) { severity = "Minimal"; advice = "You'll barely notice. Just get sunlight on arrival."; }
    else if (abs <= 5) { severity = "Moderate"; advice = "Shift sleep 1h/day toward destination time for 2–3 days before flying. On board, set your watch to destination time immediately."; }
    else if (abs <= 8) { severity = "Significant"; advice = "Expect ~" + Math.ceil(abs / 1.5) + " days to fully adjust (roughly 1 day per 1.5 zones). Prioritize morning light going east, evening light going west. Avoid big decisions on day 1."; }
    else { severity = "Heavy"; advice = "This is a full body-clock flip. Consider a 24h buffer before anything important. Hydrate, skip alcohol in-flight, and anchor meals to destination time from wheels-up."; }
    return { shiftH, dir, severity, advice, originTz: o.tz, destTz: d.tz };
  }

  /* ---------- Currency ---------- */
  /* Frankfurter covers ~30 ECB currencies; for others (e.g. Ethiopian
     Birr) fall back to open.er-api.com — also free & keyless. */
  async function fxConvertSafe(amount, from, to) {
    try {
      return await Api.fxConvert(amount, from, to);
    } catch {
      const res = await fetch(`https://open.er-api.com/v6/latest/${from}`);
      if (!res.ok) throw new Error("Currency services unavailable right now");
      const data = await res.json();
      const rate = data.rates?.[to];
      if (!rate) throw new Error(`No rate available for ${to}`);
      return { amount: amount * rate, rate, date: data.time_last_update_utc?.slice(0, 16), note: "open.er-api.com" };
    }
  }

  const COUNTRY_CCY = { US:"USD", ET:"ETB", GB:"GBP", FR:"EUR", DE:"EUR", NL:"EUR", ES:"EUR", IT:"EUR",
    BE:"EUR", PT:"EUR", GR:"EUR", IE:"EUR", TR:"TRY", AE:"AED", QA:"QAR", EG:"EGP", KE:"KES", ZA:"ZAR",
    NG:"NGN", GH:"GHS", JP:"JPY", IN:"INR", AU:"AUD", MX:"MXN", BR:"BRL", CA:"CAD", CH:"CHF", SA:"SAR",
    TH:"THB", SG:"SGD", KR:"KRW", IS:"ISK" };
  function currencyOf(iata) {
    const a = Store.registry.get(iata);
    return (a && COUNTRY_CCY[a.country]) || null;
  }

  /* ---------- Packing list ---------- */
  function packingList(weatherDays, tripDays) {
    const his = weatherDays.map(d => d.hi), los = weatherDays.map(d => d.lo);
    const maxT = Math.max(...his), minT = Math.min(...los);
    const rainy = weatherDays.some(d => (d.rain ?? 0) >= 40);
    const items = [];
    const n = Math.max(1, Math.min(tripDays, 21));
    items.push(`${Math.min(n + 1, 10)}× underwear & socks (laundry after day 10)`);
    if (maxT >= 27) items.push("Light breathable tops, shorts, sunscreen SPF 30+, sunglasses, hat");
    if (maxT >= 20 && maxT < 27) items.push("T-shirts + one light long-sleeve, light pants");
    if (minT < 15) items.push("Warm layer (fleece/sweater) — evenings dip to " + minT + "°C / " + cToF(minT) + "°F");
    if (minT < 5) items.push("Proper jacket, beanie, gloves");
    if (rainy) items.push("Packable rain jacket or compact umbrella (rain likely on your dates)");
    items.push("Comfortable walking shoes (broken in!)");
    items.push("Universal power adapter + power bank (< 100Wh, carry-on only)");
    items.push("Passport (6+ months validity), printed & digital copies, travel insurance details");
    items.push("Basic meds kit: pain relief, rehydration salts, any prescriptions in original packaging");
    if (tripDays >= 7) items.push("Travel-size laundry detergent sheet or soap");
    return { maxT, minT, rainy, items };
  }

  /* ---------- Carbon estimate ---------- */
  function carbon(origin, dest, roundTrip = false) {
    const km = Store.routeDistance(origin, dest);
    if (!km) return null;
    // Rough economy-class factor incl. typical load factors: ~0.115 kg CO2e per pax-km.
    // Sources vary (0.08–0.15); this is an ESTIMATE for awareness, not accounting.
    const legs = roundTrip ? 2 : 1;
    const kg = Math.round(km * 0.115 * legs);
    const trees = Math.round(kg / 21); // ~21 kg CO2 absorbed per tree per year (rough)
    return { km: km * legs, kg, trees };
  }

  /* ---------- Layover risk analyzer ---------- */
  function layoverRisk({ minutes, airportSize, international, checkedBag, sameAirline }) {
    let score = 0;
    if (minutes < 45) score += 5;
    else if (minutes < 60) score += 4;
    else if (minutes < 90) score += 3;
    else if (minutes < 120) score += 2;
    else if (minutes < 180) score += 1;
    if (airportSize === "mega") score += 2;
    else if (airportSize === "large") score += 1;
    if (international) score += 2;       // immigration/security re-clear
    if (checkedBag && !sameAirline) score += 2; // self-transfer bag re-check
    if (!sameAirline) score += 1;        // separate tickets = no protection
    let verdict, cls;
    if (score <= 2) { verdict = "Comfortable — grab a coffee."; cls = "great"; }
    else if (score <= 4) { verdict = "Doable, but walk briskly and check gates on landing."; cls = "good"; }
    else if (score <= 6) { verdict = "Risky — only if the same ticket protects the connection."; cls = "high"; }
    else { verdict = "Danger zone — likely misconnect. Book a longer layover or an earlier inbound."; cls = "high"; }
    const tips = [];
    if (international) tips.push("International arrivals often re-clear security/immigration — that alone can eat 30–60 min at big hubs.");
    if (!sameAirline) tips.push("Separate tickets: the second airline owes you nothing if you're late. Leave 3h+ or don't do it.");
    if (checkedBag) tips.push("Checked bags on self-transfers must be collected and re-checked — add 45+ min.");
    if (airportSize !== "small") tips.push("At mega-hubs (IST, FRA, CDG, DXB) gates can be a 20+ minute walk or a train ride apart.");
    return { score, verdict, cls, tips };
  }

  return { weatherFor, jetlag, currencyOf, fxConvertSafe, packingList, carbon, layoverRisk, cToF };
})();