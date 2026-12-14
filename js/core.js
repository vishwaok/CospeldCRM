/* Cospeld core: storage, sync, auth, router, UI kit, charts, zip. */
(function () {
  'use strict';
  const Cos = (window.Cos = { apps: {}, version: '1.0.0' });
  /* server address: same origin by default (works on any domain / hosting); only an APK needs it set */
  try { Cos.base = (localStorage.getItem('cos.server') || '').replace(/\/$/, ''); } catch (e) { Cos.base = ''; }

  /* ---------------- utilities ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = (p) => (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const debounce = (fn, ms) => { let t; return function () { const a = arguments; clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); }; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const inr = (n, dec) => {
    const v = Number(n) || 0; const d = dec == null ? 2 : dec;
    return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const num = (n) => (Number(n) || 0).toLocaleString('en-IN');
  const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const fmtDate = (d) => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? d : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); };
  const fmtTime = (d) => { const x = new Date(d); return x.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  const ago = (t) => {
    const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago'; if (s < 604800) return Math.floor(s / 86400) + 'd ago'; return fmtDate(t);
  };
  const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const palette = ['#5B3FD1', '#2F6BFF', '#00A884', '#F97316', '#E0329A', '#0EA5E9', '#D97706', '#16A34A', '#E11D48', '#6366F1'];
  const colorFor = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return palette[h % palette.length]; };
  const avatar = (name, cls) => `<span class="avatar ${cls || ''}" style="background:${colorFor(name)}">${esc(initials(name))}</span>`;
  const numberToWords = (amount) => {
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = (n) => (n < 20 ? a[n] : b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : ''));
    const three = (n) => (n >= 100 ? a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + two(n % 100) : '') : two(n));
    const words = (n) => {
      if (n === 0) return 'Zero'; let out = '';
      const cr = Math.floor(n / 1e7); n %= 1e7; const lk = Math.floor(n / 1e5); n %= 1e5; const th = Math.floor(n / 1000); n %= 1000;
      if (cr) out += words(cr) + ' Crore '; if (lk) out += two(lk) + ' Lakh '; if (th) out += two(th) + ' Thousand '; if (n) out += three(n);
      return out.trim();
    };
    const v = Math.abs(Number(amount) || 0); const r = Math.floor(v); const p = Math.round((v - r) * 100);
    return 'Rupees ' + words(r) + (p ? ' and ' + two(p) + ' Paise' : '') + ' Only';
  };
  Object.assign(Cos, { $, $$, esc, uid, debounce, clamp, round2, inr, num, today, fmtDate, fmtTime, ago, initials, colorFor, avatar, numberToWords, palette });

  /* ---------------- IndexedDB ---------------- */
  const IDB = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        if (!window.indexedDB) return rej(new Error('no idb'));
        const r = indexedDB.open('cospeld', 1);
        r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => rej(r.error);
      });
    },
    async get(store, key) { const d = await this.open(); return new Promise((res, rej) => { const q = d.transaction(store).objectStore(store).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
    async set(store, key, val) { const d = await this.open(); return new Promise((res, rej) => { const tx = d.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); },
    async del(store, key) { const d = await this.open(); return new Promise((res) => { const tx = d.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.oncomplete = () => res(); tx.onerror = () => res(); }); },
    async keys(store) { const d = await this.open(); return new Promise((res) => { const q = d.transaction(store).objectStore(store).getAllKeys(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); }); }
  };
  Cos.idb = IDB;

  /* ---------------- data store ---------------- */
  const blankDB = () => ({
    meta: { created: Date.now(), version: 1, workspace: 'My Workspace', company: {} },
    users: [], audit: [], notifications: [],
    settings: { theme: 'light', lite: false, motion: true, museSilent: false, musePopups: true, accent: '#5B3FD1', notify: true },
    plans: { tier: 'Pro', seats: 10, licenses: {} },
    orbit: {}, ledger: {}, forma: { files: [], folders: [] }, canvas: { boards: [] }, tempo: { boards: [], notes: [] }, muse: { chats: [], dismissed: [], saved: [] },
    roster: {}, dash: {}, nimbus: {}, localEvents: []
  });
  Cos.db = blankDB();
  Cos.server = false;
  Cos.syncState = 'local';

  const setSync = (s) => { Cos.syncState = s; $$('[data-sync]').forEach((el) => { el.dataset.state = s; el.title = { saving: 'Saving…', saved: 'All changes saved', local: 'Saved on this device (offline mode)', error: 'Could not reach local server — saved on device' }[s] || s; }); };

  Cos.load = async function () {
    try { const r = await fetch(Cos.base + '/api/health', { cache: 'no-store' }); Cos.server = r.ok ? (await r.json()) : false; } catch (e) { Cos.server = false; }
    let data = null;
    if (Cos.server) { try { const r = await fetch(Cos.base + '/api/db', { cache: 'no-store' }); const j = await r.json(); if (j && j.meta) data = j; } catch (e) { /* ignore */ } }
    if (!data) { try { data = await IDB.get('kv', 'db'); } catch (e) { /* ignore */ } }
    if (!data) { try { const s = localStorage.getItem('cospeld.db'); if (s) data = JSON.parse(s); } catch (e) { /* ignore */ } }
    const base = blankDB();
    Cos.db = data ? deepMerge(base, data) : base;
    setSync(Cos.server ? 'saved' : 'local');
    return Cos.db;
  };
  function deepMerge(base, data) {
    for (const k of Object.keys(data)) {
      if (data[k] && typeof data[k] === 'object' && !Array.isArray(data[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) base[k] = deepMerge(base[k], data[k]);
      else base[k] = data[k];
    }
    return base;
  }
  const persist = debounce(async function () {
    setSync('saving');
    const json = JSON.stringify(Cos.db);
    try { await IDB.set('kv', 'db', JSON.parse(json)); } catch (e) { try { localStorage.setItem('cospeld.db', json); } catch (_) { /* quota */ } }
    const cu = Cos.user(); if (cu && cu.role === 'driver' && Cos.server && !Cos.server.solo) { setSync('saved'); return; }
    if (Cos.server) {
      try { const r = await fetch(Cos.base + '/api/db', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: json }); setSync(r.ok ? 'saved' : 'error'); }
      catch (e) { setSync('error'); }
    } else setSync('local');
  }, 500);
  Cos.save = function () { persist(); };
  window.addEventListener('beforeunload', () => { try { localStorage.setItem('cospeld.db.shadow', String(Date.now())); } catch (e) { /* */ } });

  /* file blobs (office files, images, PDFs) */
  Cos.files = {
    async put(id, data, type) {
      const blob = data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data)], { type: type || 'application/json' });
      try { await IDB.set('files', id, blob); } catch (e) { /* */ }
      if (Cos.server) { try { await fetch(Cos.base + '/api/files/' + encodeURIComponent(id), { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob }); } catch (e) { /* offline */ } }
      return id;
    },
    async get(id) {
      let b = null;
      try { b = await IDB.get('files', id); } catch (e) { /* */ }
      if (!b && Cos.server) { try { const r = await fetch(Cos.base + '/api/files/' + encodeURIComponent(id)); if (r.ok) { b = await r.blob(); IDB.set('files', id, b).catch(() => {}); } } catch (e) { /* */ } }
      return b || null;
    },
    async getJSON(id) { const b = await this.get(id); if (!b) return null; try { return JSON.parse(await b.text()); } catch (e) { return null; } },
    async del(id) { await IDB.del('files', id).catch(() => {}); if (Cos.server) fetch(Cos.base + '/api/files/' + encodeURIComponent(id), { method: 'DELETE' }).catch(() => {}); },
    async all() { return IDB.keys('files'); }
  };

  /* full backup as one JSON (images/files embedded as data URLs) */
  const blobToDataURL = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  const dataURLToBlob = async (u) => (await fetch(u)).blob();
  Cos.blobToDataURL = blobToDataURL;
  Cos.exportBundle = async function () {
    const keys = await Cos.files.all(); const files = {};
    for (const k of keys) { const b = await Cos.files.get(k); if (b) files[k] = await blobToDataURL(b); }
    const bundle = { app: 'Cospeld', format: 'cospeld-bundle', version: 1, exportedAt: new Date().toISOString(), db: Cos.db, files };
    Cos.download(new Blob([JSON.stringify(bundle)], { type: 'application/json' }), 'cospeld-backup-' + today() + '.json');
    Cos.log('keystone', 'Exported full backup', Object.keys(files).length + ' files');
  };
  Cos.importBundle = async function (file) {
    const j = JSON.parse(await file.text());
    if (!j || !(j.db || j.meta)) throw new Error('This is not a Cospeld backup file');
    const db = j.db || j;
    Cos.db = deepMerge(blankDB(), db);
    if (j.files) for (const [k, v] of Object.entries(j.files)) await Cos.files.put(k, await dataURLToBlob(v));
    Cos.save();
  };

  /* ---------------- events + live location (multi-device safe) ----------------
     Field devices (drivers, phones) post small events instead of rewriting the whole database. */
  Cos.events = {
    cache: [], last: 0,
    async post(ev) {
      const e = Object.assign({ id: uid('ev'), t: Date.now(), by: (Cos.user() || {}).id }, ev);
      if (Cos.server) { try { const r = await fetch(Cos.base + '/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e) }); if (r.ok) { this.cache.push(e); return e; } } catch (x) { /* offline */ } }
      Cos.db.localEvents.push(e); if (Cos.db.localEvents.length > 20000) Cos.db.localEvents.splice(0, 5000); Cos.save(); this.cache.push(e); return e;
    },
    sst: 0, _p: null,
    /* incremental: after the first full load only events newer than the last server time are fetched;
       calls within 2.5 s share the last result, and parallel calls share one request */
    pull(force) {
      if (this._p) return this._p;
      if (!force && this.last && Date.now() - this.last < 2500) return Promise.resolve(this.cache);
      this._p = (async () => {
        let list = null;
        if (Cos.server) { try { const r = await fetch(Cos.base + '/api/events' + (this.sst ? '?since=' + (this.sst - 1) : ''), { cache: 'no-store' }); if (r.ok) list = await r.json(); } catch (x) { /* offline */ } }
        const base = list == null ? this.cache : this.sst ? this.cache.concat(list) : list;
        if (list) list.forEach((e) => { if ((e.st || 0) > this.sst) this.sst = e.st; });
        const seen = new Set(); this.cache = base.concat(Cos.db.localEvents || []).filter((e) => e && e.id && !seen.has(e.id) && seen.add(e.id)).sort((a, b) => a.t - b.t);
        if (this.cache.length > 60000) this.cache = this.cache.slice(-50000);
        this.last = Date.now(); return this.cache;
      })().finally(() => { this._p = null; });
      return this._p;
    },
    of(kind) { return this.cache.filter((e) => e.kind === kind); }
  };
  Cos.live = {
    async ping(p) {
      const u = Cos.user(); if (!u) return; const body = Object.assign({ uid: u.id, name: u.name, t: Date.now() }, p);
      if (Cos.server) { try { await fetch(Cos.base + '/api/live', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return; } catch (x) { /* */ } }
      Cos.db.dash.live = Cos.db.dash.live || {}; const cur = Cos.db.dash.live[u.id] || { trail: [] }; body.trail = (cur.trail || []).concat(body.lat != null ? [[body.lat, body.lng, body.t]] : []).slice(-300); Cos.db.dash.live[u.id] = Object.assign(cur, body); Cos.save();
    },
    async all() {
      if (Cos.server) { try { const r = await fetch(Cos.base + '/api/live', { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (x) { /* */ } }
      return (Cos.db.dash && Cos.db.dash.live) || {};
    }
  };

  /* ---------------- audit + notifications ---------------- */
  Cos.log = function (app, action, detail) {
    const u = Cos.user();
    Cos.db.audit.unshift({ id: uid('a'), t: Date.now(), user: u ? u.id : 'system', app, action, detail: detail || '' });
    if (Cos.db.audit.length > 5000) Cos.db.audit.length = 5000;
    Cos.save();
  };
  Cos.notify = function (n) {
    const u = Cos.user();
    const item = Object.assign({ id: uid('n'), t: Date.now(), read: false, user: u ? u.id : null, icon: 'bell', app: 'cospeld' }, n);
    Cos.db.notifications.unshift(item);
    if (Cos.db.notifications.length > 300) Cos.db.notifications.length = 300;
    Cos.save(); updateBell();
    if (!Cos.db.settings.museSilent && Cos.db.settings.notify && !n.quiet) toast(n.title, n.icon || 'bell');
  };
  function updateBell() { const u = Cos.user(); const c = Cos.db.notifications.filter((n) => !n.read && (!n.user || !u || n.user === u.id)).length; $$('[data-bell]').forEach((b) => b.classList.toggle('has', c > 0)); }
  Cos.updateBell = updateBell;

  /* ---------------- auth ---------------- */
  async function hash(s) {
    try { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cospeld:' + s)); return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join(''); }
    catch (e) { let h = 5381; for (const c of 'cospeld:' + s) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return 'h' + h.toString(16); }
  }
  Cos.hash = hash;
  Cos.ALL_APPS = ['orbit', 'ledger', 'kite', 'postbox', 'vault', 'atlas', 'forma', 'canvas', 'tempo', 'muse', 'roster', 'dash', 'nimbus', 'keystone'];
  Cos.user = function () { const id = sessionStorage.getItem('cos.session') || localStorage.getItem('cos.session'); return Cos.db.users.find((u) => u.id === id && u.active !== false) || null; };
  Cos.isAdmin = function (u) { u = u || Cos.user(); return !!u && (u.role === 'owner' || u.role === 'admin'); };
  Cos.canUse = function (app, u) { u = u || Cos.user(); if (!u) return false; if (u.role === 'owner') return true; if (u.role === 'sales') return false; if (u.role === 'driver') return app === 'dash'; if (app === 'vault' || app === 'atlas' || app === 'kite' || app === 'postbox' || app === 's') return true; if (app === 'keystone') return u.role === 'admin'; return (u.apps || []).includes(app); };
  Cos.login = async function (username, password, remember) {
    const u = Cos.db.users.find((x) => x.username.toLowerCase() === String(username).trim().toLowerCase());
    if (!u) throw new Error('No account with that username');
    if (u.active === false) throw new Error('This account is disabled. Ask your admin.');
    if (Cos.server) { try { await Cos.events.pull(true); } catch (e) { /* offline */ } }
    if (Cos.passOf(u) !== (await hash(password))) throw new Error('Incorrect password');
    sessionStorage.setItem('cos.session', u.id); if (remember) localStorage.setItem('cos.session', u.id);
    u.lastLogin = Date.now(); Cos.log('keystone', 'Signed in', u.username); return u;
  };
  /* a driver can change their own password from the phone without rewriting office data: the change travels as an event */
  Cos.passOf = function (u) { const ev = ((Cos.events && Cos.events.cache) || []).filter((e) => e.kind === 'pass' && e.uid === u.id && e.t > (u.passAt || 0)).sort((a, b) => b.t - a.t)[0]; return ev ? ev.pass : u.pass; };
  Cos.logout = function () { Cos.log('keystone', 'Signed out', (Cos.user() || {}).username); sessionStorage.removeItem('cos.session'); localStorage.removeItem('cos.session'); location.hash = '#/login'; };
  Cos.createUser = async function (o) {
    const u = { id: uid('u'), name: o.name, username: o.username.trim(), email: o.email || '', pass: await hash(o.password), role: o.role || 'member', apps: o.apps || Cos.ALL_APPS.filter((a) => a !== 'keystone'), active: true, createdAt: Date.now(), title: o.title || '', plan: o.plan || 'Pro' };
    if (Cos.db.users.some((x) => x.username.toLowerCase() === u.username.toLowerCase())) throw new Error('Username already taken');
    Cos.db.users.push(u); Cos.save(); return u;
  };
  /* visibility: owner/admin see everything; members see their own + shared */
  Cos.visible = function (list) { const u = Cos.user(); if (!u || Cos.isAdmin(u)) return list; return list.filter((x) => !x.owner || x.owner === u.id || x.shared); };
  Cos.userName = (id) => { const u = Cos.db.users.find((x) => x.id === id); return u ? u.name : id === 'system' ? 'System' : 'Unknown'; };

  /* ---------------- theme ---------------- */
  Cos.applyTheme = function () {
    const s = Cos.db.settings; const root = document.documentElement;
    let theme = s.theme; if (theme === 'system') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    root.dataset.theme = theme;
    const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.connection && navigator.connection.saveData);
    root.classList.toggle('lite', !!s.lite || !!lowEnd);
    root.classList.toggle('no-motion', s.motion === false);
    if (!s.accent || /^#7b3fe4$/i.test(s.accent)) s.accent = '#5B3FD1';
    const acc = theme === 'dark' ? 'color-mix(in srgb, ' + s.accent + ' 84%, #ffffff)' : s.accent;
    root.style.setProperty('--brand', acc); root.style.setProperty('--action', acc); root.style.setProperty('--brand-soft', 'color-mix(in srgb, ' + s.accent + (theme === 'dark' ? ' 18%, transparent)' : ' 10%, #ffffff)'));
    try { localStorage.setItem('cos.theme', theme); } catch (e) { /* */ }
  };

  /* ---------------- UI kit ---------------- */
  function toast(msg, ic, type) {
    let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'toasts'; document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + (type || ''); t.innerHTML = icon(ic || (type === 'error' ? 'alert-circle' : 'check-circle'), 18) + '<span>' + esc(msg) + '</span>';
    box.appendChild(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2800);
  }
  Cos.toast = toast;
  /* background tasks (model downloads, AI answers) shown in a small tray so you can keep working elsewhere */
  Cos.bg = {
    items: {},
    set(id, it) { this.items[id] = Object.assign(this.items[id] || {}, it); this.draw(); },
    done(id) { delete this.items[id]; this.draw(); },
    busy() { return Object.keys(this.items).length > 0; },
    draw() {
      let box = document.getElementById('bgtray'); const ids = Object.keys(this.items);
      if (!ids.length) { if (box) box.remove(); return; }
      if (!box) { box = document.createElement('div'); box.id = 'bgtray'; box.className = 'bgtray'; box.setAttribute('role', 'status'); document.body.appendChild(box); box.addEventListener('click', (e) => { const r = e.target.closest('[data-go]'); if (r && r.dataset.go) Cos.go(r.dataset.go); }); }
      box.innerHTML = ids.map((id) => { const it = this.items[id]; return `<button class="bg-i" data-go="${esc(it.go || '')}">${icon(it.icon || 'loader', 16)}<span class="bg-t"><b>${esc(it.label || 'Working…')}</b><small>${esc(it.sub || '')}</small>${it.pct != null ? `<i class="bg-bar"><em style="width:${Math.max(3, Math.min(100, it.pct))}%"></em></i>` : '<i class="bg-bar ind"><em></em></i>'}</span></button>`; }).join('');
    }
  };
  window.addEventListener('beforeunload', (e) => { if (Cos.bg.busy()) { e.preventDefault(); e.returnValue = 'A download or AI answer is still running.'; } });

  Cos.modal = function (opts) {
    const ov = document.createElement('div'); ov.className = 'overlay';
    ov.innerHTML = `<div class="modal ${opts.size || ''}" role="dialog" aria-modal="true"><div class="modal-h"><h3>${esc(opts.title || '')}</h3><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div><div class="modal-b">${opts.body || ''}</div>${opts.foot !== false ? `<div class="modal-f">${opts.foot || `<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${esc(opts.ok || 'Save')}</button>`}</div>` : ''}</div>`;
    document.body.appendChild(ov);
    const close = () => { ov.classList.add('closing'); setTimeout(() => ov.remove(), 220); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && opts.onOk) ok(); };
    const ok = async () => { if (!opts.onOk) return close(); try { const r = await opts.onOk(ov.querySelector('.modal'), close); if (r !== false) close(); } catch (e) { toast(e.message, null, 'error'); } };
    ov.addEventListener('mousedown', (e) => { if (e.target === ov && opts.dismiss !== false) close(); });
    $$('[data-x]', ov).forEach((b) => b.addEventListener('click', close));
    const okb = ov.querySelector('[data-ok]'); if (okb) okb.addEventListener('click', ok);
    document.addEventListener('keydown', onKey);
    setTimeout(() => { const f = ov.querySelector('.modal-b input, .modal-b textarea, .modal-b select'); if (f && opts.autofocus !== false) f.focus(); }, 60);
    if (opts.onOpen) opts.onOpen(ov.querySelector('.modal'), close);
    return { el: ov.querySelector('.modal'), close };
  };
  Cos.confirm = function (title, text, okLabel, danger) {
    return new Promise((res) => {
      Cos.modal({ title, size: 'sm', body: `<p class="muted">${esc(text || '')}</p>`, foot: `<button class="btn" data-x>Cancel</button><button class="btn ${danger === false ? 'primary' : 'danger'}" data-ok>${esc(okLabel || 'Delete')}</button>`, onOk: () => res(true), onClose: () => res(false) });
    });
  };
  Cos.prompt = function (title, value, label) {
    return new Promise((res) => {
      let done = false;
      Cos.modal({ title, size: 'sm', body: `<label class="field"><span>${esc(label || 'Name')}</span><input class="input" id="pv" value="${esc(value || '')}"></label>`, ok: 'OK',
        onOpen: (m) => { const i = m.querySelector('#pv'); i.select(); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.querySelector('[data-ok]').click(); }); },
        onOk: (m) => { done = true; res(m.querySelector('#pv').value.trim()); }, onClose: () => { if (!done) res(null); } });
    });
  };
  /* form builder for record editors */
  Cos.formHTML = function (fields, rec) {
    rec = rec || {};
    return '<div class="form-grid">' + fields.map((f) => {
      const v = rec[f.k] != null ? rec[f.k] : f.def != null ? f.def : '';
      const cls = f.wide ? 'field wide' : 'field';
      if (f.type === 'select') return `<label class="${cls}"><span>${esc(f.l)}</span><select class="select" name="${f.k}">${f.opts.map((o) => { const ov = typeof o === 'object' ? o.v : o; const ol = typeof o === 'object' ? o.l : o; return `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select></label>`;
      if (f.type === 'textarea') return `<label class="${cls}"><span>${esc(f.l)}</span><textarea class="textarea" name="${f.k}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea></label>`;
      if (f.type === 'check') return `<label class="${cls} row" style="display:flex"><input type="checkbox" name="${f.k}" ${v ? 'checked' : ''}><span style="color:var(--text);font-size:var(--fs-sm)">${esc(f.l)}</span></label>`;
      return `<label class="${cls}"><span>${esc(f.l)}${f.req ? ' *' : ''}</span><input class="input" name="${f.k}" type="${f.type || 'text'}" value="${esc(v)}" placeholder="${esc(f.ph || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.list ? `list="${f.list}"` : ''}></label>`;
    }).join('') + '</div>';
  };
  Cos.readForm = function (root, fields) {
    const o = {};
    for (const f of fields) {
      const el = root.querySelector(`[name="${f.k}"]`); if (!el) continue;
      if (f.type === 'check') o[f.k] = el.checked;
      else if (f.type === 'number') o[f.k] = el.value === '' ? 0 : Number(el.value);
      else o[f.k] = el.value.trim();
      if (f.req && !o[f.k]) throw new Error(f.l + ' is required');
    }
    return o;
  };
  Cos.editRecord = function (opts) {
    const isNew = !opts.rec || !opts.rec.id;
    Cos.modal({ title: (isNew ? 'New ' : 'Edit ') + opts.noun, size: opts.size || 'wide', body: Cos.formHTML(opts.fields, opts.rec || {}), ok: isNew ? 'Create' : 'Save changes',
      onOk: (m) => { const data = Cos.readForm(m, opts.fields); opts.onSave(Object.assign({}, opts.rec || {}, data), isNew); } });
  };

  Cos.menu = function (anchor, items, opts) {
    $$('.menu').forEach((m) => m.remove());
    const m = document.createElement('div'); m.className = 'menu';
    m.innerHTML = items.map((it, i) => {
      if (it === '-') return '<hr>';
      if (it.label && it.header) return `<div class="m-label">${esc(it.label)}</div>`;
      return `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon, 16) : ''}<span>${esc(it.label)}</span>${it.kbd ? `<span class="kbd">${esc(it.kbd)}</span>` : ''}</button>`;
    }).join('');
    document.body.appendChild(m);
    let x, y;
    if (anchor instanceof Event || (anchor && anchor.clientX != null)) { x = anchor.clientX; y = anchor.clientY; }
    else { const r = anchor.getBoundingClientRect(); x = opts && opts.right ? r.right - m.offsetWidth : r.left; y = r.bottom + 6; }
    m.style.left = clamp(x, 8, innerWidth - m.offsetWidth - 8) + 'px';
    m.style.top = (y + m.offsetHeight > innerHeight - 8 ? Math.max(8, y - m.offsetHeight - 12) : y) + 'px';
    m.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; const it = items[+b.dataset.i]; m.remove(); if (it.run) it.run(); });
    setTimeout(() => { const off = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off); } }; document.addEventListener('mousedown', off); }, 0);
    return m;
  };

  Cos.download = function (blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  Cos.pickFile = function (accept, multiple) {
    return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = !!multiple; i.onchange = () => res(multiple ? Array.from(i.files) : i.files[0]); i.click(); });
  };
  Cos.printHTML = function (html, title, css) {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    const d = f.contentDocument; d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title || 'Cospeld')}</title><style>body{font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f172a;margin:0}${css || ''}</style></head><body>${html}</body></html>`);
    d.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 350);
  };
  Cos.empty = (ic, title, text, action) => `<div class="empty"><div class="e-ic">${icon(ic, 26)}</div><h3>${esc(title)}</h3><p class="small">${esc(text || '')}</p>${action || ''}</div>`;

  /* drag-and-drop between lists (kanban) */
  Cos.dnd = function (root, itemSel, zoneSel, onDrop) {
    let drag = null;
    root.addEventListener('dragstart', (e) => { const it = e.target.closest(itemSel); if (!it) return; drag = it; it.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', it.dataset.id); } catch (_) { /* */ } });
    root.addEventListener('dragend', () => { if (drag) drag.classList.remove('dragging'); drag = null; $$(zoneSel, root).forEach((z) => z.classList.remove('over')); });
    root.addEventListener('dragover', (e) => {
      const z = e.target.closest(zoneSel); if (!z || !drag) return; e.preventDefault(); $$(zoneSel, root).forEach((x) => x.classList.toggle('over', x === z));
      const after = Array.from(z.querySelectorAll(itemSel + ':not(.dragging)')).find((c) => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      if (after) z.insertBefore(drag, after); else z.appendChild(drag);
    });
    root.addEventListener('drop', (e) => { const z = e.target.closest(zoneSel); if (!z || !drag) return; e.preventDefault(); const ids = $$(itemSel, z).map((x) => x.dataset.id); onDrop(drag.dataset.id, z.dataset.zone, ids); });
  };

  /* ---------------- charts (SVG, no libraries) ---------------- */
  Cos.chart = {
    bars(data, o) {
      o = o || {}; const W = 1000, H = o.h || 260, pad = 32; const max = Math.max(1, ...data.map((d) => d.v)); const bw = (W - pad * 2) / data.length;
      const color = o.color || 'var(--brand)';
      let g = '';
      for (let i = 0; i <= 4; i++) { const y = pad / 2 + (H - pad * 1.5) * (i / 4); g += `<line x1="${pad}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="var(--line)"/>`; }
      const bars = data.map((d, i) => { const h = (d.v / max) * (H - pad * 1.5); const x = pad + i * bw + bw * 0.18; const y = H - pad + 0 - h; return `<g class="cbar" style="--d:${i * 40}ms"><rect x="${x}" y="${y}" width="${bw * 0.64}" height="${Math.max(0, h)}" rx="3" fill="${d.c || color}"><title>${esc(d.l)}: ${esc(o.fmt ? o.fmt(d.v) : d.v)}</title></rect><text x="${x + bw * 0.32}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(d.l)}</text></g>`; }).join('');
      return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto">${g}${bars}</svg>`;
    },
    line(series, labels, o) {
      o = o || {}; const W = 1000, H = o.h || 260, pad = 30; const all = series.flatMap((s) => s.v); const max = Math.max(1, ...all);
      const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, labels.length - 1); const y = (v) => H - pad - (v / max) * (H - pad * 1.8);
      let g = ''; for (let i = 0; i <= 4; i++) { const yy = pad * 0.8 + (H - pad * 1.8) * (i / 4); g += `<line x1="${pad}" x2="${W - pad}" y1="${yy}" y2="${yy}" stroke="var(--line)"/>`; }
      const lines = series.map((s) => { const pts = s.v.map((v, i) => `${x(i)},${y(v)}`).join(' '); return `<polygon points="${x(0)},${H - pad} ${pts} ${x(s.v.length - 1)},${H - pad}" fill="${s.c}" opacity=".10"/><polyline class="cline" points="${pts}" fill="none" stroke="${s.c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` + s.v.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3.2" fill="var(--surface)" stroke="${s.c}" stroke-width="2"><title>${esc(labels[i])}: ${esc(o.fmt ? o.fmt(v) : v)}</title></circle>`).join(''); }).join('');
      const lab = labels.map((l, i) => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(l)}</text>`).join('');
      return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:auto">${g}${lines}${lab}</svg>`;
    },
    donut(data, o) {
      o = o || {}; const total = data.reduce((s, d) => s + d.v, 0) || 1; let a = -Math.PI / 2; const R = 70, r = 46, C = 90;
      const arcs = data.map((d) => { const ang = (d.v / total) * Math.PI * 2; const a2 = a + ang; const large = ang > Math.PI ? 1 : 0;
        const p = (rad, t) => [C + rad * Math.cos(t), C + rad * Math.sin(t)];
        const [x1, y1] = p(R, a), [x2, y2] = p(R, a2 - 0.0001), [x3, y3] = p(r, a2 - 0.0001), [x4, y4] = p(r, a);
        const path = `M${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${r},${r} 0 ${large} 0 ${x4},${y4}Z`; a = a2;
        return d.v > 0 ? `<path d="${path}" fill="${d.c}"><title>${esc(d.l)}: ${esc(o.fmt ? o.fmt(d.v) : d.v)}</title></path>` : ''; }).join('');
      const legend = data.map((d) => `<div class="row small" style="gap:8px"><i class="dot-s" style="background:${d.c}"></i><span class="grow ellipsis">${esc(d.l)}</span><b class="num">${esc(o.fmt ? o.fmt(d.v) : d.v)}</b></div>`).join('');
      return `<div class="donut"><svg viewBox="0 0 180 180" width="160" height="160" class="cdonut">${arcs}<text x="90" y="86" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(o.label || 'Total')}</text><text x="90" y="106" text-anchor="middle" font-size="17" font-weight="700" fill="var(--text)">${esc(o.center != null ? o.center : (o.fmt ? o.fmt(total) : total))}</text></svg><div class="col" style="gap:6px;flex:1;min-width:140px">${legend}</div></div>`;
    },
    spark(vals, c) { const W = 100, H = 30, max = Math.max(1, ...vals), min = Math.min(0, ...vals); const pts = vals.map((v, i) => `${(i * W) / Math.max(1, vals.length - 1)},${H - ((v - min) / (max - min || 1)) * H}`).join(' '); return `<svg viewBox="0 0 ${W} ${H}" width="100" height="30" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${c || 'var(--brand)'}" stroke-width="2"/></svg>`; }
  };
  Cos.monthKeys = (n) => { const out = []; const d = new Date(); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push({ key: x.toISOString().slice(0, 7), label: x.toLocaleDateString('en-IN', { month: 'short' }) }); } return out; };

  /* ---------------- ZIP (store writer + deflate reader) ---------------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  Cos.zip = {
    create(files) { // files: [{name, data: string|Uint8Array}]
      const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
      for (const f of files) {
        const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const crc = crc32(data);
        const lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
        lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
        parts.push(new Uint8Array(lh.buffer), name, data);
        const ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
        ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
        central.push(new Uint8Array(ch.buffer), name);
        offset += 30 + name.length + data.length;
      }
      const csize = central.reduce((s, p) => s + p.length, 0);
      const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
      return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
    },
    async read(buf) { // -> {name: Uint8Array}
      const u8 = new Uint8Array(buf); const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let eocd = -1;
      for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      if (eocd < 0) throw new Error('Not a valid zip/Office file');
      const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = {}; const dec = new TextDecoder();
      for (let n = 0; n < count; n++) {
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
        const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
        const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true); const start = lo + 30 + lnl + lxl; const raw = u8.subarray(start, start + csize);
        if (method === 0) out[name] = raw.slice();
        else if (method === 8) { const ds = new DecompressionStream('deflate-raw'); const s = new Blob([raw]).stream().pipeThrough(ds); out[name] = new Uint8Array(await new Response(s).arrayBuffer()); }
      }
      return out;
    },
    text(u8) { return u8 ? new TextDecoder().decode(u8) : ''; }
  };

  /* ---------------- router ---------------- */
  Cos.routes = [];
  Cos.go = (h) => { if (location.hash !== h) location.hash = h; else Cos.render(); };
  Cos.parse = () => { const h = location.hash.replace(/^#\/?/, ''); const [path, q] = h.split('?'); return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q || '') }; };
})();
