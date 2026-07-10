/* ============================================================
   SkyDeal app controller (v3 — full feature set)
   ============================================================ */
(() => {
"use strict";

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html !== undefined) n.innerHTML = html;
  return n;
};
const money = (n, cur = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);
const hhmm = (min) => min ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : "duration n/a";
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const flag = (cc) => cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map(c => 0x1F1A5 + c.charCodeAt(0))) : "";

let lastSearch = null, lastOffers = [], lastDist = null, lastSource = "demo";
let compareSlot = 0;
let autoCheckTimer = null;

/* ================= Settings / theme / home airport ================= */
const settings = Store.settings.get();
if (settings.theme === "night") document.documentElement.dataset.theme = "night";
$("#themeToggle").textContent = settings.theme === "night" ? "☀️" : "🌙";
$("#themeToggle").addEventListener("click", () => {
  const night = document.documentElement.dataset.theme === "night";
  document.documentElement.dataset.theme = night ? "" : "night";
  Store.settings.set({ theme: night ? "day" : "night" });
  $("#themeToggle").textContent = night ? "🌙" : "☀️";
});

$("#homeAirport").value = settings.home;
$("#heatHome").textContent = settings.home;
$("#anywhereHome").textContent = settings.home;
$("#homeAirport").addEventListener("change", (e) => {
  const v = e.target.value.trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(v)) {
    Store.settings.set({ home: v });
    $("#heatHome").textContent = v;
    $("#anywhereHome").textContent = v;
    status(`Home airport set to ${v}.`);
  }
});

/* ================= Demo banner ================= */
if (CONFIG.DEMO_MODE) $("#demoBanner").classList.remove("hidden");

/* ================= Hero ticker + passport stats ================= */
(function ticker() {
  const board = $("#dealBoard");
  let idx = 0;
  const render = () => {
    board.innerHTML = "";
    for (let i = 0; i < 3; i++) {
      const [route, note, price] = DEMO_TICKER[(idx + i) % DEMO_TICKER.length];
      const r = el("div", "board-row flip");
      r.append(el("span", "board-route", esc(route)),
               el("span", "board-note", esc(note) + (CONFIG.DEMO_MODE ? " · sample" : "")),
               el("span", "board-price", esc(price)));
      board.append(r);
    }
    idx = (idx + 1) % DEMO_TICKER.length;
  };
  render();
  setInterval(render, 4500);
})();

function renderPassportStats() {
  const s = Store.stats();
  const flags = s.countries.slice(0, 12).map(flag).join(" ");
  $("#passportStats").innerHTML = s.routes
    ? `<span><b>${s.routes}</b> fav routes</span><span><b>${s.km.toLocaleString()}</b> km of dreams</span><span><b>${s.countries.length}</b> countries ${flags}</span>`
    : `<span class="muted">Favorite routes to start collecting km and passport stamps →</span>`;
}
renderPassportStats();

/* ================= Map ================= */
const map = SkyMap.init("worldMap", {
  onRouteSelected: (o, d) => {
    setRouteInputs(o, d);
    document.getElementById("search").scrollIntoView({ behavior: "smooth" });
    $("#searchForm").requestSubmit();
  }
});
function redrawMapRoutes() { SkyMap.drawRoutes(Store.favRoutes.all()); }
redrawMapRoutes();

$("#layerRoutes").addEventListener("change", e => SkyMap.toggleLayer("routes", e.target.checked));
$("#layerHeat").addEventListener("change", async e => {
  SkyMap.toggleLayer("heat", e.target.checked);
  if (e.target.checked) {
    const home = Store.settings.get().home;
    try {
      const list = CONFIG.DEMO_MODE ? demoAnywhere(home) : await Api.cheapestAnywhere({ origin: home });
      SkyMap.drawHeat(home, list);
    } catch (err) { status("Heat layer: " + err.message, true); }
  }
});
$("#layerSky").addEventListener("change", e => {
  SkyMap.toggleLayer("sky", e.target.checked);
  if (e.target.checked) SkyMap.refreshSky();
});
$("#skyRefreshBtn").addEventListener("click", () => {
  if (!$("#layerSky").checked) { $("#layerSky").checked = true; SkyMap.toggleLayer("sky", true); }
  SkyMap.refreshSky();
});
$("#rouletteBtn").addEventListener("click", () => {
  const home = Store.settings.get().home;
  SkyMap.roulette(home, (dest) => {
    setRouteInputs(home, dest);
    $("#searchForm").requestSubmit();
  });
});

/* ================= Autocomplete ================= */
function localAirportSearch(q) {
  q = q.toLowerCase();
  return AIRPORTS.filter(a => a.slice(0, 4).join(" ").toLowerCase().includes(q)).slice(0, 8)
    .map(([iata, city, name, country, lat, lon]) => ({ iata, city, name, country, lat, lon }));
}

function wireAutocomplete(inputSel, listSel) {
  const input = $(inputSel), list = $(listSel);
  let timer = null;
  input.dataset.iata = "";
  const show = (items) => {
    list.innerHTML = "";
    items.forEach(it => {
      const li = el("li", null,
        `<span>${esc(it.city)} — ${esc(it.name)} <span class="muted">${esc(it.country)}</span></span><span class="iata">${esc(it.iata)}</span>`);
      li.addEventListener("mousedown", () => {
        input.value = `${it.city} (${it.iata})`;
        input.dataset.iata = it.iata;
        Store.registry.learn(it);
        SkyMap.drawAirports();
        list.innerHTML = "";
      });
      list.append(li);
    });
  };
  input.addEventListener("input", () => {
    input.dataset.iata = "";
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { list.innerHTML = ""; return; }
    timer = setTimeout(async () => {
      let items = [];
      try { items = await Api.searchLocations(q); } catch { }
      if (!items.length) items = localAirportSearch(q);
      show(items);
    }, 250);
  });
  input.addEventListener("blur", () => setTimeout(() => (list.innerHTML = ""), 150));
}
wireAutocomplete("#origin", "#originSuggest");
wireAutocomplete("#destination", "#destSuggest");

