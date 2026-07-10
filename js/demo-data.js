/* ============================================================
   SkyDeal demo & reference data
   ------------------------------------------------------------
   IMPORTANT: everything in DEMO_* below is ILLUSTRATIVE SAMPLE
   DATA so the interface works before an API key is added.
   These are NOT real fares. The UI labels them "Demo".
   The reference tables (AIRLINE_NAMES, AIRPORTS) are static
   lookup data used in both demo and live mode.
   ============================================================ */

const AIRLINE_NAMES = {
  ET:"Ethiopian Airlines", UA:"United Airlines", AA:"American Airlines",
  DL:"Delta Air Lines", LH:"Lufthansa", TK:"Turkish Airlines",
  AF:"Air France", KL:"KLM", BA:"British Airways", EK:"Emirates",
  QR:"Qatar Airways", MS:"EgyptAir", KQ:"Kenya Airways", AC:"Air Canada",
  RJ:"Royal Jordanian", SN:"Brussels Airlines", LX:"SWISS", IB:"Iberia",
  VS:"Virgin Atlantic", SV:"Saudia", WN:"Southwest", B6:"JetBlue",
  AS:"Alaska Airlines", NK:"Spirit", F9:"Frontier"
};

/* Airport registry used for offline autocomplete, map plotting and
   distance math. Format: [IATA, city, airport name, country, lat, lon] */
const AIRPORTS = [
  ["ORD","Chicago","O'Hare International","US",41.978,-87.904],
  ["MDW","Chicago","Midway International","US",41.786,-87.752],
  ["ADD","Addis Ababa","Bole International","ET",8.978,38.799],
  ["JFK","New York","John F. Kennedy Intl","US",40.641,-73.778],
  ["EWR","New York","Newark Liberty Intl","US",40.689,-74.174],
  ["LGA","New York","LaGuardia","US",40.777,-73.874],
  ["LAX","Los Angeles","Los Angeles Intl","US",33.941,-118.408],
  ["SFO","San Francisco","San Francisco Intl","US",37.621,-122.379],
  ["MIA","Miami","Miami Intl","US",25.795,-80.279],
  ["ATL","Atlanta","Hartsfield–Jackson","US",33.640,-84.427],
  ["DFW","Dallas","Dallas/Fort Worth Intl","US",32.899,-97.040],
  ["IAD","Washington","Dulles Intl","US",38.953,-77.447],
  ["SEA","Seattle","Seattle–Tacoma Intl","US",47.443,-122.301],
  ["BOS","Boston","Logan Intl","US",42.366,-71.010],
  ["DEN","Denver","Denver Intl","US",39.849,-104.673],
  ["LHR","London","Heathrow","GB",51.470,-0.454],
  ["CDG","Paris","Charles de Gaulle","FR",49.009,2.548],
  ["FRA","Frankfurt","Frankfurt Main","DE",50.037,8.562],
  ["AMS","Amsterdam","Schiphol","NL",52.310,4.768],
  ["IST","Istanbul","Istanbul Airport","TR",41.275,28.752],
  ["DXB","Dubai","Dubai Intl","AE",25.253,55.365],
  ["DOH","Doha","Hamad Intl","QA",25.273,51.608],
  ["CAI","Cairo","Cairo Intl","EG",30.122,31.406],
  ["NBO","Nairobi","Jomo Kenyatta Intl","KE",-1.319,36.928],
  ["JNB","Johannesburg","O.R. Tambo Intl","ZA",-26.139,28.246],
  ["LOS","Lagos","Murtala Muhammed Intl","NG",6.577,3.321],
  ["ACC","Accra","Kotoka Intl","GH",5.605,-0.167],
  ["NRT","Tokyo","Narita Intl","JP",35.772,140.393],
  ["HND","Tokyo","Haneda","JP",35.549,139.780],
  ["DEL","Delhi","Indira Gandhi Intl","IN",28.556,77.100],
  ["BOM","Mumbai","Chhatrapati Shivaji Intl","IN",19.089,72.868],
  ["SYD","Sydney","Kingsford Smith","AU",-33.939,151.175],
  ["MEX","Mexico City","Benito Juárez Intl","MX",19.436,-99.072],
  ["GRU","São Paulo","Guarulhos Intl","BR",-23.432,-46.469],
  ["YYZ","Toronto","Pearson Intl","CA",43.677,-79.625],
  ["MAD","Madrid","Barajas","ES",40.472,-3.561],
  ["FCO","Rome","Fiumicino","IT",41.800,12.239],
  ["ZRH","Zurich","Zurich Airport","CH",47.458,8.548],
  ["BRU","Brussels","Brussels Airport","BE",50.901,4.484],
  ["JED","Jeddah","King Abdulaziz Intl","SA",21.680,39.157],
  ["CUN","Cancún","Cancún Intl","MX",21.037,-86.877],
  ["LIS","Lisbon","Humberto Delgado","PT",38.774,-9.134],
  ["ATH","Athens","Eleftherios Venizelos","GR",37.936,23.947],
  ["BKK","Bangkok","Suvarnabhumi","TH",13.690,100.750],
  ["SIN","Singapore","Changi","SG",1.364,103.991],
  ["ICN","Seoul","Incheon Intl","KR",37.469,126.451],
  ["HNL","Honolulu","Daniel K. Inouye Intl","US",21.319,-157.922],
  ["KEF","Reykjavík","Keflavík Intl","IS",63.985,-22.606],
  ["DUB","Dublin","Dublin Airport","IE",53.421,-6.270]
];

