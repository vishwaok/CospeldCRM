/* Customer tracking page — reads one delivery through /api/track?k=… (no login). Refreshes every 15 s. */
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  const k = qs.get('k') || '';
  const srv = (qs.get('s') || '').replace(/\/$/, '');
  const API = /^https?:\/\/[^\s"'<>]+$/.test(srv) ? srv + '/' : '';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const tm = (t) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const ic = (n, z) => (window.icon ? window.icon(n, z || 16) : '');
  const app = document.getElementById('app');
  const STEPS = [['Booked', ['Pending', 'Assigned', 'Offered', 'Rejected']], ['Driver on the way', ['Accepted', 'At pickup']], ['Picked up', ['Picked up', 'On the way', 'Arrived']], ['Delivered', ['Delivered']]];
  let D = null, map = null, layers = [], LP = null, fitted = false;

  const err = (t, s) => { app.innerHTML = `<div class="tk-err">${ic('package', 32)}<h2 style="color:var(--text);margin:12px 0 4px">${esc(t)}</h2><p>${esc(s || '')}</p></div>`; };
  const photo = (p) => (!p ? '' : /^(data:image\/|https?:)/.test(p) ? p : /^[\w.-]+$/.test(p) ? API + 'api/files/' + encodeURIComponent(p) : '');

  async function load() {
    if (k.length < 8) return err('Tracking link is incomplete', 'Please open the full link you received.');
    let r;
    try { r = await fetch(API + 'api/track?k=' + encodeURIComponent(k), { cache: 'no-store' }); } catch (e) { if (!D) err('Cannot reach the tracking service', 'Check your internet connection and try again.'); return; }
    if (r.status === 404) { let j = {}; try { j = await r.json(); } catch (e) { /* static host */ } return err(j.error ? 'Tracking link not found' : 'Tracking is not available here', j.error ? 'This delivery may have been removed.' : 'Ask the sender for a new tracking link.'); }
    if (!r.ok) { if (!D) err('Something went wrong', 'Please try again in a minute.'); return; }
    try { D = await r.json(); } catch (e) { return err('Tracking is not available here', 'Ask the sender for a new tracking link.'); }
    draw();
  }

  function stepIdx(s) { const i = STEPS.findIndex(([, l]) => l.includes(s)); return i < 0 ? 0 : i; }

  function draw() {
    const s = D.status; const bad = ['Failed', 'Cancelled'].includes(s); const done = s === 'Delivered'; const cur = stepIdx(s);
    const when = (label) => { const h = (D.history || []).filter((x) => STEPS.find(([l]) => l === label)[1].includes(x.s)); return h.length ? tm(h[h.length - 1].t) : ''; };
    const proof = (D.proof || []).filter((p) => p.outcome === 'delivered' || p.photo);
    const notes = (D.notes || []).slice(-3).reverse();
    document.title = (D.company ? D.company + ' · ' : '') + 'Delivery ' + D.no;
    const banner = done ? `<div class="tk-banner ok">${ic('check-circle', 18)} Delivered</div>` : bad ? `<div class="tk-banner bad">${ic('alert-circle', 18)} ${esc(s)}</div>` : `<div class="tk-banner">${ic('truck', 18)} ${esc(STEPS[cur][0])}</div>`;
    const hadMap = !!map;
    if (!hadMap) app.innerHTML = `<div class="tk-top">${ic('package', 22)}<div><b>${esc(D.company || 'Your delivery')}</b><small>Delivery ${esc(D.no)}</small></div></div><div class="tk-map" id="map"></div><div class="tk-sheet"><div class="tk-grab"></div><div id="body"></div></div>`;
    document.getElementById('body').innerHTML = `${banner}
      <div class="tk-card" style="margin-top:12px"><ol class="tk-steps">${STEPS.map(([l], i) => `<li class="${done || i < cur ? 'on' : ''} ${!done && !bad && i === cur ? 'cur' : ''}"><span class="tk-dot">${done || i < cur ? ic('check', 12) : ''}</span><div><b>${esc(l)}</b><span>${esc(when(l))}</span></div></li>`).join('')}</ol></div>
      ${D.driver && !done ? `<div class="tk-card" style="margin-top:12px"><div class="tk-drv"><span class="tk-av">${esc((D.driver.name || '?').split(' ').map((x) => x[0]).join('').slice(0, 2))}</span><div><b>${esc(D.driver.name)}</b><div class="muted xs">${D.live ? 'Location updated ' + tm(D.live.t) : 'Your delivery partner'}</div></div>${D.driver.phone ? `<a class="tk-call" href="tel:${esc(D.driver.phone)}" aria-label="Call driver">${ic('phone', 18)}</a>` : ''}</div></div>` : ''}
      ${D.otp && !done ? `<div class="tk-card" style="margin-top:12px"><p class="tk-h">Share this code with the driver</p><div class="tk-otp">${esc(D.otp)}</div></div>` : ''}
      <div class="tk-card" style="margin-top:12px">${[['user', 'For', D.customer], ['map-pin', 'Deliver to', (D.stops || []).map((x) => x.addr).filter(Boolean).join(' · ')], ['package', 'Items', D.items], D.cod ? ['credit-card', 'Pay on delivery', inr(D.cod)] : null].filter((x) => x && x[2]).map(([i, l, v]) => `<div class="tk-row"><span>${ic(i, 14)} ${l}</span><b>${esc(v)}</b></div>`).join('')}</div>
      ${proof.length ? `<div class="tk-card" style="margin-top:12px"><p class="tk-h">Proof of delivery</p>${proof.map((p) => `<div class="xs muted">${tm(p.t)}${p.recv ? ' · received by ' + esc(p.recv) : ''}</div>${photo(p.photo) ? `<img class="tk-photo" src="${esc(photo(p.photo))}" alt="Delivery photo" loading="lazy">` : ''}`).join('')}</div>` : ''}
      ${notes.length ? `<div class="tk-card" style="margin-top:12px"><p class="tk-h">Updates</p>${notes.map((n) => `<div class="tk-row"><span>${esc(n.title || 'Update')}</span><b class="xs">${tm(n.t)}</b></div>${n.body ? `<p class="xs muted" style="margin:0 0 6px">${esc(n.body)}</p>` : ''}`).join('')}</div>` : ''}
      <p class="xs muted" style="text-align:center;margin:16px 0 0">This page refreshes by itself.</p>`;
    drawMap();
  }

  function leaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (!LP) LP = new Promise((res, rej) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(c); const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'; s.onload = () => res(window.L); s.onerror = rej; document.head.appendChild(s); });
    return LP;
  }
  async function drawMap() {
    const box = document.getElementById('map'); if (!box) return;
    const pts = [];
    if (D.pickLat != null) pts.push({ lat: D.pickLat, lng: D.pickLng, lab: 'P', c: '#6e6a80' });
    (D.stops || []).forEach((x, i) => { if (x.lat != null) pts.push({ lat: x.lat, lng: x.lng, lab: String(i + 1), c: '#1a7f37' }); });
    if (D.live && D.status !== 'Delivered') pts.push({ lat: D.live.lat, lng: D.live.lng, lab: '', drv: true });
    if (!pts.length) { box.style.display = 'none'; return; }
    let L; try { L = await leaflet(); } catch (e) { box.innerHTML = '<p class="tk-err xs">Map could not load.</p>'; return; }
    if (!map) { map = L.map(box, { zoomControl: false, attributionControl: true }); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map); }
    layers.forEach((l) => l.remove()); layers = [];
    pts.forEach((p) => layers.push(L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'tk-pin' + (p.drv ? ' drv' : ''), html: `<span style="background:${p.c || ''}">${p.drv ? ic('truck', 16) : esc(p.lab)}</span>`, iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(map)));
    if (!fitted) { if (pts.length === 1) map.setView([pts[0].lat, pts[0].lng], 15); else map.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [40, 40] }); fitted = true; }
  }

  load();
  setInterval(() => { if (!document.hidden && D && D.status !== 'Delivered' && D.status !== 'Cancelled') load(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && D) load(); });
})();
