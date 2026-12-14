/* Admin — admin & access: people, credentials, product access, plans & billing, live monitoring, data explorer. */
(function () {
  'use strict';
  const { $, $$, esc, uid, ago, avatar, inr, fmtDate, fmtTime } = Cos;
  const PLANS = [
    { id: 'Starter', price: 0, seats: 3, desc: 'For trying Cospeld', feats: ['Sales, Billing, Docs, Tasks', '3 users', 'Local storage & backups', 'Community support'] },
    { id: 'Pro', price: 499, seats: 10, desc: 'For growing teams', feats: ['All 7 apps incl. Whiteboard & Assistant', 'Up to 10 users', 'Admin monitoring & audit log', 'GST returns & reports', 'Priority email support'] },
    { id: 'Business', price: 999, seats: 50, desc: 'For multi-team businesses', feats: ['Everything in Pro', 'Up to 50 users', 'Teams & department access', 'Advanced permissions', 'Phone support & onboarding'] }
  ];
  const ADDONS = [{ id: 'museplus', name: 'Assistant Plus', app: 'muse', price: 199, desc: 'Daily briefings and deeper idea packs' }, { id: 'ledgerpro', name: 'Billing Pro', app: 'ledger', price: 299, desc: 'Multi-branch, e-way bill fields, advanced GST reports' }, { id: 'formabig', name: 'Docs Large Files', app: 'forma', price: 149, desc: 'Optimised loading for 100k+ row sheets and 500-page PDFs' }, { id: 'orbitauto', name: 'Sales Automation', app: 'orbit', price: 249, desc: 'Follow-up rules and auto-assignment' }];
  const randPass = () => { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const a = new Uint32Array(10); crypto.getRandomValues(a); a.forEach((x) => (s += c[x % c.length])); return s.slice(0, 4) + '-' + s.slice(4, 8) + (a[9] % 90 + 10); };

  function ensure(db) { db.plans = db.plans || {}; db.plans.tier = db.plans.tier || 'Pro'; db.plans.seats = db.plans.seats || 10; db.plans.addons = db.plans.addons || {}; db.plans.history = db.plans.history || []; db.teams = db.teams || []; db.security = db.security || { minPass: 6, timeout: 0, lockOnOpen: true }; }

  function render(view, ctx) {
    ensure(Cos.db);
    if (!Cos.isAdmin()) { ctx.el.innerHTML = Cos.empty('lock', 'Admins only', 'Admin is available to the workspace owner and admins.'); return; }
    ({ overview, people, teams, billing, activity, data: explorer, security }[view] || overview)(ctx);
  }

  /* ---------- overview ---------- */
  function overview(ctx) {
    const db = Cos.db; const users = db.users; const dayAgo = Date.now() - 864e5;
    const active = users.filter((u) => u.lastLogin && u.lastLogin > dayAgo).length;
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return { key: d.toISOString().slice(0, 10), l: d.toLocaleDateString('en-IN', { weekday: 'short' }) }; });
    const perDay = days.map((d) => ({ l: d.l, v: db.audit.filter((a) => new Date(a.t).toISOString().slice(0, 10) === d.key).length }));
    const perApp = Cos.ORDER.map((id, i) => ({ l: Cos.apps[id].name, v: db.audit.filter((a) => a.app === id).length, c: getComputedStyle(document.documentElement).getPropertyValue('--c-' + id).trim() || Cos.palette[i] })).filter((x) => x.v);
    const perUser = users.map((u) => ({ u, n: db.audit.filter((a) => a.user === u.id && a.t > Date.now() - 7 * 864e5).length })).sort((a, b) => b.n - a.n);
    const maxN = Math.max(1, ...perUser.map((x) => x.n));
    ctx.actions(`<a class="btn" href="#/keystone/activity">${icon('activity')}<span class="lbl">Activity</span></a><button class="btn primary" id="au">${icon('user-plus')}<span class="lbl">Add person</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Workspace overview</h1><p>${esc(db.meta.workspace)} · ${esc(db.plans.tier)} plan · one considered view of people, access and activity.</p></div></div>
      <div class="kpis stagger"><div class="kpi"><div class="k-label">People</div><div class="k-val">${users.length}<span class="small muted"> / ${db.plans.seats} seats</span></div><div class="bar mt-8"><i style="width:${(users.length / db.plans.seats) * 100}%"></i></div><span class="k-ic">${icon('users', 17)}</span></div>
        <div class="kpi"><div class="k-label">Active today</div><div class="k-val">${active}</div><div class="k-sub row" style="gap:6px"><i class="live-dot"></i> signed in within 24h</div><span class="k-ic">${icon('activity', 17)}</span></div>
        <div class="kpi"><div class="k-label">Actions this week</div><div class="k-val">${perDay.reduce((s, d) => s + d.v, 0)}</div><div class="k-sub">${db.audit.length} events logged</div><span class="k-ic">${icon('bar-chart-2', 17)}</span></div>
        <div class="kpi"><div class="k-label">Storage</div><div class="k-val" id="stv">…</div><div class="k-sub">${Cos.server ? 'Hidden folder on this computer' : 'Browser storage'}</div><span class="k-ic">${icon('hard-drive', 17)}</span></div></div>
      <div class="grid-21 mt-16"><div class="card"><div class="card-h"><h3>Activity — last 7 days</h3></div>${Cos.chart.bars(perDay, { color: 'var(--brand)' })}</div><div class="card"><div class="card-h"><h3>Usage by app</h3></div>${Cos.chart.donut(perApp, { label: 'Events' })}</div></div>
      <div class="grid-21 mt-16"><div class="card"><div class="card-h"><h3 class="row" style="gap:8px"><i class="live-dot"></i> Live activity</h3><a class="btn sm ghost" href="#/keystone/activity">Full log</a></div><div class="feed">${db.audit.slice(0, 12).map((a) => `<div class="feed-i">${avatar(Cos.userName(a.user), 'sm')}<div class="grow"><div class="small"><b>${esc(Cos.userName(a.user))}</b> ${esc(a.action.toLowerCase())} <span class="muted">${esc(a.detail)}</span></div><div class="xs muted">${esc(Cos.apps[a.app] ? Cos.apps[a.app].name : a.app)} · ${ago(a.t)}</div></div></div>`).join('')}</div></div>
        <div class="card"><div class="card-h"><h3>Who's doing what (7 days)</h3></div>${perUser.map(({ u, n }) => `<a class="rel-row" href="#/keystone/activity?user=${u.id}">${avatar(u.name, 'sm')}<div class="grow"><b class="small">${esc(u.name)}</b><div class="bar mt-4"><i style="width:${(n / maxN) * 100}%"></i></div></div><span class="small num">${n}</span></a>`).join('')}</div></div>`;
    $('#au').onclick = () => editUser(null, () => ctx.refresh());
    (async () => { const keys = await Cos.files.all(); let b = 0; for (const k of keys) { const f = await Cos.files.get(k); b += f ? f.size : 0; } b += JSON.stringify(db).length; $('#stv') && ($('#stv').textContent = (b / 1048576).toFixed(2) + ' MB'); })();
  }

  /* ---------- people ---------- */
  function people(ctx) {
    const db = Cos.db; let q = '';
    ctx.actions(`<button class="btn" id="bulk">${icon('upload')}<span class="lbl">Import</span></button><button class="btn primary" id="au">${icon('user-plus')}<span class="lbl">Add person</span></button>`);
    const draw = () => {
      const list = db.users.filter((u) => u.role !== 'driver' && (u.name + u.username + (u.email || '')).toLowerCase().includes(q));
      $('#ul', ctx.el).innerHTML = list.map((u) => `<tr><td><div class="user-card">${avatar(u.name)}<div><b>${esc(u.name)}</b>${u.id === (Cos.user() || {}).id ? ' <span class="chip brand">You</span>' : ''}<div class="xs muted">@${esc(u.username)}${u.title ? ' · ' + esc(u.title) : ''}</div></div></div></td><td><span class="chip ${u.role === 'owner' ? 'brand' : u.role === 'admin' ? 'info' : ''}">${esc(u.role)}</span></td><td><div class="app-chips">${Cos.ORDER.map((a) => `<span class="app-tile t-${a} ${Cos.canUse(a, u) ? 'on' : ''}" style="width:22px;height:22px" title="${Cos.apps[a].name}">${icon(Cos.apps[a].icon, 12)}</span>`).join('')}</div></td><td>${u.active === false ? '<span class="chip danger">Disabled</span>' : '<span class="chip success">Active</span>'}</td><td class="small muted">${u.lastLogin ? ago(u.lastLogin) : 'Never'}</td><td class="acts"><button class="icon-btn" data-um="${u.id}">${icon('more-horizontal')}</button></td></tr>`).join('');
      $$('[data-um]', ctx.el).forEach((b) => b.onclick = () => userMenu(b, db.users.find((x) => x.id === b.dataset.um), draw));
    };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>People</h1><p>${db.users.filter((u) => u.role !== 'driver').length} staff of ${db.plans.seats} seats. Create staff logins and choose app access. Drivers are kept separately in <a href="#/dash/drivers">Delivery → Drivers</a> (${db.users.filter((u) => u.role === 'driver').length}).</p></div></div>
      <div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="q" placeholder="Search people"></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Person</th><th>Role</th><th>App access</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody id="ul"></tbody></table></div>`;
    $('#q', ctx.el).oninput = (e) => { q = e.target.value.toLowerCase(); draw(); };
    $('#au').onclick = () => editUser(null, draw);
    $('#bulk').onclick = async () => { const f = await Cos.pickFile('.csv'); if (!f) return; const rows = Cos.parseCSV(await f.text()); const out = []; for (const r of rows.slice(1)) { if (!r[0]) continue; if (db.users.length >= db.plans.seats) { Cos.toast('Seat limit reached — buy more seats in Billing', null, 'error'); break; } const pass = randPass(); try { await Cos.createUser({ name: r[0], username: r[1] || r[0].split(' ')[0].toLowerCase(), email: r[2] || '', password: pass, role: 'member' }); out.push([r[0], r[1] || r[0].split(' ')[0].toLowerCase(), pass]); } catch (e) { /* skip dupes */ } } Cos.save(); draw(); if (out.length) credSheet(out); };
    draw();
  }
  function userMenu(btn, u, after) {
    const self = u.id === (Cos.user() || {}).id; const owner = (Cos.user() || {}).role === 'owner';
    Cos.menu(btn, [{ label: 'Edit access', icon: 'edit', run: () => editUser(u, after) }, { label: 'Reset password', icon: 'key', run: async () => { const p = randPass(); u.pass = await Cos.hash(p); u.passAt = Date.now(); Cos.log('keystone', 'Reset password', u.username); Cos.save(); credSheet([[u.name, u.username, p]]); } }, { label: 'View activity', icon: 'activity', run: () => Cos.go('#/keystone/activity?user=' + u.id) }, { label: 'Browse their data', icon: 'folder', run: () => Cos.go('#/keystone/data?user=' + u.id) },
      owner && !self ? { label: 'Sign in as ' + u.name.split(' ')[0], icon: 'log-in', run: async () => { if (!(await Cos.confirm('Sign in as ' + u.name + '?', 'You will see Cospeld exactly as they do. Sign out to return to your own account.', 'Continue', false))) return; Cos.log('keystone', 'Signed in as user', u.username); sessionStorage.setItem('cos.session', u.id); localStorage.removeItem('cos.session'); location.hash = '#/home'; location.reload(); } } : null,
      self ? null : { label: u.active === false ? 'Enable account' : 'Disable account', icon: u.active === false ? 'user-check' : 'slash', run: () => { if (u.role === 'owner') return Cos.toast('The owner cannot be disabled'); u.active = u.active === false; Cos.log('keystone', u.active ? 'Enabled user' : 'Disabled user', u.username); Cos.save(); after(); } },
      self || u.role === 'owner' ? null : '-', self || u.role === 'owner' ? null : { label: 'Delete user', icon: 'trash-2', danger: true, run: async () => { if (!(await Cos.confirm('Delete ' + u.name + '?', 'Their files, boards and notes will be transferred to you.'))) return; const meId = Cos.user().id; const xfer = (arr) => (arr || []).forEach((x) => { if (x.owner === u.id) x.owner = meId; }); xfer(Cos.db.forma.files); xfer(Cos.db.canvas.boards); xfer(Cos.db.tempo.notes); xfer(Cos.db.tempo.boards); Cos.db.users = Cos.db.users.filter((x) => x !== u); Cos.log('keystone', 'Deleted user', u.username); Cos.save(); after(); } }].filter(Boolean), { right: true });
  }
  function editUser(u, after) {
    const isNew = !u; const db = Cos.db;
    if (isNew && db.users.length >= db.plans.seats) return Cos.modal({ title: 'Seat limit reached', size: 'sm', body: `<p class="muted">Your ${esc(db.plans.tier)} plan includes ${db.plans.seats} seats. Buy more seats to add people.</p>`, ok: 'Go to billing', onOk: () => Cos.go('#/keystone/billing') });
    const gen = randPass();
    Cos.modal({ title: isNew ? 'Add person' : 'Edit ' + u.name, size: 'wide', ok: isNew ? 'Create login' : 'Save',
      body: `<div class="form-grid"><label class="field"><span>Full name *</span><input class="input" id="un" value="${esc(u ? u.name : '')}"></label><label class="field"><span>Job title</span><input class="input" id="ut" value="${esc(u ? u.title || '' : '')}"></label>
        <label class="field"><span>Username *</span><input class="input" id="uu" value="${esc(u ? u.username : '')}" ${u && u.role === 'owner' ? 'disabled' : ''}></label><label class="field"><span>Email</span><input class="input" id="ue" value="${esc(u ? u.email || '' : '')}"></label>
        ${isNew ? `<label class="field"><span>Password</span><div class="row"><input class="input mono" id="up" value="${gen}"><button class="btn icon" id="ug" type="button">${icon('refresh-cw', 16)}</button></div></label>` : ''}
        <label class="field"><span>Role</span><select class="select" id="ur" ${u && u.role === 'owner' ? 'disabled' : ''}>${(u && u.role === 'owner' ? [['owner', 'Owner']] : [['member', 'Member — apps you tick below'], ['admin', 'Admin — everything + Admin'], ['sales', 'Salesperson — Counter billing only (locked)']].concat(u && u.role === 'driver' ? [['driver', 'Driver — manage in Delivery → Drivers']] : [])).map(([r, l]) => `<option value="${r}" ${u && u.role === r ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Team</span><select class="select" id="uteam"><option value="">— None —</option>${db.teams.map((t) => `<option value="${t.id}" ${u && u.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label></div>
        <div class="label mt-24">App access</div><div class="grid-2 mt-8" style="gap:8px">${Cos.ORDER.filter((a) => a !== 'keystone').map((a) => `<label class="app-toggle"><input type="checkbox" value="${a}" ${!u || (u.apps || []).includes(a) || u.role === 'owner' ? 'checked' : ''} ${u && u.role === 'owner' ? 'disabled' : ''}>${Cos.appTile(a, 30)}<div class="grow"><b class="small">${Cos.apps[a].name}</b><div class="xs muted">${Cos.apps[a].cat}</div></div></label>`).join('')}</div><p class="xs muted mt-8">Admins can also open Admin. Members only see the apps ticked above.</p>`,
      onOpen: (m) => { if ($('#ug', m)) $('#ug', m).onclick = () => ($('#up', m).value = randPass()); },
      onOk: async (m) => {
        const name = $('#un', m).value.trim(), username = $('#uu', m).value.trim(); if (!name || !username) throw new Error('Name and username are required');
        const apps = $$('.app-toggle input:checked', m).map((i) => i.value);
        if (isNew) { const pass = $('#up', m).value; if (pass.length < (db.security.minPass || 4)) throw new Error('Password must be at least ' + db.security.minPass + ' characters'); const nu = await Cos.createUser({ name, username, email: $('#ue', m).value.trim(), password: pass, role: $('#ur', m).value, title: $('#ut', m).value.trim(), apps }); nu.team = $('#uteam', m).value; Cos.log('keystone', 'Added user', username); Cos.save(); setTimeout(() => credSheet([[name, username, pass]]), 300); }
        else { if (db.users.some((x) => x !== u && x.username.toLowerCase() === username.toLowerCase())) throw new Error('Username already taken'); Object.assign(u, { name, username: u.role === 'owner' ? u.username : username, email: $('#ue', m).value.trim(), title: $('#ut', m).value.trim(), team: $('#uteam', m).value }); if (u.role !== 'owner') { u.role = $('#ur', m).value; u.apps = apps; } Cos.log('keystone', 'Updated access', username); Cos.save(); }
        after && after();
      } });
  }
  function credSheet(rows) {
    const ws = Cos.db.meta.workspace; const url = location.origin + location.pathname;
    const html = rows.map(([n, u, p]) => `<div class="cred"><b>${esc(n)}</b><div class="kv one mt-8"><div><span>Workspace</span><div>${esc(ws)}</div></div><div><span>Username</span><div class="mono">${esc(u)}</div></div><div><span>Password</span><div class="mono">${esc(p)}</div></div><div><span>Open</span><div class="mono xs">${esc(url)}</div></div></div></div>`).join('');
    Cos.modal({ title: 'Login details', body: `<p class="small muted mb-16">Share these securely. Passwords are shown only now — Cospeld stores them hashed.</p><div class="col" style="gap:12px">${html}</div>`, foot: `<button class="btn" id="cpy">${icon('copy', 15)} Copy</button><button class="btn" id="prt">${icon('printer', 15)} Print</button><button class="btn primary" data-x>Done</button>`,
      onOpen: (m) => { $('#cpy', m).onclick = () => { navigator.clipboard.writeText(rows.map(([n, u, p]) => `${n}\nWorkspace: ${ws}\nUsername: ${u}\nPassword: ${p}\nOpen: ${url}`).join('\n\n')); Cos.toast('Copied'); }; $('#prt', m).onclick = () => Cos.printHTML(`<div style="padding:20mm;font-family:Arial"><h2>${esc(ws)} — Cospeld logins</h2>${rows.map(([n, u, p]) => `<div style="border:1px dashed #999;padding:14px;margin:10px 0;border-radius:8px"><b>${esc(n)}</b><br>Username: <code>${esc(u)}</code><br>Password: <code>${esc(p)}</code><br><small>${esc(url)}</small></div>`).join('')}</div>`, 'Logins'); } });
  }

  /* ---------- teams ---------- */
  function teams(ctx) {
    const db = Cos.db;
    ctx.actions(`<button class="btn primary" id="nt">${icon('plus')}<span class="lbl">New team</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Teams & departments</h1><p>Group people to apply app access in one go.</p></div></div><div class="grid-3 stagger">${db.teams.map((t) => { const mem = db.users.filter((u) => u.team === t.id); return `<div class="card"><div class="row between"><span class="acc-ic" style="background:${t.color || Cos.colorFor(t.name)}">${icon('users', 16)}</span><button class="icon-btn" data-tm="${t.id}">${icon('more-horizontal')}</button></div><h3 class="mt-16">${esc(t.name)}</h3><p class="xs muted">${mem.length} people · ${(t.apps || []).length} apps</p><div class="avatars mt-8">${mem.map((u) => avatar(u.name, 'sm')).join('')}</div><div class="app-chips mt-16">${Cos.ORDER.filter((a) => a !== 'keystone').map((a) => `<span class="app-tile t-${a} ${(t.apps || []).includes(a) ? 'on' : ''}" style="width:22px;height:22px">${icon(Cos.apps[a].icon, 12)}</span>`).join('')}</div></div>`; }).join('') || Cos.empty('users', 'No teams yet', 'Create Sales, Accounts or Service teams.')}</div>`;
    const edit = (t) => Cos.modal({ title: t ? 'Edit team' : 'New team', body: `<label class="field"><span>Team name</span><input class="input" id="tn" value="${esc(t ? t.name : '')}"></label><div class="label mt-16">Default apps</div><div class="grid-2 mt-8" style="gap:8px">${Cos.ORDER.filter((a) => a !== 'keystone').map((a) => `<label class="app-toggle"><input type="checkbox" value="${a}" ${!t || (t.apps || []).includes(a) ? 'checked' : ''}>${Cos.appTile(a, 26)}<b class="small">${Cos.apps[a].name}</b></label>`).join('')}</div><div class="label mt-16">Members</div><div class="col mt-8" style="gap:6px">${db.users.map((u) => `<label class="row small"><input type="checkbox" data-mem="${u.id}" ${t && u.team === t.id ? 'checked' : ''}> ${esc(u.name)}</label>`).join('')}</div><label class="row small mt-16"><input type="checkbox" id="apply" checked> Apply these apps to members now</label>`, onOk: (m) => { const name = $('#tn', m).value.trim(); if (!name) throw new Error('Name required'); const apps = $$('.app-toggle input:checked', m).map((i) => i.value); if (!t) { t = { id: uid('tm'), name, apps }; db.teams.push(t); } else Object.assign(t, { name, apps }); $$('[data-mem]', m).forEach((c) => { const u = db.users.find((x) => x.id === c.dataset.mem); if (c.checked) { u.team = t.id; if ($('#apply', m).checked && u.role === 'member') u.apps = apps.slice(); } else if (u.team === t.id) u.team = ''; }); Cos.log('keystone', 'Saved team', name); Cos.save(); ctx.refresh(); } });
    $('#nt').onclick = () => edit(null);
    $$('[data-tm]', ctx.el).forEach((b) => b.onclick = () => { const t = db.teams.find((x) => x.id === b.dataset.tm); Cos.menu(b, [{ label: 'Edit', icon: 'edit', run: () => edit(t) }, { label: 'Delete', icon: 'trash-2', danger: true, run: () => { db.teams = db.teams.filter((x) => x !== t); db.users.forEach((u) => { if (u.team === t.id) u.team = ''; }); Cos.save(); ctx.refresh(); } }], { right: true }); });
  }

  /* ---------- billing ---------- */
  function billing(ctx) {
    const p = Cos.db.plans; const cur = PLANS.find((x) => x.id === p.tier) || PLANS[1];
    const monthly = cur.price * Cos.db.users.length + ADDONS.filter((a) => p.addons[a.id]).reduce((s, a) => s + a.price, 0);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Plans, products & billing</h1><p>Buy seats, switch plans and turn paid features on or off.</p></div></div>
      <div class="kpis mb-16"><div class="kpi"><div class="k-label">Current plan</div><div class="k-val">${esc(p.tier)}</div><div class="k-sub">${p.seats} seats</div></div><div class="kpi"><div class="k-label">Estimated monthly</div><div class="k-val">${inr(monthly, 0)}</div><div class="k-sub">${Cos.db.users.length} users × ${inr(cur.price, 0)} + add-ons</div></div><div class="kpi"><div class="k-label">Seats used</div><div class="k-val">${Cos.db.users.length}/${p.seats}</div><div class="bar mt-8"><i style="width:${(Cos.db.users.length / p.seats) * 100}%"></i></div></div></div>
      <div class="grid-3 stagger">${PLANS.map((pl) => `<div class="plan-card ${pl.id === p.tier ? 'on' : ''}">${pl.id === 'Pro' ? '<span class="chip brand" style="position:absolute;top:16px;right:16px">Popular</span>' : ''}<h3>${pl.id}</h3><p class="small muted">${pl.desc}</p><div class="price">${pl.price ? inr(pl.price, 0) : 'Free'}<span class="small muted">${pl.price ? ' /user/month' : ''}</span></div><ul>${pl.feats.map((f) => `<li>${icon('check', 15)} ${esc(f)}</li>`).join('')}</ul><button class="btn ${pl.id === p.tier ? '' : 'primary'} block" data-plan="${pl.id}" ${pl.id === p.tier ? 'disabled' : ''}>${pl.id === p.tier ? 'Current plan' : 'Switch to ' + pl.id}</button></div>`).join('')}</div>
      <div class="grid-2 mt-16"><div class="card"><div class="card-h"><h3>Seats</h3></div><p class="small muted">Add seats to invite more people.</p><div class="row mt-16"><input class="input" type="number" id="seatN" value="5" min="1" style="width:100px"><button class="btn primary" id="buy">${icon('shopping-cart', 15)} Buy seats</button></div></div>
        <div class="card"><div class="card-h"><h3>Paid add-ons</h3></div>${ADDONS.map((a) => `<div class="set-row">${Cos.appTile(a.app, 30)}<div class="grow"><b class="small">${esc(a.name)}</b><p class="xs muted">${esc(a.desc)} · ${inr(a.price, 0)}/mo</p></div><label class="toggle"><input type="checkbox" data-addon="${a.id}" ${p.addons[a.id] ? 'checked' : ''}><span></span></label></div>`).join('')}</div></div>
      <div class="card mt-16"><div class="card-h"><h3>Billing history</h3></div>${p.history.length ? `<table class="tbl"><thead><tr><th>Date</th><th>Description</th><th class="right">Amount</th><th>Status</th><th></th></tr></thead><tbody>${p.history.map((h) => `<tr><td>${fmtDate(h.t)}</td><td>${esc(h.desc)}</td><td class="right num">${inr(h.amount)}</td><td><span class="chip success">Paid</span></td><td class="acts"><button class="btn sm ghost" data-rcpt="${h.id}">${icon('printer', 14)} Receipt</button></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">No purchases yet.</p>'}<p class="xs muted mt-16">Cospeld runs locally — purchases here record licences in your workspace. Connect a payment gateway in a hosted deployment to collect real payments.</p></div>`;
    const charge = (desc, amount) => { const h = { id: uid('bh'), t: Date.now(), desc, amount, gst: Math.round(amount * 0.18) }; p.history.unshift(h); Cos.log('keystone', 'Purchase', desc); Cos.save(); };
    $$('[data-plan]', ctx.el).forEach((b) => b.onclick = async () => { const pl = PLANS.find((x) => x.id === b.dataset.plan); if (Cos.db.users.length > pl.seats && pl.seats < p.seats) return Cos.toast('Remove people first — ' + pl.id + ' allows ' + pl.seats + ' seats', null, 'error'); if (!(await Cos.confirm('Switch to ' + pl.id + '?', pl.price ? inr(pl.price, 0) + ' per user per month.' : 'Free plan.', 'Switch', false))) return; p.tier = pl.id; p.seats = Math.max(pl.seats, Cos.db.users.length); if (pl.price) charge('Plan change to ' + pl.id, pl.price * Cos.db.users.length); Cos.toast('You are on ' + pl.id); ctx.refresh(); });
    $('#buy').onclick = async () => { const n = Math.max(1, +$('#seatN').value || 1); if (!(await Cos.confirm('Buy ' + n + ' seats?', inr(n * cur.price, 0) + ' per month will be added.', 'Buy', false))) return; p.seats += n; charge(n + ' additional seats', n * cur.price); Cos.notify({ title: n + ' seats added', icon: 'shopping-cart', app: 'keystone' }); ctx.refresh(); };
    $$('[data-addon]', ctx.el).forEach((c) => c.onchange = () => { const a = ADDONS.find((x) => x.id === c.dataset.addon); p.addons[a.id] = c.checked; if (c.checked) charge(a.name + ' add-on', a.price); else Cos.log('keystone', 'Removed add-on', a.name); Cos.save(); Cos.toast(a.name + (c.checked ? ' enabled' : ' disabled')); });
    $$('[data-rcpt]', ctx.el).forEach((b) => b.onclick = () => { const h = p.history.find((x) => x.id === b.dataset.rcpt); Cos.printHTML(`<div style="padding:20mm;font-family:Arial"><h2>Receipt</h2><p>${esc(Cos.db.meta.workspace)}<br>${fmtTime(h.t)}</p><table border="1" cellpadding="8" style="border-collapse:collapse;width:100%"><tr><td>${esc(h.desc)}</td><td align="right">${inr(h.amount)}</td></tr><tr><td>GST 18%</td><td align="right">${inr(h.gst)}</td></tr><tr><td><b>Total</b></td><td align="right"><b>${inr(h.amount + h.gst)}</b></td></tr></table></div>`, 'Receipt'); });
  }

  /* ---------- activity log ---------- */
  function activity(ctx) {
    const db = Cos.db; const st = { user: ctx.query.get('user') || '', app: '', q: '', from: '' };
    ctx.actions(`<button class="btn" id="xa">${icon('download')}<span class="lbl">Export CSV</span></button>`);
    const draw = () => {
      let list = db.audit; if (st.user) list = list.filter((a) => a.user === st.user); if (st.app) list = list.filter((a) => a.app === st.app); if (st.q) list = list.filter((a) => (a.action + ' ' + a.detail).toLowerCase().includes(st.q)); if (st.from) list = list.filter((a) => new Date(a.t).toISOString().slice(0, 10) >= st.from);
      $('#al', ctx.el).innerHTML = list.slice(0, 400).map((a) => `<tr><td class="small muted" style="white-space:nowrap">${fmtTime(a.t)}</td><td><div class="row" style="gap:8px">${avatar(Cos.userName(a.user), 'sm')}<span class="small">${esc(Cos.userName(a.user))}</span></div></td><td>${Cos.apps[a.app] ? `<span class="row small" style="gap:6px">${Cos.appTile(a.app, 20)}${esc(Cos.apps[a.app].name)}</span>` : esc(a.app)}</td><td class="small"><b>${esc(a.action)}</b></td><td class="small muted">${esc(a.detail)}</td></tr>`).join('') || `<tr><td colspan="5" class="center muted">No matching activity</td></tr>`;
      $('#ac', ctx.el).textContent = list.length + ' events';
    };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Activity monitor</h1><p class="row" style="gap:8px"><i class="live-dot"></i> Every sign-in, edit, export and deletion across all accounts. <span id="ac"></span></p></div></div>
      <div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="aq" placeholder="Search actions"></div><select class="select" id="au" style="width:auto"><option value="">All people</option>${db.users.map((u) => `<option value="${u.id}" ${st.user === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select><select class="select" id="aa" style="width:auto"><option value="">All apps</option>${Cos.ORDER.map((a) => `<option value="${a}">${Cos.apps[a].name}</option>`).join('')}</select><input class="input" type="date" id="af" style="width:auto"></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>App</th><th>Action</th><th>Details</th></tr></thead><tbody id="al"></tbody></table></div>`;
    $('#aq', ctx.el).oninput = (e) => { st.q = e.target.value.toLowerCase(); draw(); }; $('#au', ctx.el).onchange = (e) => { st.user = e.target.value; draw(); }; $('#aa', ctx.el).onchange = (e) => { st.app = e.target.value; draw(); }; $('#af', ctx.el).onchange = (e) => { st.from = e.target.value; draw(); };
    $('#xa').onclick = () => Cos.download(new Blob(['﻿Time,User,App,Action,Details\r\n' + db.audit.map((a) => [new Date(a.t).toISOString(), Cos.userName(a.user), a.app, a.action, a.detail].map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n')], { type: 'text/csv' }), 'cospeld-activity.csv');
    draw();
    const live = setInterval(() => { if (document.body.contains(ctx.el)) draw(); else clearInterval(live); }, 5000);
    Cos.cleanup = () => clearInterval(live);
  }

  /* ---------- data explorer ---------- */
  function explorer(ctx) {
    const db = Cos.db; let uidSel = ctx.query.get('user') || db.users[0].id; let kind = 'files';
    const draw = () => {
      const u = db.users.find((x) => x.id === uidSel);
      const items = kind === 'files' ? db.forma.files.filter((f) => f.owner === uidSel).map((f) => ({ id: f.id, name: f.name, sub: Cos.FORMA_TYPES[f.type].label + ' · ' + ago(f.updated), icon: Cos.formaIcon(f.type), open: () => previewFile(f) }))
        : kind === 'notes' ? db.tempo.notes.filter((n) => n.owner === uidSel).map((n) => ({ id: n.id, name: n.title || 'Untitled', sub: 'Note · ' + ago(n.updated), icon: 'edit-3', open: () => ($('#pv', ctx.el).innerHTML = `<h2>${esc(n.title)}</h2><div class="mt-16 nt-body" style="padding:0">${n.html}</div>`) }))
          : kind === 'boards' ? db.canvas.boards.filter((b) => b.owner === uidSel).map((b) => ({ id: b.id, name: b.name, sub: 'Whiteboard · ' + ago(b.updated), icon: 'pen-tool', open: () => ($('#pv', ctx.el).innerHTML = `<h3>${esc(b.name)}</h3><p class="xs muted">${b.count || 0} objects</p><a class="btn sm mt-8" href="#/canvas/b/${b.id}">Open board</a>`) })).concat(db.tempo.boards.filter((b) => b.owner === uidSel).map((b) => ({ id: b.id, name: b.name, sub: 'Tasks · ' + b.cards.length + ' cards', icon: 'kanban', open: () => ($('#pv', ctx.el).innerHTML = `<h3>${esc(b.name)}</h3>${b.lists.map((l) => `<h4 class="mt-16">${esc(l.name)}</h4><ul>${b.cards.filter((c) => c.list === l.id).map((c) => `<li>${esc(c.title)}</li>`).join('')}</ul>`).join('')}`) })))
            : (db.muse.chats || []).filter((c) => c.owner === uidSel && c.msgs.length).map((c) => ({ id: c.id, name: c.title, sub: 'Assistant chat · ' + c.msgs.length + ' messages', icon: 'message-circle', open: () => ($('#pv', ctx.el).innerHTML = c.msgs.map((m) => `<div class="mb-16"><b class="xs muted">${m.role === 'user' ? esc(u.name) : 'Assistant'}</b><div class="small">${m.role === 'user' ? esc(m.text) : m.html}</div></div>`).join('')) }));
      $('#xl', ctx.el).innerHTML = items.map((it, i) => `<div class="rel-row" data-i="${i}" style="cursor:pointer"><span class="act-ic">${icon(it.icon, 15)}</span><div class="grow"><b class="small ellipsis" style="display:block">${esc(it.name)}</b><span class="xs muted">${esc(it.sub)}</span></div></div>`).join('') || '<p class="small muted">Nothing here.</p>';
      $$('[data-i]', ctx.el).forEach((r) => r.onclick = () => { $$('[data-i]', ctx.el).forEach((x) => x.style.background = ''); r.style.background = 'var(--brand-soft)'; items[+r.dataset.i].open(); Cos.log('keystone', 'Viewed user data', items[+r.dataset.i].name); });
    };
    async function previewFile(f) {
      const pv = $('#pv', ctx.el); pv.innerHTML = '<p class="muted">Loading…</p>';
      if (f.type === 'doc') { const c = await Cos.forma.load(f); pv.innerHTML = `<div class="row between mb-16"><h3>${esc(f.name)}</h3><a class="btn sm" href="#/forma/doc/${f.id}">Open</a></div><div class="page" style="width:auto;padding:30px;min-height:0">${c ? c.html : ''}</div>`; }
      else if (f.type === 'sheet') { const c = await Cos.forma.load(f); const { rows } = Cos.sheetToRows(c.sheets[0], true); pv.innerHTML = `<div class="row between mb-16"><h3>${esc(f.name)}</h3><a class="btn sm" href="#/forma/sheet/${f.id}">Open</a></div><div class="table-wrap"><table class="tbl">${rows.slice(0, 40).map((r) => `<tr>${r.slice(0, 12).map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>`; }
      else if (f.type === 'slides') { const c = await Cos.forma.load(f); pv.innerHTML = `<div class="row between mb-16"><h3>${esc(f.name)}</h3><a class="btn sm" href="#/forma/slides/${f.id}">Open</a></div><div class="grid-2">${c.slides.map((s) => `<div style="aspect-ratio:16/9;position:relative;overflow:hidden;border-radius:6px;border:1px solid var(--line)"><div style="width:960px;height:540px;transform:scale(.3);transform-origin:top left;position:absolute">${Cos.slideHTML(s, c)}</div></div>`).join('')}</div>`; }
      else pv.innerHTML = `<h3>${esc(f.name)}</h3><a class="btn sm mt-8" href="#/forma/pdf/${f.id}">Open PDF</a>`;
    }
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Data explorer</h1><p>Read any account's files, notes, boards and Assistant chats. Every view is recorded in the activity log.</p></div></div>
      <div class="toolbar"><select class="select" id="xu" style="width:auto">${db.users.map((u) => `<option value="${u.id}" ${u.id === uidSel ? 'selected' : ''}>${esc(u.name)} (@${esc(u.username)})</option>`).join('')}</select><div class="seg" id="xk">${[['files', 'Files'], ['notes', 'Notes'], ['boards', 'Boards'], ['chats', 'Assistant chats']].map(([k, l]) => `<button data-k="${k}" class="${k === kind ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="file-browser"><div class="card" style="padding:8px;max-height:70vh;overflow:auto" id="xl"></div><div class="preview-box" id="pv"><div class="empty">${icon('eye', 28)}<p>Select an item to preview it here.</p></div></div></div>`;
    $('#xu', ctx.el).onchange = (e) => { uidSel = e.target.value; draw(); };
    $$('#xk button', ctx.el).forEach((b) => b.onclick = () => { kind = b.dataset.k; $$('#xk button', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    draw();
  }

  /* ---------- security & data ---------- */
  function security(ctx) {
    const s = Cos.db.security;
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Security & data</h1><p>Password rules, sessions and where your data lives.</p></div></div>
      <div class="grid-2"><div class="card"><div class="card-h"><h3>Access policy</h3></div>
        <div class="set-row"><div class="grow"><b>Minimum password length</b><p class="small muted">Applies to new passwords.</p></div><input class="input sm" type="number" id="mp" value="${s.minPass || 6}" style="width:80px"></div>
        <div class="set-row"><div class="grow"><b>Auto sign-out after inactivity</b><p class="small muted">0 = never.</p></div><select class="select sm" id="to" style="width:140px">${[0, 15, 30, 60, 240].map((m) => `<option value="${m}" ${+s.timeout === m ? 'selected' : ''}>${m ? m + ' minutes' : 'Never'}</option>`).join('')}</select></div>
        <div class="set-row"><div class="grow"><b>Sign out everyone</b><p class="small muted">Forces all devices to sign in again.</p></div><button class="btn sm" id="so">Sign out all</button></div></div>
        <div class="card"><div class="card-h"><h3>Data location</h3></div><p class="small">${Cos.server ? `All workspace data is stored in a hidden folder on this computer:<br><code class="xs" style="word-break:break-all">${esc(Cos.server.dataDir)}</code>` : 'The local server is not running, so data is saved in this browser. Start Cospeld with the included launcher to store it on disk.'}</p>
          <div class="row wrap mt-16"><button class="btn" id="xb">${icon('download', 15)} Full backup</button><a class="btn" href="#/settings/data">${icon('database', 15)} Storage settings</a></div></div></div>`;
    $('#mp').onchange = (e) => { s.minPass = Math.max(4, +e.target.value); Cos.save(); }; $('#to').onchange = (e) => { s.timeout = +e.target.value; Cos.save(); Cos.toast('Saved'); };
    $('#so').onclick = async () => { if (await Cos.confirm('Sign out everyone?', 'Including you.', 'Sign out all', false)) { Cos.db.meta.sessionEpoch = Date.now(); Cos.save(); Cos.logout(); } };
    $('#xb').onclick = () => Cos.exportBundle();
  }

  /* inactivity timeout */
  let lastAct = Date.now(); ['mousemove', 'keydown', 'click'].forEach((e) => document.addEventListener(e, () => (lastAct = Date.now()), { passive: true }));
  setInterval(() => { const t = Cos.db.security && +Cos.db.security.timeout; if (t && Cos.user() && Date.now() - lastAct > t * 60000) { Cos.toast('Signed out after inactivity', 'lock'); Cos.logout(); } }, 30000);

  Cos.register('keystone', {
    name: 'Admin', cat: 'Admin & access', icon: 'shield', tagline: 'One considered view of people, workspaces, product access, billing and live activity.',
    nav: [{ id: 'overview', label: 'Overview', icon: 'home' }, { id: 'people', label: 'People', icon: 'users' }, { id: 'teams', label: 'Teams', icon: 'layers' }, { id: 'billing', label: 'Plans & billing', icon: 'credit-card' }, { section: 'Monitor' }, { id: 'activity', label: 'Activity', icon: 'activity' }, { id: 'data', label: 'Data explorer', icon: 'folder' }, { id: 'security', label: 'Security', icon: 'lock' }],
    init: ensure, render,
    stat: (db) => ({ v: db.users.length, l: 'people' }),
    search: (q) => Cos.isAdmin() ? Cos.db.users.filter((u) => (u.name + u.username).toLowerCase().includes(q)).map((u) => ({ label: u.name, sub: 'Person · ' + u.role, icon: 'user', go: '#/keystone/people' })) : []
  });
})();