/* ---------- DEMO SAMPLE DATA (illustrative only) ---------- */

function demoOffers(origin, dest, dateISO){
  // Deterministic-ish sample fares so the demo feels stable per route.
  const seed = (origin+dest+dateISO).split("").reduce((a,c)=>a+c.charCodeAt(0),0);
  const rnd = (n)=>{ let x = Math.sin(seed+n)*10000; return x-Math.floor(x); };
  const base = 650 + Math.floor(rnd(1)*600);
  const mk = (carrier, stops, viaTxt, durMin, priceAdj, dep, arr) => ({
    id: carrier+stops+priceAdj,
    carrier, carrierName: AIRLINE_NAMES[carrier]||carrier,
    stops, via: viaTxt,
    durationMin: durMin,
    price: Math.round(base + priceAdj),
    currency: "USD",
    departTime: dep, arriveTime: arr,
    demo: true
  });
  return [
    mk("ET", 0, "Nonstop", 13*60+30, 120, "20:15", "17:45+1"),
    mk("TK", 1, "via IST", 18*60+50, -60, "21:40", "22:30+1"),
    mk("LH", 1, "via FRA", 17*60+25, -20, "16:05", "15:30+1"),
    mk("QR", 1, "via DOH", 19*60+10, -95, "19:50", "21:00+1"),
    mk("EK", 1, "via DXB", 20*60+35, -40, "20:45", "23:15+1"),
    mk("KL", 2, "via AMS, NBO", 24*60+5, -140, "15:20", "21:40+1"),
    mk("MS", 1, "via CAI", 18*60+15, -110, "18:30", "19:50+1"),
    mk("UA", 1, "via IAD (partner)", 17*60+55, 60, "14:10", "14:05+1")
  ];
}

function demoPriceHistory(){
  // 12 weeks of illustrative median fares.
  return [980,1010,940,905,930,880,860,915,890,845,870,905].map((p,i)=>({week:i-11,price:p}));
}

function demoFlexDates(dateISO){
  const start = new Date(dateISO || Date.now());
  const cells = [];
  for(let i=-7;i<=13;i++){
    const d = new Date(start); d.setDate(d.getDate()+i);
    const wobble = Math.sin(i*1.7)*130 + (d.getDay()===2||d.getDay()===3 ? -90 : d.getDay()===5||d.getDay()===0 ? 80 : 0);
    cells.push({ date: d.toISOString().slice(0,10), price: Math.round(905+wobble) });
  }
  return cells;
}