function setRouteInputs(o, d) {
  const O = Store.registry.get(o), D = Store.registry.get(d);
  $("#origin").value = O ? `${O.city} (${o})` : o;
  $("#origin").dataset.iata = o;
  $("#destination").value = D ? `${D.city} (${d})` : d;
  $("#destination").dataset.iata = d;
  updateFavStars();
}

$("#swapBtn").addEventListener("click", () => {
  const o = $("#origin"), d = $("#destination");
  [o.value, d.value] = [d.value, o.value];
  [o.dataset.iata, d.dataset.iata] = [d.dataset.iata, o.dataset.iata];
  updateFavStars();
});

(function defaultDates() {
  const dep = new Date(); dep.setDate(dep.getDate() + 42);
  const ret = new Date(dep); ret.setDate(ret.getDate() + 14);
  $("#departDate").value = dep.toISOString().slice(0, 10);
  $("#returnDate").value = ret.toISOString().slice(0, 10);
  $("#departDate").min = $("#returnDate").min = new Date().toISOString().slice(0, 10);
})();

/* ================= Presets & sliders ================= */
[["wPrice","wPriceOut"],["wStops","wStopsOut"],["wDur","wDurOut"],["wAir","wAirOut"]]
  .forEach(([r, o]) => $("#"+r).addEventListener("input", e => $("#"+o).textContent = e.target.value));

const PRESETS = {
  budget:  { wPrice: 10, wStops: 2, wDur: 2, wAir: 1 },
  comfort: { wPrice: 4,  wStops: 9, wDur: 6, wAir: 6 },
  speed:   { wPrice: 3,  wStops: 8, wDur: 10, wAir: 2 }
};
document.querySelectorAll(".preset").forEach(btn =>
  btn.addEventListener("click", () => {
    document.querySelectorAll(".preset").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    const p = PRESETS[btn.dataset.preset];
    Object.entries(p).forEach(([k, v]) => { $("#"+k).value = v; $("#"+k+"Out").textContent = v; });
    if (lastSearch && lastOffers.length) renderResults(lastSearch, lastOffers, lastDist, lastSource);
  }));

function readPrefs() {
  return {
    weights: { price:+$("#wPrice").value, stops:+$("#wStops").value, duration:+$("#wDur").value, airline:+$("#wAir").value },
    airlines: $("#prefAirlines").value,
    maxBudget: +$("#maxBudget").value || 0
  };
}

function resolveIata(input) {
  if (input.dataset.iata) return input.dataset.iata;
  const raw = input.value.trim();
  const paren = /\(([A-Za-z]{3})\)/.exec(raw);
  if (paren) return paren[1].toUpperCase();
  if (/^[A-Za-z]{3}$/.test(raw)) return raw.toUpperCase();
  const m = localAirportSearch(raw);
  return m.length ? m[0].iata : null;
}

function status(msg, isError = false) {
  const s = $("#statusLine");
  if (!msg) { s.classList.add("hidden"); return; }
  s.textContent = msg;
  s.classList.toggle("error", isError);
  s.classList.remove("hidden");
}

/* ================= Favorites & recents bars ================= */
function updateFavStars() {
  const o = $("#origin").dataset.iata, d = $("#destination").dataset.iata;
  $("#favOriginBtn").textContent = o && Store.favAirports.has(o) ? "★" : "☆";
  $("#favDestBtn").textContent = d && Store.favAirports.has(d) ? "★" : "☆";
  if ($("#favRouteBtn")) $("#favRouteBtn").textContent =
    (o && d && Store.favRoutes.has(o, d) ? "★ Favorited" : "☆ Favorite route");
}
$("#favOriginBtn").addEventListener("click", () => {
  const o = resolveIata($("#origin")); if (!o) return;
  Store.favAirports.toggle(o); updateFavStars(); SkyMap.drawAirports();
});
$("#favDestBtn").addEventListener("click", () => {
  const d = resolveIata($("#destination")); if (!d) return;
  Store.favAirports.toggle(d); updateFavStars(); SkyMap.drawAirports();
});

function renderQuickbars() {
  const favBar = $("#favRoutesBar");
  favBar.innerHTML = "";
  Store.favRoutes.all().forEach(r => {
    const chip = el("button", "chip-btn", `★ ${r.origin}→${r.dest} <span class="chip-x">✕</span>`);
    chip.addEventListener("click", (e) => {
      if (e.target.classList.contains("chip-x")) {
        Store.favRoutes.remove(r.origin, r.dest);
        renderQuickbars(); redrawMapRoutes(); renderPassportStats(); renderBigBoard();
      } else {
        setRouteInputs(r.origin, r.dest);
        $("#searchForm").requestSubmit();
      }
    });
    favBar.append(chip);
  });
  const recBar = $("#recentBar");
  recBar.innerHTML = "";
  Store.recents.all().slice(0, 6).forEach(r => {
    const chip = el("button", "chip-btn", `↻ ${r.origin}→${r.dest} · ${r.departDate}`);
    chip.addEventListener("click", () => {
      setRouteInputs(r.origin, r.dest);
      $("#departDate").value = r.departDate;
      if (r.returnDate) $("#returnDate").value = r.returnDate;
      $("#searchForm").requestSubmit();
    });
    recBar.append(chip);
  });
}
renderQuickbars();

