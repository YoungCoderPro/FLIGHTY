/* ============================================================
   SkyDeal map — Leaflet (free, OpenStreetMap tiles)
   ------------------------------------------------------------
   Layers:
   - My routes: favorite routes as great-circle arcs with animated planes
   - Cheap heat: destinations from home airport colored by fare price
   - Live sky:  real aircraft in view right now (OpenSky Network)
   Extras: click-to-search (tap two airports), spin-the-globe roulette.
   ============================================================ */

const SkyMap = (() => {
  let map = null;
  let arcLayer = null, heatLayer = null, skyLayer = null, airportLayer = null;
  let planeAnims = [];
  let clickPick = { origin: null };
  let onRouteSelected = null; // callback(origin, dest)

  const PLANE_SVG = (color) =>
    `<svg viewBox="0 0 24 24" width="18" height="18" style="transform: rotate(var(--hdg,0deg))">
       <path d="M12 2 L14 9 L21 12 L14 13.5 L14.5 19 L16.5 21 L12 20 L7.5 21 L9.5 19 L10 13.5 L3 12 L10 9 Z" fill="${color}"/>
     </svg>`;

  /* Great-circle interpolation (spherical linear interpolation) */
  function gcPoints(a, b, n = 64) {
    const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
    const φ1 = rad(a.lat), λ1 = rad(a.lon), φ2 = rad(b.lat), λ2 = rad(b.lon);
    const Δ = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
    if (Δ === 0) return [[a.lat, a.lon], [b.lat, b.lon]];
    const pts = [];
    let prevLon = null, lonOffset = 0;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const A = Math.sin((1 - f) * Δ) / Math.sin(Δ), B = Math.sin(f * Δ) / Math.sin(Δ);
      const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
      const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
      const z = A * Math.sin(φ1) + B * Math.sin(φ2);
      let lon = deg(Math.atan2(y, x));
      // unwrap across the antimeridian so Leaflet draws one continuous line
      if (prevLon !== null) {
        if (lon - prevLon > 180) lonOffset -= 360;
        else if (lon - prevLon < -180) lonOffset += 360;
      }
      prevLon = lon;
      pts.push([deg(Math.atan2(z, Math.sqrt(x * x + y * y))), lon + lonOffset]);
    }
    return pts;
  }

  function init(containerId, opts = {}) {
    if (map) return map;
    onRouteSelected = opts.onRouteSelected || null;
    map = L.map(containerId, { worldCopyJump: true, minZoom: 2 }).setView([25, 0], 2);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 10,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    arcLayer = L.layerGroup().addTo(map);
    heatLayer = L.layerGroup();
    skyLayer = L.layerGroup();
    airportLayer = L.layerGroup().addTo(map);
    drawAirports();
    return map;
  }

  /* ---------- clickable airport dots ---------- */
  function drawAirports() {
    airportLayer.clearLayers();
    const reg = Store.registry.all();
    const favs = new Set(Store.favAirports.all());
    Object.entries(reg).forEach(([iata, a]) => {
      if (a.lat === undefined) return;
      const isFav = favs.has(iata);
      const m = L.circleMarker([a.lat, a.lon], {
        radius: isFav ? 6 : 4,
        color: isFav ? "#FFB648" : "#2FBFB4",
        fillColor: isFav ? "#FFB648" : "#2FBFB4",
        fillOpacity: 0.85, weight: 1
      }).addTo(airportLayer);
      m.bindTooltip(`${iata} · ${a.city}`);
      m.on("click", () => pickAirport(iata, a));
    });
  }

  function pickAirport(iata, a) {
    if (!clickPick.origin) {
      clickPick.origin = iata;
      setHint(`Origin set: <b>${iata} ${a.city}</b>. Now tap a destination airport.`);
    } else if (clickPick.origin !== iata) {
      const o = clickPick.origin;
      clickPick.origin = null;
      setHint(`Searching <b>${o} → ${iata}</b>…`);
      onRouteSelected && onRouteSelected(o, iata);
    }
  }
  function setHint(html) {
    const h = document.getElementById("mapHint");
    if (h) h.innerHTML = html;
  }

  /* ---------- favorite-route arcs with animated planes ---------- */
  function drawRoutes(routes) {
    arcLayer.clearLayers();
    planeAnims.forEach(a => cancelAnimationFrame(a.raf));
    planeAnims = [];
    const colors = ["#FF6752", "#FFB648", "#2FBFB4", "#B48CFF", "#6FCF97", "#FF8FB1"];
    routes.slice(0, 8).forEach((r, i) => {
      const A = Store.registry.get(r.origin), B = Store.registry.get(r.dest);
      if (!A?.lat || !B?.lat) return;
      const pts = gcPoints(A, B);
      const color = colors[i % colors.length];
      L.polyline(pts, { color, weight: 2.5, opacity: 0.85, dashArray: "6 8" })
        .bindTooltip(`${r.origin} → ${r.dest}${r.label ? " · " + r.label : ""}`)
        .addTo(arcLayer);
      L.circleMarker(pts[0], { radius: 3, color, fillOpacity: 1 }).addTo(arcLayer);
      L.circleMarker(pts[pts.length - 1], { radius: 3, color, fillOpacity: 1 }).addTo(arcLayer);
      animatePlane(pts, color, i);
    });
  }

  function animatePlane(pts, color, idx) {
    const icon = L.divIcon({ className: "plane-icon", html: PLANE_SVG(color), iconSize: [18, 18], iconAnchor: [9, 9] });
    const marker = L.marker(pts[0], { icon, interactive: false }).addTo(arcLayer);
    const anim = { raf: 0 };
    const durationMs = 16000 + idx * 2500;
    const start = performance.now() + idx * 1200;
    const step = (now) => {
      let f = ((now - start) % durationMs) / durationMs;
      if (f < 0) f = 0;
      const pos = f * (pts.length - 1);
      const i = Math.min(Math.floor(pos), pts.length - 2);
      const t = pos - i;
      const lat = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
      const lon = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
      marker.setLatLng([lat, lon]);
      const hdg = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]) * 180 / Math.PI;
      const svg = marker.getElement()?.querySelector("svg");
      if (svg) svg.style.setProperty("--hdg", (90 - hdg) + "deg");
      anim.raf = requestAnimationFrame(step);
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) anim.raf = requestAnimationFrame(step);
    planeAnims.push(anim);
  }

  /* ---------- cheap-heat layer ---------- */
  function drawHeat(origin, list) {
    heatLayer.clearLayers();
    if (!list.length) return;
    const prices = list.map(x => x.price);
    const lo = Math.min(...prices), hi = Math.max(...prices);
    const colorFor = (p) => {
      const t = hi === lo ? 0 : (p - lo) / (hi - lo);
      return t < 0.33 ? "#2FBFB4" : t < 0.66 ? "#FFB648" : "#FF6752";
    };
    const O = Store.registry.get(origin);
    if (O?.lat) L.circleMarker([O.lat, O.lon], { radius: 8, color: "#10142B", fillColor: "#FFB648", fillOpacity: 1 })
      .bindTooltip(`${origin} (home)`).addTo(heatLayer);
    list.forEach(x => {
      const D = Store.registry.get(x.destination);
      if (!D?.lat) return;
      L.circleMarker([D.lat, D.lon], {
        radius: 7, color: colorFor(x.price), fillColor: colorFor(x.price), fillOpacity: 0.9, weight: 1
      }).bindTooltip(`${x.destination} ${D.city} — $${x.price}${x.demo ? " (demo)" : ""}`)
        .on("click", () => onRouteSelected && onRouteSelected(origin, x.destination))
        .addTo(heatLayer);
    });
  }

  /* ---------- live sky (OpenSky) ---------- */
  async function refreshSky() {
    const b = map.getBounds();
    setHint("Loading live aircraft from OpenSky…");
    try {
      const planes = await Api.liveSky(
        Math.max(-85, b.getSouth()), Math.max(-180, b.getWest()),
        Math.min(85, b.getNorth()), Math.min(180, b.getEast()));
      skyLayer.clearLayers();
      planes.slice(0, 250).forEach(p => {
        const icon = L.divIcon({ className: "plane-icon", html: PLANE_SVG("#10142B").replace("0deg", p.heading + "deg"), iconSize: [16, 16], iconAnchor: [8, 8] });
        const kmh = p.velocity ? Math.round(p.velocity * 3.6) : null;
        L.marker([p.lat, p.lon], { icon, interactive: true })
          .bindTooltip(`${p.callsign} · ${p.country}${p.altitude ? ` · ${Math.round(p.altitude)} m` : ""}${kmh ? ` · ${kmh} km/h` : ""}`)
          .addTo(skyLayer);
      });
      setHint(`<b>${Math.min(planes.length, 250)}</b> aircraft in view right now (OpenSky Network, live). Pan/zoom then refresh.`);
    } catch (e) {
      setHint("Live sky unavailable right now (OpenSky rate limit or network) — try again in a minute.");
    }
  }

  function toggleLayer(name, on) {
    const layer = { heat: heatLayer, sky: skyLayer, routes: arcLayer }[name];
    if (!layer) return;
    if (on) layer.addTo(map); else map.removeLayer(layer);
  }

  /* ---------- spin the globe ---------- */
  function roulette(homeIata, done) {
    const reg = Store.registry.all();
    const candidates = Object.keys(reg).filter(i => i !== homeIata && reg[i].lat !== undefined);
    let ticks = 0;
    const spin = setInterval(() => {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      const a = reg[pick];
      map.setView([a.lat, a.lon], 3, { animate: true });
      setHint(`🎰 ${pick} · ${a.city}…`);
      if (++ticks >= 10) {
        clearInterval(spin);
        setHint(`✈️ Destiny says: <b>${pick} — ${a.city}, ${a.country}</b>. Searching fares…`);
        done && done(pick);
      }
    }, 260);
  }

  return { init, drawRoutes, drawHeat, refreshSky, toggleLayer, roulette, drawAirports,
           invalidate: () => map && map.invalidateSize() };
})();