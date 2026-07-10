/* ============================================================
   SkyDeal configuration
   ------------------------------------------------------------
   FREE DATA SETUP (no credit card):
   1. Sign up at https://www.travelpayouts.com  (free affiliate account)
   2. Connect to the "Aviasales" program.
   3. Get your API token here:
      https://www.travelpayouts.com/programs/100/tools/api
   4. Paste it into TOKEN below and reload the page.

   Leave TOKEN blank to run in Demo Mode (sample data, clearly labeled).

   ABOUT THE DATA: Travelpayouts returns REAL fares from a cache built
   from recent Aviasales searches (roughly the last 48 hours to 7 days).
   They are real prices but not live-to-the-second — always use the
   cross-check links before booking.
   ============================================================ */
const CONFIG = {
  TOKEN: "",            // <-- your Travelpayouts API token here
  CURRENCY: "usd",
  MARKET: "us",         // data market; "us" for US-based searches
  MAX_RESULTS: 30,

  /* ---- Optional CORS proxy ----
     Most browsers let the Travelpayouts data endpoints load directly.
     If your browser blocks them (you'll see a CORS error in the console),
     run the included proxy:  node proxy.js
     then set USE_PROXY to true. Leave false otherwise. */
  USE_PROXY: false,
  PROXY_URL: "http://localhost:8788/proxy?url=",

  /* ---- OPTIONAL: truly live fares via your own Duffel backend ----
     Cached Travelpayouts data is the default. If you want real,
     live-to-the-minute fares, run the Node backend in server/
     (see the live-fares setup guide) and put its address here.
     When set, SkyDeal routes fare searches through your backend
     instead of Travelpayouts. Leave blank to ignore. */
  LIVE_BACKEND: "http://localhost:4000",

  get USE_LIVE_BACKEND() { return !!this.LIVE_BACKEND; },
  /* Demo mode = no cached token AND no live backend configured. */
  get DEMO_MODE() { return !this.TOKEN && !this.LIVE_BACKEND; }
};