/* ================= Search flow ================= */
async function runSearch(search) {
  let offers;
  if (CONFIG.USE_LIVE_BACKEND) {
    offers = await Api.searchOffersLive(search);
  } else if (CONFIG.DEMO_MODE) {
    await new Promise(r => setTimeout(r, 400));
    offers = demoOffers(search.origin, search.dest, search.departDate);
  } else {
    offers = await Api.searchOffers(search);
  }
  return offers;
}

$("#searchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const origin = resolveIata($("#origin"));
  const dest = resolveIata($("#destination"));
  if (!origin || !dest) return status("Pick airports from the suggestions (or type 3-letter codes like ORD, ADD).", true);
  if (origin === dest) return status("Origin and destination are the same.", true);

  const search = { origin, dest, departDate: $("#departDate").value, returnDate: $("#returnDate").value, adults: +$("#adults").value || 1 };
  lastSearch = search;
  const btn = $("#searchBtn");
  btn.disabled = true; btn.textContent = "Searching…";
  status(CONFIG.DEMO_MODE ? "Demo mode — generating sample fares…" : "Loading cached fares from Travelpayouts…");

  try {
    const offers = await runSearch(search);
    const source = CONFIG.USE_LIVE_BACKEND ? "livebackend" : CONFIG.DEMO_MODE ? "demo" : "live";
    if (!offers.length) { status(CONFIG.USE_LIVE_BACKEND ? "No live offers returned for that route/date. Try different dates or a major route." : "No cached fares for that route/month yet. Try a bigger airport or a nearby month.", true); return; }
    lastOffers = offers;
    lastDist = Recommender.distribution(offers);
    lastSource = source;
    Store.recents.push(search);
    Store.snapshots.record(origin, dest, Math.min(...offers.map(o => o.price)), source);
    // sync tool inputs to the searched route
    $("#toolOrigin").value = origin; $("#toolDest").value = dest;
    updateFxPair();
    status("");
    renderQuickbars();
    renderResults(search, offers, lastDist, source);
    renderFlexDates(search, source);
    updateFavStars();
  } catch (err) {
    console.error(err);
    const hint = /CORS|Failed to fetch|NetworkError/i.test(err.message)
      ? " Looks like the browser blocked the request (CORS). Run `node proxy.js` and set USE_PROXY:true in js/config.js."
      : " Check your token in js/config.js.";
    status(`Fare lookup failed: ${err.message}.${hint}`, true);
  } finally {
    btn.disabled = false; btn.textContent = "Search fares";
  }
});

/* ================= Render results ================= */
function renderResults(search, offers, dist, source) {
  $("#resultsWrap").classList.remove("hidden");
  $("#resultsTitle").textContent =
    `${search.origin} → ${search.dest} · ${search.departDate}${search.returnDate ? " – " + search.returnDate : ""}`;

  const chip = $("#verifyChip");
  if (source === "livebackend") {
    chip.className = "verify-chip live";
    chip.textContent = `LIVE FARES · Duffel · fetched ${new Date().toLocaleTimeString()}`;
    chip.title = "Live offers pulled just now via your Duffel backend. Still verify before booking — offers can expire quickly.";
  } else if (source === "live") {
    chip.className = "verify-chip";
    chip.textContent = `CACHED FARES · Aviasales · loaded ${new Date().toLocaleTimeString()}`;
    chip.title = "Real fares from Aviasales' recent-search cache (up to ~7 days old). Verify before booking.";
  } else {
    chip.className = "verify-chip demo";
    chip.textContent = "DEMO DATA · illustrative only — not real prices";
  }

  const ranked = Recommender.rank(offers, readPrefs());
  const list = $("#resultsList");
  list.innerHTML = "";

  ranked.forEach((o, i) => {
    const rating = Recommender.dealRating(o.price, dist);
    const card = el("article", "offer" + (i === 0 ? " best" : ""));
    card.innerHTML = `
      <div>
        <div class="offer-route">${esc(o.carrierName)} <span class="muted">(${esc(o.carrier)})</span>
          ${rating ? `<span class="badge ${rating.cls}">${rating.label}</span>` : ""}
          ${o.overBudget ? `<span class="badge high">OVER BUDGET</span>` : ""}
        </div>
        <div class="offer-meta">${esc(o.via)} · ${hhmm(o.durationMin)}${o.departTime && o.departTime !== "--:--" ? ` · dep ${esc(o.departTime)}` : ""}${o.departDateActual ? ` · ${esc(o.departDateActual)}` : ""}</div>
      </div>
      <div class="offer-price">${money(o.price, o.currency)}</div>
      <div class="offer-score">match ${o.score}/100 · price ${(o.breakdown.price*100)|0} · stops ${(o.breakdown.stops*100)|0} · time ${(o.breakdown.duration*100)|0}</div>
      <div class="offer-actions"></div>`;
    const actions = card.querySelector(".offer-actions");
    const watch = el("button", "chip-btn", "☆ Watch this route");
    watch.type = "button";
    watch.addEventListener("click", () => addWatch(search, o.price, o.currency));
    actions.append(watch);
    if (o.link) {
      const view = el("a", "chip-btn", "View on Aviasales ↗");
      view.href = o.link; view.target = "_blank"; view.rel = "noopener";
      actions.append(view);
    }
    const verify = el("a", "chip-btn", "Verify on Google Flights ↗");
    verify.href = gfLink(search); verify.target = "_blank"; verify.rel = "noopener";
    actions.append(verify);
    list.append(card);
  });

  renderTrend(dist, source);
  renderMeter(ranked[0], dist);
  renderCrossLinks(search);
  Widgets.scatter($("#scatterChart"), offers);
  Widgets.scorecard($("#airlineScore"), offers);
  Widgets.history($("#historyChart"), Store.snapshots.get(search.origin, search.dest), $("#historyCaption"));
  renderBigBoard();
}