/* Sample "cheapest from origin" list for Anywhere mode / map heat layer */
function demoAnywhere(origin){
  const seed = origin.split("").reduce((a,c)=>a+c.charCodeAt(0),0);
  const rnd = (n)=>{ let x = Math.sin(seed+n)*10000; return x-Math.floor(x); };
  const dests = ["CUN","MEX","LIS","CDG","LHR","IST","ATH","KEF","DUB","NBO","ADD","BKK","NRT","MAD","FCO","GRU","HNL","AMS","CAI","SIN"];
  return dests.map((d,i)=>({
    destination:d,
    price: Math.round(150 + rnd(i)*950),
    departDate: new Date(Date.now()+ (7+Math.floor(rnd(i+40)*40))*864e5).toISOString().slice(0,10),
    transfers: rnd(i+80)>0.55?1:0,
    demo:true
  })).sort((a,b)=>a.price-b.price);
}

const DEMO_TICKER = [
  ["ORD→ADD","Nonstop spotted below 3-month median","$918"],
  ["ORD→CDG","Shoulder-season Tue/Wed departures dipping","$462"],
  ["ORD→NBO","One-stop via European hubs trending down","$811"],
  ["MDW→CUN","Weekend promo fares appearing","$238"],
  ["ORD→IST","Wide-body one-stops under median","$654"]
];

/* ---------- Promotions playbook (curated, link to source) ---------- */
const PROMOS = [
  { title:"Airline email lists & flash sales", body:"Most promo fares appear first in carrier newsletters and last 24–72 hours. For East Africa routes, Ethiopian, Turkish and Qatar run seasonal sales several times a year.", link:"https://www.ethiopianairlines.com", linkText:"Ethiopian offers page" },
  { title:"Google Flights price tracking", body:"Turn on tracking for your exact route and dates — you get an email on drops. Great as an independent second source to verify anything you see here.", link:"https://www.google.com/travel/flights", linkText:"Google Flights" },
  { title:"Deal alert communities", body:"Free deal feeds surface mistake fares and unadvertised sales within minutes. Check Going (free tier), Secret Flying, and the r/flightdeals subreddit.", link:"https://www.secretflying.com", linkText:"Secret Flying" },
  { title:"Student & youth fares", body:"If you're under 26 or enrolled, StudentUniverse and airline youth fares (Lufthansa, Air France) often beat public prices on long-haul routes.", link:"https://www.studentuniverse.com", linkText:"StudentUniverse" },
  { title:"Points & card sign-up bonuses", body:"A single card bonus frequently covers a Chicago–Africa round trip. Compare transfer partners (Star Alliance covers Ethiopian & United) before booking cash fares.", link:"https://www.nerdwallet.com/best/credit-cards/travel", linkText:"Compare travel cards" },
  { title:"Book in the local market", body:"Some carriers price the same seat lower on their local-country site or in another currency. Always compare the airline's US site vs. the destination-country site before paying." }
];

