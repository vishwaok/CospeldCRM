/* Cospeld Driver — standalone mobile web app (installable PWA, ready to wrap as an APK).
   Porter / Amazon-delivery style: duty shift with attendance, job requests with timer, pickup → multi-stop delivery
   with OTP, photo proof, COD and failure reasons, optimised route on a live map, earnings, history and profile.
   Field actions are sent as small events, so the phone never overwrites office data. */
(function () {
  'use strict';
  const { $, $$, esc, uid, inr, avatar } = Cos;
  const IST = 19800000;
  const day = (t) => new Date((t || Date.now()) + IST).toISOString().slice(0, 10);
  const hm = (t) => (t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
  const me = () => Cos.user();
  const REASONS = ['Customer not available', 'Wrong / incomplete address', 'Customer refused', 'Shop / office closed', 'Package damaged', 'Customer asked to reschedule', 'Unsafe location', 'Other'];
  const S = { tab: 'home', pos: null, watch: null, ping: null, poll: null, map: null, layer: null, fitDone: false, routeCache: {}, offerSeen: {}, busy: false, sel: {}, offerHide: '' };

  /* ---------------- data ---------------- */
  async function refresh() {
    if (Cos.server) { try { const j = await (await fetch(Cos.base + '/api/db', { cache: 'no-store' })).json(); if (j && j.users) { Cos.db.users = j.users; Cos.db.dash = j.dash || Cos.db.dash; Cos.db.roster = j.roster || Cos.db.roster; Cos.db.meta = j.meta || Cos.db.meta; } } catch (e) { /* offline: keep last copy */ } }
    Cos.db.dash = Cos.db.dash || {}; Cos.db.dash.orders = Cos.db.dash.orders || []; Cos.db.dash.settings = Cos.db.dash.settings || {};
    await Cos.events.pull();
  }
  const num = (v) => { const n = typeof v === 'string' ? parseFloat(v) : v; return typeof n === 'number' && isFinite(n) && n !== 0 ? n : null; };
  const GC = (() => { try { return JSON.parse(localStorage.getItem('drv.geo') || '{}'); } catch (e) { return {}; } })();
  const gkey = (a) => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ');
  function withLL(p) { p.lat = num(p.lat); p.lng = num(p.lng); if (p.lat == null || p.lng == null) { p.lat = p.lng = null; const c = GC[gkey(p.addr)]; if (c && c[0] != null) { p.lat = c[0]; p.lng = c[1]; p.approx = true; } } return p; }
  let geoBusy = false;
  async function geocodeMissing(pts) {
    if (geoBusy) return false; const todo = [...new Set(pts.filter((p) => p.lat == null && p.addr && !(gkey(p.addr) in GC) && !/^pickup$/i.test(p.addr)).map((p) => gkey(p.addr)))].slice(0, 6); if (!todo.length) return false;
    geoBusy = true; let hit = false;
    for (const a of todo) { try { const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=' + encodeURIComponent(a)); const j = await r.json(); GC[a] = j && j[0] ? [+(+j[0].lat).toFixed(6), +(+j[0].lon).toFixed(6)] : [null, null]; if (j && j[0]) hit = true; } catch (e) { break; } await new Promise((r) => setTimeout(r, 1100)); }
    try { localStorage.setItem('drv.geo', JSON.stringify(GC)); } catch (e) { /* */ } geoBusy = false; return hit;
  }
  function stopsOf(o) {
    const out = [{ addr: o.drop, lat: o.dropLat, lng: o.dropLng, name: o.customer, phone: o.phone, cod: o.cod || 0, pay: o.pay || (o.cod ? 'Cash on delivery' : 'Prepaid'), inv: o.inv || '', amount: o.amount || 0, items: o.items || '' }];
    (o.stops || []).forEach((x) => { if (x && typeof x === 'object') { out.push(Object.assign({ addr: '', lat: null, lng: null, cod: 0, pay: 'Prepaid' }, x)); return; } const m = String(x).match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*(?:·\s*(.*))?$/); out.push(m ? { addr: m[3] || m[1] + ', ' + m[2], lat: +m[1], lng: +m[2] } : { addr: x, lat: null, lng: null }); });
    return out.map(withLL);
  }
  function merged(o) {
    const ev = Cos.events.of('dl').filter((e) => e.order === o.id && e.t >= (o.setAt || 0)).sort((a, b) => a.t - b.t);
    const x = Object.assign({}, o); if (ev.length) { const l = ev[ev.length - 1]; x.status = l.status; x.lastT = l.t; if (l.status === 'Delivered' || l.status === 'Failed') x.doneAt = l.t; if (l.cod != null) x.codCollected = l.cod; }
    x.pickedAt = (ev.find((e) => e.status === 'Picked up') || {}).t;
    const se = Cos.events.of('stop').filter((e) => e.order === o.id);
    x.stopsList = stopsOf(o).map((s, i) => { const r = se.filter((e) => e.i === i).sort((a, b) => b.t - a.t)[0]; return Object.assign(s, { i, res: r || null }); });
    return x;
  }
  const mine = () => { const u = me(); return (Cos.db.dash.orders || []).map(merged).filter((o) => o.driver === u.id); };
  const ACTIVE = ['Accepted', 'At pickup', 'Picked up'];
  const ttl = (o) => o.offerTtl || 60;
  const offerLeft = (o) => Math.max(0, ttl(o) - Math.floor((Date.now() - (o.offerAt || 0)) / 1000));
  const NEAR_KM = () => +(Cos.db.dash.settings.nearKm || 3);
  const MAX_JOBS = () => +(Cos.db.dash.settings.maxJobs || 5);
  function attToday() { const u = me(); return Cos.events.of('att').filter((e) => e.uid === u.id && day(e.t) === day()).sort((a, b) => a.t - b.t); }
  const lastAtt = () => { const u = me(); return Cos.events.of('att').filter((e) => e.uid === u.id).sort((a, b) => a.t - b.t).pop(); };
  const onDuty = () => { const l = lastAtt(); return !!(l && l.act === 'in' && Date.now() - l.t < 16 * 36e5); };
  const share = () => (Cos.db.dash.settings.driverShare != null ? Cos.db.dash.settings.driverShare : 80) / 100;
  const km = (a, b) => { if (!a || !b || a[0] == null || b[0] == null) return null; const R = 6371, t = Math.PI / 180, dLa = (b[0] - a[0]) * t, dLo = (b[1] - a[1]) * t; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

  /* ---------------- GPS ---------------- */
  function startGPS() {
    if (!navigator.geolocation || S.watch != null) return;
    S.watch = navigator.geolocation.watchPosition((p) => { S.pos = { lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy), speed: p.coords.speed }; updateGpsBadge(); if ((S.tab === 'route' || S.job) && Date.now() - (S.lastDraw || 0) > 15000) drawMapLayers(); }, () => { updateGpsBadge(true); }, { enableHighAccuracy: true, maximumAge: 8000, timeout: 20000 });
    clearInterval(S.ping); S.ping = setInterval(sendPing, 12000); setTimeout(sendPing, 1500);
  }
  function stopGPS() { if (S.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(S.watch); S.watch = null; clearInterval(S.ping); S.ping = null; }
  function curStatus() { if (!onDuty()) return 'off'; const a = mine().filter((o) => ACTIVE.includes(o.status)); if (!a.length) return 'free'; return a.some((o) => o.status === 'Picked up') ? 'delivering' : 'busy'; }
  function sendPing(st) { const a = mine().find((o) => ACTIVE.includes(o.status)); Cos.live.ping(Object.assign({ status: st || curStatus(), task: a ? a.no : '' }, S.pos || {})); }
  function updateGpsBadge(err) { const b = $('#gpsb'); if (!b) return; const weak = S.pos && S.pos.acc > 500; b.className = 'sl-gps ' + (S.pos && !weak ? 'ok' : err || weak ? 'bad' : ''); b.innerHTML = (S.pos ? (weak ? 'Weak GPS' : 'GPS ±' + S.pos.acc + 'm') : err ? 'GPS off' : 'GPS –'); b.title = weak ? 'Turn on precise location on the phone' : err ? 'Allow location for this app' : ''; }
  const geoOnce = () => (S.pos ? Promise.resolve(S.pos) : (Cos.geo ? Cos.geo(6000) : Promise.resolve(null)));

  /* ---------------- photo proof ---------------- */
  /* Camera only: live camera when the browser allows it (https / localhost); otherwise the phone camera app
     via capture="environment". Gallery pictures are refused (a fresh photo must be less than 2 minutes old). */
  const shrink = (src, w, h) => new Promise((res) => { const sc = Math.min(1, 1280 / Math.max(w, h)); const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc); const g = c.getContext('2d'); g.drawImage(src, 0, 0, c.width, c.height); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, c.height - 30, c.width, 30); g.fillStyle = '#fff'; g.font = '600 14px Inter, sans-serif'; g.fillText(new Date().toLocaleString('en-IN') + (S.pos ? '  ·  ' + S.pos.lat + ', ' + S.pos.lng : ''), 10, c.height - 10); c.toBlob((bl) => res(bl), 'image/jpeg', 0.75); });
  function cameraFile() {
    return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment'); i.onchange = async () => { const f = i.files[0]; if (!f) return res(null); if (f.lastModified && Date.now() - f.lastModified > 120000) { Cos.toast('Please take a new photo with the camera — gallery photos are not accepted', null, 'error'); return res(null); } try { const img = await createImageBitmap(f); res(await shrink(img, img.width, img.height)); } catch (e) { res(f); } }; i.click(); });
  }
  function takePhoto() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return cameraFile();
    return new Promise((res) => {
      let stream = null, done = false; const fin = (v) => { if (done) return; done = true; if (stream) stream.getTracks().forEach((t) => t.stop()); ov.remove(); res(v); };
      const ov = document.createElement('div'); ov.className = 'd-cam'; ov.innerHTML = `<video playsinline autoplay muted></video><div class="d-cam-bar"><button class="btn lg" data-c="x">Cancel</button><button class="d-shutter" data-c="snap" aria-label="Take photo"></button><span></span></div><p class="d-cam-msg">Opening camera…</p>`;
      document.body.appendChild(ov); const v = ov.querySelector('video');
      ov.querySelector('[data-c="x"]').onclick = () => fin(null);
      ov.querySelector('[data-c="snap"]').onclick = async () => { if (!v.videoWidth) return; fin(await shrink(v, v.videoWidth, v.videoHeight)); };
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false })
        .then((st) => { stream = st; v.srcObject = st; ov.querySelector('.d-cam-msg').textContent = ''; })
        .catch(() => { fin(undefined); });
    }).then((r) => (r === undefined ? cameraFile() : r));
  }
  async function savePhoto(blob, tag) { if (!blob) return null; const id = 'pod-' + tag + '-' + Date.now().toString(36) + '.jpg'; await Cos.files.put(id, blob, 'image/jpeg'); return id; }

  /* ---------------- actions ---------------- */
  async function post(o, status, extra) { const g = await geoOnce(); await Cos.events.post(Object.assign({ kind: 'dl', order: o.id, status, lat: g ? g.lat : null, lng: g ? g.lng : null }, extra || {})); }
  async function act(fn) { if (S.busy) { render(); return; } S.busy = true; try { await fn(); } catch (e) { Cos.toast(e.message, null, 'error'); } S.busy = false; await refresh(); render(); }
  function sheet(title, body, okLabel, onOk, danger) {
    return new Promise((res) => { let done = false; Cos.modal({ title, body, foot: `<button class="btn" data-x>Back</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(okLabel)}</button>`, onOk: async (m) => { const r = await onOk(m); done = true; res(r === undefined ? true : r); }, onClose: () => { if (!done) res(null); } }); });
  }
  function deliverStop(o, s) {
    const isMain = s.i === 0; const codDue = s.cod || 0; let photo = null;
    setTimeout(() => { const b = $('#dP'); if (b) b.onclick = async () => { photo = await takePhoto(); if (photo) { $('#dPv').innerHTML = `<img src="${URL.createObjectURL(photo)}" class="d-podimg" alt="Delivery photo">`; b.innerHTML = icon('camera', 15) + ' Retake photo'; b.classList.remove('primary'); } }; }, 80);
    return sheet('Deliver stop ' + (s.i + 1), `<p class="small"><b>${esc(s.name || o.customer)}</b><br>${esc(s.addr)}</p>
      ${false ? `<label class="field mt-8"><span>Delivery OTP from customer</span><input class="input d-otp" id="dO" inputmode="numeric" maxlength="4" placeholder="• • • •" autocomplete="one-time-code"></label>` : ''}
      ${s.inv || s.amount ? `<div class="d-bill mt-8"><span>${icon('receipt', 13)} Bill ${esc(s.inv || '')}</span><b>${s.amount ? inr(s.amount, 0) : ''}</b></div>` : ''}<div ${codDue ? '' : 'hidden'}><label class="field mt-8"><span>Payment</span><select class="select" id="dM">${['Cash on delivery', 'UPI', 'Card', 'Prepaid', 'Credit (pay later)'].map((x) => `<option ${x === s.pay ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="field mt-8"><span>Amount collected ₹${codDue ? ' (due ' + inr(codDue, 0) + ')' : ''}</span><input class="input" type="number" inputmode="decimal" id="dC" value="${codDue}"></label></div>
      <label class="field mt-8"><span>Received by (optional)</span><input class="input" id="dR" placeholder="Name or ‘Left with security’"></label>
      <button type="button" class="btn primary block lg mt-16" id="dP">${icon('camera', 15)} Photo of delivery location (required)</button><div id="dPv" class="mt-8"></div>`, 'Mark delivered',
    async (m) => {
      if (false && $('#dO', m).value.trim() !== o.otp) throw new Error('OTP does not match. Ask the customer to check their message.');
      if (!photo) throw new Error('Take a photo of the delivery location first — it is sent to the office and the customer.');
      const pid = await savePhoto(photo, o.no); const g = await geoOnce();
      await Cos.events.post({ kind: 'stop', order: o.id, i: s.i, outcome: 'delivered', pay: $('#dM', m).value, cod: /Prepaid|Credit/.test($('#dM', m).value) ? 0 : +$('#dC', m).value || 0, recv: $('#dR', m).value.trim(), photo: pid, lat: g ? g.lat : null, lng: g ? g.lng : null });
    }).then(async (ok) => { if (ok) { Cos.toast('Stop ' + (s.i + 1) + ' delivered', 'check-circle'); await finishIfDone(o); } return ok; });
  }
  function failStop(o, s) {
    let photo = null;
    const p = sheet('Could not deliver stop ' + (s.i + 1), `<p class="small muted">${esc(s.addr)}</p><div class="col mt-8" style="gap:6px" id="fR">${REASONS.map((r, k) => `<label class="d-radio"><input type="radio" name="fr" value="${esc(r)}" ${k === 0 ? 'checked' : ''}> ${esc(r)}</label>`).join('')}</div><label class="field mt-8"><span>Note</span><input class="input" id="fN" placeholder="Optional"></label><button type="button" class="btn block mt-8" id="fP">${icon('image', 15)} Photo of location (optional)</button>`, 'Report failed',
      async (m) => { const reason = ($('[name="fr"]:checked', m) || {}).value || 'Other'; const pid = await savePhoto(photo, o.no + '-f'); const g = await geoOnce(); await Cos.events.post({ kind: 'stop', order: o.id, i: s.i, outcome: 'failed', reason, note: $('#fN', m).value.trim(), photo: pid, lat: g ? g.lat : null, lng: g ? g.lng : null }); }, true);
    setTimeout(() => { const b = $('#fP'); if (b) b.onclick = async () => { photo = await takePhoto(); if (photo) b.innerHTML = icon('check', 15) + ' Photo added'; }; }, 80);
    return p.then(async (ok) => { if (ok) await finishIfDone(o); return ok; });
  }
  async function finishIfDone(o0) {
    await Cos.events.pull(); const o = merged(Cos.db.dash.orders.find((x) => x.id === o0.id));
    if (!o.stopsList.every((s) => s.res)) return;
    const okN = o.stopsList.filter((s) => s.res.outcome === 'delivered').length; const cod = o.stopsList.reduce((a, s) => a + (s.res.cod || 0), 0);
    await post(o, okN ? 'Delivered' : 'Failed', { cod, note: okN === o.stopsList.length ? 'All stops delivered' : okN + '/' + o.stopsList.length + ' stops delivered' });
    const ph = (o.stopsList.find((s) => s.res && s.res.photo) || {}).res; await note(o, okN ? 'check-circle' : 'alert-triangle', o.no + (okN ? ' delivered' : ' could not be delivered'), (o.customer || '') + ' · ' + (okN === o.stopsList.length ? 'all stops delivered' : okN + '/' + o.stopsList.length + ' stops') + ' · by ' + me().name, ph ? ph.photo : '');
    Cos.toast(o.no + (okN ? ' completed — office & customer notified' : ' marked failed'), 'truck'); sendPing();
  }

  function note(o, ic, title, body, photo) { return Cos.events.post({ kind: 'note', to: 'all', order: o.id, no: o.no, driver: me().id, icon: ic, title, body, photo: photo || '' }); }
  function myNotes() { const u = me(); const ids = new Set(mine().map((o) => o.id)); return Cos.events.of('note').filter((e) => e.to === 'all' && (ids.has(e.order) || e.to === u.id)).sort((a, b) => b.t - a.t).slice(0, 60); }
  function noteSeen() { try { return +localStorage.getItem('drv.noteSeen') || 0; } catch (e) { return 0; } }
  function showNotes() {
    const n = myNotes(); try { localStorage.setItem('drv.noteSeen', String(Date.now())); } catch (e) { /* */ }
    Cos.modal({ title: 'Notifications', body: n.length ? `<div class="d-notes">${n.map((e) => `<div class="d-note">${icon(e.icon || 'bell', 16)}<div class="grow"><b class="small">${esc(e.title)}</b><div class="xs muted">${esc(e.body || '')} · ${hm(e.t)}</div>${e.photo ? `<img loading="lazy" src="${Cos.base}/api/files/${encodeURIComponent(e.photo)}" alt="Delivery photo">` : ''}</div></div>`).join('')}</div>` : '<p class="small muted">No notifications yet.</p>', foot: '<button class="btn primary" data-x>Close</button>' });
    render();
  }

  /* ---------------- route planning (nearest-next) ---------------- */
  function gigHours(arr) { arr = arr.slice().sort((a, b) => a.t - b.t); let h = 0, st = null; arr.forEach((e) => { if (e.act === 'in' && st == null) st = e.t; if (e.act === 'out' && st != null) { h += e.t - st; st = null; } }); if (st != null) h += Date.now() - st; return h / 36e5; }
  function routeStops() {
    const act = mine().filter((o) => (S.job ? o.id === S.job && !['Delivered', 'Failed', 'Rejected', 'Cancelled'].includes(o.status) : ACTIVE.includes(o.status))); const hub = Cos.db.dash.settings.hub || [];
    const pend = [];
    act.forEach((o) => { const picked = o.status === 'Picked up'; if (!picked) pend.push(withLL({ kind: 'pickup', o, addr: o.pickup || 'Pickup', lat: o.pickLat != null ? o.pickLat : hub[0], lng: o.pickLng != null ? o.pickLng : hub[1] })); o.stopsList.filter((s) => !s.res).forEach((s) => pend.push(Object.assign({ kind: 'drop', o, after: !picked }, s))); });
    if (!S.optimise) return pend;
    let cur = S.pos ? [S.pos.lat, S.pos.lng] : null; const out = [], left = pend.slice(); const done = new Set();
    while (left.length) { let bi = -1, bd = Infinity; left.forEach((p, i) => { if (p.kind === 'drop' && p.after && !done.has(p.o.id)) return; const d = p.lat != null && cur ? km(cur, [p.lat, p.lng]) : 9e9 + i; if (d < bd) { bd = d; bi = i; } }); if (bi < 0) bi = 0; const n = left.splice(bi, 1)[0]; out.push(n); if (n.kind === 'pickup') done.add(n.o.id); if (n.lat != null) cur = [n.lat, n.lng]; }
    return out;
  }
  const navUrl = (p) => { const la = num(p.lat), ln = num(p.lng); return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(la != null && ln != null && !p.approx ? la + ',' + ln : (p.addr || (la + ',' + ln))); };
  function navAll(list) { const pts = list.filter((p) => num(p.lat) != null || p.addr); if (!pts.length) return; const last = pts[pts.length - 1]; const wp = pts.slice(0, -1).slice(0, 9).map((p) => (num(p.lat) != null && !p.approx ? p.lat + ',' + p.lng : p.addr)).join('|'); window.open(navUrl(last) + (wp ? '&waypoints=' + encodeURIComponent(wp) : ''), '_blank'); }

  /* ---------------- map ---------------- */
  let LP = null;
  function leaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (LP) return LP;
    LP = new Promise((res, rej) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(c); const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; s.onload = () => res(window.L); s.onerror = () => { LP = null; rej(new Error('offline')); }; document.head.appendChild(s); setTimeout(() => rej(new Error('timeout')), 9000); });
    return LP;
  }
  const pin = (L, txt, cls) => L.divIcon({ className: 'd-pin ' + cls, html: `<span><b>${txt}</b></span>`, iconSize: [30, 38], iconAnchor: [15, 36], popupAnchor: [0, -32] });
  async function ensureMap() {
    const box = $('#dmap'); if (!box) return false;
    if (S.map && S.map.getContainer() === box) return true;
    try {
      const L = await leaflet(); if (S.map) { try { S.map.remove(); } catch (e) { /* */ } }
      const c = S.pos || (Cos.db.dash.settings.hub ? { lat: Cos.db.dash.settings.hub[0], lng: Cos.db.dash.settings.hub[1] } : { lat: 13.0827, lng: 80.2707 });
      S.map = L.map(box, { zoomControl: false, attributionControl: true }).setView([c.lat, c.lng], 13);
      const dark = document.documentElement.dataset.theme === 'dark';
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abc', attribution: '© OpenStreetMap' }).addTo(S.map); if (dark) box.classList.add('d-dark');
      L.control.zoom({ position: 'bottomright' }).addTo(S.map);
      S.layer = L.layerGroup().addTo(S.map); S.fitDone = false; return true;
    } catch (e) { box.innerHTML = `<div class="d-mapoff">${icon('map', 26)}<p>Map needs internet. Use the stop list and Navigate buttons below.</p></div>`; return false; }
  }
  async function roadRoute(pts) {
    const key = pts.map((p) => p.map((v) => (+v).toFixed(3)).join(',')).join(';'); if (S.routeCache[key]) return S.routeCache[key];
    try { const r = await fetch('https://router.project-osrm.org/route/v1/driving/' + pts.map((p) => p[1] + ',' + p[0]).join(';') + '?overview=full&geometries=geojson'); const j = await r.json(); const rt = j.routes && j.routes[0]; const out = rt ? { line: rt.geometry.coordinates.map((c) => [c[1], c[0]]), km: rt.distance / 1000, min: rt.duration / 60 } : null; S.routeCache[key] = out; return out; } catch (e) { return null; }
  }
  async function drawMapLayers() {
    if (!(await ensureMap())) return; S.lastDraw = Date.now(); const L = window.L; S.layer.clearLayers();
    const list = routeStops(); const pts = [];
    geocodeMissing(list).then((hit) => { if (hit && (S.tab === 'route' || S.job)) { S.fitDone = false; render(); } });
    if (S.pos) { L.marker([S.pos.lat, S.pos.lng], { icon: L.divIcon({ className: 'd-me', html: '<i></i>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(S.layer); L.circle([S.pos.lat, S.pos.lng], { radius: Math.min(S.pos.acc || 30, 400), color: '#0969DA', weight: 1, fillOpacity: 0.08 }).addTo(S.layer); if (S.pos.acc < 2000) pts.push([S.pos.lat, S.pos.lng]); }
    let dn = 0; list.forEach((p) => { if (p.kind === 'drop') dn++; const lab = p.kind === 'pickup' ? 'P' : dn; if (p.lat == null) return; L.marker([p.lat, p.lng], { icon: pin(L, lab, p.kind + (p.after ? ' later' : '')) }).bindPopup(`<b>${esc(p.kind === 'pickup' ? 'Pickup · ' + p.o.no : p.o.no + ' · stop ' + (p.i + 1))}</b><br>${esc(p.addr)}${p.approx ? '<br><i>Approximate (from address)</i>' : ''}<br><a target="_blank" rel="noopener" href="${navUrl(p)}">Navigate</a>`).addTo(S.layer); pts.push([p.lat, p.lng]); });
    mine().filter((o) => o.status === 'Picked up').forEach((o) => o.stopsList.filter((s) => s.res && s.lat != null).forEach((s) => L.marker([s.lat, s.lng], { icon: pin(L, s.res.outcome === 'delivered' ? '✓' : '!', s.res.outcome) }).addTo(S.layer)));
    if (pts.length > 1) { L.polyline(pts, { color: '#1f883d', weight: 3, opacity: 0.35, dashArray: '6 8' }).addTo(S.layer); const rr = await roadRoute(pts.slice(0, 12)); if (rr && S.layer) { L.polyline(rr.line, { color: '#1f883d', weight: 5, opacity: 0.85 }).addTo(S.layer); const e = $('#rteta'); if (e) e.textContent = rr.km.toFixed(1) + ' km · ~' + Math.round(rr.min) + ' min by road'; } }
    if (!S.fitDone && pts.length) { S.map.fitBounds(pts, { padding: [50, 50], maxZoom: 16 }); S.fitDone = true; }
    setTimeout(() => S.map && S.map.invalidateSize(), 60);
  }

  /* ---------------- screens ---------------- */
  function login() {
    const drivers = Cos.db.users.filter((u) => u.role === 'driver' && u.active !== false).slice(0, 6);
    $('#root').innerHTML = `<div class="d-login"><div class="d-hero"><span class="d-logo">${icon('truck', 28)}</span><h1>Cospeld Driver</h1><p>${esc((Cos.db.meta.company || {}).name || Cos.db.meta.workspace || 'Delivery partner app')}</p></div>
      <div class="d-card">${drivers.length ? `<div class="d-pick">${drivers.map((u) => `<button data-u="${esc(u.username)}">${avatar(u.name)}<span>${esc(u.name.split(' ')[0])}</span></button>`).join('')}</div>` : ''}
        <form id="dlf" class="col" style="gap:12px"><label class="field"><span>Username</span><input class="input" id="lu" autocomplete="username" autocapitalize="off" required></label><label class="field"><span>Password</span><input class="input" id="lp" type="password" autocomplete="current-password" required></label><button class="btn primary lg block" type="submit">${icon('log-in', 16)} Sign in</button></form>
        <button class="btn block mt-8" id="dsu">${icon('user-plus', 15)} New driver? Sign up</button>
        ${Cos.server && !Cos.base ? '' : `<details class="mt-16" ${Cos.server ? '' : 'open'}><summary class="xs muted">Server address ${Cos.server ? '· connected' : '· not connected'}</summary><div class="row mt-8" style="gap:6px"><input class="input grow" id="srv" type="url" placeholder="https://your-cospeld-site.com" value="${esc(Cos.base)}"><button class="btn" id="srvS">Save</button></div><p class="xs muted mt-4">Enter your company's Cospeld server address so you receive deliveries.</p></details>`}</div></div>`;
    $$('[data-u]').forEach((b) => b.onclick = () => { $('#lu').value = b.dataset.u; $('#lp').focus(); $$('[data-u]').forEach((x) => x.classList.toggle('on', x === b)); });
    $('#dlf').onsubmit = async (e) => { e.preventDefault(); try { const u = await Cos.login($('#lu').value, $('#lp').value, true); if (u.role !== 'driver') { Cos.logout(); throw new Error('This app is only for drivers. Staff sign in to the Cospeld app.'); } boot2(); } catch (err) { Cos.toast(err.message, null, 'error'); } };
    if ($('#srvS')) $('#srvS').onclick = async () => { const u = $('#srv').value.trim().replace(/\/$/, ''); if (u && !/^https?:\/\/[^\s"'<>]+$/.test(u)) return Cos.toast('Start the address with https://', null, 'error'); if (u) { try { const r = await fetch(u + '/api/health', { cache: 'no-store' }); if (!r.ok) throw 0; await r.json(); } catch (e) { return Cos.toast('Could not reach that server', null, 'error'); } } try { if (u) localStorage.setItem('cos.server', u); else localStorage.removeItem('cos.server'); } catch (e) { /* */ } location.reload(); };
    $('#dsu').onclick = () => Cos.modal({ title: 'Become a delivery partner', ok: 'Send for approval', body: `<p class="small muted">Your admin approves the account before you can sign in.</p><div class="form-grid mt-8"><label class="field"><span>Full name *</span><input class="input" id="sN"></label><label class="field"><span>Phone *</span><input class="input" id="sP" inputmode="tel"></label><label class="field"><span>Username *</span><input class="input" id="sU" autocapitalize="off"></label><label class="field"><span>Password *</span><input class="input" type="password" id="sW"></label><label class="field"><span>Vehicle</span><select class="select" id="sV"><option>Bike</option><option>3-wheeler</option><option>Tata Ace / mini truck</option><option>Pickup 8 ft</option><option>Truck 14 ft</option></select></label><label class="field"><span>Vehicle number</span><input class="input" id="sVN"></label><label class="field wide"><span>Driving licence no.</span><input class="input" id="sL"></label></div>`,
      onOk: async (m) => { const v = (k) => $(k, m).value.trim(); if (!v('#sN') || !v('#sP') || !v('#sU') || $('#sW', m).value.length < 4) throw new Error('Fill name, phone, username and a 4+ character password'); if (Cos.db.users.some((x) => x.username.toLowerCase() === v('#sU').toLowerCase())) throw new Error('Username already taken'); await Cos.events.post({ kind: 'signup', name: v('#sN'), phone: v('#sP'), username: v('#sU'), pass: await Cos.hash($('#sW', m).value), vehicle: v('#sV'), vno: v('#sVN'), licence: v('#sL') }); Cos.toast('Sent! You can sign in after your admin approves.', 'check-circle'); } });
  }

  /* ================= screens (Swiftlane-style layout) ================= */
  const STC = { Assigned: '#8250df', Offered: '#bf8700', Accepted: '#0969da', 'At pickup': '#0969da', 'Picked up': '#bc4c00', Delivered: '#1a7f37', Failed: '#cf222e', Rejected: '#8c959f', Cancelled: '#8c959f' };
  const badgeC = (s) => ({ Assigned: 'pu', Offered: 'y', Accepted: 'b', 'At pickup': 'b', 'Picked up': 'o', Delivered: 'g', Failed: 'r' }[s] || 'n');
  const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
  const nearKm = () => { try { const v = +localStorage.getItem('drv.near'); if (v > 0) return v; } catch (e) { /* */ } return NEAR_KM(); };
  const myPos = (list) => { const a = list.find((x) => ACTIVE.includes(x.status) && x.dropLat != null); return S.pos ? [S.pos.lat, S.pos.lng] : a ? [a.dropLat, a.dropLng] : Cos.db.dash.settings.hub; };
  const distOf = (o, base) => { const pk = o.pickLat != null ? [o.pickLat, o.pickLng] : Cos.db.dash.settings.hub; const ds = [km(base, pk), km(base, o.dropLat != null ? [o.dropLat, o.dropLng] : null)].filter((v) => v != null); return ds.length ? Math.min.apply(null, ds) : null; };
  const pendingOf = (list) => list.filter((x) => (x.status === 'Offered' && offerLeft(x) > 0) || x.status === 'Assigned');
  const collectOf = (o) => o.stopsList.filter((s) => !s.res).reduce((a, s) => a + (s.cod || 0), 0);

  async function setDuty(goingOn) {
    const u = me();
    if (!goingOn && mine().some((o) => ACTIVE.includes(o.status)) && !(await Cos.confirm('Go off duty?', 'You still have active deliveries.', 'Check out', false))) return;
    const g = await geoOnce(); await Cos.events.post({ kind: 'att', uid: u.id, act: goingOn ? 'in' : 'out', lat: g ? g.lat : null, lng: g ? g.lng : null });
    if (goingOn) { startGPS(); sendPing('free'); wake(true); Cos.toast('You are on duty — attendance marked', 'check-circle'); } else { sendPing('off'); stopGPS(); wake(false); Cos.toast('Checked out. Good work today!', 'log-out'); }
  }
  /* keep the screen awake while on duty (optional) */
  async function wake(on) { try { if (on && localStorage.getItem('drv.wake') === '1' && navigator.wakeLock && !S.wl) { S.wl = await navigator.wakeLock.request('screen'); S.wl.addEventListener('release', () => { S.wl = null; }); } else if (!on && S.wl) { await S.wl.release(); S.wl = null; } } catch (e) { /* not supported */ } }

  function shell() {
    $('#root').innerHTML = `<div class="sl-app"><main class="sl-main" id="dmain"></main><div id="offer"></div>
      <nav class="sl-nav">${[['home', 'list', 'Orders'], ['route', 'map', 'Map'], ['gig', 'briefcase', 'Gig'], ['me', 'user', 'Profile']].map(([k, ic, l]) => `<button data-tab="${k}">${icon(ic, 21)}<span>${l}</span><em data-badge="${k}"></em></button>`).join('')}</nav></div>`;
    $$('[data-tab]').forEach((b) => b.onclick = () => { S.tab = b.dataset.tab; S.job = null; S.fitDone = false; render(); });
  }

  /* ---- orders ---- */
  function stopLine(s, o, showRes) {
    const r = showRes && s.res;
    return `<div class="sl-tl-i ${r ? (r.outcome === 'delivered' ? 'ok' : 'bad') : ''}"><b>${s.i + 1}.</b> ${esc(s.name || o.customer || 'Stop ' + (s.i + 1))}${s.cod && !r ? ` <span class="sl-chip y">COD ${inr(s.cod, 0)}</span>` : ''}${r ? ` <span class="sl-chip ${r.outcome === 'delivered' ? 'g' : 'r'}">${r.outcome === 'delivered' ? 'Delivered ' + hm(r.t) : esc(r.reason || 'Failed')}</span>` : ''}<div class="sl-addr">${esc(s.addr || '')}</div></div>`;
  }
  function card(o, base) {
    const pend = o.status === 'Assigned' || o.status === 'Offered'; const act = ACTIVE.includes(o.status);
    const d = pend && S.pos ? distOf(o, base) : null; const done = o.stopsList.filter((s) => s.res).length; const coll = collectOf(o);
    const cta = o.status === 'Accepted' ? 'Go to pickup' : o.status === 'At pickup' ? 'Confirm pickup' : o.status === 'Picked up' ? 'Continue · ' + (o.stopsList.length - done) + ' drop' + (o.stopsList.length - done === 1 ? '' : 's') + ' left' : '';
    return `<article class="sl-card ${S.sel[o.id] ? 'sel' : ''}" style="--c:${STC[o.status] || '#8c959f'}" data-open="${o.id}">
      <div class="sl-card-h">${pend ? `<input type="checkbox" class="sl-ck" data-ck="${o.id}" ${S.sel[o.id] ? 'checked' : ''} aria-label="Select ${esc(o.no)}">` : ''}<div class="grow" style="min-width:0"><b class="sl-code">${esc(o.no)}</b>${o.inv ? `<span class="sl-sub"> · ${esc(o.inv)}</span>` : ''}<div class="sl-sub ellipsis">${esc(o.customer || '')}${o.vehicle ? ' · ' + esc(o.vehicle) : ''}</div></div><span class="sl-badge ${badgeC(o.status)}">${esc(o.status === 'Offered' ? 'New · ' + Math.ceil(offerLeft(o) / 60) + ' min' : o.status)}</span></div>
      <div class="sl-tl"><div class="sl-tl-i p"><b>Pickup</b> · ${esc(o.pickup || 'Office')}${o.items ? `<div class="sl-addr">${icon('package', 11)} ${esc(o.items)}</div>` : ''}</div>${o.stopsList.map((s) => stopLine(s, o, true)).join('')}</div>
      <div class="sl-card-f"><span>${icon('map-pin', 13)} ${o.stopsList.length} drop${o.stopsList.length === 1 ? '' : 's'} · ${done} done${d != null ? ' · ' + d.toFixed(1) + ' km away' : ''}</span>${coll ? `<b>Collect ${inr(coll, 0)}</b>` : (() => { const got = o.stopsList.reduce((a, s) => a + ((s.res && s.res.cod) || 0), 0); return got ? `<b>Collected ${inr(got, 0)}</b>` : `<b class="sl-muted">${done ? 'No cash' : 'Prepaid'}</b>`; })()}</div>
      ${pend ? `<div class="sl-acts"><button class="sl-btn" data-a="reject" data-o="${o.id}">${icon('x', 16)} Reject</button><button class="sl-btn pri" data-a="accept" data-o="${o.id}">${icon('check', 16)} Accept</button></div>` : act ? `<div class="sl-acts"><button class="sl-btn pri" data-open="${o.id}">${icon('navigation', 15)} ${esc(cta)}</button></div>` : ''}
    </article>`;
  }
  function homeTab(list) {
    const u = me(); const duty = onDuty(); const att = attToday(); const fi = att.find((e) => e.act === 'in');
    const pend = pendingOf(list); const act = list.filter((o) => ACTIVE.includes(o.status));
    const doneT = list.filter((o) => (o.status === 'Delivered' || o.status === 'Failed') && day(o.doneAt) === day());
    const kmT = doneT.reduce((a, o) => a + (o.km || 0), 0) + act.filter((o) => o.status === 'Picked up').reduce((a, o) => a + (o.km || 0), 0) * 0;
    const dropsT = Cos.events.of('stop').filter((x) => x.by === u.id && x.outcome === 'delivered' && day(x.t) === day()).length;
    const base = myPos(list); const sub = S.sub || 'active';
    const history = list.filter((o) => o.status === 'Delivered' || o.status === 'Failed').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 40);
    const nSel = Object.keys(S.sel).length; const nearN = pend.filter((o) => { const d = distOf(o, base); return d != null && d <= nearKm(); }).length;
    const rows = pend.slice().sort((a, b) => (distOf(a, base) ?? 999) - (distOf(b, base) ?? 999));
    return `<header class="sl-head"><div class="sl-row"><div style="min-width:0"><small>${greet()}</small><h1 class="ellipsis">${esc(u.name)}</h1></div><div class="sl-row" style="gap:6px"><span class="sl-gps" id="gpsb">GPS</span><button class="sl-ib" id="chatB" data-kite-badge aria-label="Messages">${icon('message-circle', 19)}</button><button class="sl-ib" id="bellB" aria-label="Notifications">${icon('bell', 19)}<em id="bellN"></em></button></div></div>
        <div class="sl-duty ${duty ? 'on' : ''}"><div class="grow"><b>${duty ? 'You are on duty' : 'You are off duty'}</b><small>${duty ? 'Checked in ' + hm(fi ? fi.t : (lastAtt() || {}).t) + ' · ' + gigHours(att.length ? att : [lastAtt()]).toFixed(1) + ' h online' : 'Check-in to start your day'}</small></div><button class="sl-sw ${duty ? 'on' : ''}" id="dutySw" role="switch" aria-checked="${duty}" aria-label="On duty"></button></div>
        <div class="sl-kpi"><div><b>${act.length + pend.length}</b><span>Active</span></div><div><b>${dropsT}</b><span>Delivered</span></div><div><b>${gigHours(att.length ? att : []).toFixed(1)}h</b><span>On duty</span></div><div><b>${kmT ? kmT.toFixed(0) : 0}</b><span>KM today</span></div></div>
        ${!window.isSecureContext && !window.Capacitor ? `<p class="sl-warn">${icon('alert-triangle', 12)} Live GPS needs the driver app or an https link.</p>` : ''}</header>
      <div class="sl-body"><div class="sl-tabs"><button data-sub="active" class="${sub === 'active' ? 'on' : ''}">Active${act.length + pend.length ? ' (' + (act.length + pend.length) + ')' : ''}</button><button data-sub="done" class="${sub === 'done' ? 'on' : ''}">Completed</button></div>
      ${sub === 'done' ? (history.map((o) => card(o, base)).join('') || `<div class="sl-empty">${icon('check-circle', 30)}<p>No completed orders yet</p></div>`) : `
        ${pend.length ? `<div class="sl-selbar"><div><b>${pend.length} new order${pend.length === 1 ? '' : 's'}</b> · <span id="selN">${nSel}</span> selected</div>${nSel ? `<div class="sl-acts"><button class="sl-btn" data-brej>${icon('x', 15)} Reject ${nSel}</button><button class="sl-btn pri" data-bacc>${icon('check', 15)} Accept ${nSel}</button></div>` : `<div class="sl-acts"><button class="sl-btn" data-ball>Select all</button><button class="sl-btn blue" data-bnear ${nearN ? '' : 'disabled'}>${icon('crosshair', 15)} Nearby${nearN ? ' (' + nearN + ')' : ''}</button></div>`}</div>` : ''}
        ${act.map((o) => card(o, base)).join('')}${rows.map((o) => card(o, base)).join('')}
        ${!act.length && !pend.length ? `<div class="sl-empty">${duty ? `<span class="d-pulse"></span><p><b>Waiting for orders…</b><br>Keep the app open. New orders ring.</p>` : `${icon('truck', 30)}<p>Turn on duty to receive orders</p>`}</div>` : ''}`}</div>`;
  }

  /* ---- job detail: full map + bottom sheet with swipe-to-confirm ---- */
  function slider(label, a, oid, i, cls) { return `<div class="sl-slide ${cls || ''}" data-sa="${a}" data-o="${oid}" ${i != null ? `data-i="${i}"` : ''} tabindex="0" role="button" aria-label="${esc(label)}"><span class="sl-knob">${icon('arrow-right', 20)}</span><em>${esc(label)}</em></div>`; }
  function jobSheet(o) {
    const next = o.stopsList.find((s) => !s.res); const picked = o.status === 'Picked up'; const hub = Cos.db.dash.settings.hub || [];
    const tgt = !picked && ACTIVE.includes(o.status) ? { name: 'Pickup', addr: o.pickup || 'Office', lat: o.pickLat != null ? o.pickLat : hub[0], lng: o.pickLng != null ? o.pickLng : hub[1], phone: '' } : next;
    const phone = tgt && (tgt.phone || (tgt.i === 0 ? o.phone : '')) || o.phone;
    const wa = phone ? 'https://wa.me/' + String(phone).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1') : '';
    let step = '';
    if (o.status === 'Assigned' || o.status === 'Offered') step = `<div class="sl-acts mt"><button class="sl-btn" data-a="reject" data-o="${o.id}">${icon('x', 16)} Reject</button><button class="sl-btn pri" data-a="accept" data-o="${o.id}">${icon('check', 16)} Accept</button></div>`;
    else if (o.status === 'Accepted') step = slider('Swipe · Arrived at pickup', 'arrive', o.id, null, 'blue');
    else if (o.status === 'At pickup') step = slider('Swipe · Picked up' + (o.stopsList.length > 1 ? ' (' + o.stopsList.length + ' drops)' : ''), 'picked', o.id, null, 'org');
    else if (picked && next) step = `${next.cod ? `<div class="sl-collect">${icon('credit-card', 16)} Collect <b>${inr(next.cod, 0)}</b> · ${esc(/UPI/.test(next.pay || '') ? 'UPI' : 'Cash')}</div>` : ''}${slider('Swipe · Delivered stop ' + (next.i + 1), 'deliver', o.id, next.i)}<button class="sl-link" data-a="fail" data-o="${o.id}" data-i="${next.i}">Could not deliver this stop</button>`;
    return `<div class="sl-grab"></div>
      <div class="sl-row"><div style="min-width:0"><b class="sl-code">${esc(o.no)}</b>${o.inv ? `<span class="sl-sub"> · ${esc(o.inv)}</span>` : ''}<div class="sl-sub">${esc(o.customer || '')}</div></div><span class="sl-badge ${badgeC(o.status)}">${esc(o.status)}</span></div>
      ${tgt && !['Delivered', 'Failed'].includes(o.status) ? `<div class="sl-target"><span class="sl-pin ${tgt.name === 'Pickup' && !picked ? 'p' : ''}">${tgt.name === 'Pickup' && !picked ? 'P' : tgt.i + 1}</span><div class="grow" style="min-width:0"><small>${tgt.name === 'Pickup' && !picked ? 'Pickup' : 'Next drop'}</small><b>${esc(tgt.name === 'Pickup' && !picked ? (o.pickup || 'Office') : (tgt.name || o.customer))}</b>${tgt.addr && tgt.addr !== (tgt.name === 'Pickup' && !picked ? (o.pickup || 'Office') : (tgt.name || o.customer)) ? `<div class="sl-addr">${esc(tgt.addr)}</div>` : ''}</div></div>
        <div class="sl-quick"><a class="sl-btn" target="_blank" rel="noopener" href="${navUrl(tgt)}">${icon('compass', 16)} Navigate</a>${phone ? `<a class="sl-btn" href="tel:${esc(phone)}">${icon('phone', 16)} Call</a><a class="sl-btn" target="_blank" rel="noopener" href="${wa}">${icon('whatsapp', 16)} WhatsApp</a>` : ''}</div>` : ''}
      ${step}
      <div class="sl-sec">Stops</div><div class="sl-tl"><div class="sl-tl-i p ${picked || o.status === 'Delivered' ? 'ok' : ''}"><b>Pickup</b> · ${esc(o.pickup || 'Office')}${o.items ? `<div class="sl-addr">${icon('package', 11)} ${esc(o.items)}</div>` : ''}</div>${o.stopsList.map((s) => stopLine(s, o, true)).join('')}</div>
      ${o.notes ? `<p class="sl-note">${icon('message-square', 13)} ${esc(o.notes)}</p>` : ''}`;
  }
  function jobView(o) { return `<div class="sl-job"><div id="dmap" class="sl-jmap" data-job="${o.id}"></div><button class="sl-back" id="jBack" aria-label="Back">${icon('chevron-left', 22)}</button><div class="sl-eta" id="rteta">${esc(o.no)} · ${esc(o.status)}</div><div class="sl-sheet" id="jSheet">${jobSheet(o)}</div></div>`; }

  /* ---- map of all stops ---- */
  function routeTab() {
    const list = routeStops();
    return `<div class="sl-job"><div id="dmap" class="sl-jmap"></div><div class="sl-eta" id="rteta">${list.length ? list.length + ' stop' + (list.length === 1 ? '' : 's') + ' to go' : 'No active stops'}</div><div class="sl-mapbar"><button class="sl-btn sm ${S.optimise ? 'pri' : ''}" id="opt">${icon('zap', 13)} ${S.optimise ? 'Optimised' : 'Optimise'}</button><button class="sl-btn sm" id="me2" aria-label="My location">${icon('crosshair', 14)}</button><button class="sl-btn sm pri" id="navall" ${list.length ? '' : 'disabled'}>${icon('compass', 13)} Navigate all</button></div>
      <div class="sl-sheet"><div class="sl-grab"></div><div class="sl-tl">${(() => { let dn = 0; return list.map((p) => { if (p.kind === 'drop') dn++; return `<div class="sl-tl-i ${p.kind === 'pickup' ? 'p' : ''}" data-open="${p.o.id}"><b>${p.kind === 'pickup' ? 'Pickup' : dn + '.'}</b> ${esc(p.kind === 'pickup' ? p.o.no : (p.name || p.o.customer || '') + ' · ' + p.o.no)}<div class="sl-addr">${esc(p.addr || '')}${p.after ? ' · after pickup' : ''}</div></div>`; }).join('') || '<p class="sl-muted">Accepted orders show here in the best order.</p>'; })()}</div></div></div>`;
  }

  /* ---- gig & attendance ---- */
  function gigTab(list) {
    const u = me(); const per = S.gp || 'today'; const days = per === 'today' ? 1 : per === 'week' ? 7 : 30; const since = Date.now() - days * 864e5; const inP = (t) => (per === 'today' ? day(t) === day() : t >= since);
    const att = Cos.events.of('att').filter((e) => e.uid === u.id); const by = {}; att.forEach((e) => { const d = day(e.t); (by[d] = by[d] || []).push(e); });
    const hrs = Object.keys(by).filter((d) => (per === 'today' ? d === day() : new Date(d + 'T23:59:59').getTime() >= since)).reduce((a, d) => a + gigHours(by[d].filter((e) => d === day() || true)), 0);
    const st = Cos.events.of('stop').filter((e) => e.by === u.id && inP(e.t)); const ok = st.filter((e) => e.outcome === 'delivered');
    const trips = list.filter((o) => o.doneAt && inP(o.doneAt)); const fin = trips.filter((o) => o.status === 'Delivered');
    const cash = ok.filter((e) => !/UPI|Card/.test(e.pay || '')).reduce((a, e) => a + (e.cod || 0), 0); const upi = ok.filter((e) => /UPI|Card/.test(e.pay || '')).reduce((a, e) => a + (e.cod || 0), 0);
    const earn = fin.reduce((a, o) => a + (o.fare || 0) * share(), 0); const kmP = fin.reduce((a, o) => a + (o.km || 0), 0);
    const ds = Object.keys(by).sort().reverse().filter((d) => per === 'today' ? d === day() : new Date(d + 'T23:59:59').getTime() >= since);
    return `<div class="sl-page"><h2 class="sl-h">My gig & attendance</h2><div class="sl-tabs">${[['today', 'Today'], ['week', '7 days'], ['month', 'Month']].map(([k, l]) => `<button data-gp="${k}" class="${per === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="sl-box sl-stats">${[['Deliveries', ok.length], ['Gig hours', hrs.toFixed(1)], ['KM', kmP.toFixed(0)], ['Tasks', trips.length], ['Failed', st.filter((e) => e.outcome === 'failed').length], ['Drops/hr', hrs >= 0.25 ? (ok.length / hrs).toFixed(1) : '—'], ['Cash', inr(cash, 0)], ['UPI', inr(upi, 0)], ['Earnings', inr(earn, 0)]].map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
      <div class="sl-box mt"><button class="sl-btn block ${onDuty() ? '' : 'pri'}" id="shiftBtn">${icon(onDuty() ? 'log-out' : 'log-in', 16)} ${onDuty() ? 'Check out' : 'Check in'}</button></div>
      <div class="sl-sec">Attendance</div>${ds.map((d) => { const a = by[d].slice().sort((x, y) => x.t - y.t); const i = a.find((e) => e.act === 'in'), o = a.slice().reverse().find((e) => e.act === 'out'); return `<div class="sl-box sl-att"><div><b>${new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })}</b><small>${hm(i && i.t)} → ${d === day() && onDuty() ? 'now' : hm(o && o.t)}</small></div><b>${gigHours(a).toFixed(1)} h</b></div>`; }).join('') || `<div class="sl-empty">${icon('clock', 30)}<p>No attendance yet</p></div>`}</div>`;
  }

  /* ---- profile ---- */
  function meTab() {
    const u = me(); const pr = ((Cos.db.roster || {}).people || {})[u.id] || {}; const veh = ((Cos.db.dash || {}).vehicles || {})[u.id] || '';
    const ls = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const row = (id, ic, l, on) => `<div class="sl-pref">${icon(ic, 16)}<span class="grow">${l}</span><button class="sl-sw ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${!!on}" aria-label="${esc(l)}"></button></div>`;
    return `<div class="sl-page"><div class="sl-box sl-prof"><span class="sl-av">${esc((u.name || '?')[0])}</span><div style="min-width:0"><b>${esc(u.name)}</b><div class="sl-muted">${esc(pr.phone || '@' + u.username)}</div><small>${esc(veh || 'Delivery partner')}</small></div></div>
      <div class="sl-box mt"><div class="sl-boxh">${icon('key', 16)} Change password</div><label class="sl-f"><span>Old password</span><input class="input" type="password" id="pwO" autocomplete="current-password"></label><label class="sl-f"><span>New password</span><input class="input" type="password" id="pwN" autocomplete="new-password"></label><button class="sl-btn pri block" id="pwGo">Update password</button></div>
      <div class="sl-box mt"><div class="sl-boxh">${icon('bell', 16)} Preferences</div>${row('pWake', 'sun', 'Keep screen on while on duty', ls('drv.wake') === '1')}${row('snd', 'volume-2', 'Sound for new orders', !ls('drv.mute'))}${row('thm', 'moon', 'Dark mode', document.documentElement.dataset.theme === 'dark')}
        <div class="sl-pref">${icon('crosshair', 16)}<span class="grow">Nearby radius for “Select nearby” (km)</span><input class="input sl-num" type="number" min="1" max="50" id="pNear" value="${nearKm()}"></div>
        <div class="sl-pref">${icon('globe', 16)}<span class="grow">Server</span><span class="sl-muted ellipsis" style="max-width:50%">${esc(Cos.base || location.origin)}</span></div></div>
      <button class="sl-btn danger block mt" id="lo">${icon('log-out', 16)} Sign out</button><p class="sl-muted center mt">Cospeld Driver</p></div>`;
  }

  /* ---------------- offers: timed auto-offer popup (Porter-style); assigned orders are handled in the list ---------------- */
  function beep() { if (localStorage.getItem('drv.mute')) return; try { const a = new (window.AudioContext || window.webkitAudioContext)(); [0, .3, .6].forEach((t) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 760; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.25, a.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + t + .25); o.start(a.currentTime + t); o.stop(a.currentTime + t + .26); }); } catch (e) { /* */ } if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
  function offers(list) {
    const box = $('#offer'); if (!box) return;
    const pend = pendingOf(list);
    Object.keys(S.sel).forEach((k) => { if (!pend.some((x) => x.id === k)) delete S.sel[k]; });
    if (pend.some((x) => !S.offerSeen[x.id])) { pend.forEach((x) => { S.offerSeen[x.id] = 1; }); beep(); }
    const o = onDuty() && !S.job ? pend.find((x) => x.status === 'Offered' && S.offerHide !== x.id) : null;
    if (!o) { box.innerHTML = ''; return; }
    const toPick = distOf(o, myPos(list));
    box.innerHTML = `<div class="d-offer"><div class="d-offer-in"><div class="sl-grab"></div><div class="sl-row"><span class="sl-badge y">${icon('zap', 12)} New delivery request</span><div class="d-ring" style="--p:${offerLeft(o) / ttl(o)}" data-ttl="${ttl(o)}"><b id="olt">${offerLeft(o)}</b></div></div>
      <div class="d-fare">${inr((o.fare || 0) * share(), 0)}<span>your earning${o.km ? ' · ' + o.km.toFixed(1) + ' km trip' : ''}${toPick != null ? ' · pickup ' + toPick.toFixed(1) + ' km away' : ''}</span></div>
      <div class="sl-tl"><div class="sl-tl-i p"><b>Pickup</b> · ${esc(o.pickup || 'Office')}</div>${o.stopsList.map((s) => stopLine(s, o, false)).join('')}</div>
      <div class="sl-acts mt"><button class="sl-btn" data-a="reject" data-o="${o.id}">Decline</button><button class="sl-btn pri" data-a="accept" data-o="${o.id}">${icon('check', 16)} Accept</button></div><button class="sl-link" data-ohide="${o.id}">Decide later</button></div></div>`;
    wireActions(box); const h = $('[data-ohide]', box); if (h) h.onclick = () => { S.offerHide = o.id; box.innerHTML = ''; };
  }

  async function acceptMany(ids) {
    const list = mine(); const room = Math.max(0, MAX_JOBS() - list.filter((x) => ACTIVE.includes(x.status)).length);
    if (!onDuty()) throw new Error('Turn on duty first');
    if (ids.length > room) throw new Error('You can take ' + room + ' more right now');
    const got = [];
    for (const id of ids) { const o = list.find((x) => x.id === id); if (!o || (o.status === 'Offered' && offerLeft(o) <= 0)) continue; await post(o, 'Accepted'); got.push(o); }
    if (got.length) await note(got[0], 'user-check', me().name + ' accepted ' + got.length + ' order' + (got.length > 1 ? 's' : ''), got.map((o) => o.no).join(', '));
    S.sel = {}; sendPing('busy'); Cos.toast(got.length + ' order' + (got.length === 1 ? '' : 's') + ' accepted', 'truck');
  }

  function wireActions(root) {
    $$('[data-a]', root).forEach((b) => b.onclick = (e) => {
      e.stopPropagation(); const o = mine().find((x) => x.id === b.dataset.o); if (!o) return; const k = b.dataset.a; const s = b.dataset.i != null ? o.stopsList[+b.dataset.i] : null;
      if (k === 'accept') return act(() => acceptMany([o.id]));
      if (k === 'reject') return act(async () => { if (!(await Cos.confirm('Reject ' + o.no + '?', 'The office will give it to another driver.', 'Reject'))) return; await post(o, 'Rejected'); await note(o, 'x-circle', me().name + ' rejected ' + o.no, o.customer || ''); if (S.job === o.id) S.job = null; });
      if (k === 'fail') return act(() => failStop(o, s));
    });
    $$('[data-ck]', root).forEach((c) => { c.onclick = (e) => e.stopPropagation(); c.onchange = () => { if (c.checked) S.sel[c.dataset.ck] = 1; else delete S.sel[c.dataset.ck]; render(); }; });
    $$('[data-open]', root).forEach((c) => c.onclick = (e) => { if (e.target.closest('a,input,[data-a]')) return; S.job = c.dataset.open; S.fitDone = false; render(); });
    $$('.sl-slide', root).forEach(wireSlide);
  }
  /* swipe-to-confirm: drag the knob to the end (or press Enter) */
  function wireSlide(el) {
    const knob = $('.sl-knob', el); let x0 = null, dx = 0, max = 0;
    const fire = () => { const o = mine().find((x) => x.id === el.dataset.o); if (!o) return; const k = el.dataset.sa; const s = el.dataset.i != null ? o.stopsList[+el.dataset.i] : null; el.classList.add('done');
      if (k === 'arrive') return act(() => post(o, 'At pickup'));
      if (k === 'picked') return act(async () => { await post(o, 'Picked up'); await note(o, 'package', o.no + ' picked up', (o.customer || '') + ' · by ' + me().name); sendPing('delivering'); });
      if (k === 'deliver') return act(async () => { const ok = await deliverStop(o, s); if (!ok) el.classList.remove('done'); }); };
    const end = () => { if (x0 == null) return; S.drag = false; const okk = dx >= max * 0.85; x0 = null; knob.style.transition = ''; if (okk) { knob.style.transform = `translateX(${max}px)`; fire(); } else { knob.style.transform = ''; } };
    knob.addEventListener('pointerdown', (e) => { x0 = e.clientX; dx = 0; max = el.clientWidth - knob.offsetWidth - 8; S.drag = true; knob.style.transition = 'none'; knob.setPointerCapture(e.pointerId); });
    knob.addEventListener('pointermove', (e) => { if (x0 == null) return; dx = Math.max(0, Math.min(max, e.clientX - x0)); knob.style.transform = `translateX(${dx}px)`; el.style.setProperty('--p', dx / max); });
    knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fire(); } });
  }

  /* ---------------- render ---------------- */
  function render() {
    if (!me()) return login(); if (!$('.sl-app')) shell();
    const list = mine(); const main = $('#dmain');
    if (S.job && !list.some((o) => o.id === S.job)) S.job = null;
    $$('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
    const nAct = list.filter((o) => ACTIVE.includes(o.status) || o.status === 'Assigned' || (o.status === 'Offered' && offerLeft(o) > 0)).length; const bb = $('[data-badge="home"]'); bb.textContent = nAct || ''; bb.style.display = nAct ? '' : 'none'; $$('[data-badge]').forEach((x) => { if (x.dataset.badge !== 'home') x.style.display = 'none'; });
    $('.sl-app').classList.toggle('in-job', !!S.job);
    const mapView = S.job || S.tab === 'route'; const key = S.job ? 'job:' + S.job : 'route';
    if (mapView) {
      const keep = $('#dmap') && S.map && S.mapKey === key;
      if (S.job) { const o = list.find((x) => x.id === S.job); if (keep) { $('#jSheet').innerHTML = jobSheet(o); $('#rteta').textContent = o.no + ' · ' + o.status; } else { main.innerHTML = jobView(o); } }
      else if (keep) { const sh = $('.sl-sheet', main); const tmp = document.createElement('div'); tmp.innerHTML = routeTab(); sh.replaceWith(tmp.querySelector('.sl-sheet')); } else main.innerHTML = routeTab();
      main.classList.add('flush'); if (!keep && S.map) { try { S.map.remove(); } catch (e) { /* */ } S.map = null; } S.mapKey = key; drawMapLayers();
    } else {
      main.classList.remove('flush'); const y = main.scrollTop; main.innerHTML = S.tab === 'gig' ? gigTab(list) : S.tab === 'me' ? meTab() : homeTab(list); main.scrollTop = y; if (S.map) { try { S.map.remove(); } catch (e) { /* */ } S.map = null; }
    }
    wireActions(main); offers(list);
    const g = (id) => $('#' + id, main);
    if (g('jBack')) g('jBack').onclick = () => { S.job = null; render(); };
    if (g('dutySw')) g('dutySw').onclick = () => act(() => setDuty(!onDuty()));
    if (g('shiftBtn')) g('shiftBtn').onclick = () => act(() => setDuty(!onDuty()));
    if (g('bellB')) g('bellB').onclick = showNotes;
    if (g('chatB')) g('chatB').onclick = () => { if (!Cos.kite) return; const ov = document.createElement('div'); ov.className = 'kt-ov'; document.body.appendChild(ov); Cos.kite.mount(ov, { embedded: true, onClose: () => { Cos.kite.view = null; Cos.kite.embedOpen = null; ov.remove(); } }); };
    $$('[data-sub]', main).forEach((b) => b.onclick = () => { S.sub = b.dataset.sub; render(); });
    $$('[data-gp]', main).forEach((b) => b.onclick = () => { S.gp = b.dataset.gp; render(); });
    const pend = pendingOf(list); const base = myPos(list);
    const ball = $('[data-ball]', main); if (ball) ball.onclick = () => { S.sel = {}; pend.slice(0, Math.max(1, MAX_JOBS())).forEach((o) => { S.sel[o.id] = 1; }); render(); };
    const bnear = $('[data-bnear]', main); if (bnear) bnear.onclick = () => { S.sel = {}; pend.filter((o) => { const d = distOf(o, base); return d != null && d <= nearKm(); }).slice(0, MAX_JOBS()).forEach((o) => { S.sel[o.id] = 1; }); render(); };
    const bacc = $('[data-bacc]', main); if (bacc) bacc.onclick = () => act(() => acceptMany(Object.keys(S.sel)));
    const brej = $('[data-brej]', main); if (brej) brej.onclick = () => act(async () => { const ids = Object.keys(S.sel); if (!(await Cos.confirm('Reject ' + ids.length + ' order(s)?', 'The office will reassign them.', 'Reject'))) return; for (const id of ids) { const o = pend.find((x) => x.id === id); if (o) { await post(o, 'Rejected'); await note(o, 'x-circle', me().name + ' rejected ' + o.no, o.customer || ''); } } S.sel = {}; });
    const nn = myNotes().filter((e) => e.t > noteSeen() && e.by !== me().id).length; const bn = $('#bellN'); if (bn) { bn.textContent = nn || ''; bn.style.display = nn ? '' : 'none'; }
    if (g('opt')) g('opt').onclick = () => { S.optimise = !S.optimise; S.fitDone = false; render(); };
    if (g('me2')) g('me2').onclick = () => { if (S.pos && S.map) S.map.setView([S.pos.lat, S.pos.lng], 16); else Cos.toast('Waiting for GPS…'); };
    if (g('navall')) g('navall').onclick = () => navAll(routeStops());
    if (g('lo')) g('lo').onclick = () => { sendPing('off'); stopGPS(); wake(false); Cos.logout(); location.hash = ''; login(); };
    const sw = (id, fn) => { const b = g(id); if (b) b.onclick = () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); fn(on); }; };
    sw('thm', (on) => { Cos.db.settings.theme = on ? 'dark' : 'light'; try { localStorage.setItem('cos.theme', Cos.db.settings.theme); } catch (e) { /* */ } Cos.applyTheme(); });
    sw('snd', (on) => { try { if (on) localStorage.removeItem('drv.mute'); else localStorage.setItem('drv.mute', '1'); } catch (e) { /* */ } });
    sw('pWake', (on) => { try { localStorage.setItem('drv.wake', on ? '1' : '0'); } catch (e) { /* */ } wake(on && onDuty()); });
    if (g('pNear')) g('pNear').onchange = (e) => { const v = Math.max(1, Math.min(50, +e.target.value || 3)); e.target.value = v; try { localStorage.setItem('drv.near', String(v)); } catch (x) { /* */ } };
    if (g('pwGo')) g('pwGo').onclick = () => act(async () => { const u = me(); const o = g('pwO').value, n = g('pwN').value; if ((await Cos.hash(o)) !== Cos.passOf(u)) throw new Error('Old password is wrong'); if (n.length < 4) throw new Error('New password needs at least 4 characters'); await Cos.events.post({ kind: 'pass', uid: u.id, pass: await Cos.hash(n) }); Cos.toast('Password updated', 'check-circle'); });
    updateGpsBadge();
  }

  async function boot2() {
    await refresh(); if (onDuty()) { startGPS(); wake(true); } render();
    clearInterval(S.poll); S.poll = setInterval(async () => { if (document.hidden && !onDuty()) return; await refresh(); if (!S.busy && !S.drag && !$('.overlay')) render(); }, 10000);
    setInterval(() => { const o = $('#olt'); if (o) { const v = Math.max(0, +o.textContent - 1); o.textContent = v; o.closest('.d-ring').style.setProperty('--p', v / (+o.closest('.d-ring').dataset.ttl || 60)); if (!v) render(); } }, 1000);
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.install = e; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me()) refresh().then(render); });
  document.addEventListener('DOMContentLoaded', async () => { await Cos.load(); Cos.applyTheme(); if (!me()) return login(); const u = me(); if (u.role !== 'driver') { Cos.logout(); login(); Cos.toast('This app is only for drivers. Staff use the Cospeld app.', null, 'error'); return; } boot2(); });
})();