document.querySelectorAll(".prefs input").forEach(inp =>
  inp.addEventListener("change", () => {
    if (lastSearch && lastOffers.length) renderResults(lastSearch, lastOffers, lastDist, lastSource);
  }));

/* Favorite route + compare + export + share buttons */
$("#favRouteBtn").addEventListener("click", () => {
  if (!lastSearch) return;
  Store.favRoutes.toggle(lastSearch.origin, lastSearch.dest);
  updateFavStars(); renderQuickbars(); redrawMapRoutes(); renderPassportStats(); renderBigBoard();
});
$("#compareAddBtn").addEventListener("click", () => {
  if (!lastSearch || !lastOffers.length) return;
  $("#compareWrap").classList.remove("hidden");
  const slotEl = compareSlot === 0 ? $("#compareA") : $("#compareB");
  Widgets.compareCard(slotEl, compareSlot === 0 ? "A" : "B", lastSearch, Widgets.summarize(lastOffers, lastDist), lastSource);
  compareSlot = (compareSlot + 1) % 2;
  $("#compareWrap").scrollIntoView({ behavior: "smooth" });
});
$("#compareClearBtn").addEventListener("click", () => {
  $("#compareA").innerHTML = `<p class="muted">Search a route, then "Add to compare".</p>`;
  $("#compareB").innerHTML = `<p class="muted">Add a second route or date to compare.</p>`;
  compareSlot = 0;
});
$("#exportCsvBtn").addEventListener("click", () => {
  if (!lastOffers.length) return;
  Widgets.toCSV(lastOffers.map(o => ({
    origin: lastSearch.origin, destination: lastSearch.dest, date: o.departDateActual || lastSearch.departDate,
    airline: o.carrierName, code: o.carrier, stops: o.stops, duration_min: o.durationMin,
    price: o.price, currency: o.currency, source: lastSource
  })), `skydeal-${lastSearch.origin}-${lastSearch.dest}.csv`);
});
$("#shareCardBtn").addEventListener("click", () => {
  if (!lastOffers.length) return;
  const best = Recommender.rank(lastOffers, readPrefs())[0];
  Widgets.shareCard({
    origin: lastSearch.origin, dest: lastSearch.dest, departDate: lastSearch.departDate,
    price: best.price, currency: best.currency,
    rating: Recommender.dealRating(best.price, lastDist)
  });
});

/* ================= Cross-links / trend / meter / flex (as before) ================= */
const gfLink = (s) =>
  `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${s.origin} to ${s.dest} on ${s.departDate}`)}`;
function renderCrossLinks(s) {
  const d = s.departDate.slice(2).replaceAll("-", "");
  const links = [
    ["Google Flights", gfLink(s)],
    ["Skyscanner", `https://www.skyscanner.com/transport/flights/${s.origin.toLowerCase()}/${s.dest.toLowerCase()}/${d}/`],
    ["Kayak", `https://www.kayak.com/flights/${s.origin}-${s.dest}/${s.departDate}`]
  ];
  const wrap = $("#crossLinks");
  wrap.innerHTML = "";
  links.forEach(([name, url]) => {
    const a = el("a", null, `${esc(name)} ↗`);
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    wrap.append(a);
  });
}

function renderTrend(dist, source) {
  const cv = $("#trendChart"), ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  const pad = 34, W = cv.width - pad * 2, H = cv.height - pad * 1.5;
  if (source !== "demo" && dist) {
    const vals = [["min", dist.min], ["25%", dist.q1], ["median", dist.median], ["75%", dist.q3], ["max", dist.max]];
    const lo = dist.min * 0.95, hi = dist.max * 1.05;
    const y = v => pad / 2 + H - ((v - lo) / (hi - lo)) * H;
    ctx.strokeStyle = "#2FBFB4"; ctx.lineWidth = 2.5; ctx.beginPath();
    vals.forEach(([_, v], i) => { const x = pad + (W / 4) * i; i ? ctx.lineTo(x, y(v)) : ctx.moveTo(x, y(v)); });
    ctx.stroke();
    ctx.font = "11px IBM Plex Mono";
    vals.forEach(([lab, v], i) => {
      const x = pad + (W / 4) * i;
      ctx.beginPath(); ctx.arc(x, y(v), 3.5, 0, 7); ctx.fillStyle = "#FF6752"; ctx.fill();
      ctx.fillStyle = "#6B7080"; ctx.textAlign = "center"; ctx.fillText(lab, x, cv.height - 6);
      ctx.fillStyle = document.documentElement.dataset.theme === "night" ? "#EDEAF7" : "#10142B";
      ctx.fillText("$" + Math.round(v), x, y(v) - 8);
    });
    $("#trendCaption").textContent = "Price spread across cached fares found for this route & month.";
  } else {
    const hist = demoPriceHistory();
    const prices = hist.map(h => h.price);
    const lo = Math.min(...prices) * 0.97, hi = Math.max(...prices) * 1.03;
    const x = i => pad + (W / (hist.length - 1)) * i;
    const y = v => pad / 2 + H - ((v - lo) / (hi - lo)) * H;
    ctx.strokeStyle = "#2FBFB4"; ctx.lineWidth = 2.5; ctx.beginPath();
    hist.forEach((h, i) => i ? ctx.lineTo(x(i), y(h.price)) : ctx.moveTo(x(i), y(h.price)));
    ctx.stroke();
    ctx.fillStyle = "#FF6752";
    hist.forEach((h, i) => { ctx.beginPath(); ctx.arc(x(i), y(h.price), 2.6, 0, 7); ctx.fill(); });
    ctx.fillStyle = "#6B7080"; ctx.font = "11px IBM Plex Mono"; ctx.textAlign = "center";
    ctx.fillText("12 weeks ago", pad + 20, cv.height - 6);
    ctx.fillText("now", pad + W - 10, cv.height - 6);
    $("#trendCaption").textContent = "SAMPLE trend for demo purposes — add your token for real data.";
  }
}

