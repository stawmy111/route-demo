import { rings, km, evaluateRisk, order, kinds, vulnerabilities, highFactors, modFactors, interviewSections } from './data.js';

const $ = id => document.getElementById(id);
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];
const overpassCache = new Map();

/* --- REGISTER SERVICE WORKER (OFFLINE UI SHELL) --- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

/* --- NIGHT MODE --- */
$('night-toggle').onclick = () => {
  const on = document.body.classList.toggle('night-mode');
  $('night-toggle').setAttribute('aria-pressed', on ? 'true' : 'false');
  $('night-toggle').textContent = on ? 'Day Mode' : 'Night Mode';
};

/* --- TABS --- */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + target));
    if (target === 'planner' && map) setTimeout(() => map.invalidateSize(), 100);
  });
});

function add(parent, tag, text, cls) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  parent.appendChild(e);
  return e;
}

function formatMins(mins) {
  if (mins < 60) return `${Math.round(mins)} min`;
  return `${Math.floor(mins / 60)}h ${Math.round(mins % 60)}m`;
}

/* --- MAP SETUP --- */
let map, lkpMarker, homeMarker, homeLine, layer;
let pickingHome = false;

if (window.L) {
  map = L.map('map').setView([51.4545, -2.5879], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on('click', e => {
    if (pickingHome) {
      pickingHome = false;
      $('pick-home-map-btn').classList.remove('armed');
      $('pick-home-map-btn').textContent = 'Pick Home on Map';
      placeHome(e.latlng.lat, e.latlng.lng, 'Home (picked on map)');
      $('home-status').textContent = `Home set to ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}.`;
    } else {
      placeLKP(e.latlng.lat, e.latlng.lng);
    }
  });
} else {
  $('map').textContent = 'Map failed to load.';
}

/* --- WEATHER & DAYLIGHT (OPEN-METEO) --- */
async function fetchWeather(lat, lon) {
  const strip = $('weather-strip');
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,precipitation,wind_speed_10m,is_day&daily=sunrise,sunset&timezone=Europe%2FLondon&forecast_days=1`;
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    const cur = data.current || {};
    const d = data.daily || {};
    const sunrise = d.sunrise?.[0]?.split('T')[1] || '--:--';
    const sunset = d.sunset?.[0]?.split('T')[1] || '--:--';
    const dayLabel = cur.is_day === 1 ? 'Daylight' : 'Dark / Night';
    strip.style.display = 'flex';
    strip.innerHTML = `
      <span class="weather-pill">${dayLabel}</span>
      <span>Temp: <strong>${cur.temperature_2m ?? '?'}°C</strong></span>
      <span>Wind: <strong>${cur.wind_speed_10m ?? '?'} km/h</strong></span>
      <span>Rain: <strong>${cur.precipitation ?? 0} mm</strong></span>
      <span>Sunrise: <strong>${sunrise}</strong> / Sunset: <strong>${sunset}</strong></span>
    `;
  } catch {
    strip.style.display = 'none';
  }
}

/* --- REAL PEDESTRIAN ROUTING (OSRM) WITH FALLBACK --- */
async function fetchWalkingRoute(lat1, lon1, lat2, lon2) {
  try {
    const url = `https://router.project-osrm.org/route/v1/foot/${lon1},${lat1};${lon2},${lat2}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const route = data.routes?.[0];
    if (!route) return null;
    return {
      distKm: route.distance / 1000,
      coords: route.geometry.coordinates.map(([lo, la]) => [la, lo])
    };
  } catch {
    return null;
  }
}

function placeLKP(lat, lon) {
  $('lat').value = lat.toFixed(5);
  $('lon').value = lon.toFixed(5);
  if (lkpMarker) lkpMarker.remove();
  if (map) lkpMarker = L.circleMarker([lat, lon], { radius: 8, color: '#dc2626', fillColor: '#ef4444', fillOpacity: 0.95 }).bindTooltip('Last Known Point').addTo(map);
  fetchWeather(lat, lon);
  updateHomeEstimate();
}

