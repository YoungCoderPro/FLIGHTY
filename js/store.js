/* ============================================================
   SkyDeal store — all personal data, in YOUR browser only
   ------------------------------------------------------------
   localStorage-backed modules:
   - settings (home airport, theme, auto-check)
   - favorite routes & favorite airports
   - recent searches
   - price snapshots (your own recorded price history per route)
   - trips (planned trips with countdowns)
   - airport registry (coordinates cache for map & distance math)
   Nothing here ever leaves your machine.
   ============================================================ */

const Store = (() => {
  const NS = "skydeal.";
  const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(NS + k)) ?? fb; } catch { return fb; } };
  const write = (k, v) => localStorage.setItem(NS + k, JSON.stringify(v));

  /* ---------- settings ---------- */
  const settings = {
    get: () => read("settings", { home: "ORD", theme: "day", autoCheck: false, autoCheckMins: 30 }),
    set: (patch) => write("settings", { ...settings.get(), ...patch })
  };

  /* ---------- airport registry (IATA -> {city,name,country,lat,lon}) ---------- */
  const registry = {
    _mem: null,
    all() {
      if (!this._mem) {
        const saved = read("airports", {});
        AIRPORTS.forEach(([iata, city, name, country, lat, lon]) => {
          if (!saved[iata]) saved[iata] = { city, name, country, lat, lon };
        });
        this._mem = saved;
      }
      return this._mem;
    },
    get(iata) { return this.all()[iata] || null; },
    learn(a) { // from autocomplete results with coordinates
      if (!a?.iata || !a.lat) return;
      const all = this.all();
      if (!all[a.iata]) { all[a.iata] = { city: a.city, name: a.name, country: a.country, lat: a.lat, lon: a.lon }; write("airports", all); }
    }
  };

  /* ---------- favorite routes ---------- */
  const favRoutes = {
    all: () => read("favRoutes", []),
    key: (o, d) => `${o}-${d}`,
    has: (o, d) => favRoutes.all().some(r => r.origin === o && r.dest === d),
    toggle(o, d) {
      let all = favRoutes.all();
      if (favRoutes.has(o, d)) all = all.filter(r => !(r.origin === o && r.dest === d));
      else all.push({ origin: o, dest: d, added: Date.now() });
      write("favRoutes", all);
      return favRoutes.has(o, d);
    },
    remove(o, d) { write("favRoutes", favRoutes.all().filter(r => !(r.origin === o && r.dest === d))); }
  };

  /* ---------- favorite airports ---------- */
  const favAirports = {
    all: () => read("favAirports", []),
    has: (iata) => favAirports.all().includes(iata),
    toggle(iata) {
      let all = favAirports.all();
      all = all.includes(iata) ? all.filter(x => x !== iata) : [...all, iata];
      write("favAirports", all);
      return all.includes(iata);
    }
  };

  /* ---------- recent searches ---------- */
  const recents = {
    all: () => read("recents", []),
    push(s) {
      const all = recents.all().filter(r => !(r.origin === s.origin && r.dest === s.dest && r.departDate === s.departDate));
      all.unshift({ ...s, t: Date.now() });
      write("recents", all.slice(0, 10));
    }
  };

  /* ---------- price snapshots: your personal price history ---------- */
  const snapshots = {
    _all: () => read("snapshots", {}),
    record(origin, dest, price, source) {
      if (!price || source === "demo") return; // never pollute history with demo numbers
      const all = snapshots._all();
      const key = `${origin}-${dest}`;
      const arr = all[key] || [];
      const last = arr[arr.length - 1];
      // keep at most one snapshot per hour per route
      if (last && Date.now() - last.t < 3600_000 && last.price === price) return;
      arr.push({ t: Date.now(), price });
      all[key] = arr.slice(-200);
      write("snapshots", all);
    },
    get: (origin, dest) => snapshots._all()[`${origin}-${dest}`] || [],
    typical(origin, dest) { // median of recorded prices
      const arr = snapshots.get(origin, dest).map(s => s.price).sort((a, b) => a - b);
      if (arr.length < 2) return null;
      return arr[Math.floor(arr.length / 2)];
    }
  };

  /* ---------- trips ---------- */
  const trips = {
    all: () => read("trips", []),
    add(t) { const all = trips.all(); all.push({ id: Date.now(), ...t }); write("trips", all); },
    remove(id) { write("trips", trips.all().filter(t => t.id !== id)); }
  };

  /* ---------- geo helpers ---------- */
  const R = 6371; // km
  const rad = d => d * Math.PI / 180;
  function distanceKm(a, b) { // {lat,lon}
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(h)));
  }
  function routeDistance(o, d) {
    const A = registry.get(o), B = registry.get(d);
    return (A && B) ? distanceKm(A, B) : null;
  }

  /* Passport-stamp stats from favorites */
  function stats() {
    const routes = favRoutes.all();
    let km = 0; const countries = new Set();
    routes.forEach(r => {
      km += routeDistance(r.origin, r.dest) || 0;
      const A = registry.get(r.origin), B = registry.get(r.dest);
      if (A?.country) countries.add(A.country);
      if (B?.country) countries.add(B.country);
    });
    return { km, countries: [...countries], routes: routes.length };
  }

  return { settings, registry, favRoutes, favAirports, recents, snapshots, trips, distanceKm, routeDistance, stats };
})();