function renderMeter(bestOffer, dist) {
  const meter = $("#dealMeter");
  meter.innerHTML = "";
  if (!bestOffer || !dist) { $("#dealCaption").textContent = "Not enough fares to rate this route."; return; }
  const pos = Recommender.positionOf(bestOffer.price, dist);
  const needle = el("div", "needle");
  needle.style.left = `calc(${(pos * 100).toFixed(1)}% - 1px)`;
  meter.append(needle);
  const rating = Recommender.dealRating(bestOffer.price, dist);
  const typical = Store.snapshots.typical(lastSearch.origin, lastSearch.dest);
  const vsYou = typical ? ` Vs your recorded typical (${money(typical)}): ${bestOffer.price <= typical ? "below — nice." : "above."}` : "";
  $("#dealCaption").textContent =
    `Top match ${money(bestOffer.price)} sits at the ${Math.round(pos * 100)}th percentile of found fares ` +
    `(${money(dist.min)}–${money(dist.max)}). Verdict: ${rating.label}.` +
    (lastSource === "demo" ? " [demo numbers]" : vsYou);
}

async function renderFlexDates(search, source) {
  const wrap = $("#flexHeatmap");
  wrap.innerHTML = "<span class='muted'>Loading nearby dates…</span>";
  let cells = [];
  if (source === "demo") {
    cells = demoFlexDates(search.departDate);
    $("#flexCaption").textContent = "SAMPLE fares for demo purposes. Green = cheapest, red = priciest.";
  } else if (source === "livebackend") {
    // Live per-day scanning would mean one Duffel search per day — expensive
    // and slow. The flexible-date grid stays a cached/demo-only feature.
    wrap.innerHTML = "<span class='muted'>Flexible-date grid isn't available on the live Duffel backend (it would need a separate search per day). Search individual dates instead, or use the cached Travelpayouts mode for the month view.</span>";
    $("#flexCaption").textContent = "";
    return;
  } else {
    try {
      cells = await Api.monthMatrix(search);
      $("#flexCaption").textContent = "Cheapest cached fare per day this month (Aviasales). Green = cheapest, red = priciest.";
    } catch { cells = []; }
  }
  wrap.innerHTML = "";
  if (!cells.length) { wrap.innerHTML = "<span class='muted'>No flexible-date data available for this route.</span>"; return; }
  const prices = cells.map(c => c.price);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  cells.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 31).forEach(c => {
    const t = hi === lo ? 0 : (c.price - lo) / (hi - lo);
    const cls = t < 0.33 ? "cheap" : t < 0.66 ? "mid" : "dear";
    const d = new Date(c.date + "T12:00:00");
    const cell = el("div", `heat-cell ${cls}`,
      `<span class="d">${d.toLocaleDateString("en-US", { month: "short", day: "numeric", weekday: "short" })}</span>${money(c.price)}`);
    cell.title = `${c.date}: lowest ${money(c.price)}`;
    wrap.append(cell);
  });
}

/* ================= Deal radar / weekend / anywhere ================= */
$("#radarBtn").addEventListener("click", async () => {
  const favs = Store.favRoutes.all();
  const out = $("#radarResults");
  if (!favs.length) { out.innerHTML = `<div class="watch-empty">No favorite routes yet — star some routes first.</div>`; return; }
  out.innerHTML = `<div class="watch-empty">Sweeping ${favs.length} route(s)…</div>`;
  const rows = [];
  for (const r of favs) {
    try {
      const offers = await runSearch({ origin: r.origin, dest: r.dest, departDate: defaultRadarDate(), adults: 1 });
      if (!offers.length) continue;
      const best = Math.min(...offers.map(o => o.price));
      Store.snapshots.record(r.origin, r.dest, best, CONFIG.DEMO_MODE ? "demo" : "live");
      const typical = Store.snapshots.typical(r.origin, r.dest);
      rows.push({ ...r, best, typical, currency: offers[0].currency,
                  delta: typical ? Math.round(100 * (best - typical) / typical) : null });
    } catch { /* keep sweeping */ }
  }
  rows.sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0));
  out.innerHTML = "";
  if (!rows.length) { out.innerHTML = `<div class="watch-empty">Radar found nothing — routes may lack cached data.</div>`; return; }
  rows.forEach(r => {
    const deltaTxt = r.delta === null ? `<span class="muted">building your baseline…</span>`
      : r.delta <= -5 ? `<span class="delta-good">▼ ${Math.abs(r.delta)}% below your typical</span>`
      : r.delta >= 5 ? `<span class="delta-bad">▲ ${r.delta}% above your typical</span>`
      : `<span class="muted">≈ your typical</span>`;
    const row = el("div", "watch-row" + (r.delta !== null && r.delta <= -10 ? " hit" : ""));
    row.innerHTML = `<span class="watch-route">${r.origin}→${r.dest}</span>
      <span>lowest now <strong>${money(r.best, r.currency)}</strong>${CONFIG.DEMO_MODE ? " (demo)" : ""}</span>
      <span>${deltaTxt}</span><span class="spacer"></span>`;
    const go = el("button", "chip-btn", "Open");
    go.addEventListener("click", () => { setRouteInputs(r.origin, r.dest); $("#searchForm").requestSubmit(); });
    row.append(go);
    out.append(row);
  });
  renderBigBoard();
});
function defaultRadarDate() {
  const d = new Date(); d.setDate(d.getDate() + 42);
  return d.toISOString().slice(0, 10);
}

