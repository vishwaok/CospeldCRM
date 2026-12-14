/* Cospeld shell: onboarding, sign-in, launcher, app chrome, search, notifications, settings. */
(function () {
  'use strict';
  const { $, $$, esc, uid, avatar, ago } = Cos;

  Cos.register = function (id, def) { def.id = id; Cos.apps[id] = def; };
  Cos.ORDER = ['orbit', 'kite', 'postbox', 'ledger', 'atlas', 'vault', 'forma', 'canvas', 'tempo', 'muse', 'roster', 'dash', 'nimbus', 'keystone'];
  Cos.SHOTS = { vault: 0, orbit: 1, ledger: 1, forma: 1, canvas: 1, tempo: 1, muse: 1, roster: 1, dash: 1, nimbus: 1, keystone: 1 };
  /* simple mode hides rarely used screens to keep billing and CRM easy */
  Cos.ADV_NAV = { ledger: ['proforma', 'challan', 'credit', 'po', 'debit', 'cash'], orbit: ['accounts', 'campaigns', 'inbox'] };
  /* Sales (CRM) and Billing (GST billing) work as one app: "Sales — CRM & billing" */
  Cos.GROUP = { orbit: 'orbit', ledger: 'orbit' };
  Cos.GROUP_INFO = { orbit: { name: 'Sales', cat: 'CRM, sales & GST billing', tile: 'orbit' } };
  /* ===== four products: every app lives in one of them ===== */
  Cos.SUITES = [
    { id: 'commerce', name: 'Commerce', icon: 'shopping-bag', color: '#3D63DD', tag: 'Sell, bill and serve customers', groups: [['Sell', ['orbit', 'atlas:till', 'atlas:bazaar', 'atlas:renewly', 'atlas:perks']], ['Serve', ['atlas:relay', 'atlas:fieldline', 'atlas:rentora', 'atlas:gateway']], ['Industry', ['atlas:platter', 'atlas:abode', 'atlas:vitals', 'atlas:campus']]],
      quick: [['receipt', 'New invoice', '#/ledger/invoice/new'], ['file-text', 'New quotation', '#/orbit/quote/new'], ['shopping-cart', 'Billing counter', 'counter'], ['life-buoy', 'New ticket', '#/atlas/relay?v=list']] },
    { id: 'operations', name: 'Operations', icon: 'box', color: '#C2410C', tag: 'Stock, make, move and maintain', groups: [['Stock & buy', ['atlas:depot', 'atlas:procura']], ['Make', ['atlas:forge', 'atlas:assure']], ['Move & maintain', ['dash', 'atlas:convoy', 'atlas:gearbox']]],
      quick: [['plus-circle', 'Stock in', '#/atlas/depot'], ['clipboard', 'Purchase order', '#/atlas/procura?v=list'], ['tool', 'Work order', '#/atlas/forge'], ['truck', 'Book delivery', '#/dash/orders']] },
    { id: 'people', name: 'People', icon: 'users', color: '#0E8A84', tag: 'Team, HR, projects and hiring', groups: [['Team', ['roster', 'atlas:rota', 'atlas:spendwise']], ['Hire', ['atlas:scout']], ['Work', ['tempo', 'atlas:cadence', 'atlas:gather']]],
      quick: [['user-check', 'Attendance', '#/roster'], ['clock', 'Plan shifts', '#/atlas/rota'], ['credit-card', 'Expense claim', '#/atlas/spendwise?v=list'], ['user-plus', 'New candidate', '#/atlas/scout']] },
    { id: 'workspace', name: 'Workspace', icon: 'layers', color: '#5B3FD1', tag: 'Mail, chat, files, documents and AI', groups: [['Communicate', ['kite', 'postbox']], ['Create', ['forma', 'canvas', 'atlas:pagecraft', 'atlas:inkwell']], ['Organise', ['vault', 'nimbus', 'atlas:codex', 'atlas:pulse']], ['AI & admin', ['muse', 'keystone']]],
      quick: [['mail', 'Compose mail', 'mail'], ['message-circle', 'New chat', '#/kite/chats'], ['file-plus', 'New document', 'doc'], ['upload', 'Upload file', '#/vault/all']] }
  ];
  const memInfo = (m) => {
    if (m.startsWith('atlas:')) { const mod = (Cos.atlasMods || []).find((x) => x.id === m.slice(6)); if (!mod || !Cos.apps.atlas || !Cos.canUse('atlas')) return null; return { key: m, href: mod.id === 'huddle' ? '#/kite/chats' : '#/atlas/' + mod.id, name: mod.name, sub: mod.what, icon: mod.icon, color: mod.color, mod }; }
    const a = Cos.apps[m]; if (!a) return null; const ok = Cos.canUse(m) || (m === 'orbit' && Cos.canUse('ledger')); if (!ok) return null;
    const gi = Cos.GROUP_INFO[m]; return { key: m, href: '#/' + (m === 'orbit' && !Cos.canUse('orbit') ? 'ledger' : m), name: gi ? gi.name : a.name, sub: gi ? gi.cat : a.cat, icon: a.icon, app: m };
  };
  Cos.suiteMembers = (st) => st.groups.map(([g, ms]) => [g, ms.filter((k) => !Cos.industryHidden || !Cos.industryHidden(k)).map(memInfo).filter(Boolean)]).filter(([, ms]) => ms.length);
  const suiteOfKey = (k) => Cos.SUITES.find((st) => st.groups.some(([, ms]) => ms.includes(k))) || null;
  function suiteFor(appId, view) { if (appId === 's') return Cos.SUITES.find((st) => st.id === view) || null; if (appId === 'atlas') return view && view !== 'home' ? suiteOfKey('atlas:' + view) : null; return suiteOfKey(appId === 'ledger' ? 'orbit' : appId); }
  Cos.suiteFor = suiteFor;
  Cos.suiteTile = (st, size) => `<span class="st-ic" style="--ic:${st.color};width:${size}px;height:${size}px">${icon(st.icon, Math.round(size * 0.5))}</span>`;
  Cos.memberTile = (m, size) => (m.mod ? `<span class="at-ic" style="--ic:${m.color};width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.27)}px">${icon(m.icon, Math.round(size * 0.52))}</span>` : Cos.appTile(m.app, size));
  /* product overview pages: #/s/commerce, #/s/operations, #/s/people, #/s/workspace */
  Cos.register('s', { name: 'Products', cat: 'Cospeld', icon: 'grid', nav: [], init: () => {}, render: (view, ctx) => {
    const st = Cos.SUITES.find((x) => x.id === view); if (!st) { Cos.go('#/home'); return; }
    ctx.crumb('Overview'); const groups = Cos.suiteMembers(st); const all = groups.flatMap(([, x]) => x);
    const count = (m) => { if (m.mod) { const rs = (Cos.db.atlas || {})[m.mod.id] || []; if (!rs.length) return null; const open = rs.filter((r) => !(m.mod.done || []).includes(r.status)).length; const late = m.mod.date ? rs.filter((r) => !(m.mod.done || []).includes(r.status) && r[m.mod.date] && r[m.mod.date] < Cos.today()).length : 0; return [String(open), 'open' + (late ? ' · ' + late + ' overdue' : ''), late]; } const a = Cos.apps[m.app]; if (a && a.stat) { try { const x = a.stat(Cos.db); return x && x.v && !/^\D*0(\.0+)?\D*$/.test(String(x.v)) ? [String(x.v), x.l, 0] : null; } catch (e) { return null; } } return null; };
    const kpis = all.map((m) => [m, count(m)]).filter(([, c]) => c && (c[0] !== '0' || c[2])).sort((x, y) => (y[1][2] || 0) - (x[1][2] || 0)).slice(0, 6);
    ctx.el.innerHTML = `<div class="su-head" style="--sc:${st.color}">${Cos.suiteTile(st, 52)}<div class="grow" style="min-width:0"><h1>Cospeld ${esc(st.name)}</h1><p>${esc(st.tag)} · ${all.length} apps</p></div></div>
      <div class="su-quick">${st.quick.map((q, i) => `<button class="l-qa" data-sq="${i}">${icon(q[0], 16)}<span>${esc(q[1])}</span></button>`).join('')}</div>
      ${kpis.length ? `<div class="at-kpis mt-16">${kpis.map(([m, c]) => `<a class="at-kpi su-kpi ${c[2] ? 'warn' : ''}" href="${m.href}"><span class="row" style="gap:8px">${Cos.memberTile(m, 20)} ${esc(m.name)}</span><b>${esc(c[0])}</b><small class="muted">${esc(c[1])}</small></a>`).join('')}</div>` : ''}
      ${groups.map(([g, ms]) => `<div class="at-sec">${esc(g)}</div><div class="l-apps">${ms.map((m) => { const c = count(m); return `<a class="l-app" href="${m.href}">${Cos.memberTile(m, 44)}<span class="l-an"><b>${esc(m.name)}</b><small>${esc(m.sub)}</small></span>${c && (c[0] !== '0' || c[2]) ? `<em title="${esc(c[1])}">${esc(c[0])}</em>` : ''}</a>`; }).join('')}</div>`).join('')}`;
    $$('[data-sq]', ctx.el).forEach((b) => b.onclick = () => Cos.suiteQuick(st.quick[+b.dataset.sq]));
  } });
  Cos.suiteQuick = (q) => { const [, , go] = q; if (go === 'counter') return Cos.openCounter && Cos.openCounter({}); if (go === 'mail') return Cos.composeMail ? Cos.composeMail() : Cos.go('#/postbox'); if (go === 'doc') return Cos.formaNew ? Cos.formaNew('doc') : Cos.go('#/forma'); Cos.go(go); };
  const gOf = (id) => Cos.GROUP[id] || id;
  Cos.visibleApps = () => Cos.ORDER.filter((id) => Cos.apps[id] && Cos.canUse(id) && !(id === 'ledger' && Cos.canUse('orbit')));
  const MERGED = [
    { app: 'orbit', id: 'dashboard', label: 'Home', icon: 'home' },
    { section: 'Customers' }, { app: 'orbit', id: 'leads', label: 'Leads', icon: 'user-plus', badge: true }, { app: 'orbit', id: 'contacts', label: 'Contacts', icon: 'users' }, { app: 'orbit', id: 'accounts', label: 'Companies', icon: 'briefcase' }, { app: 'orbit', id: 'deals', label: 'Deals', icon: 'target' }, { app: 'orbit', id: 'activities', label: 'Follow-ups', icon: 'calendar', badge: true },
    { section: 'Sell & bill' }, { app: 'orbit', id: 'quotes', label: 'Quotations', icon: 'file-text' }, { app: 'ledger', id: 'sale', label: 'Invoices', icon: 'receipt' }, { app: 'ledger', id: 'estimate', label: 'Estimates', icon: 'file' }, { app: 'ledger', id: 'proforma', label: 'Proforma', icon: 'file' }, { app: 'ledger', id: 'challan', label: 'Delivery challans', icon: 'truck' }, { app: 'ledger', id: 'credit', label: 'Sale returns', icon: 'rotate-ccw' }, { app: 'ledger', id: 'payments', label: 'Payments', icon: 'dollar-sign' },
    { section: 'Buy' }, { app: 'ledger', id: 'purchase', label: 'Purchase bills', icon: 'shopping-cart' }, { app: 'ledger', id: 'po', label: 'Purchase orders', icon: 'clipboard' }, { app: 'ledger', id: 'debit', label: 'Purchase returns', icon: 'rotate-cw' }, { app: 'ledger', id: 'expenses', label: 'Expenses', icon: 'credit-card' },
    { section: 'Books' }, { app: 'ledger', id: 'items', label: 'Products & stock', icon: 'package', badge: true }, { app: 'ledger', id: 'parties', label: 'Parties & khata', icon: 'users' }, { app: 'ledger', id: 'cash', label: 'Cash & bank', icon: 'briefcase' },
    { section: 'Insights' }, { app: 'ledger', id: 'dashboard', label: 'Billing overview', icon: 'pie-chart' }, { app: 'orbit', id: 'reports', label: 'Sales reports', icon: 'bar-chart-2' }, { app: 'ledger', id: 'reports', label: 'Accounts reports', icon: 'bar-chart-2' }, { app: 'ledger', id: 'gst', label: 'GST returns', icon: 'percent' },
    { section: 'More' }, { app: 'orbit', id: 'campaigns', label: 'Campaigns', icon: 'send' }, { app: 'orbit', id: 'inbox', label: 'Email', icon: 'mail' }, { app: 'ledger', id: 'settings', label: 'Billing settings', icon: 'settings' }
  ];
  const usage = () => { try { return JSON.parse(localStorage.getItem('cos.usage') || '{}'); } catch (e) { return {}; } };
  Cos.trackUse = (k) => { try { const u = usage(); u[k] = (u[k] || 0) + 1; localStorage.setItem('cos.usage', JSON.stringify(u)); } catch (e) { /* */ } };
  Cos.appTile = function (id, size) {
    const a = Cos.apps[id]; const s = size || 44;
    return `<span class="app-tile t-${id}" style="width:${s}px;height:${s}px">${icon(a.icon, Math.round(s * 0.48))}</span>`;
  };
  Cos.STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

  /* ================= boot ================= */
  async function boot() {
    try { const t = localStorage.getItem('cos.theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) { /* */ }
    await Cos.load();
    Cos.applyTheme();
    for (const id of Cos.ORDER) { const a = Cos.apps[id]; if (a && a.init) a.init(Cos.db); }
    window.addEventListener('hashchange', render);
    document.addEventListener('keydown', globalKeys);
    render();
    $('#boot') && $('#boot').classList.add('done');
    setTimeout(() => { $('#boot') && $('#boot').remove(); }, 600);
    if (Cos.museScheduler) Cos.museScheduler();
  }
  document.addEventListener('DOMContentLoaded', boot);

  function globalKeys(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (Cos.user()) openSearch(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); if (Cos.user() && Cos.openMusePanel) Cos.openMusePanel(); }
  }

  /* ================= router ================= */
  let current = { app: null, key: '' };
  function render() {
    const { parts, query } = Cos.parse();
    const root = $('#root');
    if (parts[0] === 'form' && Cos.renderPublicForm) { current = { app: null, key: 'form' }; Cos.apps.nimbus && Cos.apps.nimbus.init(Cos.db); return Cos.renderPublicForm(root, parts[1]); }
    if (!Cos.db.users.length) { if (parts[0] !== 'setup') return Cos.go('#/setup'); return renderSetup(root); }
    if (parts[0] === 'setup') return Cos.go('#/login');
    const u = Cos.user();
    if (!u) { if (parts[0] !== 'login') return Cos.go('#/login'); return renderLogin(root); }
    if (u.role === 'sales') { current = { app: null, key: 'counter' }; root.innerHTML = '<div class="mob"></div>'; if (Cos.openCounter) Cos.openCounter({ locked: true }); return; }
    if (u.role === 'driver' || (parts[0] === 'dash' && parts[1] === 'driver')) { location.href = 'driver.html'; return; }
    if (!parts.length || parts[0] === 'login') return Cos.go('#/home');
    if (parts[0] === 'home') return renderLauncher(root);
    if (parts[0] === 'settings') return renderSettingsPage(root, parts[1]);
    if (parts[0] === 'search' && Cos.renderSearchPage) { current = { app: null, key: 'search' }; return Cos.renderSearchPage(root, query); }
    const app = Cos.apps[parts[0]];
    if (!app) return Cos.go('#/home');
    if (!Cos.canUse(app.id)) { Cos.toast("You don't have access to " + app.name + '. Ask your admin.', 'lock', 'error'); return Cos.go('#/home'); }
    renderApp(root, app, parts.slice(1), query);
  }
  Cos.render = render;

  /* ================= onboarding ================= */
  function authFrame(inner) {
    return `<div class="auth-page"><div class="auth-brand"><div class="ab-inner"><div class="row" style="gap:12px">${logoMark(40)}<b style="font-size:22px;letter-spacing:-.02em">Cospeld</b></div>
      <h1>One calm workspace for selling, billing, writing, planning and thinking.</h1>
      <div class="ab-apps stagger">${Cos.ORDER.map((id) => { const a = Cos.apps[id]; return `<div class="ab-app">${Cos.appTile(id, 34)}<div><b>${esc(a.name)}</b><span>${esc(a.cat)}</span></div></div>`; }).join('')}</div>
      <p class="ab-foot">Works offline. Your data stays on this computer in a private, hidden folder.</p></div></div>
      <div class="auth-form"><div class="af-card glass enter">${inner}</div></div></div>`;
  }
  const BIZ = [['shop', 'Shop', 'shopping-bag'], ['wholesale', 'Wholesale', 'package'], ['service', 'Services', 'tool'], ['factory', 'Factory', 'settings'], ['restaurant', 'Restaurant', 'coffee'], ['clinic', 'Clinic', 'activity'], ['school', 'School', 'book-open'], ['property', 'Property', 'home'], ['other', 'Other', 'grid']];
  Cos.BIZ = BIZ;
  /* industry apps stay out of the menus unless the business uses them */
  const INDUSTRY = { 'atlas:platter': 'restaurant', 'atlas:vitals': 'clinic', 'atlas:campus': 'school', 'atlas:abode': 'property', 'atlas:forge': 'factory', 'atlas:assure': 'factory' };
  Cos.industryHidden = (key) => { const need = INDUSTRY[key]; if (!need) return false; const b = (Cos.db.settings || {}).biz; if (!b || b === 'other' || b === need) return false; const id = key.split(':')[1]; return !(((Cos.db.atlas || {})[id]) || []).length; };
  Cos.connectServer = async function () {
    const u0 = await Cos.prompt('Company server address', Cos.base || 'https://', 'Server address'); if (u0 == null) return;
    const u = String(u0).trim().replace(/\/$/, ''); if (!u) return;
    if (!/^https?:\/\/[^\s"'<>]+$/.test(u)) return Cos.toast('Start the address with https://', null, 'error');
    try { const r = await fetch(u + '/api/health', { cache: 'no-store' }); if (!r.ok) throw 0; await r.json(); } catch (e) { return Cos.toast('Could not reach that server', null, 'error'); }
    try { localStorage.setItem('cos.server', u); } catch (e) { /* */ } location.href = location.pathname;
  };
  function renderSetup(root) {
    current = { app: null, key: 'setup' };
    root.innerHTML = authFrame(`
      <h2>Set up your business</h2><p class="muted mt-8">Takes a minute. Everything can be changed later.</p>
        <div class="col mt-24" style="gap:14px">
          <label class="field"><span>Business name</span><input class="input" id="s-ws" placeholder="e.g. Green Powers" autofocus></label>
          <div class="field"><span>What do you do?</span><div class="biz-pick" id="s-biz-t">${BIZ.map(([k, l, ic], i) => `<button type="button" data-biz="${k}" class="${i ? '' : 'on'}">${icon(ic, 16)}<span>${l}</span></button>`).join('')}</div></div>
          <label class="field"><span>Your name</span><input class="input" id="s-name" placeholder="Your name" autocomplete="name"></label>
          <div class="form-grid"><label class="field"><span>Username</span><input class="input" id="s-user" placeholder="owner" autocomplete="username"></label>
          <label class="field"><span>Password</span><input class="input" id="s-pass" type="password" placeholder="At least 4 characters" autocomplete="new-password"></label></div>
          <details class="s-more"><summary>GST and contact details (optional)</summary><div class="form-grid mt-8"><label class="field"><span>GSTIN</span><input class="input" id="s-gst" placeholder="22AAAAA0000A1Z5" maxlength="15"></label>
          <label class="field"><span>State</span><select class="select" id="s-state">${Cos.STATES.map((s) => `<option ${s === 'Tamil Nadu' ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
          <label class="field"><span>Phone</span><input class="input" id="s-phone" placeholder="+91"></label>
          <label class="field"><span>Email</span><input class="input" id="s-email" placeholder="you@business.com"></label></div></details>
          <input type="hidden" id="s-biz">
          <label class="row small" style="gap:10px;cursor:pointer"><input type="checkbox" id="s-demo" checked> Add sample data so I can look around</label>
          <button class="btn primary lg block" id="s-go">Start ${icon('arrow-right')}</button>
          <button class="btn ghost block" id="s-srv" type="button">${icon('link', 15)} Joining your team? Connect to your company server</button>
        </div>`);
    hydrateIcons(root);
    let biz = BIZ[0][0];
    $$('#s-biz-t button').forEach((x) => x.onclick = () => { biz = x.dataset.biz; $$('#s-biz-t button').forEach((y) => y.classList.toggle('on', y === x)); });
    $('#s-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#s-go').click(); });
    $('#s-srv').onclick = () => Cos.connectServer();
    $('#s-go').onclick = async () => {
      if (!$('#s-ws').value.trim()) return Cos.toast('Enter your business name', null, 'error');
      if (!$('#s-name').value.trim() || !$('#s-user').value.trim()) return Cos.toast('Enter your name and a username', null, 'error');
      if ($('#s-pass').value.length < 4) return Cos.toast('Password must be at least 4 characters', null, 'error');
      $('#s-biz').value = $('#s-ws').value.trim();
      const db = Cos.db; db.settings.biz = biz;
      db.meta.workspace = $('#s-ws').value.trim() || 'My Workspace';
      db.meta.company = { name: $('#s-biz').value.trim() || db.meta.workspace, gstin: $('#s-gst').value.trim().toUpperCase(), state: $('#s-state').value, phone: $('#s-phone').value.trim(), email: $('#s-email').value.trim(), address: '' };
      const u = await Cos.createUser({ name: $('#s-name').value.trim(), username: $('#s-user').value.trim(), password: $('#s-pass').value, role: 'owner', apps: Cos.ALL_APPS, title: 'Owner', email: $('#s-email').value.trim() });
      sessionStorage.setItem('cos.session', u.id); localStorage.setItem('cos.session', u.id);
      if ($('#s-demo').checked) { for (const id of Cos.ORDER) { const a = Cos.apps[id]; if (a && a.seed) try { await a.seed(db, u); } catch (e) { console.error(id, e); } } await seedDemoTeam(u); }
      Cos.log('keystone', 'Workspace created', db.meta.workspace);
      Cos.notify({ title: 'Welcome to Cospeld, ' + u.name.split(' ')[0], body: 'Open any app from the launcher. Press Ctrl+K to search everything.', icon: 'smile', quiet: true });
      Cos.save(); Cos.go('#/home');
    };
  }
  async function seedDemoTeam(owner) {
    const people = [['Priya Raman', 'priya', 'admin', 'Operations Manager'], ['Arjun Mehta', 'arjun', 'member', 'Sales Executive'], ['Kavya Iyer', 'kavya', 'member', 'Accountant'], ['Meena S', 'meena', 'sales', 'Counter Sales'], ['Ravi Driver', 'ravi', 'driver', 'Delivery Partner']];
    for (const [name, username, role, title] of people) {
      try { const u = await Cos.createUser({ name, username, password: 'demo1234', role, title, apps: role === 'admin' ? Cos.ALL_APPS : username === 'kavya' ? ['ledger', 'forma', 'tempo', 'muse'] : ['orbit', 'forma', 'canvas', 'tempo', 'muse'] }); u.lastLogin = Date.now() - Math.random() * 4e8; } catch (e) { /* */ }
    }
    const acts = [['orbit', 'Moved deal to Negotiation', 'Sunrise Hospital UPS 60kVA'], ['ledger', 'Created invoice', 'INV-0004'], ['forma', 'Edited document', 'Proposal — Sunrise Hospital'], ['tempo', 'Completed task', 'Site survey report'], ['canvas', 'Edited board', 'Q4 Sales Plan'], ['orbit', 'Added contact', 'Ravi Kumar']];
    const ids = Cos.db.users.map((u) => u.id);
    acts.forEach((a, i) => Cos.db.audit.push({ id: uid('a'), t: Date.now() - (i + 1) * 3.6e6 * 3, user: ids[(i % (ids.length - 1)) + 1] || owner.id, app: a[0], action: a[1], detail: a[2] }));
  }

  function renderLogin(root) {
    current = { app: null, key: 'login' };
    const q = Cos.parse().query; const drv = q.get('driver') === '1';
    if (drv) { location.href = 'driver.html'; return; }
    const users = Cos.db.users.filter((u) => u.active !== false && u.role !== 'driver').slice(0, 6);
    root.innerHTML = authFrame(`
      <div class="row" style="gap:10px">${logoMark(30)}<div><b>${esc(Cos.db.meta.workspace)}</b><div class="xs muted">Cospeld workspace</div></div></div>
      ${drv ? `<h2 class="mt-24 row" style="gap:10px"><span class="app-tile t-dash" style="width:34px;height:34px">${icon('truck', 18)}</span> Driver login</h2><p class="muted mt-8">Sign in to check in for your shift, get delivery jobs and see every stop on the map.</p>` : `<h2 class="mt-24">Sign in</h2><p class="muted mt-8">Choose your account or type your username.</p>`}
      <div class="user-pick mt-16">${users.map((u) => `<button class="up" data-u="${esc(u.username)}">${avatar(u.name)}<span class="ellipsis">${esc(u.name.split(' ')[0])}</span></button>`).join('')}</div>
      <form class="col mt-16" style="gap:14px" id="lf">
        <label class="field"><span>Username</span><input class="input" id="l-user" autocomplete="username" required></label>
        <label class="field"><span>Password</span><input class="input" id="l-pass" type="password" autocomplete="current-password" required></label>
        <label class="row small" style="gap:10px"><input type="checkbox" id="l-rem" checked> Keep me signed in on this device</label>
        <button class="btn primary lg block" type="submit">Sign in ${icon('log-in')}</button>
        <p class="xs muted center">Forgot your password? Ask your workspace owner to reset it in Admin.</p>
      </form>
      <a class="btn ghost block mt-16" href="driver.html">${icon('truck', 15)} Delivery partner? Open the driver app</a><button hidden id="dsu"></button>`);
    if (drv && q.get('signup') === '1') setTimeout(() => $('#dsu') && $('#dsu').click(), 200);
    $('#dsu').onclick = () => Cos.modal({ title: 'Driver sign-up', ok: 'Send for approval', body: `<p class="small muted">Your admin approves the account before you can sign in.</p><div class="form-grid mt-16"><label class="field"><span>Full name *</span><input class="input" id="su-dn"></label><label class="field"><span>Phone *</span><input class="input" id="su-dp" inputmode="tel"></label><label class="field"><span>Username *</span><input class="input" id="su-du"></label><label class="field"><span>Password *</span><input class="input" type="password" id="su-dw"></label><label class="field"><span>Vehicle type</span><select class="select" id="su-dv"><option>Bike</option><option>3-wheeler</option><option>Tata Ace / mini truck</option><option>Pickup 8 ft</option><option>Truck 14 ft</option></select></label><label class="field"><span>Vehicle number</span><input class="input" id="su-dvn" placeholder="TN 01 AB 1234"></label><label class="field wide"><span>Driving licence no.</span><input class="input" id="su-dl"></label></div>`,
      onOk: async (m) => { const v = (k) => $(k, m).value.trim(); if (!v('#su-dn') || !v('#su-dp') || !v('#su-du') || $('#su-dw', m).value.length < 4) throw new Error('Fill name, phone, username and a 4+ character password'); if (Cos.db.users.some((x) => x.username.toLowerCase() === v('#su-du').toLowerCase())) throw new Error('Username already taken'); await Cos.events.post({ kind: 'signup', name: v('#su-dn'), phone: v('#su-dp'), username: v('#su-du'), pass: await Cos.hash($('#su-dw', m).value), vehicle: v('#su-dv'), vno: v('#su-dvn'), licence: v('#su-dl') }); Cos.toast('Sent. Your admin will approve your account.', 'check-circle'); } });
    $$('.up', root).forEach((b) => b.onclick = () => { $('#l-user').value = b.dataset.u; $('#l-pass').focus(); $$('.up').forEach((x) => x.classList.toggle('on', x === b)); });
    $('#lf').onsubmit = async (e) => { e.preventDefault(); try { const lu = Cos.db.users.find((x) => x.username.toLowerCase() === $('#l-user').value.trim().toLowerCase()); if (lu && lu.role === 'driver') throw new Error('This is a driver account. Please use the Cospeld Driver app.'); await Cos.login($('#l-user').value, $('#l-pass').value, $('#l-rem').checked); Cos.go('#/home'); } catch (err) { Cos.toast(err.message, null, 'error'); $('.af-card').classList.remove('shake'); void $('.af-card').offsetWidth; $('.af-card').classList.add('shake'); } };
  }

  /* ================= common chrome pieces ================= */
  Cos.shellChrome = () => ({ topIcons, wireChrome, syncBadge });
  function syncBadge() { return `<span class="sync" data-sync data-state="${Cos.syncState}"><i></i><span class="sync-l"></span></span>`; }
  function userBtn() { const u = Cos.user(); return `<button class="user-btn" data-userbtn>${avatar(u.name, 'sm')}<span class="hide-m ellipsis">${esc(u.name.split(' ')[0])}</span>${icon('chevron-down', 14)}</button>`; }
  function wireChrome(root) {
    $$('[data-userbtn]', root).forEach((b) => b.onclick = () => {
      const u = Cos.user();
      Cos.menu(b, [{ label: u.name + ' · ' + u.role, header: true }, { label: 'Launcher', icon: 'grid', run: () => Cos.go('#/home') }, { label: 'Settings', icon: 'settings', run: () => Cos.go('#/settings') },
        { label: 'Toggle dark mode', icon: 'moon', run: toggleTheme }, Cos.canUse('keystone') ? { label: 'Admin · Admin', icon: 'shield', run: () => Cos.go('#/keystone') } : null, '-', { label: 'Sign out', icon: 'log-out', danger: true, run: Cos.logout }].filter(Boolean), { right: true });
    });
    $$('[data-bell]', root).forEach((b) => b.onclick = () => openNotifications(b));
    $$('[data-search]', root).forEach((b) => b.onclick = openSearch);
    $$('[data-muse]', root).forEach((b) => b.onclick = () => Cos.openMusePanel && Cos.openMusePanel());
    $$('[data-theme-t]', root).forEach((b) => b.onclick = toggleTheme);
    Cos.updateBell();
  }
  function toggleTheme() { const s = Cos.db.settings; s.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; Cos.applyTheme(); Cos.save(); }
  Cos.toggleTheme = toggleTheme;
  function topIcons() {
    return `<button class="search-btn hide-m" data-search>${icon('search', 16)}<span>Search everything</span><kbd>Ctrl K</kbd></button>
      <button class="icon-btn show-m" data-search aria-label="Search">${icon('search')}</button>
      <button class="icon-btn muse-btn" data-muse data-tip="Ask Assistant (Ctrl J)" aria-label="Assistant">${icon('sparkles')}</button>
      <button class="icon-btn" data-theme-t data-tip="Theme" aria-label="Theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
      <button class="icon-btn bell" data-bell data-tip="Notifications" aria-label="Notifications">${icon('bell')}<span class="dot"></span></button>${userBtn()}`;
  }

  /* quick-setup checklist (admins) — one place to finish setup */
  function setupCard() {
    const db = Cos.db; if (!Cos.isAdmin() || db.settings.setupDone) return '';
    const co = db.meta.company || {}; const ai = Cos.ai && Cos.ai.cfg;
    const steps = [['Business details & GSTIN', !!(co.gstin && co.address), '#/ledger/settings', 'briefcase'], ['Add your products / services', ((db.ledger || {}).items || []).length >= 3, '#/ledger/items', 'package'], ['Add staff, salespeople & drivers', db.users.length > 1, '#/keystone/people', 'user-plus'], ['Connect AI for Assistant', !!(ai && ai.provider), '#/muse/aisettings', 'cpu'], ['Set delivery hub on the map', !!(db.dash && db.dash.settings && db.dash.settings.hub), '#/dash/drivers', 'map-pin'], ['Holidays & leave quotas', ((db.roster || {}).holidays || []).length > 0, '#/roster/settings', 'calendar']];
    const done = steps.filter((x) => x[1]).length; if (done === steps.length) return '';
    return `<section class="card mt-16" id="setupc"><div class="card-h"><h3>Finish setting up · ${done}/${steps.length}</h3><button class="btn sm ghost" data-setupx>Hide</button></div><div class="bar" style="height:6px;background:var(--surface-2);border-radius:3px;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(done / steps.length * 100)}%;background:var(--success)"></i></div><div class="row wrap mt-16" style="gap:8px">${steps.filter((x) => !x[1]).map(([l, , go, ic]) => `<a class="btn" href="${go}">${icon(ic, 15)} <span>${l}</span></a>`).join('')}</div></section>`;
  }

  /* ================= launcher ================= */
  function renderLauncher(root) {
    current = { app: null, key: 'home' };
    const u = Cos.user(); const db = Cos.db;
    const hr = new Date().getHours(); const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    const apps = Cos.visibleApps();
    const recent = Cos.visible(db.forma.files || []).slice().sort((a, b) => b.updated - a.updated).slice(0, 6);
    const stats = Cos.ORDER.map((id) => Cos.apps[id] && Cos.apps[id].stat ? [id, Cos.apps[id].stat(db)] : null).filter((x) => x && Cos.canUse(x[0]));
    const ideas = Cos.museIdeas ? Cos.museIdeas(3) : [];
    const acts = db.audit.filter((a) => Cos.isAdmin() || a.user === u.id).slice(0, 7);
    root.innerHTML = `<div class="launcher">
      <header class="l-top glass-chrome"><div class="row" style="gap:10px">${logoMark(30)}<b class="brand-name">Cospeld</b><span class="ws-pill hide-m">${esc(db.meta.workspace)}</span></div><div class="row" style="gap:6px">${syncBadge()}${topIcons()}</div></header>
      <main class="l-main">
        <section class="l-hero2 enter"><p class="eyebrow">${esc(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }))}</p><h1>${greet}, ${esc(u.name.split(' ')[0])}.</h1>
          <button class="l-search" data-search>${icon('search', 20)}<span>Search or ask anything…</span><kbd>Ctrl K</kbd></button>
          <div class="l-quick">${[[Cos.canUse('ledger') || Cos.canUse('orbit'), 'receipt', 'New invoice', 'data-new="invoice"'], [Cos.canUse('orbit'), 'file-text', 'New quotation', 'data-hgo="#/orbit/quote/new"'], [Cos.canUse('dash') && Cos.dashNew, 'truck', 'Book delivery', 'data-q="delivery"'], [Cos.apps.postbox, 'mail', 'Compose mail', 'data-q="mail"'], [Cos.apps.kite, 'message-circle', 'New chat', 'data-q="chat"'], [true, 'file-text', 'New document', 'data-new="doc"'], [Cos.apps.vault, 'upload', 'Upload file', 'data-q="vault"'], [Cos.canUse('ledger'), 'shopping-cart', 'Billing counter', 'data-counter']].filter((x) => x[0]).map(([, ic, l, at]) => `<button class="l-qa" ${at}>${icon(ic, 16)}<span>${l}</span></button>`).join('')}</div></section>
        ${setupCard()}
        <section class="l-sec"><div class="l-sh"><h2>Products</h2><a class="btn sm ghost" href="#/atlas">${icon('grid', 14)} All apps</a></div>
          <div class="l-suites stagger">${Cos.SUITES.map((st) => { const groups = Cos.suiteMembers(st); const ms = groups.flatMap(([, x]) => x); if (!ms.length) return ''; return `<div class="l-suite" style="--sc:${st.color}"><a class="l-sh2" href="#/s/${st.id}">${Cos.suiteTile(st, 44)}<span class="l-an"><b>${esc(st.name)}</b><small>${esc(st.tag)}</small></span>${icon('arrow-right', 16)}</a><div class="l-chips">${ms.slice(0, 9).map((m) => `<a href="${m.href}" title="${esc(m.sub)}">${Cos.memberTile(m, 22)}<span>${esc(m.name)}</span></a>`).join('')}${ms.length > 9 ? `<a href="#/s/${st.id}" class="more">+${ms.length - 9} more</a>` : ''}</div></div>`; }).join('')}</div></section>
        <section class="grid-21 mt-24">
          <div class="col" style="gap:16px">
            ${stats.length ? `<div class="kpis stagger">${stats.map(([id, s]) => `<a class="kpi" href="#/${id}"><div class="k-label">${esc(Cos.apps[id].name)}</div><div class="k-val">${s.v}</div><div class="k-sub">${esc(s.l)}</div><span class="k-ic" style="background:color-mix(in srgb,var(--c-${id}) 14%,transparent);color:var(--c-${id})">${icon(Cos.apps[id].icon, 17)}</span></a>`).join('')}</div>` : ''}
            <div class="card"><div class="card-h"><h3>Recent files</h3><a class="btn sm ghost" href="#/forma">Open Docs ${icon('arrow-right', 14)}</a></div>
              ${recent.length ? `<div class="recent-grid">${recent.map((f) => `<a class="rf" href="#/forma/${f.type}/${f.id}"><span class="ft ft-${f.type}">${icon(Cos.formaIcon ? Cos.formaIcon(f.type) : 'file', 18)}</span><div class="grow"><b class="ellipsis">${esc(f.name)}</b><span class="xs muted">${ago(f.updated)} · ${esc(Cos.userName(f.owner))}</span></div></a>`).join('')}</div>` : Cos.empty('file', 'No files yet', 'Documents, sheets and slides you create appear here.')}
            </div>
          </div>
          <div class="col" style="gap:16px">
            <div class="card muse-card"><div class="card-h"><h3 class="row" style="gap:8px">${Cos.appTile('muse', 26)} Assistant suggests</h3><button class="btn sm ghost" data-muse>Chat</button></div>
              <div class="col" style="gap:10px">${ideas.map((i) => `<button class="idea" data-idea="${esc(i.prompt || i.title)}"><span class="idea-ic">${icon(i.icon || 'lightbulb', 16)}</span><span class="grow"><b>${esc(i.title)}</b><span class="xs muted">${esc(i.text)}</span></span></button>`).join('') || '<p class="muted small">Assistant will share ideas as you work.</p>'}</div></div>
            <div class="card"><div class="card-h"><h3>Activity</h3>${Cos.isAdmin() ? `<a class="btn sm ghost" href="#/keystone/activity">All</a>` : ''}</div>
              <div class="feed">${acts.map((a) => `<div class="feed-i">${avatar(Cos.userName(a.user), 'sm')}<div class="grow"><div class="small"><b>${esc(Cos.userName(a.user))}</b> ${esc(a.action.toLowerCase())} <span class="muted">${esc(a.detail)}</span></div><div class="xs muted">${esc(Cos.apps[a.app] ? Cos.apps[a.app].name : a.app)} · ${ago(a.t)}</div></div></div>`).join('') || '<p class="muted small">No activity yet.</p>'}</div></div>
          </div>
        </section>
      </main></div>`;
    wireChrome(root);
    $$('[data-new]', root).forEach((b) => b.onclick = () => { if (b.dataset.new === 'doc') Cos.formaNew ? Cos.formaNew('doc') : Cos.go('#/forma'); else Cos.go('#/ledger/invoice/new'); });
    $$('[data-q]', root).forEach((b) => b.onclick = () => { const k = b.dataset.q; if (k === 'mail') Cos.composeMail ? Cos.composeMail() : Cos.go('#/postbox'); else if (k === 'chat') Cos.go('#/kite/chats'); else if (k === 'delivery') Cos.dashNew(); else Cos.go('#/vault/all'); });
    $$('[data-hgo]', root).forEach((b) => b.onclick = () => Cos.go(b.dataset.hgo));
    $$('[data-idea]', root).forEach((b) => b.onclick = () => Cos.openMusePanel && Cos.openMusePanel());
    $$('[data-setupx]', root).forEach((b) => b.onclick = () => { Cos.db.settings.setupDone = true; Cos.save(); $('#setupc') && $('#setupc').remove(); });
    if (Cos.ai && !Cos.ai.cfg && Cos.isAdmin()) Cos.ai.config().then(() => { const c = $('#setupc'); if (c && location.hash.startsWith('#/home')) c.outerHTML = setupCard(); });
    $$('[data-counter]', root).forEach((b) => b.onclick = () => Cos.openCounter && Cos.openCounter({ locked: false }));
  }

  /* ================= app chrome ================= */
  function navOf(app) {
    const simple = Cos.db.settings.simple !== false;
    const src = gOf(app.id) === 'orbit' ? MERGED.filter((n) => n.section || Cos.canUse(n.app)) : (app.nav || []).map((n) => Object.assign({ app: app.id }, n));
    const list = src.filter((n) => n.section || !(simple && (Cos.ADV_NAV[n.app] || []).includes(n.id)));
    return list.filter((n, i) => !n.section || (list[i + 1] && !list[i + 1].section));
  }
  function navLinks(list) { return list.map((n) => n.section ? `<div class="nav-sec">${esc(n.section)}</div>` : `<a href="#/${n.app}/${n.id}" data-nav="${n.app}:${n.id}">${icon(n.icon, 18)}<span>${esc(n.label)}</span>${n.badge ? `<em class="nav-badge" data-badge="${n.app}:${n.id}"></em>` : ''}</a>`).join(''); }
  function suiteNav(st, app, view) {
    const cur = app.id === 'atlas' ? 'atlas:' + view : app.id === 'ledger' ? 'orbit' : app.id;
    let h = `<a class="sn-home ${app.id === 's' ? 'on' : ''}" href="#/s/${st.id}">${icon('home', 17)}<span>Overview</span></a>`;
    Cos.suiteMembers(st).forEach(([g, ms]) => {
      h += `<div class="nav-sec">${esc(g)}</div>`;
      ms.forEach((m) => { const on = m.key === cur; h += `<a class="sn-app ${on ? 'on' : ''}" href="${m.href}">${Cos.memberTile(m, 24)}<span>${esc(m.name)}</span>${on && m.app ? icon('chevron-down', 14) : ''}</a>`;
        if (on && m.app) { const sub = navOf(app); if (sub.length > 1) h += `<div class="sn-sub">${sub.map((n) => n.section ? `<div class="sn-subsec">${esc(n.section)}</div>` : `<a href="#/${n.app}/${n.id}" data-nav="${n.app}:${n.id}">${icon(n.icon, 15)}<span>${esc(n.label)}</span>${n.badge ? `<em class="nav-badge" data-badge="${n.app}:${n.id}"></em>` : ''}</a>`).join('')}</div>`; } });
    });
    return h;
  }
  function directoryNav() { return `<div class="nav-sec">Products</div>` + Cos.SUITES.map((st) => `<a class="sn-app" href="#/s/${st.id}">${Cos.suiteTile(st, 24)}<span>${esc(st.name)}</span></a>`).join('') + `<div class="nav-sec">Browse</div><a class="sn-app on" href="#/atlas">${icon('grid', 18)}<span>All business apps</span></a>`; }
  function renderApp(root, app, parts, query) {
    const view = parts[0] || (app.nav && app.nav[0] ? app.nav[0].id : 'home');
    const full = app.full && app.full(view, parts);
    const st = suiteFor(app.id, view);
    const key = (st ? 'suite:' + st.id : gOf(app.id)) + (full ? ':full' : ''); const gi = Cos.GROUP_INFO[gOf(app.id)] || { name: app.name, cat: app.cat, tile: app.id };
    const member = st ? (app.id === 'atlas' ? memInfo('atlas:' + view) : app.id === 's' ? null : memInfo(gOf(app.id))) : null;
    if (current.key !== key) {
      current = { app: app.id, key }; Cos.trackUse(st ? 'suite:' + st.id : gOf(app.id));
      if (full) {
        root.innerHTML = `<div class="shell-full" data-app="${app.id}"><div id="view" class="view-full"></div></div>`;
      } else {
        root.innerHTML = `<div class="shell" data-app="${app.id}" style="--app:${st ? st.color : 'var(--c-' + app.id + ')'}">
          <aside class="side glass-chrome" id="side">
            <div class="side-top"><a href="#/home" class="row" style="gap:10px;color:inherit">${logoMark(28)}<b class="brand-name">Cospeld</b></a><button class="icon-btn show-m" data-closeside aria-label="Close menu">${icon('x')}</button></div>
            <button class="app-switch" id="appswitch">${st ? Cos.suiteTile(st, 34) : app.id === 'atlas' ? `<span class="app-tile" style="width:34px;height:34px;background:var(--brand)">${icon('grid', 17)}</span>` : Cos.appTile(gi.tile, 34)}<div class="grow" style="text-align:left;min-width:0"><b>${esc(st ? st.name : app.id === 'atlas' ? 'All apps' : gi.name)}</b><span class="xs muted ellipsis" style="display:block">${esc(st ? st.tag : app.id === 'atlas' ? 'Every business app' : gi.cat)}</span></div>${icon('chevron-down', 16)}</button>
            <nav class="side-nav" id="sidenav"></nav>
            <div class="rail rail-suites">${Cos.SUITES.map((x) => `<a href="#/s/${x.id}" class="rail-i ${st && st.id === x.id ? 'on' : ''}" data-tip="${esc(x.name)}" aria-label="${esc(x.name)}">${Cos.suiteTile(x, 30)}<small>${esc(x.name)}</small></a>`).join('')}</div>
            <div class="side-foot"><a href="#/settings" class="sf-link">${icon('settings', 17)}<span>Settings</span></a>${syncBadge()}</div>
          </aside>
          <div class="scrim" data-closeside></div>
          <div class="main">
            <header class="top glass-chrome"><button class="icon-btn menu-t" data-openside aria-label="Menu">${icon('menu')}</button><div class="crumb"><a class="crumb-app" href="${st ? '#/s/' + st.id : '#/home'}">${esc(st ? st.name : gi.name)}</a><span id="crumbMid"></span>${icon('chevron-right', 14)}<b id="crumb"></b></div><div class="top-actions" id="actions"></div><div class="row top-icons" style="gap:4px">${topIcons()}</div></header>
            <main class="view" id="view"></main>
          </div>
          <nav class="tabbar glass-chrome" id="tabbar"></nav>
        </div>`;
        wireChrome(root);
        $('#appswitch').onclick = (e) => Cos.menu(e.currentTarget, [{ label: 'Products', header: true }, ...Cos.SUITES.map((x) => ({ label: x.name + ' — ' + x.tag, icon: x.icon, run: () => Cos.go('#/s/' + x.id) })), '-', { label: 'All business apps', icon: 'grid', run: () => Cos.go('#/atlas') }, { label: 'Home', icon: 'home', run: () => Cos.go('#/home') }]);
        $$('[data-openside]', root).forEach((b) => b.onclick = () => $('.shell').classList.add('side-open'));
        $$('[data-closeside]', root).forEach((b) => b.onclick = () => $('.shell').classList.remove('side-open'));
      }
    }
    if (!full && $('#sidenav')) {
      $('#sidenav').innerHTML = st ? suiteNav(st, app, view) : app.id === 'atlas' ? directoryNav() : navLinks(navOf(app));
      const sub = app.id !== 's' && app.id !== 'atlas' ? navOf(app).filter((n) => !n.section) : [];
      const tabs = st ? [{ href: '#/s/' + st.id, icon: 'home', label: st.name }].concat(sub.length > 1 ? sub.slice(0, 3).map((n) => ({ href: '#/' + n.app + '/' + n.id, icon: n.icon, label: n.short || n.label, nav: n.app + ':' + n.id })) : Cos.suiteMembers(st).flatMap(([, ms]) => ms).filter((m) => !member || m.key !== member.key).slice(0, 3).map((m) => ({ href: m.href, icon: m.icon, label: m.name }))) : navOf(app).filter((n) => !n.section).slice(0, 4).map((n) => ({ href: '#/' + n.app + '/' + n.id, icon: n.icon, label: n.short || n.label, nav: n.app + ':' + n.id }));
      $('#tabbar').innerHTML = tabs.map((t) => `<a href="${t.href}" ${t.nav ? `data-nav="${t.nav}"` : ''} class="${t.href === '#/s/' + (st && st.id) && app.id === 's' ? 'on' : ''}">${icon(t.icon, 20)}<span>${esc(t.label)}</span></a>`).join('') + `<a href="#/home">${icon('grid', 20)}<span>Apps</span></a>`;
      const mid = $('#crumbMid'); if (mid) mid.innerHTML = member && member.app ? icon('chevron-right', 14) + `<a class="crumb-app" href="${member.href}">${esc(member.name)}</a>` : '';
    }
    $$('[data-nav]').forEach((a) => { const [na, nv] = a.dataset.nav.split(':'); a.classList.toggle('on', na === app.id && !!(nv === view || (app.navAlias && app.navAlias[view] === nv))); });
    $('.shell') && $('.shell').classList.remove('side-open');
    const oldView = $('#view'); const el = oldView.cloneNode(false); oldView.replaceWith(el); el.className = oldView.className.replace(/\b(enter|flush)\b/g, '').trim();
    const navItem = (app.nav || []).find((n) => n.id === view);
    if ($('#crumb')) $('#crumb').textContent = navItem ? navItem.label : app.titles && app.titles[view] ? app.titles[view] : view;
    const ctx = {
      el, app, view, parts, query, params: parts.slice(1),
      actions(html) { const a = $('#actions'); if (a) { a.innerHTML = html || ''; } return a; },
      crumb(t) { if ($('#crumb')) $('#crumb').textContent = t; },
      refresh() { renderApp(root, app, parts, query); }
    };
    ctx.actions('');
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0); el.scrollTop = 0;
    if (Cos.cleanup) { try { Cos.cleanup(); } catch (e) { /* */ } Cos.cleanup = null; }
    el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
    try { app.render(view, ctx); } catch (e) { console.error(e); el.innerHTML = Cos.empty('alert-triangle', 'Something went wrong', e.message); }
    Object.keys(Cos.apps).filter((id) => gOf(id) === gOf(app.id) && Cos.apps[id].badges).forEach((id) => Cos.apps[id].badges().forEach(([k, v]) => { const b = $(`[data-badge="${id}:${k}"]`); if (b) { b.textContent = v || ''; b.style.display = v ? '' : 'none'; } }));
    if (Cos.museOnRoute) Cos.museOnRoute(app.id, view);
  }

  /* ================= notifications ================= */
  function openNotifications(anchor) {
    $$('.np').forEach((x) => x.remove());
    const u = Cos.user(); const list = Cos.db.notifications.filter((n) => !n.user || n.user === u.id).slice(0, 40);
    const p = document.createElement('div'); p.className = 'np menu'; p.style.width = '360px';
    p.innerHTML = `<div class="row between" style="padding:6px 8px 10px"><b>Notifications</b><div class="row" style="gap:4px"><button class="btn sm ghost" data-silent>${icon(Cos.db.settings.museSilent ? 'bell-off' : 'bell', 14)} ${Cos.db.settings.museSilent ? 'Silent' : 'Sound on'}</button><button class="btn sm ghost" data-readall>Mark all read</button></div></div>
      <div class="np-list">${list.map((n) => `<div class="np-i ${n.read ? '' : 'unread'}" data-id="${n.id}"><span class="np-ic">${icon(n.icon || 'bell', 16)}</span><div class="grow"><b class="small">${esc(n.title)}</b>${n.body ? `<div class="xs muted">${esc(n.body)}</div>` : ''}<div class="xs muted">${ago(n.t)}</div></div></div>`).join('') || '<div class="empty small">You are all caught up.</div>'}</div>`;
    document.body.appendChild(p);
    const r = anchor.getBoundingClientRect(); p.style.top = r.bottom + 8 + 'px'; p.style.left = Math.max(8, Math.min(r.right - 360, innerWidth - 368)) + 'px';
    p.querySelector('[data-readall]').onclick = () => { list.forEach((n) => (n.read = true)); Cos.save(); Cos.updateBell(); p.remove(); };
    p.querySelector('[data-silent]').onclick = () => { Cos.db.settings.museSilent = !Cos.db.settings.museSilent; Cos.save(); Cos.toast(Cos.db.settings.museSilent ? 'Silent mode on — no pop-ups' : 'Notifications on', Cos.db.settings.museSilent ? 'bell-off' : 'bell'); p.remove(); };
    $$('.np-i', p).forEach((i) => i.onclick = () => { const n = list.find((x) => x.id === i.dataset.id); n.read = true; Cos.save(); Cos.updateBell(); p.remove(); if (n.go) Cos.go(n.go); });
    setTimeout(() => { const off = (e) => { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('mousedown', off); } }; document.addEventListener('mousedown', off); }, 0);
  }

  /* ================= global search (Ctrl+K) ================= */
  function openSearch() {
    if (Cos.openSpotlight) return Cos.openSpotlight();
    if ($('.cmdk')) return;
    const ov = document.createElement('div'); ov.className = 'overlay cmdk-ov';
    ov.innerHTML = `<div class="cmdk modal"><div class="input-group cmdk-in">${icon('search', 18)}<input class="input" id="cq" placeholder="Search contacts, invoices, files, tasks, or type a command…" autocomplete="off"></div><div class="cmdk-list" id="cl"></div><div class="cmdk-f xs muted"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div></div>`;
    document.body.appendChild(ov);
    const inp = $('#cq', ov), list = $('#cl', ov); let items = [], sel = 0;
    const close = () => ov.remove();
    const base = () => {
      const cmds = Cos.visibleApps().map((id) => ({ label: 'Open ' + Cos.apps[id].name, sub: Cos.apps[id].cat, icon: Cos.apps[id].icon, go: '#/' + id, group: 'Apps' }));
      cmds.push({ label: 'New document', sub: 'Docs', icon: 'file-plus', run: () => Cos.formaNew && Cos.formaNew('doc'), group: 'Create' }, { label: 'New spreadsheet', sub: 'Docs', icon: 'spreadsheet', run: () => Cos.formaNew && Cos.formaNew('sheet'), group: 'Create' }, { label: 'New presentation', sub: 'Docs', icon: 'presentation', run: () => Cos.formaNew && Cos.formaNew('slides'), group: 'Create' }, { label: 'New GST invoice', sub: 'Billing', icon: 'receipt', go: '#/ledger/invoice/new', group: 'Create' }, { label: 'New quotation', sub: 'Sales', icon: 'file-text', go: '#/orbit/quote/new', group: 'Create' }, { label: 'New whiteboard', sub: 'Whiteboard', icon: 'pen-tool', go: '#/canvas/new', group: 'Create' }, { label: 'Settings', sub: 'Workspace', icon: 'settings', go: '#/settings', group: 'Go to' }, { label: 'Toggle dark mode', sub: 'Appearance', icon: 'moon', run: toggleTheme, group: 'Go to' });
      return cmds;
    };
    const draw = () => {
      const q = inp.value.trim().toLowerCase();
      let res = base().filter((c) => !q || (c.label + ' ' + c.sub).toLowerCase().includes(q));
      if (q.length > 1) for (const id of Cos.ORDER) { const a = Cos.apps[id]; if (a && a.search && Cos.canUse(id)) try { res = res.concat(a.search(q).slice(0, 6).map((r) => Object.assign({ group: a.name }, r))); } catch (e) { /* */ } }
      items = res.slice(0, 40); sel = Math.min(sel, Math.max(0, items.length - 1));
      let g = '';
      list.innerHTML = items.map((it, i) => { const head = it.group !== g ? `<div class="cmdk-g">${esc(it.group)}</div>` : ''; g = it.group; return head + `<button class="cmdk-i ${i === sel ? 'on' : ''}" data-i="${i}">${icon(it.icon || 'arrow-right', 17)}<span class="grow ellipsis">${esc(it.label)}</span><span class="xs muted ellipsis" style="max-width:40%">${esc(it.sub || '')}</span></button>`; }).join('') || '<div class="empty small">No results</div>';
    };
    const run = (it) => { if (!it) return; close(); if (it.run) it.run(); else if (it.go) Cos.go(it.go); };
    inp.oninput = () => { sel = 0; draw(); };
    inp.onkeydown = (e) => { if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') run(items[sel]); else if (e.key === 'Escape') close(); };
    list.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) run(items[+b.dataset.i]); };
    ov.onmousedown = (e) => { if (e.target === ov) close(); };
    draw(); inp.focus();
  }
  Cos.openSearch = openSearch;

  /* ================= settings ================= */
  function renderSettingsPage(root, tab) {
    current = { app: null, key: 'settings' };
    tab = tab || 'general';
    const s = Cos.db.settings, u = Cos.user();
    const tabs = [['general', 'Appearance', 'sun'], ['profile', 'Profile & password', 'user'], ['notify', 'Notifications & Assistant', 'bell'], ['data', 'Data & storage', 'database'], ['search', 'Search & web', 'search'], ['mail', 'Mail accounts', 'mail'], ['about', 'About', 'info']];
    root.innerHTML = `<div class="launcher"><header class="l-top glass-chrome"><div class="row" style="gap:10px"><a class="icon-btn" href="#/home">${icon('arrow-left')}</a>${logoMark(28)}<b class="brand-name">Settings</b></div><div class="row" style="gap:6px">${syncBadge()}${topIcons()}</div></header>
      <main class="l-main settings"><nav class="set-nav">${tabs.map(([k, l, i]) => `<a href="#/settings/${k}" class="${k === tab ? 'on' : ''}">${icon(i, 17)}<span>${l}</span></a>`).join('')}</nav><section class="set-body enter" id="setb"></section></main></div>`;
    wireChrome(root);
    const b = $('#setb');
    const row = (t, d, ctl) => `<div class="set-row"><div class="grow"><b>${t}</b><p class="small muted">${d}</p></div>${ctl}</div>`;
    const tg = (k, v) => `<label class="toggle"><input type="checkbox" data-set="${k}" ${v ? 'checked' : ''}><span></span></label>`;
    if (tab === 'general') {
      b.innerHTML = `<h2>Appearance</h2><div class="card mt-16">${row('Theme', 'Light, dark or follow your system.', `<div class="seg" id="themeSeg">${['light', 'dark', 'system'].map((t) => `<button data-t="${t}" class="${s.theme === t ? 'on' : ''}">${icon(t === 'light' ? 'sun' : t === 'dark' ? 'moon' : 'monitor', 15)} ${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`)}
        ${row('Accent colour', 'Used for buttons, highlights and focus rings in every app.', `<div class="row" style="gap:6px">${['#5B3FD1', '#2F6BFF', '#00A884', '#F97316', '#E0329A', '#0F172A'].map((c) => `<button class="swatch ${s.accent === c ? 'on' : ''}" data-acc="${c}" style="background:${c}"></button>`).join('')}<input type="color" id="accC" value="${s.accent || '#5B3FD1'}"></div>`)}
        ${row('Simple mode', 'Hide rarely used screens (proforma, challans, returns, purchase orders, campaigns) so billing and CRM stay easy. Turn off to see everything.', tg('simple', s.simple !== false))}
        ${row('Reduce effects (lite mode)', 'Turns off glass blur. Recommended for older or low-memory computers.', tg('lite', s.lite))}
        ${row('Animations', 'Smooth transitions between screens and elements.', tg('motion', s.motion !== false))}</div>`;
      $$('#themeSeg button').forEach((x) => x.onclick = () => { s.theme = x.dataset.t; Cos.applyTheme(); Cos.save(); renderSettingsPage(root, tab); });
      $$('[data-acc]').forEach((x) => x.onclick = () => { s.accent = x.dataset.acc; Cos.applyTheme(); Cos.save(); renderSettingsPage(root, tab); });
      $('#accC').onchange = (e) => { s.accent = e.target.value; Cos.applyTheme(); Cos.save(); };
    } else if (tab === 'profile') {
      b.innerHTML = `<h2>Profile</h2><div class="card mt-16"><div class="row" style="gap:14px">${avatar(u.name, 'lg')}<div><b style="font-size:var(--fs-lg)">${esc(u.name)}</b><div class="muted small">@${esc(u.username)} · ${esc(u.role)}${u.title ? ' · ' + esc(u.title) : ''}</div></div></div>
        <div class="form-grid mt-24"><label class="field"><span>Full name</span><input class="input" id="p-name" value="${esc(u.name)}"></label><label class="field"><span>Email</span><input class="input" id="p-email" value="${esc(u.email || '')}"></label><label class="field"><span>Job title</span><input class="input" id="p-title" value="${esc(u.title || '')}"></label></div>
        <div class="row end mt-16"><button class="btn primary" id="p-save">Save profile</button></div></div>
        <h2 class="mt-24">Change password</h2><div class="card mt-16"><div class="form-grid"><label class="field"><span>Current password</span><input class="input" type="password" id="p-old"></label><label class="field"><span>New password</span><input class="input" type="password" id="p-new"></label></div><div class="row end mt-16"><button class="btn" id="p-pass">Update password</button></div></div>`;
      $('#p-save').onclick = () => { u.name = $('#p-name').value.trim() || u.name; u.email = $('#p-email').value.trim(); u.title = $('#p-title').value.trim(); Cos.save(); Cos.toast('Profile saved'); renderSettingsPage(root, tab); };
      $('#p-pass').onclick = async () => { if (u.pass !== (await Cos.hash($('#p-old').value))) return Cos.toast('Current password is wrong', null, 'error'); if ($('#p-new').value.length < 4) return Cos.toast('New password is too short', null, 'error'); u.pass = await Cos.hash($('#p-new').value); u.passAt = Date.now(); Cos.log('keystone', 'Changed password', u.username); Cos.save(); Cos.toast('Password updated'); };
    } else if (tab === 'notify') {
      b.innerHTML = `<h2>Notifications & Assistant</h2><div class="card mt-16">${row('Notifications', 'Show toasts for reminders, due tasks and system events.', tg('notify', s.notify !== false))}
        ${row('Assistant idea pop-ups', 'Assistant looks at your deals, invoices, tasks and files and offers ideas in a small pop-up while you work.', tg('musePopups', s.musePopups !== false))}
        ${row('Silent mode', 'Keep collecting notifications in the bell, but never pop up anything.', tg('museSilent', s.museSilent))}
        ${row('Pop-up frequency', 'How often Assistant may suggest something.', `<select class="select sm" style="width:160px" id="mfreq">${[['3', 'Every 3 minutes'], ['10', 'Every 10 minutes'], ['30', 'Every 30 minutes'], ['60', 'Hourly']].map(([v, l]) => `<option value="${v}" ${String(s.museFreq || 10) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</div>`;
      $('#mfreq').onchange = (e) => { s.museFreq = +e.target.value; Cos.save(); };
    } else if (tab === 'search' && Cos.searchSettings) { Cos.searchSettings(b);
    } else if (tab === 'mail') { b.innerHTML = '<h2>Mail accounts</h2><p class="muted">Connect Gmail, Zoho, Outlook or any company mailbox in Mail.</p><a class="btn primary mt-16" href="#/postbox/accounts">Open Mail → Accounts</a>';
    } else if (tab === 'data') {
      setTimeout(() => { const g = (x) => b.querySelector('#' + x); if (g('srvGo')) g('srvGo').onclick = async () => { const u = g('srvUrl').value.trim().replace(/\/$/, ''); if (!u) { try { localStorage.removeItem('cos.server'); } catch (e) { /* */ } return location.reload(); } if (!/^https?:\/\/[^\s"'<>]+$/.test(u)) return Cos.toast('Start the address with https://', null, 'error'); try { const r = await fetch(u + '/api/health', { cache: 'no-store' }); if (!r.ok) throw 0; await r.json(); } catch (e) { return Cos.toast('Could not reach that server', null, 'error'); } try { localStorage.setItem('cos.server', u); } catch (e) { /* */ } location.reload(); }; if (g('srvOff')) g('srvOff').onclick = () => { try { localStorage.removeItem('cos.server'); } catch (e) { /* */ } location.reload(); }; });
      b.innerHTML = `<h2>Data & storage</h2>
        <div class="card mt-16"><div class="row" style="gap:12px"><span class="k-ic" style="position:static;width:40px;height:40px;display:grid;place-items:center;border-radius:8px;background:var(--brand-soft);color:var(--brand)">${icon(Cos.server ? 'hard-drive' : 'database')}</span><div class="grow"><b>${Cos.server ? 'Saving to a hidden folder on this computer' : 'Saving inside this browser (offline mode)'}</b><p class="small muted mono" style="word-break:break-all">${esc(Cos.server ? Cos.server.dataDir : 'IndexedDB · start the Cospeld server to save to disk')}</p></div>${Cos.server ? `<button class="btn sm" id="openDir">${icon('folder', 15)} Open folder</button>` : ''}</div>
        <p class="small muted mt-16">Everything autosaves within a second of each change. Office files, PDFs and images are stored as separate files next to the JSON database. The server also keeps 20 rolling backups.</p></div>
        <div class="card mt-16"><div class="card-h"><h3>Shared server</h3>${Cos.base ? '<span class="chip success">Connected</span>' : ''}</div><p class="small muted">Optional. Connect to a Cospeld server so your team shares one database, chat, mail and live delivery tracking. Leave empty to keep data in this browser.</p>
          <div class="row mt-8" style="gap:8px"><input class="input grow" id="srvUrl" placeholder="https://cospeld.yourcompany.com" value="${esc(Cos.base)}"><button class="btn primary" id="srvGo">${Cos.base ? 'Save' : 'Connect'}</button>${Cos.base ? '<button class="btn" id="srvOff">Disconnect</button>' : ''}</div></div>
        <div class="grid-2 mt-16">
          <div class="card"><h3>Export</h3><p class="small muted mt-8">One JSON file that contains every record plus all files and images (embedded). Import it on any computer.</p><button class="btn primary mt-16" id="exAll">${icon('download')} Download full backup (.json)</button>
            ${Cos.server ? `<div class="mt-16"><label class="field"><span>Or export database folder to</span><input class="input" id="exDir" placeholder="Leave empty for Documents\\Cospeld Exports"></label><button class="btn mt-8" id="exFolder">${icon('folder-plus')} Export to folder</button></div>` : ''}</div>
          <div class="card"><h3>Import</h3><p class="small muted mt-8">Restore from a Cospeld backup file. This replaces the current workspace data.</p><button class="btn mt-16" id="imAll">${icon('upload')} Import backup (.json)</button>
            ${Cos.server ? `<div class="mt-16"><label class="field"><span>Or import an exported folder</span><input class="input" id="imDir" placeholder="C:\\Users\\you\\Documents\\Cospeld Exports\\cospeld-…"></label><button class="btn mt-8" id="imFolder">${icon('folder')} Import folder</button></div>` : ''}</div>
        </div>
        ${Cos.server ? `<div class="card mt-16"><div class="card-h"><h3>Automatic backups</h3></div><div id="bk" class="small muted">Loading…</div></div>` : ''}
        <div class="card mt-16"><div class="card-h"><h3>Storage used</h3></div><div id="usage" class="small muted">Calculating…</div></div>`;
      $('#exAll').onclick = () => Cos.exportBundle();
      $('#imAll').onclick = async () => { const f = await Cos.pickFile('.json'); if (!f) return; if (!(await Cos.confirm('Replace workspace data?', 'Current data will be replaced by the backup. A server backup is kept automatically.', 'Import', false))) return; try { await Cos.importBundle(f); Cos.toast('Backup imported'); setTimeout(() => location.reload(), 600); } catch (e) { Cos.toast(e.message, null, 'error'); } };
      if (Cos.server) {
        $('#openDir').onclick = () => fetch(Cos.base + '/api/open-data-folder', { method: 'POST' });
        $('#exFolder').onclick = async () => { const r = await fetch(Cos.base + '/api/export', { method: 'POST', body: JSON.stringify({ folder: $('#exDir').value.trim() }) }); const j = await r.json(); if (j.ok) Cos.toast('Exported to ' + j.folder); else Cos.toast(j.error, null, 'error'); };
        $('#imFolder').onclick = async () => { const r = await fetch(Cos.base + '/api/import-folder', { method: 'POST', body: JSON.stringify({ folder: $('#imDir').value.trim() }) }); const j = await r.json(); if (j.ok) { Cos.toast('Imported. Reloading…'); setTimeout(() => location.reload(), 700); } else Cos.toast(j.error, null, 'error'); };
        fetch(Cos.base + '/api/backups').then((r) => r.json()).then((l) => { $('#bk').innerHTML = l.length ? l.slice(0, 8).map((n) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="mono xs">${esc(n)}</span><button class="btn sm" data-rb="${esc(n)}">Restore</button></div>`).join('') : 'Backups appear here as you work.'; $$('[data-rb]').forEach((x) => x.onclick = async () => { if (!(await Cos.confirm('Restore this backup?', x.dataset.rb, 'Restore', false))) return; await fetch(Cos.base + '/api/backups/restore', { method: 'POST', body: JSON.stringify({ name: x.dataset.rb }) }); location.reload(); }); });
      }
      (async () => { const keys = await Cos.files.all(); let bytes = 0; for (const k of keys) { const f = await Cos.files.get(k); bytes += f ? f.size : 0; } const dbb = JSON.stringify(Cos.db).length; $('#usage').innerHTML = `Database: <b>${(dbb / 1024).toFixed(1)} KB</b> · Files: <b>${keys.length}</b> (${(bytes / 1048576).toFixed(2)} MB)`; })();
    } else {
      b.innerHTML = `<h2>About Cospeld</h2><div class="card mt-16"><div class="row" style="gap:14px">${logoMark(48)}<div><b style="font-size:var(--fs-lg)">Cospeld ${Cos.version}</b><p class="muted small">Sales · Billing · Docs · Whiteboard · Tasks · Assistant · HR · Delivery · Planner · Admin</p></div></div>
        <p class="mt-16 small">Keyboard: <kbd>Ctrl K</kbd> search · <kbd>Ctrl J</kbd> Assistant · <kbd>Ctrl S</kbd> save in editors · <kbd>Ctrl Z</kbd>/<kbd>Ctrl Y</kbd> undo/redo.</p>
        <div class="row mt-16"><a class="btn" href="index.html">${icon('globe')} View landing page</a><button class="btn" onclick="Cos.logout()">${icon('log-out')} Sign out</button></div></div>`;
    }
    $$('[data-set]', b).forEach((x) => x.onchange = () => { s[x.dataset.set] = x.checked; Cos.applyTheme(); Cos.save(); });
    if (Cos.server && Cos.server.lan && tab === 'about') b.insertAdjacentHTML('beforeend', `<div class="card mt-16"><b>Shared on Wi-Fi</b><p class="small muted mt-8">Phones on the same network can open: ${Cos.server.urls.map((x) => `<code>${esc(x)}</code>`).join(' ')}</p></div>`);
  }
})();
