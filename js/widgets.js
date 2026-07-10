/* ============================================================
   SkyDeal widgets — analytics & extras
   ------------------------------------------------------------
   Efficient-frontier scatter · personal price-history chart ·
   airline scorecard · compare mode · shareable trip card (PNG) ·
   CSV export · full departure-board renderer
   ============================================================ */

const Widgets = (() => {
  const money = (n, cur = "USD") =>
    new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);

  /* ---------- Price vs duration scatter with Pareto frontier ---------- */
  function scatter(canvas, offers) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const usable = offers.filter(o => o.durationMin > 0);
    if (usable.length < 2) {
      ctx.fillStyle = "#6B7080"; ctx.font = "12px IBM Plex Mono"; ctx.textAlign = "center";
      ctx.fillText("Not enough duration data for this route", canvas.width / 2, canvas.height / 2);
      return;
    }
    const pad = 38, W = canvas.width - pad * 1.5, H = canvas.height - pad * 1.5;
    const ps = usable.map(o => o.price), ds = usable.map(o => o.durationMin);
    const pLo = Math.min(...ps), pHi = Math.max(...ps), dLo = Math.min(...ds), dHi = Math.max(...ds);
    const x = d => pad + (dHi === dLo ? 0.5 : (d - dLo) / (dHi - dLo)) * W;
    const y = p => pad / 2 + H - (pHi === pLo ? 0.5 : (p - pLo) / (pHi - pLo)) * H;

    // Pareto frontier: no other offer is both cheaper AND faster
    const pareto = usable.filter(o =>
      !usable.some(z => z !== o && z.price <= o.price && z.durationMin <= o.durationMin &&
                        (z.price < o.price || z.durationMin < o.durationMin)));
    const frontier = [...pareto].sort((a, b) => a.durationMin - b.durationMin);

    ctx.strokeStyle = "#FFB648"; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.beginPath();
    frontier.forEach((o, i) => i ? ctx.lineTo(x(o.durationMin), y(o.price)) : ctx.moveTo(x(o.durationMin), y(o.price)));
    ctx.stroke(); ctx.setLineDash([]);

    usable.forEach(o => {
      const onF = pareto.includes(o);
      ctx.beginPath();
      ctx.arc(x(o.durationMin), y(o.price), onF ? 5 : 3.5, 0, 7);
      ctx.fillStyle = onF ? "#FF6752" : "rgba(43,52,104,.45)";
      ctx.fill();
    });
    ctx.fillStyle = "#6B7080"; ctx.font = "10px IBM Plex Mono"; ctx.textAlign = "center";
    ctx.fillText("faster →", pad + 26, canvas.height - 4);
    ctx.save(); ctx.translate(10, pad + 30); ctx.rotate(-Math.PI / 2); ctx.fillText("cheaper →", 0, 0); ctx.restore();
    ctx.textAlign = "right";
    ctx.fillText("● efficient frontier", canvas.width - 8, 12);
  }

  /* ---------- Personal price-history line ---------- */
  function history(canvas, snaps, caption) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (snaps.length < 2) {
      ctx.fillStyle = "#6B7080"; ctx.font = "11px IBM Plex Mono"; ctx.textAlign = "center";
      ctx.fillText("Your history builds as you search this route", canvas.width / 2, canvas.height / 2 - 6);
      ctx.fillText(`(${snaps.length}/2 snapshots so far)`, canvas.width / 2, canvas.height / 2 + 10);
      if (caption) caption.textContent = "Every non-demo search records a snapshot in your browser.";
      return;
    }
    const pad = 34, W = canvas.width - pad * 1.6, H = canvas.height - pad * 1.4;
    const ps = snaps.map(s => s.price);
    const lo = Math.min(...ps) * 0.97, hi = Math.max(...ps) * 1.03;
    const x = i => pad + (W / (snaps.length - 1)) * i;
    const y = v => pad / 2 + H - ((v - lo) / (hi - lo)) * H;
    ctx.strokeStyle = "#2FBFB4"; ctx.lineWidth = 2.5; ctx.beginPath();
    snaps.forEach((s, i) => i ? ctx.lineTo(x(i), y(s.price)) : ctx.moveTo(x(i), y(s.price)));
    ctx.stroke();
    ctx.fillStyle = "#FF6752";
    snaps.forEach((s, i) => { ctx.beginPath(); ctx.arc(x(i), y(s.price), 3, 0, 7); ctx.fill(); });
    ctx.fillStyle = "#10142B"; ctx.font = "10px IBM Plex Mono"; ctx.textAlign = "center";
    ctx.fillText("$" + snaps[snaps.length - 1].price, x(snaps.length - 1), y(snaps[snaps.length - 1].price) - 8);
    ctx.fillStyle = "#6B7080";
    ctx.fillText(new Date(snaps[0].t).toLocaleDateString(), pad + 24, canvas.height - 4);
    ctx.fillText(new Date(snaps[snaps.length - 1].t).toLocaleDateString(), pad + W - 24, canvas.height - 4);
    if (caption) {
      const first = snaps[0].price, last = snaps[snaps.length - 1].price;
      const delta = last - first;
      caption.textContent = `Your recorded lowest fares: ${money(first)} → ${money(last)} (${delta <= 0 ? "" : "+"}${money(delta)}) across ${snaps.length} checks.`;
    }
  }

  /* ---------- Airline scorecard ---------- */
  function scorecard(container, offers) {
    container.innerHTML = "";
    const byCarrier = {};
    offers.forEach(o => {
      (byCarrier[o.carrier] ??= { name: o.carrierName, prices: [], nonstops: 0, n: 0 });
      byCarrier[o.carrier].prices.push(o.price);
      byCarrier[o.carrier].n++;
      if (o.stops === 0) byCarrier[o.carrier].nonstops++;
    });
    const rows = Object.entries(byCarrier)
      .map(([code, c]) => ({ code, name: c.name, avg: Math.round(c.prices.reduce((a, b) => a + b) / c.prices.length),
                             min: Math.min(...c.prices), nonstopPct: Math.round(100 * c.nonstops / c.n), n: c.n }))
      .sort((a, b) => a.min - b.min).slice(0, 6);
    rows.forEach(r => {
      const div = document.createElement("div");
      div.className = "score-row";
      div.innerHTML = `<span class="score-name">${r.name} <span class="muted">(${r.code})</span></span>
        <span class="score-cell">from <b>${money(r.min)}</b></span>
        <span class="score-cell">avg ${money(r.avg)}</span>
        <span class="score-cell">${r.nonstopPct}% nonstop</span>
        <span class="score-cell muted">${r.n} fares</span>`;
      container.append(div);
    });
  }

  /* ---------- Compare mode ---------- */
  function summarize(offers, dist) {
    const nonstop = offers.filter(o => o.stops === 0);
    return {
      count: offers.length,
      min: dist?.min, median: dist?.median,
      nonstopShare: offers.length ? Math.round(100 * nonstop.length / offers.length) : 0,
      cheapestNonstop: nonstop.length ? Math.min(...nonstop.map(o => o.price)) : null
    };
  }
  function compareCard(slotEl, label, search, summary, source) {
    slotEl.innerHTML = `
      <h4>${label}: ${search.origin} → ${search.dest} <span class="muted">${search.departDate}</span></h4>
      <div class="cmp-grid">
        <div><span class="cmp-num">${summary.min !== undefined ? money(summary.min) : "—"}</span><span class="cmp-lab">lowest fare</span></div>
        <div><span class="cmp-num">${summary.median !== undefined ? money(summary.median) : "—"}</span><span class="cmp-lab">median</span></div>
        <div><span class="cmp-num">${summary.nonstopShare}%</span><span class="cmp-lab">nonstop share</span></div>
        <div><span class="cmp-num">${summary.cheapestNonstop ? money(summary.cheapestNonstop) : "—"}</span><span class="cmp-lab">cheapest nonstop</span></div>
      </div>
      <p class="fine">${source === "demo" ? "DEMO numbers — illustrative only." : "Cached Aviasales fares, loaded " + new Date().toLocaleTimeString() + "."}</p>`;
  }

  /* ---------- Shareable trip card (canvas → PNG download) ---------- */
  function shareCard({ origin, dest, departDate, price, currency, rating }) {
    const cv = document.createElement("canvas");
    cv.width = 900; cv.height = 470;
    const ctx = cv.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 900, 470);
    g.addColorStop(0, "#0D1130"); g.addColorStop(0.6, "#1B2350"); g.addColorStop(1, "#7A3D52");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 900, 470);
    // stars
    ctx.fillStyle = "rgba(247,245,239,.7)";
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % 900, (i * 53) % 200, 2, 2);
    // arc
    ctx.strokeStyle = "#FFB648"; ctx.lineWidth = 3; ctx.setLineDash([8, 10]);
    ctx.beginPath(); ctx.moveTo(90, 330); ctx.quadraticCurveTo(450, 110, 810, 300); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#FFB648"; ctx.beginPath(); ctx.arc(90, 330, 7, 0, 7); ctx.fill();
    ctx.fillStyle = "#FF6752"; ctx.beginPath(); ctx.arc(810, 300, 7, 0, 7); ctx.fill();
    // text
    ctx.fillStyle = "#FFB648"; ctx.font = "600 20px monospace";
    ctx.fillText("SKYDEAL · FARE SPOTTED", 60, 70);
    ctx.fillStyle = "#F7F5EF"; ctx.font = "800 64px sans-serif";
    ctx.fillText(`${origin} → ${dest}`, 60, 150);
    ctx.font = "500 28px sans-serif";
    ctx.fillText(departDate, 60, 195);
    ctx.fillStyle = "#2FBFB4"; ctx.font = "800 72px monospace";
    ctx.fillText(money(price, currency), 60, 420);
    if (rating) {
      ctx.fillStyle = rating.cls === "great" ? "#2FBFB4" : rating.cls === "good" ? "#FFB648" : "#FF6752";
      ctx.font = "600 22px monospace";
      ctx.fillText(rating.label, 62, 445 - 100);
    }
    ctx.fillStyle = "rgba(247,245,239,.6)"; ctx.font = "16px monospace";
    ctx.fillText("verify before booking · prices change", 540, 445);
    const a = document.createElement("a");
    a.download = `skydeal-${origin}-${dest}.png`;
    a.href = cv.toDataURL("image/png");
    a.click();
  }

  /* ---------- CSV export ---------- */
  function toCSV(rows, filename) {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const escCell = v => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const csv = [cols.join(","), ...rows.map(r => cols.map(c => escCell(r[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.download = filename;
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /* ---------- Departure board (favorites overview) ---------- */
  function departureBoard(container, rows) {
    container.innerHTML = "";
    if (!rows.length) {
      container.innerHTML = `<div class="board-row"><span class="board-route">----</span><span class="board-note">Favorite some routes to light up the board</span><span class="board-price">--</span></div>`;
      return;
    }
    rows.forEach((r, i) => {
      const div = document.createElement("div");
      div.className = "board-row flip";
      div.style.animationDelay = (i * 90) + "ms";
      div.innerHTML = `<span class="board-route">${r.origin}→${r.dest}</span>
        <span class="board-note">${r.note}</span>
        <span class="board-price">${r.price != null ? money(r.price, r.currency || "USD") : "···"}</span>`;
      container.append(div);
    });
  }

  return { scatter, history, scorecard, summarize, compareCard, shareCard, toCSV, departureBoard };
})();