/* Weekend getaways: next Fri→Sun across favorite routes */
$("#weekendBtn").addEventListener("click", async () => {
  const max = +$("#weekendMax").value || 400;
  const favs = Store.favRoutes.all();
  const out = $("#radarResults");
  if (!favs.length) { out.innerHTML = `<div class="watch-empty">Favorite some routes first — the weekend finder scans those.</div>`; return; }
  const fri = nextWeekday(5), sun = new Date(fri); sun.setDate(sun.getDate() + 2);
  const friISO = fri.toISOString().slice(0, 10), sunISO = sun.toISOString().slice(0, 10);
  out.innerHTML = `<div class="watch-empty">Checking ${favs.length} route(s) for ${friISO} → ${sunISO}…</div>`;
  const rows = [];
  for (const r of favs) {
    try {
      const offers = await runSearch({ origin: r.origin, dest: r.dest, departDate: friISO, returnDate: sunISO, adults: 1 });
      if (!offers.length) continue;
      const best = Math.min(...offers.map(o => o.price));
      if (best <= max) rows.push({ ...r, best, currency: offers[0].currency });
    } catch { }
  }
  out.innerHTML = "";
  if (!rows.length) { out.innerHTML = `<div class="watch-empty">No weekend trips under ${money(max)} in your favorites for ${friISO}. Raise the cap or add short-haul favorites.</div>`; return; }
  rows.sort((a, b) => a.best - b.best).forEach(r => {
    const row = el("div", "watch-row hit");
    row.innerHTML = `<span class="watch-route">${r.origin}→${r.dest}</span>
      <span>🌴 ${friISO} → ${sunISO}</span>
      <span>from <strong>${money(r.best, r.currency)}</strong>${CONFIG.DEMO_MODE ? " (demo)" : ""}</span><span class="spacer"></span>`;
    const go = el("button", "chip-btn", "Open");
    go.addEventListener("click", () => {
      setRouteInputs(r.origin, r.dest);
      $("#departDate").value = friISO; $("#returnDate").value = sunISO;
      $("#searchForm").requestSubmit();
    });
    row.append(go);
    out.append(row);
  });
});
function nextWeekday(dow) { // 5 = Friday
  const d = new Date();
  d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7 || 7));
  return d;
}

/* Anywhere mode */
$("#anywhereBtn").addEventListener("click", async () => {
  const home = Store.settings.get().home;
  const grid = $("#anywhereResults");
  grid.innerHTML = `<div class="watch-empty">Scanning the planet from ${home}…</div>`;
  try {
    const list = CONFIG.DEMO_MODE ? demoAnywhere(home) : await Api.cheapestAnywhere({ origin: home });
    grid.innerHTML = "";
    if (!list.length) { grid.innerHTML = `<div class="watch-empty">No destination data from ${home} yet.</div>`; return; }
    list.slice(0, 12).forEach(x => {
      const a = Store.registry.get(x.destination);
      const card = el("div", "promo-card anywhere-card",
        `<h4>${flag(a?.country)} ${x.destination} ${a ? "· " + esc(a.city) : ""}</h4>
         <p class="anywhere-price">${money(x.price)}</p>
         <p class="muted">${x.transfers === 0 ? "nonstop" : x.transfers + " stop(s)"} · around ${esc(x.departDate || "flexible")}${x.demo ? " · demo" : ""}</p>`);
      card.addEventListener("click", () => {
        setRouteInputs(home, x.destination);
        if (x.departDate) $("#departDate").value = x.departDate;
        $("#searchForm").requestSubmit();
      });
      grid.append(card);
    });
    if (!CONFIG.DEMO_MODE) status("");
  } catch (e) { grid.innerHTML = `<div class="watch-empty">Anywhere mode failed: ${esc(e.message)}</div>`; }
});

/* ================= Departure board ================= */
function renderBigBoard() {
  const favs = Store.favRoutes.all();
  const rows = favs.map(r => {
    const snaps = Store.snapshots.get(r.origin, r.dest);
    const last = snaps[snaps.length - 1];
    const D = Store.registry.get(r.dest);
    return {
      origin: r.origin, dest: r.dest,
      note: `${D ? D.city.toUpperCase() : "—"} · ${last ? "last seen " + new Date(last.t).toLocaleDateString() : "no price recorded yet — search it"}`,
      price: last?.price ?? null
    };
  });
  Widgets.departureBoard($("#bigBoard"), rows);
}
renderBigBoard();

/* ================= Watchlist + auto-check + notifications ================= */
const WKEY = "skydeal.watchlist.v1";
const loadWatch = () => { try { return JSON.parse(localStorage.getItem(WKEY)) || []; } catch { return []; } };
const saveWatch = (w) => localStorage.setItem(WKEY, JSON.stringify(w));

function addWatch(search, currentPrice, currency) {
  const target = prompt(
    `Watch ${search.origin} → ${search.dest} (${search.departDate}).\nAlert target price in ${currency}? (current best ${money(currentPrice, currency)})`,
    Math.round(currentPrice * 0.9));
  if (target === null) return;
  const w = loadWatch();
  w.push({ id: Date.now(), ...search, target: +target || Math.round(currentPrice * 0.9),
           lastPrice: currentPrice, lastChecked: new Date().toISOString(), currency });
  saveWatch(w);
  renderWatch();
  document.getElementById("watchlist").scrollIntoView({ behavior: "smooth" });
}