function placeHome(lat, lon, label) {
  $('home-lat').value = lat.toFixed(5);
  $('home-lon').value = lon.toFixed(5);
  if (homeMarker) homeMarker.remove();
  if (map) homeMarker = L.circleMarker([lat, lon], { radius: 8, color: '#15803d', fillColor: '#16a34a', fillOpacity: 0.95 }).bindTooltip(label || 'Home Address').addTo(map);
  updateHomeEstimate();
}

function clearHome() {
  $('home-lat').value = ''; $('home-lon').value = ''; $('home-query').value = '';
  $('home-status').textContent = ''; $('home-eta').style.display = 'none';
  if (homeMarker) { homeMarker.remove(); homeMarker = null; }
  if (homeLine) { homeLine.remove(); homeLine = null; }
}

async function updateHomeEstimate() {
  const etaBox = $('home-eta');
  if ($('cat').value !== 'dementia') { etaBox.style.display = 'none'; return; }
  const lat1 = parseFloat($('lat').value), lon1 = parseFloat($('lon').value);
  const lat2 = parseFloat($('home-lat').value), lon2 = parseFloat($('home-lon').value);
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) { etaBox.style.display = 'none'; return; }

  const straightKm = km(lat1, lon1, lat2, lon2);
  etaBox.style.display = 'block';
  etaBox.textContent = 'Calculating pedestrian route...';

  const routed = await fetchWalkingRoute(lat1, lon1, lat2, lon2);
  const routeKm = routed ? routed.distKm : straightKm * 1.25;
  const sourceLabel = routed ? 'OSRM pedestrian route' : 'Estimated straight-line ×1.25 (routing unavailable)';
  const dementiaMins = (routeKm / 3.2) * 60;
  const briskMins = (routeKm / 4.8) * 60;

  if (homeLine) homeLine.remove();
  if (map) {
    homeLine = routed
      ? L.polyline(routed.coords, { color: '#16a34a', weight: 4, opacity: 0.85 }).addTo(map)
      : L.polyline([[lat1, lon1], [lat2, lon2]], { color: '#16a34a', dashArray: '6,6', weight: 3 }).addTo(map);
  }
  etaBox.innerHTML = `
    <strong>Distance:</strong> ${routeKm.toFixed(2)} km <span style="color:var(--muted)">(${sourceLabel})</span><br>
    <strong>Est. walk (dementia pace ~3.2 km/h):</strong> ~${formatMins(dementiaMins)}<br>
    <strong>Standard brisk walk (~4.8 km/h):</strong> ~${formatMins(briskMins)}<br>
    <a href="https://maps.apple.com/?saddr=${lat1},${lon1}&daddr=${lat2},${lon2}&dirflg=w" target="_blank" rel="noopener">Open walking route in Apple Maps &rarr;</a>
  `;
}

$('cat').addEventListener('change', () => {
  $('dementia-home-box').style.display = $('cat').value === 'dementia' ? 'block' : 'none';
  updateHomeEstimate();
});
$('pick-home-map-btn').onclick = () => {
  pickingHome = !pickingHome;
  $('pick-home-map-btn').classList.toggle('armed', pickingHome);
  $('pick-home-map-btn').textContent = pickingHome ? 'Tap Map for Home...' : 'Pick Home on Map';
};
$('clear-home-btn').onclick = clearHome;

/* --- GEOCODING --- */
async function geocode(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=gb&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) throw new Error('Geocoder error');
  const data = await res.json();
  if (!data.length) return null;
  return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), name: data[0].display_name };
}

$('find-lkp-btn').onclick = async () => {
  const q = $('lkp-query').value.trim(); if (!q) return;
  $('lkp-status').textContent = 'Searching location...';
  try {
    const hit = await geocode(q);
    if (!hit) { $('lkp-status').textContent = 'No UK match found.'; return; }
    placeLKP(hit.lat, hit.lon);
    if (map) map.setView([hit.lat, hit.lon], 14);
    $('lkp-status').textContent = `Set LKP: ${hit.name}`;
  } catch { $('lkp-status').textContent = 'Location lookup failed.'; }
};

