/* ============================================================
   SkyDeal recommendation engine
   ------------------------------------------------------------
   Scores each offer 0–100 from user-weighted preferences:
     price · stops · duration · airline preference
   Deal rating compares a fare against the distribution of all
   fares found for the route (computed client-side from the
   cached results — no separate analytics call needed).
   ============================================================ */

const Recommender = (() => {

  function normalizeWeights(w) {
    const total = w.price + w.stops + w.duration + w.airline;
    if (!total) return { price: .25, stops: .25, duration: .25, airline: .25 };
    return { price: w.price/total, stops: w.stops/total, duration: w.duration/total, airline: w.airline/total };
  }

  const scale = (val, min, max) => (max === min) ? 1 : 1 - (val - min) / (max - min);

  function airlineMatch(offer, prefList) {
    if (!prefList.length) return 0.5;
    const hay = (offer.carrier + " " + offer.carrierName).toLowerCase();
    return prefList.some(p => hay.includes(p)) ? 1 : 0;
  }

  function rank(offers, prefs) {
    if (!offers.length) return [];
    const w = normalizeWeights(prefs.weights);
    const prefList = (prefs.airlines || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

    const prices = offers.map(o => o.price);
    const durs = offers.map(o => o.durationMin || 0);
    const stops = offers.map(o => o.stops);
    const [pMin, pMax] = [Math.min(...prices), Math.max(...prices)];
    const [dMin, dMax] = [Math.min(...durs), Math.max(...durs)];
    const [sMin, sMax] = [Math.min(...stops), Math.max(...stops)];

    const scored = offers.map(o => {
      const parts = {
        price: scale(o.price, pMin, pMax),
        stops: scale(o.stops, sMin, sMax),
        duration: scale(o.durationMin || 0, dMin, dMax),
        airline: airlineMatch(o, prefList)
      };
      let score = parts.price*w.price + parts.stops*w.stops + parts.duration*w.duration + parts.airline*w.airline;
      const overBudget = prefs.maxBudget > 0 && o.price > prefs.maxBudget;
      if (overBudget) score *= 0.35;
      return { ...o, score: Math.round(score * 100), overBudget, breakdown: parts };
    });
    return scored.sort((a, b) => b.score - a.score);
  }

  /* Build a distribution (min/q1/median/q3/max) from the offer set */
  function distribution(offers) {
    if (!offers.length) return null;
    const s = offers.map(o => o.price).sort((a, b) => a - b);
    const q = (p) => {
      const idx = (s.length - 1) * p;
      const lo = Math.floor(idx), hi = Math.ceil(idx);
      return Math.round(s[lo] + (s[hi] - s[lo]) * (idx - lo));
    };
    return { min: s[0], q1: q(0.25), median: q(0.5), q3: q(0.75), max: s[s.length - 1] };
  }

  function dealRating(price, dist) {
    if (!dist) return null;
    const pos = positionOf(price, dist);
    if (price <= dist.q1) return { label: "GREAT DEAL", cls: "great", pos };
    if (price <= dist.median) return { label: "GOOD PRICE", cls: "good", pos };
    return { label: "ABOVE TYPICAL", cls: "high", pos };
  }

  function positionOf(price, d) {
    if (!d || d.max === d.min) return 0.5;
    return Math.min(1, Math.max(0, (price - d.min) / (d.max - d.min)));
  }

  return { rank, distribution, dealRating, positionOf };
})();