async function checkWatch(id, silent = false) {
  const w = loadWatch();
  const item = w.find(x => x.id === id);
  if (!item) return;
  try {
    const offers = await runSearch(item);
    const best = offers.length ? Math.min(...offers.map(o => o.price)) : item.lastPrice;
    const wasAbove = item.lastPrice > item.target;
    item.lastPrice = best;
    item.lastChecked = new Date().toISOString();
    saveWatch(w);
    Store.snapshots.record(item.origin, item.dest, best, CONFIG.DEMO_MODE ? "demo" : "live");
    renderWatch();
    if (wasAbove && best <= item.target) notify(`🎯 ${item.origin}→${item.dest} hit your target!`,
      `Now ${money(best, item.currency)} (target ${money(item.target, item.currency)}). Verify before booking.`);
  } catch (e) { if (!silent) alert("Check failed: " + e.message); }
}

function notify(title, body) {
  if ("Notification" in window && Notification.permission === "granted")
    new Notification(title, { body });
}
$("#notifyBtn").addEventListener("click", async () => {
  if (!("Notification" in window)) return alert("This browser doesn't support notifications.");
  const p = await Notification.requestPermission();
  $("#notifyBtn").textContent = p === "granted" ? "🔔 Notifications on" : "🔕 Notifications blocked";
});

function applyAutoCheck() {
  clearInterval(autoCheckTimer);
  const s = Store.settings.get();
  $("#autoCheckToggle").checked = s.autoCheck;
  $("#autoCheckMins").value = s.autoCheckMins;
  if (s.autoCheck) {
    autoCheckTimer = setInterval(() => {
      loadWatch().forEach(item => checkWatch(item.id, true));
    }, Math.max(5, s.autoCheckMins) * 60_000);
  }
}
$("#autoCheckToggle").addEventListener("change", e => { Store.settings.set({ autoCheck: e.target.checked }); applyAutoCheck(); });
$("#autoCheckMins").addEventListener("change", e => { Store.settings.set({ autoCheckMins: +e.target.value || 30 }); applyAutoCheck(); });
applyAutoCheck();

function renderWatch() {
  const wrap = $("#watchRows");
  const w = loadWatch();
  wrap.innerHTML = "";
  if (!w.length) {
    wrap.append(el("div", "watch-empty", "Nothing watched yet — search a route above and hit “☆ Watch this route”."));
    return;
  }
  w.forEach(item => {
    const hit = item.lastPrice <= item.target;
    const row = el("div", "watch-row" + (hit ? " hit" : ""));
    row.innerHTML = `
      <span class="watch-route">${esc(item.origin)}→${esc(item.dest)}</span>
      <span>${esc(item.departDate)}</span>
      <span>target ${money(item.target, item.currency)}</span>
      <span>last seen <strong>${money(item.lastPrice, item.currency)}</strong>${hit ? " 🎯 target hit!" : ""}</span>
      <span class="muted">checked ${new Date(item.lastChecked).toLocaleString()}${CONFIG.DEMO_MODE ? " (demo)" : ""}</span>
      <span class="spacer"></span>`;
    const check = el("button", "chip-btn", "Check now");
    check.addEventListener("click", () => checkWatch(item.id));
    const del = el("button", "chip-btn", "Remove");
    del.addEventListener("click", () => { saveWatch(loadWatch().filter(x => x.id !== item.id)); renderWatch(); });
    row.append(check, del);
    wrap.append(row);
  });
}
renderWatch();

/* ================= Trips ================= */
$("#tripAddBtn").addEventListener("click", () => {
  const name = $("#tripName").value.trim();
  const route = $("#tripRoute").value.trim().toUpperCase();
  const date = $("#tripDate").value;
  if (!name || !date) return alert("Trip needs at least a name and a date.");
  Store.trips.add({ name, route: /^[A-Z]{3}-[A-Z]{3}$/.test(route) ? route : "", date });
  $("#tripName").value = ""; $("#tripRoute").value = "";
  renderTrips();
});
function renderTrips() {
  const wrap = $("#tripRows");
  const trips = Store.trips.all().sort((a, b) => a.date.localeCompare(b.date));
  wrap.innerHTML = "";
  if (!trips.length) { wrap.append(el("div", "watch-empty", "No trips planned. Add one — the countdown is the best part.")); return; }
  trips.forEach(t => {
    const days = Math.ceil((new Date(t.date + "T12:00:00") - Date.now()) / 864e5);
    const cd = days > 1 ? `T-minus <b>${days}</b> days` : days === 1 ? "Tomorrow! ✈️" : days === 0 ? "TODAY! 🛫" : `${Math.abs(days)} days ago`;
    const row = el("div", "watch-row" + (days >= 0 && days <= 7 ? " hit" : ""));
    row.innerHTML = `<span><strong>${esc(t.name)}</strong></span>
      ${t.route ? `<span class="watch-route">${esc(t.route)}</span>` : ""}
      <span>${esc(t.date)}</span>
      <span class="countdown">${cd}</span><span class="spacer"></span>`;
    if (t.route) {
      const go = el("button", "chip-btn", "Search fares");
      go.addEventListener("click", () => {
        const [o, d] = t.route.split("-");
        setRouteInputs(o, d);
        $("#departDate").value = t.date;
        $("#returnDate").value = "";
        $("#searchForm").requestSubmit();
      });
      row.append(go);
    }
    const del = el("button", "chip-btn", "Remove");
    del.addEventListener("click", () => { Store.trips.remove(t.id); renderTrips(); });
    row.append(del);
    wrap.append(row);
  });
}
renderTrips();