$('find-home-btn').onclick = async () => {
  const q = $('home-query').value.trim(); if (!q) return;
  $('home-status').textContent = 'Searching home address...';
  try {
    const hit = await geocode(q);
    if (!hit) { $('home-status').textContent = 'No UK match found.'; return; }
    placeHome(hit.lat, hit.lon, 'Home Address');
    if (map) map.fitBounds([[parseFloat($('lat').value) || hit.lat, parseFloat($('lon').value) || hit.lon], [hit.lat, hit.lon]], { padding: [40, 40] });
    $('home-status').textContent = `Set Home: ${hit.name}`;
  } catch { $('home-status').textContent = 'Home lookup failed.'; }
};

/* --- RESILIENT OVERPASS FETCH WITH MIRRORS & CACHE --- */
async function fetchOverpass(queryStr, cacheKey) {
  if (overpassCache.has(cacheKey)) return overpassCache.get(cacheKey);
  let lastErr;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(endpoint, {
        method: 'POST',
        body: new URLSearchParams({ data: queryStr }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      overpassCache.set(cacheKey, json.elements || []);
      return json.elements || [];
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('All Overpass mirrors failed');
}

function actions() {
  const a = [];
  if ($('car').value !== 'No') a.push('Check for vehicles they can use and request ANPR checks.');
  if ($('money').value !== 'No') a.push('Request bank and card activity through the proper authority.');
  if ($('bus').value !== 'No') a.push('Check bus and rail operators and CCTV — see the Bus Routes tab.');
  if ($('phone').value !== 'No') a.push('Call the phone and consider a phone data request under force policy.');
  if ($('meds').value !== 'No') a.push('Confirm what medication is needed and seek medical advice on risk.');
  a.push('Search the home address, outbuildings and garden again.', 'Check previous missing episodes, favourite places, friends and family.', 'Check local hospitals and custody suites.');
  return a;
}

/* --- BUS TAB WITH ROUTE RELATIONS --- */
function renderBusTab(stops, relationRefsByNode) {
  $('bus-count').textContent = String(stops.length);
  const grid = $('bus-grid'); grid.textContent = '';
  if (!stops.length) {
    $('bus-summary').textContent = 'No bus stops were returned inside the search radius.';
    return;
  }
  $('bus-summary').textContent = `${stops.length} bus stop(s) detected. Static OSM route hints are shown separately from live Traveline/Maps timetable lookups.`;
  stops.forEach(s => {
    const card = add(grid, 'div', '', 'bus-card');
    add(card, 'h3', `${s.name} (${s.distKm.toFixed(2)} km)`);
    const walkMins = (s.distKm * 1.25 / 4.5) * 60;
    add(card, 'div', `Est. walk from LKP: ~${formatMins(walkMins)} · ${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`, 'subtitle');

    const pills = add(card, 'div', '', 'route-pills');
    const relRefs = [...(relationRefsByNode.get(s.id) || [])];
    const tags = [];
    if (relRefs.length) tags.push(`Route relations: ${relRefs.join(', ')}`);
    if (s.tags.route_ref) tags.push(`Stop refs: ${s.tags.route_ref}`);
    if (s.tags.network) tags.push(`Network: ${s.tags.network}`);
    if (s.tags.operator) tags.push(`Operator: ${s.tags.operator}`);
    if (!tags.length) tags.push('No static route tags — check live timetable');
    tags.forEach(t => add(pills, 'span', t, 'route-pill'));

    const links = add(card, 'div', '', 'bus-links');
    const gMap = add(links, 'a', 'Google Maps'); gMap.href = `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lon}`; gMap.target = '_blank'; gMap.rel = 'noopener';
    const aMap = add(links, 'a', 'Apple Maps'); aMap.href = `https://maps.apple.com/?q=${s.lat},${s.lon}`; aMap.target = '_blank'; aMap.rel = 'noopener';
    const trv = add(links, 'a', 'Traveline UK Live'); trv.href = 'https://www.traveline.info/'; trv.target = '_blank'; trv.rel = 'noopener';
  });
}

/* --- RUN SEARCH PLANNER --- */
let currentBriefingItems = [];

$('go').onclick = async () => {
  const out = $('out'), lat = parseFloat($('lat').value), lon = parseFloat($('lon').value);
  out.textContent = '';
  if (!isFinite(lat) || !isFinite(lon)) {
    add(out, 'div', 'Tap the map or search a location first.', 'warn-banner');
    return;
  }
  const cat = $('cat').value, age = +$('age').value, h = $('hours').value;
  const r = rings(cat, $('land').value, $('sex').value);

  const summaryCard = add(out, 'div', '', 'card');
  add(summaryCard, 'h2', 'Distance from Last Known Point');
  if (age && cat === 'child' && age > 16) add(summaryCard, 'div', 'Age is over 16. Consider choosing an adult category.', 'warn-banner');
  if (age && cat !== 'child' && age < 17) add(summaryCard, 'div', 'Age is 16 or under. Treat as a child and check the Child category.', 'warn-banner');

  const badgeWrap = add(summaryCard, 'div', '', 'ring-badges');
  r.forEach(([p, d], i) => add(badgeWrap, 'span', `${p}% within ${d} km`, `ring-badge ring-${i}`));
  add(summaryCard, 'p', `Based on past cases; some people are found further away.${h ? ' Hours missing: ' + h + '.' : ''}`, 'subtitle');

  add(summaryCard, 'h3', 'Initial Actions');
  const al = add(summaryCard, 'ul', ''); actions().forEach(t => add(al, 'li', t));

  const placesCard = add(out, 'div', '', 'card');
  add(placesCard, 'h2', 'Sectorised Search Tasking');
  const status = add(placesCard, 'p', 'Querying Overpass mirrors...', 'subtitle');

  if (map) {
    placeLKP(lat, lon);
    layer.clearLayers();
    const cols = ['#16a34a', '#d97706', '#dc2626'];
    const circles = r.map(([p, d], i) => L.circle([lat, lon], { radius: d * 1000, color: cols[i], weight: 2, fillOpacity: 0.04 }).bindTooltip(`${p}% (${d} km)`).addTo(layer));
    map.fitBounds(circles[1].getBounds());
  }

  const radius = Math.round(Math.min(r[1][1], 2) * 1000);
  const parts = order[cat].flatMap(k => kinds[k].q.map(q => `nwr${q}(around:${radius},${lat},${lon});`)).join('');
  const query = `[out:json][timeout:20];(${parts});out center 1500;rel["type"="route"]["route"="bus"](around:${Math.min(radius, 1200)},${lat},${lon});out body;`;
  const cacheKey = `${cat}|${radius}|${lat.toFixed(3)}|${lon.toFixed(3)}`;

  $('go').disabled = true;
  currentBriefingItems = [];
  try {
    const els = await fetchOverpass(query, cacheKey);
    status.textContent = `Points of interest within ${radius / 1000} km. Update sector status as teams search.`;

    const relationRefsByNode = new Map();
    els.filter(e => e.type === 'relation' && e.tags?.route === 'bus').forEach(rel => {
      const ref = rel.tags.ref || rel.tags.name;
      if (!ref) return;
      (rel.members || []).forEach(m => {
        if (m.type === 'node') {
          if (!relationRefsByNode.has(m.ref)) relationRefsByNode.set(m.ref, new Set());
          relationRefsByNode.get(m.ref).add(ref);
        }
      });
    });

    const busStopsMap = new Map();
    els.forEach(e => {
      const tags = e.tags || {};
      if (tags.highway === 'bus_stop') {
        const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon;
        if (la == null || lo == null) return;
        const name = tags.name || 'Unnamed Bus Stop';
        const key = `${name}|${la.toFixed(4)}|${lo.toFixed(4)}`;
        if (!busStopsMap.has(key)) busStopsMap.set(key, { id: e.id, name, lat: la, lon: lo, distKm: km(lat, lon, la, lo), tags });
      }
    });
    renderBusTab([...busStopsMap.values()].sort((a, b) => a.distKm - b.distKm), relationRefsByNode);

    order[cat].forEach(k => {
      const found = els.filter(e => e.type !== 'relation' && kinds[k].q.some(q => [...q.matchAll(/\["(\w+)"(?:(=|~)"([^"]*)")?\]/g)].every(([, key, op, val]) => {
        const v = (e.tags || {})[key];
        return v !== undefined && (!op || (op === '=' ? v === val : new RegExp(val).test(v)));
      }))).map(e => {
        const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon;
        return { la, lo, n: e.tags.name || 'Unnamed', d: km(lat, lon, la, lo), isBus: (e.tags || {}).highway === 'bus_stop' };
      }).filter(x => x.la != null && x.lo != null).sort((a, b) => a.d - b.d);

      const seen = new Set();
      const top = found.filter(f => {
        const key = f.n === 'Unnamed' ? `${f.la},${f.lo}` : f.n;
        return !seen.has(key) && seen.add(key);
      }).slice(0, 6);
      if (!top.length) return;
      add(placesCard, 'h3', kinds[k].name);
      top.forEach(f => {
        const row = add(placesCard, 'div', '', 'poi-row');
        const link = add(row, 'a', `${f.n} — ${f.d.toFixed(2)} km`);
        link.href = `https://maps.apple.com/?q=${f.la},${f.lo}`;
        link.target = '_blank'; link.rel = 'noopener';

        const sel = document.createElement('select');
        sel.className = 'poi-status';
        sel.setAttribute('aria-label', `Status for ${f.n}`);
        ['Unchecked', 'In progress', 'Cleared'].forEach(st => {
          const opt = document.createElement('option'); opt.value = st; opt.textContent = st; sel.appendChild(opt);
        });
        row.appendChild(sel);

        const item = { sector: kinds[k].name, name: f.n, dist: f.d.toFixed(2), status: 'Unchecked' };
        sel.onchange = () => { item.status = sel.value; };
        currentBriefingItems.push(item);

        if (map) {
          L.circleMarker([f.la, f.lo], { radius: f.isBus ? 6 : 5, color: f.isBus ? '#d97706' : '#2563eb', fillOpacity: 0.85 }).bindTooltip(f.n).addTo(layer);
        }
      });
    });

    const btnRow = add(placesCard, 'div', '', 'btn-row');
    const copyBtn = add(btnRow, 'button', 'Copy Search Briefing', 'btn btn-secondary');
    const printBtn = add(btnRow, 'button', 'Print Briefing', 'btn btn-secondary');
    const toast = add(btnRow, 'span', '', 'toast');

    copyBtn.onclick = async () => {
      const lines = [
        `MISSING PERSON SEARCH BRIEFING (PROTOTYPE)`,
        `Category: ${cat} | LKP: ${lat.toFixed(5)}, ${lon.toFixed(5)}`,
        `Rings: ${r.map(([p, d]) => `${p}% <= ${d}km`).join(' | ')}`,
        '',
        'SECTOR CHECKLIST:'
      ];
      currentBriefingItems.forEach(i => lines.push(`[${i.status}] ${i.sector}: ${i.name} (${i.dist} km)`));
      try {
        await navigator.clipboard.writeText(lines.join('
'));
        toast.textContent = 'Briefing copied!';
        setTimeout(() => toast.textContent = '', 3000);
      } catch { toast.textContent = 'Copy blocked by browser.'; }
    };
    printBtn.onclick = () => window.print();
  } catch {
    status.textContent = 'All Overpass mirrors timed out or failed. Distance rings still apply.';
  }
  $('go').disabled = false;
};

/* --- VULNERABILITIES --- */
const vulnContainer = $('vuln-container');
vulnerabilities.forEach(v => {
  const card = add(vulnContainer, 'div', '', 'vuln-card');
  add(card, 'span', v.tag, 'vuln-tag');
  add(card, 'h3', v.title);
  add(card, 'p', v.desc);
  add(card, 'strong', 'Key Risks:');
  const ru = add(card, 'ul', ''); v.risks.forEach(r => add(ru, 'li', r));
  add(card, 'strong', 'Search & Approach:');
  const cu = add(card, 'ul', ''); v.chars.forEach(c => add(cu, 'li', c));
});

/* --- RISK GENERATOR WITH AUDIT RATIONALE --- */
function renderRiskChecks(list, containerId, group) {
  const wrap = $(containerId);
  list.forEach(f => {
    const lbl = document.createElement('label'); lbl.className = 'risk-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = f.id; cb.dataset.group = group; cb.dataset.label = f.label;
    const textDiv = document.createElement('div'); textDiv.className = 'risk-item-text';
    add(textDiv, 'strong', f.label); add(textDiv, 'span', f.note);
    lbl.appendChild(cb); lbl.appendChild(textDiv); wrap.appendChild(lbl);
  });
}
renderRiskChecks(highFactors, 'risk-high-list', 'high');
renderRiskChecks(modFactors, 'risk-mod-list', 'mod');

$('calc-risk').onclick = () => {
  const highChecked = [...document.querySelectorAll('input[data-group="high"]:checked')];
  const modChecked = [...document.querySelectorAll('input[data-group="mod"]:checked')];
  const result = evaluateRisk(highChecked.length, modChecked.length);
  const out = $('risk-output'); out.textContent = '';

  const box = add(out, 'div', '', `risk-result ${result.level}`);
  add(box, 'h3', result.title);
  add(box, 'p', result.desc);
  const ts = new Date().toLocaleString('en-GB');
  const note = $('risk-reviewer').value.trim();
  const triggers = [...highChecked, ...modChecked].map(el => el.dataset.label);
  add(box, 'p', `Audit Timestamp: ${ts}${note ? ' | Note: ' + note : ''}`);
  add(box, 'p', `Triggers Fired (${triggers.length}): ${triggers.length ? triggers.join('; ') : 'None'}`);
  const ul = add(box, 'ul', ''); result.actions.forEach(a => add(ul, 'li', a));
};
$('reset-risk').onclick = () => {
  document.querySelectorAll('#tab-risk input[type="checkbox"]').forEach(cb => cb.checked = false);
  $('risk-reviewer').value = '';
  $('risk-output').textContent = '';
};

/* --- PREVENTION INTERVIEW --- */
const intContainer = $('interview-container');
interviewSections.forEach(sec => {
  add(intContainer, 'h3', sec.title);
  sec.questions.forEach(q => {
    const block = add(intContainer, 'div', '', 'q-block');
    add(block, 'div', q.prompt, 'q-prompt');
    add(block, 'div', q.hint, 'q-hint');
    const ta = document.createElement('textarea'); ta.id = q.id; ta.placeholder = 'Enter notes here...';
    block.appendChild(ta);
  });
});
$('copy-interview').onclick = async () => {
  const lines = ['PREVENTION / RETURN HOME INTERVIEW SUMMARY (PROTOTYPE)', ''];
  interviewSections.forEach(sec => {
    lines.push(sec.title.toUpperCase());
    sec.questions.forEach(q => lines.push(`Q: ${q.prompt}
A: ${$(q.id).value.trim() || '[No response entered]'}
`));
  });
  try {
    await navigator.clipboard.writeText(lines.join('
'));
    $('copy-toast').textContent = 'Copied to clipboard!';
    setTimeout(() => $('copy-toast').textContent = '', 3000);
  } catch { $('copy-toast').textContent = 'Could not copy automatically.'; }
};
$('clear-interview').onclick = () => {
  document.querySelectorAll('#interview-container textarea').forEach(ta => ta.value = '');
  $('copy-toast').textContent = '';
};

/* --- LOCAL / SYNTHETIC CASE LOG --- */
const LOG_KEY = 'mp_planner_demo_log_v1';
function loadLog() {
  try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch { return []; }
}
function renderLog() {
  const items = loadLog();
  $('log-count').textContent = String(items.length);
  const tbody = $('log-tbody'); tbody.textContent = '';
  const counts = {};
  items.forEach(it => {
    counts[it.area] = (counts[it.area] || 0) + 1;
    const tr = document.createElement('tr');
    [it.ts, it.ref, it.area, it.risk, it.rhi].forEach(val => add(tr, 'td', val));
    tbody.appendChild(tr);
  });
  const topArea = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  $('log-stats').textContent = items.length
    ? `Total demo episodes: ${items.length}${topArea ? ` | Most frequent area: ${topArea[0]} (${topArea[1]})` : ''}`
    : 'No demo episodes logged yet.';
}
$('add-log-btn').onclick = () => {
  const items = loadLog();
  items.unshift({
    ts: new Date().toLocaleString('en-GB'),
    ref: $('log-ref').value.trim() || 'DEMO-001',
    area: $('log-area').value.trim() || 'Unspecified',
    risk: $('log-risk').value,
    rhi: $('log-rhi').value
  });
  localStorage.setItem(LOG_KEY, JSON.stringify(items));
  renderLog();
};
$('clear-log-btn').onclick = () => { localStorage.removeItem(LOG_KEY); renderLog(); };
renderLog();