/* ---------- Destination & booking guides ---------- */
const GUIDES = [
  { id:"ordadd", tab:"Chicago → Addis Ababa",
    html:`
    <h4>Route basics</h4>
    <p>Ethiopian Airlines operates direct service between Chicago O'Hare (ORD) and Addis Ababa Bole (ADD); most other options are one-stops through Istanbul (Turkish), Frankfurt (Lufthansa), Doha (Qatar), Dubai (Emirates) or Cairo (EgyptAir). Verify current schedules on the airline sites — long-haul routes change seasonally.</p>
    <h4>When it's cheapest</h4>
    <p>Fares to Addis are usually lowest outside the December–January holiday crush and the summer diaspora travel peak (June–August). February–May and September–November midweek departures tend to price best. Use the flexible-dates heatmap above to confirm with live data.</p>
    <h4>Booking tips</h4>
    <p>Compare Ethiopian's own site against OTAs — the carrier sometimes undercuts resellers on its home routes. If you're flexible, price the one-stop Gulf and Turkish routings; they frequently come in well under the nonstop. Star Alliance miles (United MileagePlus, Aeroplan) book Ethiopian award seats.</p>
    <h4>On the ground</h4>
    <p>US passport holders can obtain an Ethiopian eVisa online before travel — do it ahead rather than on arrival. Addis sits at ~2,355 m elevation; take the first day easy. Bole airport is close to the city; agree taxi fares up front or use ride apps. Always re-check entry requirements on official government sources before flying.</p>` },
  { id:"timing", tab:"When to book",
    html:`
    <h4>The honest version of "book on Tuesday"</h4>
    <p>Day-of-week booking myths are mostly dead — pricing is algorithmic and continuous. What actually matters is <em>how far out</em> you book and <em>which days you fly</em>.</p>
    <h4>Lead time</h4>
    <p>For international long-haul, the sweet spot is typically 2–6 months out; for domestic US, 1–3 months. Inside 21 days, prices climb steeply as airlines target business travelers.</p>
    <h4>Fly midweek</h4>
    <p>Tuesday/Wednesday departures and returns are consistently the cheapest days on most routes; Friday and Sunday are usually the priciest. The heatmap on any search shows this pattern with real numbers.</p>
    <h4>Use the deal meter</h4>
    <p>SkyDeal compares today's fare against the distribution of recent cached fares for the route (minimum, quartiles, median). "Great" means you're near the bottom of the recent range — book. "High" means wait or flex your dates.</p>` },
  { id:"stops", tab:"Stops & routing tricks",
    html:`
    <h4>Nonstop premium</h4>
    <p>Nonstops usually carry a premium; a single well-timed connection can save 15–35% on long-haul. Decide what an extra 4–6 hours is worth to you and set the sliders above accordingly.</p>
    <h4>Hub choice matters</h4>
    <p>To East Africa from the US Midwest, the main one-stop hubs are Istanbul, Frankfurt, Doha, Dubai, Cairo and Amsterdam. Gulf-hub routings often price aggressively; European hubs win on shorter total duration.</p>
    <h4>Watch minimum connection times</h4>
    <p>Cheap itineraries sometimes hide 55-minute connections in huge airports. Anything under 90 minutes international is risky; under 2 hours in IST/FRA/CDG deserves a hard look.</p>
    <h4>Positioning flights</h4>
    <p>Occasionally flying a cheap domestic hop to a bigger gateway (e.g., ORD→JFK or ORD→IAD) unlocks a much cheaper long-haul. Only do this on separate tickets if you leave generous buffer time — the airline owes you nothing if you misconnect across tickets.</p>` },
  { id:"tools", tab:"Verify like a pro",
    html:`
    <h4>Triple-check every fare</h4>
    <p>Before booking anything: (1) confirm the fare here with its live source timestamp, (2) open the same route on Google Flights or Skyscanner via the cross-check links, (3) price it on the airline's own website — that's where you should usually buy, since airline-direct tickets are easiest to change or refund.</p>
    <h4>Beware of too-good OTA prices</h4>
    <p>If an online travel agency is dramatically cheaper than everyone else, read its reviews first. Rock-bottom OTAs make money on change fees and unreachable support.</p>
    <h4>24-hour rule (US)</h4>
    <p>For flights sold in the US departing 7+ days out, DOT rules let you cancel within 24 hours of booking for a full refund when booking direct with the airline. Use it: lock a good fare, keep shopping for a day.</p>
    <h4>Currency & incognito myths</h4>
    <p>Private browsing rarely changes prices — that's mostly legend. But point-of-sale currency genuinely can; comparing the airline's US and local sites is worth two minutes.</p>` }
];