/* ================= Traveler tools ================= */
const toolO = () => ($("#toolOrigin").value.trim().toUpperCase() || "ORD");
const toolD = () => ($("#toolDest").value.trim().toUpperCase() || "ADD");

function updateFxPair() {
  const from = "USD", to = Tools.currencyOf(toolD()) || "EUR";
  $("#fxPair").textContent = `${from} → ${to}`;
}
$("#toolDest").addEventListener("change", updateFxPair);
updateFxPair();

$("#weatherBtn").addEventListener("click", async () => {
  const out = $("#weatherOut");
  out.innerHTML = "Loading forecast…";
  try {
    const w = await Tools.weatherFor(toolD());
    out.innerHTML = `<p><b>${esc(w.place)}</b> now: ${w.now.temp}°C / ${Tools.cToF(w.now.temp)}°F, ${esc(w.now.desc)} <span class="muted">(Open-Meteo, live)</span></p>` +
      w.days.map(d => `<div class="wx-day"><span>${d.date.slice(5)}</span><span>${esc(d.desc)}</span><span>${d.lo}–${d.hi}°C${d.rain != null ? " · " + d.rain + "%☔" : ""}</span></div>`).join("");
  } catch (e) { out.innerHTML = `<span class="risk-high">${esc(e.message)}</span>`; }
});

$("#jetlagBtn").addEventListener("click", async () => {
  const out = $("#jetlagOut");
  out.innerHTML = "Computing time shift…";
  try {
    const j = await Tools.jetlag(toolO(), toolD());
    out.innerHTML = `<p><b>${j.shiftH >= 0 ? "+" : ""}${j.shiftH}h</b> flying ${j.dir}</p>
      <p class="muted">${esc(j.originTz)} → ${esc(j.destTz)}</p>
      <p>Severity: <b>${j.severity}</b>. ${esc(j.advice)}</p>`;
  } catch (e) { out.innerHTML = `<span class="risk-high">${esc(e.message)}</span>`; }
});

$("#fxBtn").addEventListener("click", async () => {
  const out = $("#fxOut");
  const to = Tools.currencyOf(toolD());
  if (!to) { out.innerHTML = `<span class="muted">No currency mapping for ${esc(toolD())} — add it in tools.js.</span>`; return; }
  out.innerHTML = "Converting…";
  try {
    const amt = +$("#fxAmount").value || 100;
    const r = await Tools.fxConvertSafe(amt, "USD", to);
    out.innerHTML = `<p><b>${amt} USD ≈ ${r.amount.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${to}</b></p>
      <p class="muted">rate ${r.rate.toFixed(3)} · ECB reference via Frankfurter${r.date ? " · " + r.date : ""}${r.note ? " · " + r.note : ""}</p>`;
  } catch (e) { out.innerHTML = `<span class="risk-high">${esc(e.message)}</span>`; }
});

$("#packBtn").addEventListener("click", async () => {
  const out = $("#packOut");
  out.innerHTML = "Reading the forecast…";
  try {
    const w = await Tools.weatherFor(toolD());
    const p = Tools.packingList(w.days, +$("#toolDays").value || 7);
    out.innerHTML = `<p class="muted">${esc(w.place)}: ${p.minT}–${p.maxT}°C over the next week${p.rainy ? ", rain likely" : ""}.</p>
      <ul class="pack-list">${p.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`;
  } catch (e) { out.innerHTML = `<span class="risk-high">${esc(e.message)}</span>`; }
});

$("#carbonBtn").addEventListener("click", () => {
  const out = $("#carbonOut");
  const c = Tools.carbon(toolO(), toolD(), true);
  if (!c) { out.innerHTML = `<span class="muted">Unknown coordinates — search the route once so I learn the airports.</span>`; return; }
  out.innerHTML = `<p><b>~${c.kg.toLocaleString()} kg CO₂e</b> round trip (${c.km.toLocaleString()} km, economy)</p>
    <p class="muted">Rough estimate (~0.115 kg/pax-km) — roughly what ${c.trees} trees absorb in a year. Nonstops usually emit less than multi-hop routings.</p>`;
});

$("#loBtn").addEventListener("click", () => {
  const r = Tools.layoverRisk({
    minutes: +$("#loMins").value || 60,
    airportSize: $("#loSize").value,
    international: $("#loIntl").checked,
    checkedBag: $("#loBag").checked,
    sameAirline: $("#loSame").checked
  });
  $("#loOut").innerHTML = `<p class="risk-${r.cls}">${esc(r.verdict)}</p>` +
    (r.tips.length ? `<ul class="pack-list">${r.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : "");
});

/* ================= Promos & guides ================= */
(function renderPromos() {
  const grid = $("#promoGrid");
  PROMOS.forEach(p => {
    const card = el("div", "promo-card",
      `<h4>${esc(p.title)}</h4><p>${esc(p.body)}</p>` +
      (p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.linkText)} ↗</a>` : ""));
    grid.append(card);
  });
})();

(function renderGuides() {
  const tabs = $("#guideTabs"), body = $("#guideBody");
  GUIDES.forEach((g, i) => {
    const b = el("button", "guide-tab" + (i === 0 ? " active" : ""), esc(g.tab));
    b.addEventListener("click", () => {
      tabs.querySelectorAll(".guide-tab").forEach(t => t.classList.remove("active"));
      b.classList.add("active");
      body.innerHTML = g.html;
    });
    tabs.append(b);
  });
  body.innerHTML = GUIDES[0].html;
})();

/* Prefill showcase route from home airport */
setRouteInputs(Store.settings.get().home, "ADD");

})();