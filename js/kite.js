/* Chat — Cospeld messenger (WhatsApp / Telegram style) for staff, admins and drivers.
   Direct chats, groups and announcement channels; text, emoji, photos, video, voice notes and any file;
   reply, react, edit, delete for everyone, forward, star, pin; typing, online / last seen and blue ticks.
   Messages live on the Cospeld server and arrive instantly through long-polling. */
(function () {
  'use strict';
  const { $, $$, esc, uid, avatar, ago } = Cos;
  const me = () => Cos.user() || {};
  const EMO = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  const EMOJI = '😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😍 😘 😎 🤩 🤔 🤨 😐 😴 😮 😢 😭 😡 🥳 🤝 👍 👎 👌 👏 🙌 🙏 💪 👋 ✌️ 🤞 👀 ❤️ 💜 💙 💚 🔥 ✨ ⭐ 🎉 ✅ ❌ ⚠️ 📌 📎 📷 📞 📅 ⏰ 🚚 📦 💰 ₹ 🧾 🔋 ⚡ 🏢 🏠 ☕ 🍽️'.split(' ');
  const hm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const size = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : (b || 0) + ' B');
  const dayLabel = (t) => { const d = new Date(t); const td = new Date(); const y = new Date(); y.setDate(td.getDate() - 1); if (d.toDateString() === td.toDateString()) return 'Today'; if (d.toDateString() === y.toDateString()) return 'Yesterday'; return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === td.getFullYear() ? undefined : 'numeric' }); };
  const kindOf = (f) => (Cos.vaultKind ? Cos.vaultKind(f.name, f.type) : /^image\//.test(f.type) ? 'image' : /^video\//.test(f.type) ? 'video' : /^audio\//.test(f.type) ? 'audio' : 'other');

  /* ================= engine ================= */
  const K = Cos.kite = {
    seq: 0, convs: {}, msgs: {}, reads: {}, deliv: {}, pres: {}, online: false, started: false, view: null, notified: 0,
    prefs() { try { return JSON.parse(localStorage.getItem('kite.prefs.' + me().id) || '{}'); } catch (e) { return {}; } },
    setPrefs(p) { try { localStorage.setItem('kite.prefs.' + me().id, JSON.stringify(Object.assign(this.prefs(), p))); } catch (e) { /* */ } },
    list(conv) { return (this.msgs[conv] = this.msgs[conv] || []); },
    name(c) { if (!c) return ''; if (c.type === 'dm') { const o = c.members.find((x) => x !== me().id) || me().id; return Cos.userName(o) + (o === me().id ? ' (you)' : ''); } return c.name || 'Group'; },
    other(c) { return c && c.type === 'dm' ? c.members.find((x) => x !== me().id) : null; },
    isOnline(u) { const p = this.pres[u]; return !!(p && Date.now() - p.t < 45000); },
    unread(conv) { const r = (this.reads[conv] || {})[me().id] || 0; return this.list(conv).filter((m) => m.seq > r && m.from !== me().id && !m.sys && !m.deleted).length; },
    totalUnread() { const muted = this.prefs().muted || []; return Object.keys(this.convs).filter((c) => !muted.includes(c)).reduce((s, c) => s + this.unread(c), 0); },
    last(conv) { const l = this.list(conv); return l[l.length - 1]; },
    emit() { try { window.dispatchEvent(new CustomEvent('kite')); } catch (e) { /* */ } badge(); },
    cacheKey() { return 'kite.cache.' + me().id; },
    save() { clearTimeout(this._st); this._st = setTimeout(() => { try { const msgs = {}; Object.keys(this.msgs).forEach((c) => { msgs[c] = this.msgs[c].filter((m) => !m.pending).slice(-150); }); localStorage.setItem(this.cacheKey(), JSON.stringify({ seq: this.seq, convs: this.convs, msgs, reads: this.reads })); } catch (e) { /* quota */ } }, 1500); },
    load() { try { const c = JSON.parse(localStorage.getItem(this.cacheKey()) || 'null'); if (c) { this.seq = c.seq || 0; this.convs = c.convs || {}; this.msgs = c.msgs || {}; this.reads = c.reads || {}; this.notified = this.seq; } } catch (e) { /* */ } },
    apply(d, first) {
      (d.convs || []).forEach((c) => { this.convs[c.id] = c; });
      Object.keys(this.convs).forEach((id) => { if (!(this.convs[id].members || []).includes(me().id)) { delete this.convs[id]; delete this.msgs[id]; } });
      const fresh = [];
      (d.items || []).forEach((m) => { const l = this.list(m.conv); const i = l.findIndex((x) => x.id === m.id); if (i >= 0) l[i] = m; else { l.push(m); if (m.seq > this.notified) fresh.push(m); } });
      Object.keys(this.msgs).forEach((c) => this.msgs[c].sort((a, b) => (a.pending ? 1e15 : a.seq) - (b.pending ? 1e15 : b.seq)));
      if (d.reads) Object.assign(this.reads, d.reads); if (d.deliv) this.deliv = d.deliv; if (d.pres) this.pres = d.pres;
      if (d.seq != null) this.seq = Math.max(this.seq, d.seq);
      if (!first) fresh.filter((m) => m.from !== me().id && !m.sys).forEach((m) => notify(m));
      this.notified = Math.max(this.notified, this.seq); this.save(); this.emit();
    },
    async loop() {
      if (this.looping) return; this.looping = true; let first = !this.seq;
      while (this.started) {
        try {
          const r = await fetch(Cos.base + '/api/kite/since?u=' + encodeURIComponent(me().id) + '&after=' + (first ? 0 : this.seq) + '&wait=' + (first ? 0 : 1) + '&dv=' + Object.values(this.deliv || {}).reduce((x, y) => x + (Number(y) || 0), 0), { cache: 'no-store' });
          if (!r.ok) throw new Error('HTTP ' + r.status); const d = await r.json(); this.online = true; this.apply(d, first); first = false;
        } catch (e) { this.online = false; this.emit(); await new Promise((x) => setTimeout(x, 4000)); }
      }
      this.looping = false;
    },
    start() { if (this.started || !me().id || !Cos.server) return; this.started = true; this.load(); this.emit(); this.loop(); },
    stop() { this.started = false; },
    async post(path, body) { const r = await fetch(Cos.base + '/api/kite/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not reach the server'); return j; },
    async openDM(u) { const c = await this.post('conv', { type: 'dm', by: me().id, members: [me().id, u] }); this.convs[c.id] = c; this.emit(); return c; },
    async saveGroup(data) { const c = await this.post('conv', Object.assign({ by: me().id }, data)); this.convs[c.id] = c; this.emit(); return c; },
    async upload(file, extra) { const ext = (file.name.match(/\.([a-z0-9]+)$/i) || [, 'bin'])[1].toLowerCase(); const id = 'kite-' + uid('f') + '.' + ext; await Cos.files.put(id, file, file.type || 'application/octet-stream'); return Object.assign({ id, name: file.name, size: file.size, type: file.type || '' }, extra || {}); },
    async send(conv, o) {
      const m = { id: uid('km'), conv, from: me().id, t: Date.now(), text: o.text || '', file: o.file || null, reply: o.reply || null, fwd: !!o.fwd, pending: true, localFile: o.localFile || null };
      this.list(conv).push(m); this.emit();
      try { if (o.localFile) { m.file = await this.upload(o.localFile, o.fileExtra); } const r = await this.post('send', { id: m.id, conv, from: m.from, text: m.text, file: m.file, reply: m.reply, fwd: m.fwd }); m.pending = false; m.localFile = null; if (r.seq) { m.seq = r.seq; m.t = r.t || m.t; } }
      catch (e) { m.failed = e.message; m.pending = false; Cos.toast(e.message, null, 'error'); }
      this.emit(); return m;
    },
    act(type, o) { return this.post('act', Object.assign({ type, by: me().id }, o)).catch((e) => Cos.toast(e.message, null, 'error')); },
    read(conv) { const l = this.list(conv).filter((m) => m.seq); const last = l[l.length - 1]; if (!last) return; const r = this.reads[conv] = this.reads[conv] || {}; if ((r[me().id] || 0) >= last.seq) return; r[me().id] = last.seq; this.emit(); this.act('read', { conv, upto: last.seq }); },
    typing(conv) { if (Date.now() - (this._ty || 0) < 3000) return; this._ty = Date.now(); this.post('act', { type: 'typing', by: me().id, conv }).catch(() => {}); },
    shareFile(file) { chooseConvs('Send “' + file.name + '” to…', async (ids) => { for (const c of ids) await this.send(c, { file, fwd: false }); Cos.toast('Sent to ' + ids.length + ' chat' + (ids.length > 1 ? 's' : '')); }); }
  };

  /* unread badge on the app rail, title and driver button */
  let baseTitle = document.title;
  function badge() {
    const n = K.totalUnread();
    $$('.rail-i[href="#/kite"], [data-kite-badge]').forEach((el) => { if (n) el.setAttribute('data-count', n > 99 ? '99+' : n); else el.removeAttribute('data-count'); });
    const b = $('[data-badge="kite:chats"]'); if (b) { b.textContent = n || ''; b.style.display = n ? '' : 'none'; }
    if (!/^\(\d+\+?\) /.test(document.title)) baseTitle = document.title; document.title = (n ? '(' + n + ') ' : '') + baseTitle.replace(/^\(\d+\+?\) /, '');
  }
  /* new-message alert: in-app banner, sound, desktop notification */
  let actx = null;
  function ping() { try { if ((K.prefs().sound) === false) return; actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(); const g = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(880, actx.currentTime); o.frequency.exponentialRampToValueAtTime(1320, actx.currentTime + 0.12); g.gain.setValueAtTime(0.0001, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.12, actx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.35); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.4); } catch (e) { /* */ } }
  const preview = (m) => (m.deleted ? 'Message deleted' : m.file ? (m.file.voice ? '🎤 Voice message' : { image: '📷 Photo', video: '🎬 Video', audio: '🎵 Audio' }[kindOf(m.file)] || '📎 ' + m.file.name) + (m.text ? ' · ' + m.text : '') : m.text || '');
  function notify(m) {
    if ((K.prefs().muted || []).includes(m.conv)) return;
    const viewing = K.view && K.view.conv === m.conv && !document.hidden && K.view.alive();
    if (viewing) return;
    const c = K.convs[m.conv]; const who = Cos.userName(m.from); const title = c && c.type !== 'dm' ? K.name(c) + ' · ' + who : who; const body = preview(m).slice(0, 140);
    ping();
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') { try { const n = new Notification(title, { body, tag: m.conv, icon: 'assets/icon.svg' }); n.onclick = () => { window.focus(); openConvRoute(m.conv); n.close(); }; } catch (e) { /* */ } }
    let box = $('#ktToasts'); if (!box) { box = document.createElement('div'); box.id = 'ktToasts'; box.className = 'kt-toasts'; document.body.appendChild(box); }
    const el = document.createElement('button'); el.className = 'kt-toast'; el.innerHTML = `${avatar(who, '')}<span><b>${esc(title)}</b><small>${esc(body)}</small></span>`;
    el.onclick = () => { el.remove(); openConvRoute(m.conv); }; box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 6000);
  }
  function openConvRoute(conv) { if (K.embedOpen) return K.embedOpen(conv); Cos.go('#/kite/chats/' + conv); }

  /* blob URLs for media */
  const blobs = new Map();
  async function blobURL(id) { if (blobs.has(id)) return blobs.get(id); const b = await Cos.files.get(id); if (!b) return null; const u = URL.createObjectURL(b); blobs.set(id, u); return u; }

  /* ================= pickers ================= */
  const people = () => (Cos.db.users || []).filter((u) => u.active !== false && u.id !== me().id);
  function pickPeople(title, okLabel, preset, onOk, opts) {
    opts = opts || {}; const sel = new Set(preset || []);
    Cos.modal({ title, body: `${opts.group ? `<label class="field"><span>${opts.channel ? 'Channel' : 'Group'} name</span><input class="input" id="kgN" value="${esc(opts.name || '')}" placeholder="${opts.channel ? 'e.g. Announcements' : 'e.g. Service team'}"></label>` : ''}
      <div class="input-group mt-8">${icon('search', 16)}<input class="input" id="kpQ" placeholder="Search people"></div><div class="kt-pick mt-8" id="kpL"></div>`,
      foot: `<span class="grow xs muted" id="kpN"></span><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${esc(okLabel)}</button>`,
      onOpen: (m) => { const draw = () => { const q = $('#kpQ', m).value.toLowerCase(); $('#kpL', m).innerHTML = people().filter((u) => (u.name + ' ' + (u.title || '') + ' ' + u.role).toLowerCase().includes(q)).map((u) => `<label class="kt-pi">${avatar(u.name)}<span class="grow"><b>${esc(u.name)}</b><small>${esc(u.title || u.role)}</small></span>${opts.single ? '' : `<input type="checkbox" class="ck-box" value="${u.id}" ${sel.has(u.id) ? 'checked' : ''}>`}</label>`).join('') || '<p class="small muted">Nobody found. Add people in Admin → People.</p>';
          $$('.kt-pi', m).forEach((l) => l.onclick = (e) => { const cb = l.querySelector('input'); if (opts.single) { const u = people().find((x) => x.name === l.querySelector('b').textContent); m.closest('.overlay').querySelector('[data-x]').click(); onOk([u.id]); return; } if (e.target !== cb) { e.preventDefault(); cb.checked = !cb.checked; } cb.checked ? sel.add(cb.value) : sel.delete(cb.value); $('#kpN', m).textContent = sel.size ? sel.size + ' selected' : ''; }); };
        $('#kpQ', m).oninput = draw; draw(); if (opts.single) { const f = m.closest('.overlay').querySelector('.modal-f'); if (f) f.style.display = 'none'; } },
      onOk: (m) => { if (opts.group && !$('#kgN', m).value.trim()) throw new Error('Give the ' + (opts.channel ? 'channel' : 'group') + ' a name'); if (!sel.size && !opts.allowEmpty) throw new Error('Pick at least one person'); return onOk([...sel], opts.group ? $('#kgN', m).value.trim() : null); } });
  }
  function chooseConvs(title, onOk) {
    const sel = new Set(); const cs = sortedConvs();
    Cos.modal({ title, body: `<div class="kt-pick">${cs.map((c) => `<label class="kt-pi">${convAvatar(c)}<span class="grow"><b>${esc(K.name(c))}</b><small>${c.type === 'dm' ? 'Direct chat' : c.members.length + ' members'}</small></span><input type="checkbox" class="ck-box" value="${c.id}"></label>`).join('') || '<p class="small muted">No chats yet.</p>'}</div>`,
      foot: '<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Send</button>',
      onOpen: (m) => $$('input', m).forEach((cb) => cb.onchange = () => (cb.checked ? sel.add(cb.value) : sel.delete(cb.value))),
      onOk: () => { if (!sel.size) throw new Error('Pick a chat'); onOk([...sel]); } });
  }
  function convAvatar(c, big) {
    if (c.type === 'dm') { const o = K.other(c) || me().id; return `<span class="kt-av ${big ? 'lg' : ''}">${avatar(Cos.userName(o), big ? 'lg' : '')}${K.isOnline(o) ? '<i class="kt-on"></i>' : ''}</span>`; }
    return `<span class="kt-av ${big ? 'lg' : ''}"><span class="avatar ${big ? 'lg' : ''} kt-gav" style="background:${c.color || Cos.colorFor(c.name || c.id)}">${icon(c.type === 'channel' ? 'volume-2' : 'users', big ? 20 : 15)}</span></span>`;
  }
  function sortedConvs() { const pin = K.prefs().pinned || []; return Object.values(K.convs).sort((a, b) => { const pa = pin.includes(a.id), pb = pin.includes(b.id); if (pa !== pb) return pa ? -1 : 1; const la = K.last(a.id), lb = K.last(b.id); return ((lb && lb.t) || b.created) - ((la && la.t) || a.created); }); }
  function status(c) {
    if (!c) return ''; const ty = Object.entries(K.pres).filter(([u, p]) => p.typing === c.id && u !== me().id).map(([u]) => Cos.userName(u).split(' ')[0]);
    if (ty.length) return `<span class="kt-typing">${esc(ty.join(', '))} ${c.type === 'dm' ? '' : ty.length > 1 ? 'are ' : 'is '}typing…</span>`;
    if (c.type === 'dm') { const o = K.other(c); if (!o) return 'Message yourself'; if (K.isOnline(o)) return '<span class="kt-onl">online</span>'; const p = K.pres[o]; return p ? 'last seen ' + ago(p.t) : (Cos.db.users.find((u) => u.id === o) || {}).title || ''; }
    const on = c.members.filter((u) => u !== me().id && K.isOnline(u)).length; return c.members.length + ' members' + (on ? ' · ' + on + ' online' : '');
  }

  /* ================= UI ================= */
  function mount(root, opts) {
    opts = opts || {}; const S = { conv: opts.conv || null, q: '', filter: 'all', reply: null, edit: null, info: false, rec: null, firstUnread: null };
    root.innerHTML = `<div class="kt ${S.conv ? 'has-conv' : ''}" id="kt"><aside class="kt-list"><header class="kt-lh"><b>${opts.embedded ? '' : ''}Chats</b><div class="row" style="gap:6px">${opts.onClose ? '' : ''}<button class="kt-ib" id="ktNew" aria-label="New chat" title="New chat">${icon('edit-2', 18)}</button>${opts.onClose ? `<button class="kt-ib" id="ktX" aria-label="Close">${icon('x', 18)}</button>` : ''}</div></header>
      <div class="kt-search"><div class="input-group">${icon('search', 16)}<input class="input" id="ktQ" placeholder="Search chats and messages"></div><div class="kt-chips">${[['all', 'All'], ['unread', 'Unread'], ['groups', 'Groups']].map(([k, l]) => `<button data-flt="${k}" class="${k === 'all' ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="kt-rows" id="ktRows"></div><div class="kt-off" id="ktOff" hidden>${icon('wifi-off', 14)} Connecting to the server…</div></aside>
      <section class="kt-conv" id="ktConv"></section><aside class="kt-info" id="ktInfo"></aside></div>`;
    const el = $('#kt', root);
    const rowsBox = $('#ktRows', el), convBox = $('#ktConv', el), infoBox = $('#ktInfo', el);
    K.view = { get conv() { return S.conv; }, alive: () => el.isConnected };
    const go = (id) => { S.conv = id; S.reply = S.edit = null; S.info = false; S.firstUnread = null; el.classList.toggle('has-conv', !!id); if (opts.onNav) opts.onNav(id); drawList(); drawConv(true); };
    K.embedOpen = opts.embedded ? go : null;

    function drawList() {
      const q = S.q.toLowerCase(); let cs = sortedConvs();
      if (S.filter === 'unread') cs = cs.filter((c) => K.unread(c.id)); if (S.filter === 'groups') cs = cs.filter((c) => c.type !== 'dm');
      if (q) cs = cs.filter((c) => K.name(c).toLowerCase().includes(q));
      const pin = K.prefs().pinned || [], muted = K.prefs().muted || [];
      let html = cs.map((c) => { const l = K.last(c.id); const n = K.unread(c.id); const mine = l && l.from === me().id;
        return `<button class="kt-row ${c.id === S.conv ? 'on' : ''}" data-c="${c.id}">${convAvatar(c)}<span class="kt-rb"><span class="kt-r1"><b class="ellipsis">${esc(K.name(c))}</b><small class="${n ? 'kt-new' : ''}">${l ? (Date.now() - l.t < 864e5 && new Date(l.t).getDate() === new Date().getDate() ? hm(l.t) : dayLabel(l.t)) : ''}</small></span>
          <span class="kt-r2"><span class="ellipsis">${(() => { const ty = Object.entries(K.pres).find(([u, p]) => p.typing === c.id && u !== me().id); if (ty) return '<i class="kt-typing">typing…</i>'; if (!l) return '<i class="muted">No messages yet</i>'; return (mine && !l.sys ? ticks(c, l) + ' ' : '') + (c.type !== 'dm' && !mine && !l.sys ? esc(Cos.userName(l.from).split(' ')[0]) + ': ' : '') + esc(l.sys ? Cos.userName(l.from) + ' ' + l.sys : preview(l)); })()}</span><span class="kt-flags">${muted.includes(c.id) ? icon('bell-off', 13) : ''}${pin.includes(c.id) ? icon('map-pin', 13) : ''}${n ? `<em class="${muted.includes(c.id) ? 'mut' : ''}">${n}</em>` : ''}</span></span></span></button>`; }).join('');
      if (q.length > 1) { const hits = []; Object.keys(K.msgs).forEach((cid) => K.msgs[cid].forEach((m) => { if (!m.deleted && (m.text || '').toLowerCase().includes(q) && hits.length < 30) hits.push(m); })); if (hits.length) html += `<div class="kt-sec">Messages</div>` + hits.sort((a, b) => b.t - a.t).map((m) => `<button class="kt-row" data-c="${m.conv}" data-jump="${m.id}"><span class="kt-rb"><span class="kt-r1"><b class="ellipsis">${esc(K.name(K.convs[m.conv]))}</b><small>${dayLabel(m.t)}</small></span><span class="kt-r2"><span class="ellipsis">${esc(Cos.userName(m.from).split(' ')[0])}: ${esc(m.text.slice(0, 120))}</span></span></span></button>`).join(''); }
      rowsBox.innerHTML = html || `<div class="kt-empty">${icon('message-circle', 30)}<b>${q ? 'No chats found' : 'No chats yet'}</b><p class="small muted">${q ? 'Try another name.' : 'Start a chat with anyone in your team.'}</p>${q ? '' : `<button class="btn primary" id="ktStart">${icon('edit-2', 15)} New chat</button>`}</div>`;
      $$('[data-c]', rowsBox).forEach((b) => b.onclick = () => { go(b.dataset.c); if (b.dataset.jump) setTimeout(() => jump(b.dataset.jump), 120); });
      const st = $('#ktStart', rowsBox); if (st) st.onclick = newMenu;
      $('#ktOff', el).hidden = K.online || !K.started;
    }
    function ticks(c, m) {
      if (m.pending) return `<span class="kt-tk">${icon('clock', 13)}</span>`; if (m.failed) return `<span class="kt-tk bad" title="${esc(m.failed)}">${icon('alert-circle', 13)}</span>`;
      const others = c.members.filter((u) => u !== me().id); if (!others.length) return `<span class="kt-tk rd">${icon('check-check', 15)}</span>`;
      const read = others.every((u) => ((K.reads[c.id] || {})[u] || 0) >= m.seq); const del = others.every((u) => (K.deliv[u] || 0) >= m.seq);
      return `<span class="kt-tk ${read ? 'rd' : ''}" title="${read ? 'Read' : del ? 'Delivered' : 'Sent'}">${icon(read || del ? 'check-check' : 'check', 15)}</span>`;
    }
    function newMenu(e) { Cos.menu(e && e.currentTarget ? e.currentTarget : $('#ktNew', el), [{ label: 'New chat', icon: 'message-circle', run: () => pickPeople('New chat', 'Chat', [], async (ids) => { const c = await K.openDM(ids[0]); go(c.id); }, { single: true }) }, { label: 'New group', icon: 'users', run: () => pickPeople('New group', 'Create group', [], async (ids, name) => { const c = await K.saveGroup({ type: 'group', name, members: ids, note: 'created the group' }); go(c.id); }, { group: true }) }, { label: 'New announcement channel', icon: 'volume-2', run: () => pickPeople('New channel', 'Create channel', [], async (ids, name) => { const c = await K.saveGroup({ type: 'channel', name, members: ids, onlyAdmins: true, note: 'created the channel' }); go(c.id); }, { group: true, channel: true }) }]); }

    /* conversation */
    function msgHTML(c, m, prev) {
      if (m.sys) return `<div class="kt-sys"><span>${esc(Cos.userName(m.from))} ${esc(m.sys)} · ${hm(m.t)}</span></div>`;
      const mine = m.from === me().id; const grouped = prev && !prev.sys && prev.from === m.from && m.t - prev.t < 300000 && dayLabel(prev.t) === dayLabel(m.t);
      const rp = m.reply ? K.list(c.id).find((x) => x.id === m.reply) : null; const starred = (K.prefs().starred || []).includes(m.id);
      const reacts = {}; Object.entries(m.react || {}).forEach(([u, e]) => { (reacts[e] = reacts[e] || []).push(u); });
      let media = '';
      if (m.file && !m.deleted) {
        const k = kindOf(m.file); const local = m.localFile ? URL.createObjectURL(m.localFile) : '';
        if (m.file.voice || (k === 'audio')) media = `<div class="kt-voice">${icon(m.file.voice ? 'mic' : 'music', 16)}<audio controls preload="none" ${local ? `src="${local}"` : `data-src="${esc(m.file.id)}"`}></audio>${m.file.dur ? `<small>${Math.round(m.file.dur)}s</small>` : ''}</div>`;
        else if (k === 'image') media = `<button class="kt-img" data-view="${m.id}">${local ? `<img src="${local}" alt="">` : `<img data-src="${esc(m.file.id)}" alt="${esc(m.file.name)}">`}</button>`;
        else if (k === 'video') media = `<video class="kt-vid" controls preload="none" playsinline ${local ? `src="${local}"` : `data-src="${esc(m.file.id)}"`}></video>`;
        else media = `<button class="kt-doc" data-view="${m.id}"><span class="kt-dic">${icon(k === 'pdf' ? 'file' : k === 'archive' ? 'archive' : 'file-text', 20)}</span><span class="grow"><b class="ellipsis">${esc(m.file.name)}</b><small>${size(m.file.size)} · ${esc((m.file.name.split('.').pop() || '').toUpperCase())}</small></span>${icon('download', 16)}</button>`;
      }
      return `<div class="kt-msg ${mine ? 'me' : ''} ${grouped ? 'grp' : ''}" data-m="${m.id}" id="km-${m.id}">${!mine && c.type !== 'dm' && !grouped ? `<span class="kt-mav">${avatar(Cos.userName(m.from), 'sm')}</span>` : '<span class="kt-mav"></span>'}
        <div class="kt-bub ${m.file && !m.text && !m.deleted ? 'media' : ''}" style="--mw:${64 + (mine ? 20 : 0) + (m.edited ? 42 : 0) + ((K.prefs().starred || []).includes(m.id) ? 14 : 0)}px">${!mine && c.type !== 'dm' && !grouped ? `<b class="kt-who" style="color:${Cos.colorFor(Cos.userName(m.from))}">${esc(Cos.userName(m.from))}</b>` : ''}
          ${m.fwd ? `<i class="kt-fwd">${icon('share', 12)} Forwarded</i>` : ''}${rp ? `<button class="kt-quote" data-jump="${rp.id}"><b>${esc(rp.from === me().id ? 'You' : Cos.userName(rp.from))}</b><span>${esc(preview(rp).slice(0, 90))}</span></button>` : ''}
          ${m.deleted ? `<i class="kt-del">${icon('slash', 13)} This message was deleted</i>` : media + (m.text ? `<p>${fmt(m.text)}</p>` : '')}
          <span class="kt-meta">${starred ? icon('star', 11) : ''}${m.edited ? 'edited · ' : ''}${hm(m.t)}${mine && !m.deleted ? ticks(c, m) : ''}</span>
          ${!m.deleted && !m.pending ? `<button class="kt-more" data-act="${m.id}" aria-label="Message options">${icon('chevron-down', 15)}</button>` : ''}
          ${m.failed ? `<button class="kt-retry" data-retry="${m.id}">Not sent · Retry</button>` : ''}</div>
        ${Object.keys(reacts).length ? `<div class="kt-reacts">${Object.entries(reacts).map(([e, us]) => `<button data-re="${m.id}" data-emo="${e}" class="${us.includes(me().id) ? 'mine' : ''}" title="${esc(us.map((u) => Cos.userName(u)).join(', '))}">${e}${us.length > 1 ? ' ' + us.length : ''}</button>`).join('')}</div>` : ''}</div>`;
    }
    function fmt(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>').replace(/\n/g, '<br>'); }
    function drawConv(fresh) {
      const c = K.convs[S.conv];
      if (!c) { convBox.innerHTML = `<div class="kt-hello"><span class="kt-logo">${icon('send', 34)}</span><h2>Chat</h2><p class="muted">Message anyone in your team — chats, groups, files and voice notes, on desktop and phone.</p><div class="row" style="gap:8px;justify-content:center"><button class="btn primary" id="ktH1">${icon('edit-2', 15)} New chat</button>${'Notification' in window && Notification.permission === 'default' ? `<button class="btn" id="ktN">${icon('bell', 15)} Turn on desktop alerts</button>` : ''}</div></div>`; const h = $('#ktH1', convBox); if (h) h.onclick = newMenu; const n = $('#ktN', convBox); if (n) n.onclick = () => Notification.requestPermission().then(() => drawConv()); infoBox.innerHTML = ''; el.classList.remove('info'); return; }
      const box0 = $('#ktMsgs', convBox); const atBottom = !box0 || box0.scrollHeight - box0.scrollTop - box0.clientHeight < 120; const keepTop = box0 ? box0.scrollTop : 0;
      const canPost = !(c.type === 'channel' && !(c.admins || []).includes(me().id));
      if (fresh || !$('#ktMsgs', convBox)) {
        const r = (K.reads[c.id] || {})[me().id] || 0; const fu = K.list(c.id).find((m) => m.seq > r && m.from !== me().id && !m.sys); S.firstUnread = fu ? fu.id : null;
        convBox.innerHTML = `<header class="kt-ch"><button class="kt-ib kt-back" id="ktBack" aria-label="Back">${icon('arrow-left', 20)}</button><button class="kt-who2" id="ktInfoB">${convAvatar(c)}<span><b class="ellipsis">${esc(K.name(c))}</b><small id="ktStat">${status(c)}</small></span></button><div class="row" style="gap:4px"><button class="kt-ib" id="ktFind" aria-label="Search in chat" title="Search in chat">${icon('search', 18)}</button><button class="kt-ib" id="ktMenu" aria-label="Chat menu">${icon('more-vertical', 18)}</button></div></header>
          <div class="kt-pin" id="ktPin"></div><div class="kt-msgs" id="ktMsgs"></div><button class="kt-down" id="ktDown" hidden aria-label="Scroll to latest">${icon('chevron-down', 18)}<em id="ktDownN"></em></button>
          ${canPost ? `<footer class="kt-comp" id="ktComp"><div class="kt-bar" id="ktBar" hidden></div><div class="kt-row2"><button class="kt-ib" id="ktEmo" aria-label="Emoji">${icon('smile', 20)}</button><button class="kt-ib" id="ktAtt" aria-label="Attach file">${icon('paperclip', 20)}</button><div class="kt-inp"><textarea id="ktT" rows="1" placeholder="Message"></textarea></div><button class="kt-send" id="ktSend" aria-label="Send">${icon('mic', 20)}</button></div></footer>` : `<footer class="kt-comp ro">${icon('lock', 14)} Only admins can post in this channel</footer>`}`;
        wireConv(c);
      } else { $('#ktStat', convBox).innerHTML = status(c); }
      const box = $('#ktMsgs', convBox); const l = K.list(c.id); let html = '', prev = null, lastDay = '';
      l.forEach((m) => { const d = dayLabel(m.t); if (d !== lastDay) { html += `<div class="kt-day"><span>${d}</span></div>`; lastDay = d; prev = null; } if (m.id === S.firstUnread) html += `<div class="kt-unr"><span>Unread messages</span></div>`; html += msgHTML(c, m, prev); prev = m; });
      box.innerHTML = html || `<div class="kt-day"><span>${c.type === 'dm' ? 'Say hi 👋' : 'No messages yet'}</span></div>`;
      const pm = c.pinned && l.find((m) => m.id === c.pinned && !m.deleted); $('#ktPin', convBox).innerHTML = pm ? `<button data-jump="${pm.id}">${icon('map-pin', 14)}<span class="ellipsis"><b>Pinned</b> ${esc(preview(pm).slice(0, 120))}</span></button>` : '';
      wireMsgs(c, box);
      if (fresh) { const u = S.firstUnread && $('#km-' + S.firstUnread, box); if (u) u.scrollIntoView({ block: 'center' }); else box.scrollTop = box.scrollHeight; }
      else if (atBottom) box.scrollTop = box.scrollHeight; else box.scrollTop = keepTop;
      if (!document.hidden) K.read(c.id);
      if (S.info) drawInfo(c);
    }
    function jump(id) { const n = $('#km-' + id, convBox); if (n) { n.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 1400); } }
    function wireMsgs(c, box) {
      const io = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => ents.forEach(async (en) => { if (!en.isIntersecting) return; io.unobserve(en.target); const u = await blobURL(en.target.dataset.src); if (u) en.target.src = u; }), { root: box, rootMargin: '300px' }) : null;
      $$('[data-src]', box).forEach((x) => (io ? io.observe(x) : blobURL(x.dataset.src).then((u) => { if (u) x.src = u; })));
      $$('[data-jump]', convBox).forEach((b) => b.onclick = () => jump(b.dataset.jump));
      $$('[data-view]', box).forEach((b) => b.onclick = () => { const m = K.list(c.id).find((x) => x.id === b.dataset.view); if (!m || !m.file) return; const media = K.list(c.id).filter((x) => x.file && !x.deleted && ['image', 'video'].includes(kindOf(x.file))); const it = (x) => ({ id: x.id, name: x.file.name, fileId: x.file.id, size: x.file.size, kind: kindOf(x.file), created: x.t }); const list = kindOf(m.file) === 'image' ? media.map(it) : [it(m)]; const cur = list.find((x) => x.id === m.id) || it(m); if (Cos.vaultView) Cos.vaultView(cur, list); else blobURL(m.file.id).then((u) => u && window.open(u)); });
      $$('[data-re]', box).forEach((b) => b.onclick = () => { K.act('react', { id: b.dataset.re, emoji: b.dataset.emo }); });
      $$('[data-retry]', box).forEach((b) => b.onclick = async () => { const m = K.list(c.id).find((x) => x.id === b.dataset.retry); if (!m) return; K.msgs[c.id] = K.list(c.id).filter((x) => x !== m); K.send(c.id, { text: m.text, file: m.localFile ? null : m.file, localFile: m.localFile, reply: m.reply }); });
      $$('[data-act]', box).forEach((b) => b.onclick = (e) => { e.stopPropagation(); msgMenu(c, K.list(c.id).find((x) => x.id === b.dataset.act), b); });
      $$('.kt-msg', box).forEach((n) => { n.oncontextmenu = (e) => { const m = K.list(c.id).find((x) => x.id === n.dataset.m); if (!m || m.deleted || m.pending || m.sys) return; e.preventDefault(); msgMenu(c, m, e); }; let lp; n.addEventListener('touchstart', () => { lp = setTimeout(() => { const m = K.list(c.id).find((x) => x.id === n.dataset.m); if (m && !m.deleted && !m.pending) msgMenu(c, m, n.querySelector('.kt-bub')); }, 520); }, { passive: true }); n.addEventListener('touchend', () => clearTimeout(lp)); n.addEventListener('touchmove', () => clearTimeout(lp), { passive: true }); });
      const down = $('#ktDown', convBox); box.onscroll = () => { const far = box.scrollHeight - box.scrollTop - box.clientHeight > 300; down.hidden = !far; };
      down.onclick = () => { box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' }); };
    }
    function msgMenu(c, m, anchor) {
      if (!m) return; const mine = m.from === me().id; const admin = (c.admins || []).includes(me().id); const st = K.prefs().starred || [];
      const menu = Cos.menu(anchor, [{ label: 'Reply', icon: 'corner-up-left', run: () => { S.reply = m.id; S.edit = null; bar(); } }].concat(m.text ? [{ label: 'Copy text', icon: 'copy', run: () => { navigator.clipboard && navigator.clipboard.writeText(m.text); Cos.toast('Copied'); } }] : [])
        .concat([{ label: 'Forward', icon: 'share', run: () => chooseConvs('Forward to…', async (ids) => { for (const id of ids) await K.send(id, { text: m.text, file: m.file, fwd: true }); Cos.toast('Forwarded'); }) }, { label: st.includes(m.id) ? 'Unstar' : 'Star', icon: 'star', run: () => { K.setPrefs({ starred: st.includes(m.id) ? st.filter((x) => x !== m.id) : st.concat([m.id]) }); drawConv(); } }])
        .concat(c.type === 'dm' || admin ? [{ label: c.pinned === m.id ? 'Unpin' : 'Pin to top', icon: 'map-pin', run: () => K.act('pin', { id: m.id }) }] : [])
        .concat(m.file ? [{ label: 'Save to Files', icon: 'hard-drive', run: async () => { const b = await Cos.files.get(m.file.id); if (!b || !Cos.vaultUpload) return Cos.toast('Could not save', null, 'error'); await Cos.vaultUpload([new File([b], m.file.name, { type: m.file.type || b.type })], null); } }, { label: 'Download', icon: 'download', run: async () => { const b = await Cos.files.get(m.file.id); if (b) Cos.download(b, m.file.name); } }] : [])
        .concat(mine && m.text && !m.file && Date.now() - m.t < 15 * 60000 ? [{ label: 'Edit', icon: 'edit-2', run: () => { S.edit = m.id; S.reply = null; bar(); const t = $('#ktT', convBox); if (t) { t.value = m.text; t.focus(); grow(t); toggleSend(); } } }] : [])
        .concat(mine || admin ? ['-', { label: 'Delete for everyone', icon: 'trash-2', danger: true, run: async () => { if (await Cos.confirm('Delete this message?', 'It will be removed for everyone in the chat.', 'Delete')) K.act('delete', { id: m.id }); } }] : []));
      const strip = document.createElement('div'); strip.className = 'kt-emostrip'; strip.innerHTML = EMO.map((e) => `<button data-e="${e}">${e}</button>`).join(''); menu.prepend(strip);
      strip.onclick = (e) => { const b = e.target.closest('[data-e]'); if (!b) return; menu.remove(); K.act('react', { id: m.id, emoji: b.dataset.e }); };
    }
    function bar() {
      const b = $('#ktBar', convBox); if (!b) return; const id = S.edit || S.reply; const m = id && K.list(S.conv).find((x) => x.id === id);
      if (!m) { b.hidden = true; b.innerHTML = ''; return; }
      b.hidden = false; b.innerHTML = `${icon(S.edit ? 'edit-2' : 'corner-up-left', 16)}<span class="grow"><b>${S.edit ? 'Edit message' : 'Replying to ' + esc(m.from === me().id ? 'yourself' : Cos.userName(m.from))}</b><small class="ellipsis">${esc(preview(m).slice(0, 120))}</small></span><button class="kt-ib" id="ktBarX" aria-label="Cancel">${icon('x', 16)}</button>`;
      $('#ktBarX', b).onclick = () => { if (S.edit) { $('#ktT', convBox).value = ''; toggleSend(); } S.reply = S.edit = null; bar(); };
      const t = $('#ktT', convBox); if (t) t.focus();
    }
    const grow = (t) => { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight) + 'px'; };
    function toggleSend() { const t = $('#ktT', convBox), s = $('#ktSend', convBox); if (!t || !s) return; const has = !!t.value.trim(); s.innerHTML = icon(has || S.edit ? 'send' : 'mic', 20); s.setAttribute('aria-label', has ? 'Send' : 'Record voice message'); s.classList.toggle('mic', !has && !S.edit); }
    async function sendText() {
      const t = $('#ktT', convBox); const text = t.value.trim(); if (!text) return;
      if (S.edit) { await K.act('edit', { id: S.edit, text }); S.edit = null; t.value = ''; bar(); toggleSend(); grow(t); return; }
      t.value = ''; grow(t); toggleSend(); const reply = S.reply; S.reply = null; bar(); await K.send(S.conv, { text, reply });
    }
    async function sendFiles(files) { files = Array.from(files || []).slice(0, 20); if (!files.length) return; const t = $('#ktT', convBox); const cap = t ? t.value.trim() : ''; if (t) { t.value = ''; toggleSend(); }
      for (let i = 0; i < files.length; i++) { if (files[i].size > 500 * 1048576) { Cos.toast(files[i].name + ' is over 500 MB', null, 'error'); continue; } K.send(S.conv, { localFile: files[i], text: i === 0 ? cap : '', reply: i === 0 ? S.reply : null }); } S.reply = null; bar(); }
    async function record() {
      if (S.rec) return; if (!navigator.mediaDevices || !window.MediaRecorder) return Cos.toast('Voice notes need a secure (https) link or localhost', null, 'error');
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return Cos.toast('Allow the microphone to record', null, 'error'); }
      const rec = new MediaRecorder(stream); const chunks = []; const t0 = Date.now(); S.rec = rec; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const comp = $('#ktComp', convBox); const row = $('.kt-row2', comp); const old = row.innerHTML;
      row.innerHTML = `<button class="kt-ib" id="ktRx" aria-label="Cancel recording">${icon('trash-2', 19)}</button><div class="kt-recording"><i></i><span id="ktRt">0:00</span><small>Recording…</small></div><button class="kt-send" id="ktRs" aria-label="Send voice message">${icon('send', 20)}</button>`;
      const tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); const e = $('#ktRt', comp); if (e) e.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (s >= 300) $('#ktRs', comp).click(); }, 250);
      const end = (sendIt) => { clearInterval(tick); rec.onstop = () => { stream.getTracks().forEach((x) => x.stop()); S.rec = null; row.innerHTML = old; wireComposer(); if (sendIt && chunks.length) { const type = rec.mimeType || 'audio/webm'; const f = new File(chunks, 'Voice ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + (type.includes('mp4') ? '.m4a' : '.webm'), { type }); K.send(S.conv, { localFile: f, fileExtra: { voice: true, dur: (Date.now() - t0) / 1000 } }); } }; rec.stop(); };
      $('#ktRx', comp).onclick = () => end(false); $('#ktRs', comp).onclick = () => end(true); rec.start();
    }
    function wireComposer() {
      const t = $('#ktT', convBox); if (!t) return; const c = K.convs[S.conv];
      t.oninput = () => { grow(t); toggleSend(); if (t.value) K.typing(c.id); };
      t.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); sendText(); } if (e.key === 'Escape' && (S.reply || S.edit)) { $('#ktBarX', convBox) && $('#ktBarX', convBox).click(); } if (e.key === 'ArrowUp' && !t.value) { const l = K.list(c.id).filter((m) => m.from === me().id && m.text && !m.file && !m.deleted && Date.now() - m.t < 15 * 60000).pop(); if (l) { e.preventDefault(); S.edit = l.id; bar(); t.value = l.text; grow(t); toggleSend(); } } };
      t.onpaste = (e) => { const fs = Array.from((e.clipboardData || {}).files || []); if (fs.length) { e.preventDefault(); sendFiles(fs); } };
      $('#ktSend', convBox).onclick = () => (t.value.trim() || S.edit ? sendText() : record());
      $('#ktAtt', convBox).onclick = (e) => Cos.menu(e.currentTarget, [{ label: 'Photos & videos', icon: 'image', run: async () => sendFiles(await Cos.pickFile('image/*,video/*', true)) }, { label: 'Document or any file', icon: 'file-text', run: async () => sendFiles(await Cos.pickFile('', true)) }, { label: 'Camera', icon: 'camera', run: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment'); i.onchange = () => sendFiles(i.files); i.click(); } }].concat(Cos.db.vault && Cos.db.vault.items && Cos.db.vault.items.length ? [{ label: 'From Files', icon: 'hard-drive', run: () => vaultPick() }] : []));
      $('#ktEmo', convBox).onclick = (e) => { const m = Cos.menu(e.currentTarget, [{ label: 'Emoji', header: true }]); m.classList.add('kt-emomenu'); m.insertAdjacentHTML('beforeend', `<div class="kt-emogrid">${EMOJI.map((x) => `<button data-e="${x}">${x}</button>`).join('')}</div>`); m.onclick = (ev) => { const b = ev.target.closest('[data-e]'); if (!b) return; const p = t.selectionStart || t.value.length; t.value = t.value.slice(0, p) + b.dataset.e + t.value.slice(p); t.focus(); t.setSelectionRange(p + b.dataset.e.length, p + b.dataset.e.length); toggleSend(); }; };
      toggleSend();
    }
    function vaultPick() {
      const items = (Cos.db.vault.items || []).filter((x) => !x.deleted).slice().sort((a, b) => b.created - a.created).slice(0, 200);
      Cos.modal({ title: 'Send from Files', body: `<div class="kt-pick">${items.map((x) => `<label class="kt-pi"><span class="kt-dic">${icon('file', 16)}</span><span class="grow"><b class="ellipsis">${esc(x.name)}</b><small>${size(x.size)}</small></span><input type="checkbox" class="ck-box" value="${x.id}"></label>`).join('')}</div>`, foot: '<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Send</button>',
        onOk: (m) => { const ids = $$('input:checked', m).map((i) => i.value); if (!ids.length) throw new Error('Pick a file'); ids.forEach((id) => { const x = items.find((i) => i.id === id); K.send(S.conv, { file: { id: x.fileId, name: x.name, size: x.size, type: x.type } }); }); } });
    }
    function wireConv(c) {
      $('#ktBack', convBox).onclick = () => go(null);
      $('#ktInfoB', convBox).onclick = () => { S.info = !S.info; el.classList.toggle('info', S.info); if (S.info) drawInfo(c); };
      $('#ktFind', convBox).onclick = () => { $('#ktQ', el).focus(); el.classList.remove('has-conv'); };
      const muted = () => (K.prefs().muted || []).includes(c.id); const pinned = () => (K.prefs().pinned || []).includes(c.id);
      $('#ktMenu', convBox).onclick = (e) => Cos.menu(e.currentTarget, [{ label: c.type === 'dm' ? 'Contact info' : 'Group info', icon: 'info', run: () => { S.info = true; el.classList.add('info'); drawInfo(c); } }, { label: muted() ? 'Unmute notifications' : 'Mute notifications', icon: muted() ? 'bell' : 'bell-off', run: () => { const m = K.prefs().muted || []; K.setPrefs({ muted: muted() ? m.filter((x) => x !== c.id) : m.concat([c.id]) }); drawList(); } }, { label: pinned() ? 'Unpin chat' : 'Pin chat', icon: 'map-pin', run: () => { const p = K.prefs().pinned || []; K.setPrefs({ pinned: pinned() ? p.filter((x) => x !== c.id) : p.concat([c.id]) }); drawList(); } }, { label: 'Export chat', icon: 'download', run: () => { const txt = K.list(c.id).filter((m) => !m.deleted).map((m) => `[${new Date(m.t).toLocaleString('en-IN')}] ${Cos.userName(m.from)}: ${m.sys ? m.sys : (m.text || '') + (m.file ? ' <' + m.file.name + '>' : '')}`).join('\n'); Cos.download(new Blob([txt], { type: 'text/plain' }), 'Chat - ' + K.name(c).replace(/[^\w ]+/g, '') + '.txt'); } }].concat(c.type !== 'dm' ? ['-', { label: 'Leave ' + (c.type === 'channel' ? 'channel' : 'group'), icon: 'log-out', danger: true, run: async () => { if (await Cos.confirm('Leave “' + K.name(c) + '”?', 'You will stop getting its messages.', 'Leave')) { await K.saveGroup({ id: c.id, leave: true, note: 'left' }); delete K.convs[c.id]; go(null); } } }] : []));
      // drag & drop files onto the conversation
      const zone = $('#ktMsgs', convBox); ['dragenter', 'dragover'].forEach((ev) => convBox.addEventListener(ev, (e) => { if (Array.from((e.dataTransfer || {}).types || []).includes('Files') && $('#ktComp', convBox)) { e.preventDefault(); convBox.classList.add('drop'); } }));
      convBox.addEventListener('dragleave', (e) => { if (!convBox.contains(e.relatedTarget)) convBox.classList.remove('drop'); });
      convBox.addEventListener('drop', (e) => { if (!(e.dataTransfer && e.dataTransfer.files.length) || !$('#ktComp', convBox)) return; e.preventDefault(); convBox.classList.remove('drop'); sendFiles(e.dataTransfer.files); });
      zone.dataset.drop = 'Drop files to send';
      wireComposer(); bar(); setTimeout(() => { const t = $('#ktT', convBox); if (t && matchMedia('(pointer:fine)').matches) t.focus(); }, 60);
    }
    function drawInfo(c) {
      const admin = (c.admins || []).includes(me().id); const files = K.list(c.id).filter((m) => m.file && !m.deleted); const o = K.other(c); const ou = o && Cos.db.users.find((u) => u.id === o);
      infoBox.innerHTML = `<header class="kt-ih"><button class="kt-ib" id="ktIx" aria-label="Close info">${icon('x', 18)}</button><b>${c.type === 'dm' ? 'Contact info' : c.type === 'channel' ? 'Channel info' : 'Group info'}</b></header>
        <div class="kt-ib1">${convAvatar(c, true)}<h3>${esc(K.name(c))}</h3><p class="muted small">${c.type === 'dm' ? esc(ou ? (ou.title || ou.role) + (ou.email ? ' · ' + ou.email : '') : '') : c.members.length + ' members'}</p>${c.type !== 'dm' && admin ? `<button class="btn sm" id="ktRen">${icon('edit-2', 13)} Rename</button>` : ''}${c.desc ? `<p class="small mt-8">${esc(c.desc)}</p>` : ''}</div>
        <div class="kt-isec"><div class="row between"><b>Media & files</b><span class="xs muted">${files.length}</span></div><div class="kt-mgrid">${files.slice(-9).reverse().map((m) => ['image'].includes(kindOf(m.file)) ? `<button data-view="${m.id}"><img data-src="${esc(m.file.id)}" alt=""></button>` : `<button data-view="${m.id}" title="${esc(m.file.name)}">${icon(m.file.voice ? 'mic' : 'file', 20)}</button>`).join('') || '<span class="xs muted">Nothing shared yet.</span>'}</div></div>
        ${c.type !== 'dm' ? `<div class="kt-isec"><div class="row between"><b>Members</b>${admin ? `<button class="btn sm" id="ktAdd">${icon('user-plus', 13)} Add</button>` : ''}</div>${c.members.map((u) => `<div class="kt-mem">${avatar(Cos.userName(u), 'sm')}<span class="grow">${esc(Cos.userName(u))}${u === me().id ? ' (you)' : ''}</span>${(c.admins || []).includes(u) ? '<span class="badge n">Admin</span>' : ''}${admin && u !== me().id ? `<button class="kt-ib" data-mm="${u}" aria-label="Member options">${icon('more-vertical', 15)}</button>` : ''}</div>`).join('')}</div>` : ''}`;
      $('#ktIx', infoBox).onclick = () => { S.info = false; el.classList.remove('info'); };
      $$('[data-src]', infoBox).forEach((x) => blobURL(x.dataset.src).then((u) => { if (u) x.src = u; }));
      $$('[data-view]', infoBox).forEach((b) => b.onclick = () => { const m = files.find((x) => x.id === b.dataset.view); if (m && Cos.vaultView) Cos.vaultView({ name: m.file.name, fileId: m.file.id, size: m.file.size, kind: kindOf(m.file), created: m.t }); });
      const ren = $('#ktRen', infoBox); if (ren) ren.onclick = async () => { const n = await Cos.prompt('Rename', c.name, 'Name'); if (n) K.saveGroup({ id: c.id, name: n, note: 'renamed the group to “' + n + '”' }); };
      const add = $('#ktAdd', infoBox); if (add) add.onclick = () => pickPeople('Add members', 'Add', c.members.filter((x) => x !== me().id), (ids) => K.saveGroup({ id: c.id, members: ids, note: 'updated the members' }), { allowEmpty: true });
      $$('[data-mm]', infoBox).forEach((b) => b.onclick = () => { const u = b.dataset.mm; const isA = (c.admins || []).includes(u); Cos.menu(b, [{ label: 'Message ' + Cos.userName(u).split(' ')[0], icon: 'message-circle', run: async () => { const d = await K.openDM(u); go(d.id); } }, { label: isA ? 'Remove as admin' : 'Make admin', icon: 'shield', run: () => K.saveGroup({ id: c.id, admins: isA ? c.admins.filter((x) => x !== u) : (c.admins || []).concat([u]), note: (isA ? 'removed ' : 'made ') + Cos.userName(u) + (isA ? ' as admin' : ' an admin') }) }, { label: 'Remove from group', icon: 'user-x', danger: true, run: () => K.saveGroup({ id: c.id, members: c.members.filter((x) => x !== u), admins: (c.admins || []).filter((x) => x !== u), note: 'removed ' + Cos.userName(u) }) }]); });
    }

    $('#ktNew', el).onclick = newMenu;
    const X = $('#ktX', el); if (X) X.onclick = opts.onClose;
    let qt; $('#ktQ', el).oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value.trim(); drawList(); }, 150); };
    $$('[data-flt]', el).forEach((b) => b.onclick = () => { S.filter = b.dataset.flt; $$('[data-flt]', el).forEach((x) => x.classList.toggle('on', x === b)); drawList(); });
    const onK = () => { if (!el.isConnected) { window.removeEventListener('kite', onK); return; } drawList(); if (S.conv) { if (!K.convs[S.conv]) return go(null); const t = $('#ktT', convBox); const typing = t && document.activeElement === t; drawConv(); if (typing) t.focus(); } };
    window.addEventListener('kite', onK);
    const vis = () => { if (!el.isConnected) return document.removeEventListener('visibilitychange', vis); if (!document.hidden && S.conv) K.read(S.conv); }; document.addEventListener('visibilitychange', vis);
    if (!Cos.server) { rowsBox.innerHTML = `<div class="kt-empty">${icon('wifi-off', 30)}<b>Chat needs the Cospeld server</b><p class="small muted">Open Cospeld through start-windows.bat (or your hosted link) so everyone shares the same chats.</p></div>`; return; }
    K.start(); drawList(); drawConv(true);
    return { open: go };
  }
  K.mount = mount;

  /* ================= app registration ================= */
  function starredView(ctx) {
    const st = K.prefs().starred || []; const list = []; Object.keys(K.msgs).forEach((c) => K.msgs[c].forEach((m) => { if (st.includes(m.id) && !m.deleted) list.push(m); }));
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Starred messages</h1><p>Messages you starred in any chat.</p></div></div>${list.length ? `<div class="card">${list.sort((a, b) => b.t - a.t).map((m) => `<a class="at-row" href="#/kite/chats/${m.conv}"><span class="grow" style="min-width:0"><b>${esc(Cos.userName(m.from))} · ${esc(K.name(K.convs[m.conv]))}</b><small class="ellipsis">${esc(preview(m))}</small></span><small class="muted">${dayLabel(m.t)}</small></a>`).join('')}</div>` : Cos.empty('star', 'No starred messages', 'Open a message’s menu and choose Star to keep it here.')}`;
  }
  function mediaView(ctx) {
    const list = []; Object.keys(K.msgs).forEach((c) => K.msgs[c].forEach((m) => { if (m.file && !m.deleted) list.push(m); }));
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Shared files</h1><p>Every photo, video, voice note and document shared in your chats.</p></div></div>${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>File</th><th class="hide-m">Chat</th><th class="hide-m">From</th><th class="right">Size</th><th></th></tr></thead><tbody>${list.sort((a, b) => b.t - a.t).map((m) => `<tr><td><b class="ellipsis">${esc(m.file.voice ? '🎤 ' + m.file.name : m.file.name)}</b><div class="xs muted">${dayLabel(m.t)} ${hm(m.t)}</div></td><td class="hide-m">${esc(K.name(K.convs[m.conv]))}</td><td class="hide-m">${esc(Cos.userName(m.from))}</td><td class="right num">${size(m.file.size)}</td><td class="right"><div class="row end" style="gap:6px"><button class="btn sm" data-o="${m.id}">${icon('eye', 13)} Open</button><a class="btn sm ghost" href="#/kite/chats/${m.conv}">Go to chat</a></div></td></tr>`).join('')}</tbody></table></div>` : Cos.empty('paperclip', 'No files yet', 'Files you send or receive in Chat show here.')}`;
    $$('[data-o]', ctx.el).forEach((b) => b.onclick = () => { const m = list.find((x) => x.id === b.dataset.o); if (m && Cos.vaultView) Cos.vaultView({ name: m.file.name, fileId: m.file.id, size: m.file.size, kind: kindOf(m.file), created: m.t }); });
  }
  if (Cos.register) Cos.register('kite', {
    name: 'Chat', cat: 'Messenger', icon: 'send', tagline: 'Chat with your whole team — groups, channels, photos, voice notes and any file, with blue ticks and instant delivery.',
    nav: [{ id: 'chats', label: 'Chats', icon: 'message-circle', badge: true }, { id: 'starred', label: 'Starred', icon: 'star' }, { id: 'media', label: 'Shared files', icon: 'paperclip' }],
    init: () => {}, render: (view, ctx) => {
      if (view === 'starred') return starredView(ctx); if (view === 'media') return mediaView(ctx);
      ctx.el.classList.add('flush', 'kt-host'); ctx.crumb('Chats');
      mount(ctx.el, { conv: ctx.params[0] || null, onNav: (id) => history.replaceState(null, '', '#/kite/chats' + (id ? '/' + id : '')) });
      Cos.cleanup = () => { ctx.el.classList.remove('flush', 'kt-host'); K.view = null; };
    },
    badges: () => [['chats', K.totalUnread()]],
    stat: () => ({ v: String(K.totalUnread()), l: 'unread messages' }),
    search: (q) => Object.values(K.convs).filter((c) => K.name(c).toLowerCase().includes(q)).slice(0, 6).map((c) => ({ label: K.name(c), sub: 'Chat', icon: 'message-circle', go: '#/kite/chats/' + c.id }))
  });

  /* start in the background as soon as someone is signed in, everywhere (workspace and driver app) */
  const boot = () => { if (Cos.user && Cos.db && Cos.user() && Cos.server) K.start(); else if (K.started && !(Cos.user && Cos.user())) K.stop(); badge(); };
  setInterval(boot, 3000); document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 1500));
})();
