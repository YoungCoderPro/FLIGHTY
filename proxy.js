/* ============================================================
   SkyDeal optional CORS proxy  —  run with:  node proxy.js
   ------------------------------------------------------------
   You only need this if the browser blocks direct calls to the
   Travelpayouts data endpoints (you'll see a CORS error in the
   console). It forwards requests and adds the CORS header.

   No dependencies — uses only Node's built-in modules.
   After starting it, set in js/config.js:
       USE_PROXY: true
   (PROXY_URL already points at http://localhost:8788/proxy?url=)
   ============================================================ */
const http = require("http");
const https = require("https");

const PORT = 8788;
const ALLOWED = ["api.travelpayouts.com", "autocomplete.travelpayouts.com"];

http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");

  const target = new URL(req.url, `http://localhost:${PORT}`).searchParams.get("url");
  if (!target) { res.writeHead(400); return res.end("Missing ?url="); }

  let parsed;
  try { parsed = new URL(target); } catch { res.writeHead(400); return res.end("Bad url"); }
  if (!ALLOWED.includes(parsed.hostname)) { res.writeHead(403); return res.end("Host not allowed"); }

  https.get(target, (up) => {
    res.writeHead(up.statusCode, { "Content-Type": up.headers["content-type"] || "application/json" });
    up.pipe(res);
  }).on("error", (e) => { res.writeHead(502); res.end("Upstream error: " + e.message); });
}).listen(PORT, () => console.log(`SkyDeal proxy running at http://localhost:${PORT}  (Ctrl+C to stop)`));