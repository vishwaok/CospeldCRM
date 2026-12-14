/* Sales — Sales & CRM (Zoho-style): leads, contacts, accounts, deals, activities, products, quotes, campaigns, reports. */
(function () {
  'use strict';
  const { $, $$, esc, uid, inr, fmtDate, ago, avatar, today } = Cos;
  const O = () => Cos.db.orbit;
  const STAGES = [
    { id: 'Qualification', p: 10, c: '#64748B' }, { id: 'Needs Analysis', p: 25, c: '#0EA5E9' }, { id: 'Proposal', p: 50, c: '#5B3FD1' },
    { id: 'Negotiation', p: 75, c: '#F59E0B' }, { id: 'Closed Won', p: 100, c: '#16A34A' }, { id: 'Closed Lost', p: 0, c: '#E11D48' }];
  const LEAD_STATUS = ['New', 'Contacted', 'Qualified', 'Nurturing', 'Unqualified', 'Converted'];
  const SOURCES = ['Website', 'Referral', 'Cold Call', 'Trade Show', 'Social Media', 'Email Campaign', 'Partner', 'Walk-in'];
  const INDUSTRIES = ['Healthcare', 'Manufacturing', 'IT Services', 'Retail', 'Education', 'Banking', 'Hospitality', 'Government', 'Real Estate', 'Telecom', 'Other'];
  const stageOf = (s) => STAGES.find((x) => x.id === s) || STAGES[0];
  const ownerOpts = () => Cos.db.users.map((u) => ({ v: u.id, l: u.name }));
  const accName = (id) => { const a = O().accounts.find((x) => x.id === id); return a ? a.name : ''; };
  const conName = (id) => { const c = O().contacts.find((x) => x.id === id); return c ? (c.first + ' ' + c.last).trim() : ''; };
  const userId = () => (Cos.user() || {}).id;

  const MODULES = {
    leads: { noun: 'Lead', icon: 'user-plus', fields: () => [
      { k: 'first', l: 'First name', req: true }, { k: 'last', l: 'Last name' }, { k: 'company', l: 'Company', req: true }, { k: 'title', l: 'Designation' },
      { k: 'email', l: 'Email', type: 'email' }, { k: 'phone', l: 'Phone' }, { k: 'source', l: 'Lead source', type: 'select', opts: SOURCES }, { k: 'status', l: 'Status', type: 'select', opts: LEAD_STATUS },
      { k: 'industry', l: 'Industry', type: 'select', opts: INDUSTRIES }, { k: 'value', l: 'Expected value (₹)', type: 'number' }, { k: 'rating', l: 'Rating', type: 'select', opts: ['Hot', 'Warm', 'Cold'] }, { k: 'owner', l: 'Lead owner', type: 'select', opts: ownerOpts(), def: userId() },
      { k: 'city', l: 'City' }, { k: 'state', l: 'State', type: 'select', opts: Cos.STATES, def: (Cos.db.meta.company || {}).state }, { k: 'notes', l: 'Description', type: 'textarea', wide: true }],
      cols: [['Name', (r) => `<div class="row" style="gap:10px">${avatar(r.first + ' ' + r.last, 'sm')}<b>${esc(r.first + ' ' + (r.last || ''))}</b></div>`], ['Company', (r) => esc(r.company)], ['Status', (r) => `<span class="chip ${r.status === 'Qualified' ? 'success' : r.status === 'Unqualified' ? 'danger' : r.status === 'New' ? 'brand' : 'info'}">${esc(r.status)}</span>`], ['Rating', (r) => `<span class="chip fill ${r.rating === 'Hot' ? 'danger' : r.rating === 'Warm' ? 'warning' : 'info'}">${esc(r.rating || '—')}</span>`], ['Source', (r) => esc(r.source)], ['Value', (r) => `<span class="num">${inr(r.value, 0)}</span>`], ['Owner', (r) => esc(Cos.userName(r.owner))]],
      title: (r) => r.first + ' ' + (r.last || ''), filter: 'status', filters: LEAD_STATUS },
    contacts: { noun: 'Contact', icon: 'user', fields: () => [
      { k: 'first', l: 'First name', req: true }, { k: 'last', l: 'Last name' }, { k: 'account', l: 'Account', type: 'select', opts: [{ v: '', l: '— None —' }].concat(O().accounts.map((a) => ({ v: a.id, l: a.name }))) }, { k: 'title', l: 'Designation' },
      { k: 'email', l: 'Email', type: 'email' }, { k: 'phone', l: 'Phone' }, { k: 'mobile', l: 'Mobile' }, { k: 'dept', l: 'Department' }, { k: 'source', l: 'Source', type: 'select', opts: SOURCES }, { k: 'owner', l: 'Owner', type: 'select', opts: ownerOpts(), def: userId() },
      { k: 'birthday', l: 'Birthday', type: 'date' }, { k: 'city', l: 'City' }, { k: 'tags', l: 'Tags (comma separated)', wide: true }, { k: 'notes', l: 'Description', type: 'textarea', wide: true }],
      cols: [['Name', (r) => `<div class="row" style="gap:10px">${avatar(r.first + ' ' + r.last, 'sm')}<div><b>${esc(r.first + ' ' + (r.last || ''))}</b><div class="xs muted">${esc(r.title || '')}</div></div></div>`], ['Account', (r) => esc(accName(r.account))], ['Email', (r) => r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : '—'], ['Phone', (r) => esc(r.phone || r.mobile || '—')], ['Tags', (r) => (r.tags || '').split(',').filter(Boolean).map((t) => `<span class="chip fill">${esc(t.trim())}</span>`).join(' ')], ['Owner', (r) => esc(Cos.userName(r.owner))]],
      title: (r) => r.first + ' ' + (r.last || '') },
    accounts: { noun: 'Account', icon: 'briefcase', fields: () => [
      { k: 'name', l: 'Account name', req: true }, { k: 'industry', l: 'Industry', type: 'select', opts: INDUSTRIES }, { k: 'type', l: 'Type', type: 'select', opts: ['Customer', 'Prospect', 'Partner', 'Reseller', 'Vendor', 'Competitor'] }, { k: 'gstin', l: 'GSTIN' },
      { k: 'phone', l: 'Phone' }, { k: 'email', l: 'Email' }, { k: 'website', l: 'Website' }, { k: 'employees', l: 'Employees', type: 'number' }, { k: 'revenue', l: 'Annual revenue (₹)', type: 'number' }, { k: 'owner', l: 'Owner', type: 'select', opts: ownerOpts(), def: userId() },
      { k: 'address', l: 'Billing address', wide: true }, { k: 'ship', l: 'Delivery address (only if different)', wide: true }, { k: 'city', l: 'City' }, { k: 'state', l: 'State', type: 'select', opts: Cos.STATES, def: (Cos.db.meta.company || {}).state }, { k: 'notes', l: 'Description', type: 'textarea', wide: true }],
      cols: [['Account', (r) => `<div class="row" style="gap:10px"><span class="acc-ic" style="background:${Cos.colorFor(r.name)}">${esc(r.name[0] || '?')}</span><div><b>${esc(r.name)}</b><div class="xs muted">${esc(r.city || '')}</div></div></div>`], ['Industry', (r) => esc(r.industry)], ['Type', (r) => `<span class="chip ${r.type === 'Customer' ? 'success' : 'info'}">${esc(r.type)}</span>`], ['Open deals', (r) => O().deals.filter((d) => d.account === r.id && !d.stage.startsWith('Closed')).length], ['Won', (r) => `<span class="num">${inr(O().deals.filter((d) => d.account === r.id && d.stage === 'Closed Won').reduce((s, d) => s + d.amount, 0), 0)}</span>`], ['Owner', (r) => esc(Cos.userName(r.owner))]],
      title: (r) => r.name, filter: 'type', filters: ['Customer', 'Prospect', 'Partner', 'Reseller', 'Vendor', 'Competitor'] },
    deals: { noun: 'Deal', icon: 'target', fields: () => [
      { k: 'name', l: 'Deal name', req: true }, { k: 'account', l: 'Account', type: 'select', opts: [{ v: '', l: '— None —' }].concat(O().accounts.map((a) => ({ v: a.id, l: a.name }))) }, { k: 'contact', l: 'Contact', type: 'select', opts: [{ v: '', l: '— None —' }].concat(O().contacts.map((c) => ({ v: c.id, l: c.first + ' ' + c.last }))) },
      { k: 'amount', l: 'Amount (₹)', type: 'number', req: true }, { k: 'stage', l: 'Stage', type: 'select', opts: STAGES.map((s) => s.id) }, { k: 'close', l: 'Expected closing', type: 'date', def: today() }, { k: 'type', l: 'Type', type: 'select', opts: ['New Business', 'Existing Business', 'Renewal / AMC', 'Upsell'] },
      { k: 'source', l: 'Source', type: 'select', opts: SOURCES }, { k: 'owner', l: 'Owner', type: 'select', opts: ownerOpts(), def: userId() }, { k: 'next', l: 'Next step' }, { k: 'competitor', l: 'Competitor' }, { k: 'notes', l: 'Description', type: 'textarea', wide: true }],
      cols: [['Deal', (r) => `<b>${esc(r.name)}</b><div class="xs muted">${esc(accName(r.account))}</div>`], ['Stage', (r) => `<span class="chip" style="color:${stageOf(r.stage).c}">${esc(r.stage)}</span>`], ['Amount', (r) => `<b class="num">${inr(r.amount, 0)}</b>`], ['Probability', (r) => `<div class="row" style="gap:8px;min-width:110px"><div class="bar grow"><i style="width:${stageOf(r.stage).p}%;background:${stageOf(r.stage).c}"></i></div><span class="xs">${stageOf(r.stage).p}%</span></div>`], ['Closing', (r) => fmtDate(r.close)], ['Owner', (r) => esc(Cos.userName(r.owner))]],
      title: (r) => r.name, filter: 'stage', filters: STAGES.map((s) => s.id) },
    activities: { noun: 'Activity', icon: 'calendar', fields: () => [
      { k: 'subject', l: 'Subject', req: true }, { k: 'kind', l: 'Type', type: 'select', opts: ['Task', 'Call', 'Meeting', 'Email', 'Site visit', 'Demo'] }, { k: 'due', l: 'Due date', type: 'date', def: today() }, { k: 'time', l: 'Time', type: 'time' },
      { k: 'priority', l: 'Priority', type: 'select', opts: ['High', 'Normal', 'Low'], def: 'Normal' }, { k: 'status', l: 'Status', type: 'select', opts: ['Open', 'In Progress', 'Completed', 'Deferred'] },
      { k: 'relType', l: 'Related to', type: 'select', opts: ['', 'deals', 'contacts', 'accounts', 'leads'] }, { k: 'relId', l: 'Record', type: 'select', opts: [{ v: '', l: '—' }].concat(O().deals.map((d) => ({ v: d.id, l: 'Deal · ' + d.name })), O().contacts.map((c) => ({ v: c.id, l: 'Contact · ' + c.first + ' ' + c.last })), O().accounts.map((a) => ({ v: a.id, l: 'Account · ' + a.name })), O().leads.map((l) => ({ v: l.id, l: 'Lead · ' + l.first + ' ' + (l.last || '') }))) },
      { k: 'owner', l: 'Assigned to', type: 'select', opts: ownerOpts(), def: userId() }, { k: 'notes', l: 'Notes', type: 'textarea', wide: true }],
      cols: [['', (r) => `<input type="checkbox" data-done="${r.id}" ${r.status === 'Completed' ? 'checked' : ''}>`], ['Subject', (r) => `<b style="${r.status === 'Completed' ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(r.subject)}</b><div class="xs muted">${esc(relLabel(r))}</div>`], ['Type', (r) => `<span class="chip fill">${icon(kindIcon(r.kind), 13)} ${esc(r.kind)}</span>`], ['Due', (r) => `<span class="${r.status !== 'Completed' && r.due < today() ? 'chip danger' : ''}">${fmtDate(r.due)} ${esc(r.time || '')}</span>`], ['Priority', (r) => `<span class="chip ${r.priority === 'High' ? 'danger' : r.priority === 'Low' ? 'info' : ''}">${esc(r.priority)}</span>`], ['Status', (r) => esc(r.status)], ['Assigned', (r) => esc(Cos.userName(r.owner))]],
      title: (r) => r.subject, filter: 'status', filters: ['Open', 'In Progress', 'Completed', 'Deferred'] },
    campaigns: { noun: 'Campaign', icon: 'send', fields: () => [
      { k: 'name', l: 'Campaign name', req: true }, { k: 'type', l: 'Type', type: 'select', opts: ['Email', 'WhatsApp', 'Webinar', 'Trade Show', 'Advertisement', 'Social Media', 'SMS'] }, { k: 'status', l: 'Status', type: 'select', opts: ['Planning', 'Active', 'Completed', 'Paused'] },
      { k: 'start', l: 'Start date', type: 'date', def: today() }, { k: 'end', l: 'End date', type: 'date' }, { k: 'budget', l: 'Budget (₹)', type: 'number' }, { k: 'cost', l: 'Actual cost (₹)', type: 'number' }, { k: 'expected', l: 'Expected revenue (₹)', type: 'number' }, { k: 'sent', l: 'Contacts reached', type: 'number' }, { k: 'responses', l: 'Responses', type: 'number' },
      { k: 'subject', l: 'Message subject', wide: true }, { k: 'body', l: 'Message body (use {first}, {company})', type: 'textarea', wide: true }],
      cols: [['Campaign', (r) => `<b>${esc(r.name)}</b>`], ['Type', (r) => esc(r.type)], ['Status', (r) => `<span class="chip ${r.status === 'Active' ? 'success' : r.status === 'Paused' ? 'warning' : 'info'}">${esc(r.status)}</span>`], ['Budget', (r) => inr(r.budget, 0)], ['Reach', (r) => Cos.num(r.sent)], ['Response rate', (r) => (r.sent ? Math.round((r.responses / r.sent) * 100) : 0) + '%'], ['Period', (r) => fmtDate(r.start) + ' – ' + fmtDate(r.end)]],
      title: (r) => r.name }
  };
  function kindIcon(k) { return { Call: 'phone', Meeting: 'users', Email: 'mail', 'Site visit': 'map-pin', Demo: 'monitor' }[k] || 'check-square'; }
  function relLabel(r) { if (!r.relId) return ''; const m = { deals: (x) => x.name, contacts: (x) => x.first + ' ' + x.last, accounts: (x) => x.name, leads: (x) => x.first + ' ' + (x.last || '') }; for (const k of Object.keys(m)) { const x = (O()[k] || []).find((y) => y.id === r.relId); if (x) return k.slice(0, -1) + ' · ' + m[k](x); } return ''; }

  /* ---------- seed ---------- */
  function seed(db, u) {
    const o = db.orbit; const now = Date.now(); const D = (n) => new Date(now + n * 864e5).toISOString().slice(0, 10);
    const ids = db.users.map((x) => x.id); const own = () => u.id;
    o.accounts = [
      ['Sunrise Multispeciality Hospital', 'Healthcare', 'Customer', 'Chennai', 'Tamil Nadu', '33AABCS1234F1Z5'], ['Apex Textiles Pvt Ltd', 'Manufacturing', 'Customer', 'Coimbatore', 'Tamil Nadu', '33AACCA5566K1Z2'],
      ['Nimbus IT Park', 'IT Services', 'Prospect', 'Bengaluru', 'Karnataka', '29AAFCN7788L1Z9'], ['Greenleaf School Group', 'Education', 'Prospect', 'Madurai', 'Tamil Nadu', ''], ['Coastal Bank — Zonal Office', 'Banking', 'Customer', 'Kochi', 'Kerala', '32AAACC9911M1Z3'], ['Metro Mart Retail', 'Retail', 'Partner', 'Hyderabad', 'Telangana', '36AAHCM4455N1Z1']
    ].map(([name, industry, type, city, state, gstin]) => ({ id: uid('ac'), name, industry, type, city, state, gstin, phone: '+91 98' + Math.floor(10000000 + Math.random() * 89999999), email: 'info@' + name.split(' ')[0].toLowerCase() + '.in', website: name.split(' ')[0].toLowerCase() + '.in', employees: 50 + Math.floor(Math.random() * 900), revenue: 1e7 * (1 + Math.floor(Math.random() * 40)), owner: own(), created: now - Math.random() * 6e9, address: '12, Main Road' }));
    const A = o.accounts;
    o.contacts = [['Ravi', 'Kumar', 0, 'Chief Engineer'], ['Meena', 'Sundaram', 0, 'Purchase Head'], ['Vikram', 'Shah', 1, 'Plant Manager'], ['Ananya', 'Rao', 2, 'Facilities Director'], ['Joseph', 'Mathew', 4, 'Admin Manager'], ['Sana', 'Reddy', 5, 'Operations Lead'], ['Karthik', 'Natarajan', 3, 'Principal']]
      .map(([first, last, ai, title]) => ({ id: uid('ct'), first, last, account: A[ai].id, title, email: (first + '.' + last).toLowerCase() + '@' + A[ai].website, phone: '+91 9' + Math.floor(100000000 + Math.random() * 899999999), owner: own(), tags: ai === 0 ? 'Decision maker, VIP' : 'Influencer', created: now - Math.random() * 5e9, city: A[ai].city }));
    const C = o.contacts;
    o.deals = [['Sunrise Hospital — 60 kVA UPS + Battery Bank', 0, 0, 1850000, 'Negotiation', 8], ['Apex Textiles — 3 × 40 kVA Online UPS', 1, 2, 2400000, 'Proposal', 20], ['Nimbus IT Park — Data Centre Power', 2, 3, 6800000, 'Needs Analysis', 45], ['Greenleaf — Campus Inverters', 3, 6, 720000, 'Qualification', 30], ['Coastal Bank — AMC Renewal 2026', 4, 4, 390000, 'Closed Won', -12], ['Metro Mart — 25 Store UPS Rollout', 5, 5, 3100000, 'Proposal', 26], ['Sunrise Hospital — Lithium Upgrade', 0, 1, 980000, 'Closed Won', -40], ['Apex Textiles — Servo Stabilisers', 1, 2, 450000, 'Closed Lost', -20]]
      .map(([name, ai, ci, amount, stage, d], i) => ({ id: uid('dl'), name, account: A[ai].id, contact: C[ci].id, amount, stage, close: D(d), type: i === 4 ? 'Renewal / AMC' : 'New Business', source: SOURCES[i % SOURCES.length], owner: ids[i % ids.length] || own(), next: stage.startsWith('Closed') ? '' : ['Send revised quote', 'Schedule site survey', 'Technical presentation', 'Finalise payment terms'][i % 4], competitor: i % 2 ? 'APC' : 'Delta', created: now - (60 - i * 5) * 864e5, wonAt: stage === 'Closed Won' ? now + d * 864e5 : null }));
    o.leads = [['Deepak', 'Verma', 'Lotus Pharma', 'Hot', 'Qualified', 'Trade Show', 1500000], ['Fatima', 'Khan', 'Bluewave Logistics', 'Warm', 'Contacted', 'Website', 650000], ['Rahul', 'Iyer', 'Skyline Hotels', 'Warm', 'New', 'Referral', 2200000], ['Neha', 'Gupta', 'Orbit Diagnostics', 'Cold', 'Nurturing', 'Email Campaign', 300000], ['Suresh', 'Pillai', 'Kerala Agro Mills', 'Hot', 'New', 'Cold Call', 900000], ['Lakshmi', 'Menon', 'Vista Malls', 'Warm', 'Contacted', 'Social Media', 1200000]]
      .map(([first, last, company, rating, status, source, value]) => ({ id: uid('ld'), first, last, company, rating, status, source, value, email: first.toLowerCase() + '@' + company.split(' ')[0].toLowerCase() + '.com', phone: '+91 9' + Math.floor(100000000 + Math.random() * 899999999), owner: own(), industry: INDUSTRIES[Math.floor(Math.random() * 6)], state: 'Tamil Nadu', created: now - Math.random() * 3e9 }));
    o.activities = [['Call Ravi about battery backup time', 'Call', 0, 'High', 'deals', o.deals[0].id], ['Site survey at Apex Textiles', 'Site visit', 1, 'Normal', 'deals', o.deals[1].id], ['Demo for Nimbus facilities team', 'Demo', 3, 'High', 'deals', o.deals[2].id], ['Send AMC renewal invoice', 'Task', -1, 'Normal', 'accounts', A[4].id], ['Follow up Lotus Pharma', 'Email', 2, 'Normal', 'leads', o.leads[0].id], ['Quarterly review with Metro Mart', 'Meeting', 6, 'Low', 'accounts', A[5].id]]
      .map(([subject, kind, d, priority, relType, relId], i) => ({ id: uid('av'), subject, kind, due: D(d), time: ['10:00', '11:30', '15:00', '17:00'][i % 4], priority, status: d < 0 ? 'Completed' : 'Open', relType, relId, owner: own(), created: now }));
    o.campaigns = [{ id: uid('cp'), name: 'Diwali Power Protection Offer', type: 'Email', status: 'Active', start: D(-10), end: D(15), budget: 50000, cost: 22000, expected: 1500000, sent: 820, responses: 64, subject: 'Keep the lights on this Diwali, {first}', body: 'Hi {first},\n\nThis festive season, protect {company} from power cuts with our online UPS range. Free site survey till month end.\n\nRegards' },
      { id: uid('cp'), name: 'Hospital Infrastructure Webinar', type: 'Webinar', status: 'Planning', start: D(12), end: D(12), budget: 30000, cost: 0, expected: 2500000, sent: 0, responses: 0, subject: '', body: '' }];
    o.notes = [{ id: uid('nt'), rel: o.deals[0].id, text: 'Ravi asked for 30 min backup at full load. Proposed 2 battery strings of 32 × 12V 100Ah.', by: own(), t: now - 864e5 * 2 }];
    o.quotes = [];
    o.emails = [];
    o.templates = [{ id: uid('tp'), name: 'Intro after call', subject: 'Great speaking with you, {first}', body: 'Hi {first},\n\nThanks for your time today. As discussed, I am sharing our product catalogue and a few reference installations.\n\nBest regards,\n{me}' }, { id: uid('tp'), name: 'Quote follow-up', subject: 'Following up on our quotation', body: 'Hi {first},\n\nJust checking whether you had a chance to review our quotation. Happy to walk you through the options.\n\nRegards,\n{me}' }];
  }
  function ensure(db) { const o = db.orbit; for (const k of ['leads', 'contacts', 'accounts', 'deals', 'activities', 'campaigns', 'notes', 'quotes', 'templates', 'emails']) if (!Array.isArray(o[k])) o[k] = []; if (!o.views) o.views = {}; }

  /* ---------- render ---------- */
  function render(view, ctx) {
    ensure(Cos.db);
    if (view === 'dashboard') return dashboard(ctx);
    if (view === 'deals' && !ctx.params[0]) return dealsView(ctx);
    if (view === 'deals' && ctx.params[0] === 'list') return list(ctx, 'deals');
    if (view === 'quotes' && !ctx.params[0]) return quotesList(ctx);
    if (view === 'quote') return quoteEditor(ctx, ctx.params[0]);
    if (view === 'products') return products(ctx);
    if (view === 'reports') return reports(ctx);
    if (view === 'inbox') return inbox(ctx);
    if (MODULES[view]) { if (ctx.params[0]) return detail(ctx, view, ctx.params[0]); return list(ctx, view); }
    return dashboard(ctx);
  }

  function dashboard(ctx) {
    const o = O(); const open = o.deals.filter((d) => !d.stage.startsWith('Closed')); const won = o.deals.filter((d) => d.stage === 'Closed Won');
    const pipeline = open.reduce((s, d) => s + d.amount, 0); const weighted = open.reduce((s, d) => s + (d.amount * stageOf(d.stage).p) / 100, 0);
    const closed = o.deals.filter((d) => d.stage.startsWith('Closed')); const winRate = closed.length ? Math.round((won.length / closed.length) * 100) : 0;
    const due = o.activities.filter((a) => a.status !== 'Completed').sort((a, b) => (a.due > b.due ? 1 : -1)).slice(0, 6);
    const months = Cos.monthKeys(6); const wonBy = months.map((m) => ({ l: m.label, v: won.filter((d) => (d.close || '').startsWith(m.key)).reduce((s, d) => s + d.amount, 0) }));
    const u = Cos.user();
    ctx.actions(`<button class="btn" data-new="leads">${icon('user-plus')}<span class="lbl">Lead</span></button><button class="btn primary" data-new="deals">${icon('plus')}<span class="lbl">New deal</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Sales home</h1><p>Welcome back, ${esc(u.name.split(' ')[0])}. Here is your pipeline today.</p></div><div class="seg" id="scope"><button class="on">Everyone</button><button>My records</button></div></div>
      <div class="kpis stagger">
        <div class="kpi"><div class="k-label">Open pipeline</div><div class="k-val">${inr(pipeline, 0)}</div><div class="k-sub">${open.length} open deals</div><span class="k-ic">${icon('target', 17)}</span></div>
        <div class="kpi"><div class="k-label">Weighted forecast</div><div class="k-val">${inr(weighted, 0)}</div><div class="k-sub">by stage probability</div><span class="k-ic">${icon('trending-up', 17)}</span></div>
        <div class="kpi"><div class="k-label">Won revenue</div><div class="k-val">${inr(won.reduce((s, d) => s + d.amount, 0), 0)}</div><div class="k-sub">${won.length} deals closed won</div><span class="k-ic">${icon('award', 17)}</span></div>
        <div class="kpi"><div class="k-label">Win rate</div><div class="k-val">${winRate}%</div><div class="k-sub">${o.leads.filter((l) => l.status !== 'Converted').length} active leads</div><span class="k-ic">${icon('percent', 17)}</span></div>
      </div>
      <div class="grid-21 mt-16">
        <div class="card"><div class="card-h"><h3>Pipeline by stage</h3><a class="btn sm ghost" href="#/orbit/deals">Open board</a></div>
          <div class="funnel">${STAGES.slice(0, 5).map((s) => { const ds = o.deals.filter((d) => d.stage === s.id); const v = ds.reduce((a, d) => a + d.amount, 0); const max = Math.max(1, ...STAGES.map((x) => o.deals.filter((d) => d.stage === x.id).reduce((a, d) => a + d.amount, 0))); return `<div class="fn-row"><span class="fn-l">${esc(s.id)}</span><div class="fn-bar"><i style="width:${Math.max(3, (v / max) * 100)}%;background:${s.c}"></i></div><b class="num">${inr(v, 0)}</b><span class="xs muted">${ds.length}</span></div>`; }).join('')}</div></div>
        <div class="card"><div class="card-h"><h3>Lead sources</h3></div>${Cos.chart.donut(SOURCES.map((s, i) => ({ l: s, v: o.leads.filter((l) => l.source === s).length, c: Cos.palette[i] })).filter((x) => x.v), { label: 'Leads' })}</div>
      </div>
      <div class="grid-21 mt-16">
        <div class="card"><div class="card-h"><h3>Won revenue — last 6 months</h3></div>${Cos.chart.bars(wonBy, { color: 'var(--c-orbit)', fmt: (v) => inr(v, 0) })}</div>
        <div class="card"><div class="card-h"><h3>Upcoming activities</h3><a class="btn sm ghost" href="#/orbit/activities">All</a></div>
          <div class="col" style="gap:8px">${due.map((a) => `<div class="act-row ${a.due < today() ? 'late' : ''}"><span class="act-ic">${icon(kindIcon(a.kind), 15)}</span><div class="grow"><b class="small">${esc(a.subject)}</b><div class="xs muted">${fmtDate(a.due)} ${esc(a.time || '')} · ${esc(relLabel(a))}</div></div><button class="icon-btn" data-done="${a.id}" data-tip="Mark done">${icon('check')}</button></div>`).join('') || '<p class="muted small">Nothing due. Nice.</p>'}</div></div>
      </div>
      <div class="card mt-16"><div class="card-h"><h3>Deals closing soon</h3></div><div class="table-wrap"><table class="tbl"><thead><tr>${MODULES.deals.cols.map((c) => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${open.sort((a, b) => (a.close > b.close ? 1 : -1)).slice(0, 5).map((r) => `<tr class="click" data-go="#/orbit/deals/${r.id}">${MODULES.deals.cols.map((c) => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
    wireCommon(ctx);
  }

  function wireCommon(ctx) {
    $$('[data-new]', document).forEach((b) => b.onclick = () => edit(b.dataset.new, null, () => ctx.refresh()));
    $$('[data-go]', ctx.el).forEach((r) => r.onclick = (e) => { if (e.target.closest('input,button,a')) return; Cos.go(r.dataset.go); });
    $$('[data-done]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const a = O().activities.find((x) => x.id === b.dataset.done); a.status = a.status === 'Completed' ? 'Open' : 'Completed'; Cos.log('orbit', a.status === 'Completed' ? 'Completed activity' : 'Reopened activity', a.subject); Cos.save(); ctx.refresh(); });
  }

  function edit(mod, rec, after) {
    const M = MODULES[mod];
    Cos.editRecord({ noun: M.noun, fields: M.fields(), rec, onSave: (r, isNew) => {
      const list = O()[mod];
      if (isNew) { r.id = uid(mod.slice(0, 2)); r.created = Date.now(); list.unshift(r); } else { const i = list.findIndex((x) => x.id === r.id); list[i] = r; }
      if (mod === 'deals' && r.stage === 'Closed Won' && !r.wonAt) { r.wonAt = Date.now(); celebrate(r); }
      Cos.log('orbit', (isNew ? 'Created ' : 'Updated ') + M.noun.toLowerCase(), M.title(r)); Cos.save(); Cos.toast(M.noun + (isNew ? ' created' : ' saved')); if (after) after(r);
    } });
  }
  function celebrate(d) { Cos.notify({ title: 'Deal won: ' + d.name, body: inr(d.amount, 0) + ' — create the invoice in Billing', icon: 'award', app: 'orbit', go: '#/orbit/deals/' + d.id }); confetti(); }
  function confetti() {
    const c = document.createElement('div'); c.className = 'confetti'; document.body.appendChild(c);
    for (let i = 0; i < 60; i++) { const s = document.createElement('i'); s.style.cssText = `left:${Math.random() * 100}%;background:${Cos.palette[i % 10]};animation-delay:${Math.random() * .4}s;--x:${(Math.random() - .5) * 200}px;--r:${Math.random() * 720}deg`; c.appendChild(s); }
    setTimeout(() => c.remove(), 2600);
  }

  /* ---------- generic list ---------- */
  function list(ctx, mod) {
    const M = MODULES[mod]; const o = O(); const st = (o.views[mod] = o.views[mod] || { q: '', f: '', sort: 'created', dir: -1 });
    ctx.actions(`<button class="btn" id="imp">${icon('upload')}<span class="lbl">Import</span></button><button class="btn" id="exp">${icon('download')}<span class="lbl">Export</span></button><button class="btn primary" id="add">${icon('plus')}<span class="lbl">New ${M.noun.toLowerCase()}</span></button>`);
    const draw = () => {
      let rows = Cos.visible(o[mod]).slice();
      if (st.q) { const q = st.q.toLowerCase(); rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q)); }
      if (st.f && M.filter) rows = rows.filter((r) => r[M.filter] === st.f);
      if (st.mine) rows = rows.filter((r) => r.owner === userId());
      rows.sort((a, b) => ((a[st.sort] || 0) > (b[st.sort] || 0) ? 1 : -1) * st.dir);
      $('#tb', ctx.el).innerHTML = rows.length ? rows.map((r) => `<tr class="click" data-go="#/orbit/${mod}/${r.id}"><td><input type="checkbox" data-sel="${r.id}"></td>${M.cols.map((c) => `<td>${c[1](r)}</td>`).join('')}<td class="acts"><button class="icon-btn" data-more="${r.id}">${icon('more-horizontal')}</button></td></tr>`).join('') : `<tr><td colspan="${M.cols.length + 2}">${Cos.empty(M.icon, 'No ' + mod + ' found', 'Try a different search or add a new one.')}</td></tr>`;
      $('#cnt', ctx.el).textContent = rows.length + ' ' + (rows.length === 1 ? M.noun.toLowerCase() : mod);
      wireCommon(ctx);
      $$('[data-more]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const r = o[mod].find((x) => x.id === b.dataset.more); rowMenu(b, mod, r, draw); });
      $$('[data-sel]', ctx.el).forEach((c) => c.onclick = (e) => { e.stopPropagation(); bulkBar(); });
    };
    const bulkBar = () => { const sel = $$('[data-sel]:checked', ctx.el).map((c) => c.dataset.sel); $('#bulk', ctx.el).classList.toggle('hide', !sel.length); $('#bulkN', ctx.el).textContent = sel.length + ' selected'; return sel; };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>${esc(ctx.app.nav.find((n) => n.id === mod).label)}</h1><p id="cnt"></p></div></div>
      <div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="q" placeholder="Search ${mod}…" value="${esc(st.q)}"></div>
        ${M.filter ? `<select class="select" id="flt" style="width:auto;min-width:160px"><option value="">All ${M.filter}es</option>${M.filters.map((f) => `<option ${st.f === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>` : ''}
        <div class="seg"><button data-mine="0" class="${st.mine ? '' : 'on'}">All</button><button data-mine="1" class="${st.mine ? 'on' : ''}">Mine</button></div>
        ${mod === 'deals' ? `<a class="btn" href="#/orbit/deals">${icon('kanban')} Board</a>` : ''}
        <div id="bulk" class="row hide" style="margin-left:auto"><span class="small muted" id="bulkN"></span><select class="select sm" id="bOwner" style="width:auto"><option value="">Assign owner…</option>${ownerOpts().map((o2) => `<option value="${o2.v}">${esc(o2.l)}</option>`).join('')}</select>${mod === 'contacts' || mod === 'leads' ? `<button class="btn sm" id="bMail">${icon('mail', 14)} Email</button>` : ''}<button class="btn sm danger" id="bDel">${icon('trash-2', 14)} Delete</button></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th style="width:36px"><input type="checkbox" id="all"></th>${M.cols.map((c) => `<th>${c[0]}</th>`).join('')}<th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
    $('#q', ctx.el).oninput = Cos.debounce((e) => { st.q = e.target.value; draw(); }, 150);
    if ($('#flt', ctx.el)) $('#flt', ctx.el).onchange = (e) => { st.f = e.target.value; Cos.save(); draw(); };
    $$('[data-mine]', ctx.el).forEach((b) => b.onclick = () => { st.mine = b.dataset.mine === '1'; $$('[data-mine]', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    $('#all', ctx.el).onchange = (e) => { $$('[data-sel]', ctx.el).forEach((c) => (c.checked = e.target.checked)); bulkBar(); };
    $('#bDel', ctx.el).onclick = async () => { const sel = bulkBar(); if (!(await Cos.confirm('Delete ' + sel.length + ' records?', 'This cannot be undone.'))) return; o[mod] = o[mod].filter((r) => !sel.includes(r.id)); Cos.log('orbit', 'Bulk deleted ' + mod, sel.length + ' records'); Cos.save(); draw(); bulkBar(); };
    $('#bOwner', ctx.el).onchange = (e) => { if (!e.target.value) return; const sel = bulkBar(); o[mod].forEach((r) => { if (sel.includes(r.id)) r.owner = e.target.value; }); Cos.save(); Cos.toast('Owner updated for ' + sel.length); draw(); };
    if ($('#bMail', ctx.el)) $('#bMail', ctx.el).onclick = () => { const sel = bulkBar(); const to = o[mod].filter((r) => sel.includes(r.id)).map((r) => r.email).filter(Boolean); composeEmail({ to: to.join(','), bulk: o[mod].filter((r) => sel.includes(r.id)) }); };
    $('#add').onclick = () => edit(mod, null, draw);
    $('#exp').onclick = () => Cos.menu($('#exp'), [{ label: 'Export as Excel (.xlsx)', icon: 'spreadsheet', run: () => exportRows(mod, 'xlsx') }, { label: 'Export as CSV', icon: 'file-text', run: () => exportRows(mod, 'csv') }]);
    $('#imp').onclick = () => importRows(mod, draw);
    draw();
  }
  function rowMenu(btn, mod, r, after) {
    const M = MODULES[mod];
    const items = [{ label: 'Open', icon: 'external-link', run: () => Cos.go(`#/orbit/${mod}/${r.id}`) }, { label: 'Edit', icon: 'edit', run: () => edit(mod, r, after) }];
    if (mod === 'leads' && r.status !== 'Converted') items.push({ label: 'Convert lead', icon: 'refresh-cw', run: () => convertLead(r) });
    if (r.email) items.push({ label: 'Send email', icon: 'mail', run: () => composeEmail({ to: r.email, rec: r }) });
    if (r.phone) items.push({ label: 'WhatsApp', icon: 'message-circle', run: () => window.open('https://wa.me/' + r.phone.replace(/\D/g, ''), '_blank') });
    if (mod === 'deals' || mod === 'accounts') items.push({ label: 'Create quote', icon: 'file-text', run: () => Cos.go('#/orbit/quote/new?' + mod.slice(0, -1) + '=' + r.id) });
    items.push({ label: 'Duplicate', icon: 'copy', run: () => { const c = Object.assign({}, r, { id: uid(mod.slice(0, 2)), created: Date.now() }); O()[mod].unshift(c); Cos.save(); after(); } }, '-', { label: 'Delete', icon: 'trash-2', danger: true, run: async () => { if (await Cos.confirm('Delete ' + M.noun.toLowerCase() + '?', M.title(r))) { O()[mod] = O()[mod].filter((x) => x.id !== r.id); Cos.log('orbit', 'Deleted ' + M.noun.toLowerCase(), M.title(r)); Cos.save(); after(); } } });
    Cos.menu(btn, items, { right: true });
  }

  /* ---------- import / export ---------- */
  function exportRows(mod, fmt) {
    const rows = Cos.visible(O()[mod]); const keys = MODULES[mod].fields().map((f) => f.k);
    const head = MODULES[mod].fields().map((f) => f.l);
    const data = [head].concat(rows.map((r) => keys.map((k) => (k === 'owner' ? Cos.userName(r[k]) : k === 'account' ? accName(r[k]) : r[k] == null ? '' : r[k]))));
    if (fmt === 'csv') Cos.download(new Blob(['﻿' + data.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n')], { type: 'text/csv' }), 'orbit-' + mod + '.csv');
    else Cos.download(Cos.xlsx.write([{ name: mod, rows: data }]), 'orbit-' + mod + '.xlsx');
    Cos.log('orbit', 'Exported ' + mod, rows.length + ' rows');
  }
  async function importRows(mod, after) {
    const f = await Cos.pickFile('.csv,.xlsx'); if (!f) return;
    let rows;
    try { rows = f.name.toLowerCase().endsWith('.csv') ? Cos.parseCSV(await f.text()) : (await Cos.xlsx.read(await f.arrayBuffer()))[0].rows; } catch (e) { return Cos.toast(e.message, null, 'error'); }
    if (!rows || rows.length < 2) return Cos.toast('No rows found', null, 'error');
    const fields = MODULES[mod].fields(); const head = rows[0].map((h) => String(h).trim().toLowerCase());
    const map = fields.map((fd) => head.findIndex((h) => h === fd.l.toLowerCase() || h === fd.k.toLowerCase() || h.replace(/\s/g, '') === fd.k.toLowerCase()));
    let n = 0;
    for (const r of rows.slice(1)) { if (!r.some((v) => String(v).trim())) continue; const rec = { id: uid(mod.slice(0, 2)), created: Date.now(), owner: userId() }; fields.forEach((fd, i) => { if (map[i] >= 0) rec[fd.k] = fd.type === 'number' ? Number(r[map[i]]) || 0 : String(r[map[i]] == null ? '' : r[map[i]]); }); if (mod === 'deals' && !rec.stage) rec.stage = 'Qualification'; if (mod === 'leads' && !rec.status) rec.status = 'New'; O()[mod].push(rec); n++; }
    Cos.log('orbit', 'Imported ' + mod, n + ' rows'); Cos.save(); Cos.toast('Imported ' + n + ' ' + mod); after();
  }
  Cos.parseCSV = function (txt) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < txt.length; i++) { const c = txt[i]; if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.map((r) => r.map((v) => v.replace(/^﻿/, '')));
  };

  /* ---------- detail ---------- */
  function detail(ctx, mod, id) {
    const M = MODULES[mod]; const r = O()[mod].find((x) => x.id === id);
    if (!r) { ctx.el.innerHTML = Cos.empty('alert-circle', 'Record not found', 'It may have been deleted.'); return; }
    ctx.crumb(M.title(r));
    const fields = M.fields();
    const val = (f) => { const v = r[f.k]; if (f.k === 'owner') return esc(Cos.userName(v)); if (f.k === 'account') return v ? `<a href="#/orbit/accounts/${v}">${esc(accName(v))}</a>` : '—'; if (f.k === 'contact') return v ? `<a href="#/orbit/contacts/${v}">${esc(conName(v))}</a>` : '—'; if (f.type === 'number' && /amount|value|revenue|budget|cost|expected/.test(f.k)) return inr(v, 0); if (f.type === 'date') return fmtDate(v); if (f.k === 'email' && v) return `<a href="mailto:${esc(v)}">${esc(v)}</a>`; return v ? esc(v) : '<span class="muted">—</span>'; };
    const notes = O().notes.filter((n) => n.rel === id);
    const acts = O().activities.filter((a) => a.relId === id);
    const audit = Cos.db.audit.filter((a) => a.app === 'orbit' && a.detail === M.title(r)).slice(0, 15);
    const timeline = [...notes.map((n) => ({ t: n.t, html: `<b>${esc(Cos.userName(n.by))}</b> added a note<p class="note-txt">${esc(n.text)}</p>`, ic: 'edit-3' })), ...acts.map((a) => ({ t: a.created || Date.now(), html: `<b>${esc(a.kind)}</b>: ${esc(a.subject)} <span class="chip ${a.status === 'Completed' ? 'success' : ''}">${esc(a.status)}</span><div class="xs muted">Due ${fmtDate(a.due)}</div>`, ic: kindIcon(a.kind) })), ...audit.map((a) => ({ t: a.t, html: `<b>${esc(Cos.userName(a.user))}</b> ${esc(a.action.toLowerCase())}`, ic: 'activity' })), { t: r.created || Date.now(), html: `${M.noun} created`, ic: 'plus-circle' }].sort((a, b) => b.t - a.t);
    let related = '';
    if (mod === 'accounts') {
      const ds = O().deals.filter((d) => d.account === id), cs = O().contacts.filter((c) => c.account === id), qs = O().quotes.filter((q) => q.account === id);
      const invs = ((Cos.db.ledger || {}).docs || []).filter((d) => d.type === 'sale' && (d.customer.name || '').toLowerCase() === r.name.toLowerCase()); const due = invs.reduce((s, d) => s + Math.max(0, d.total - (d.paid || 0)), 0);
      const cust = () => ({ name: r.name, gstin: r.gstin || '', state: r.state, address: [r.address, r.city].filter(Boolean).join(', '), ship: r.ship || '', phone: r.phone || '', email: r.email || '' });
      setTimeout(() => { const g = (i) => $('#' + i, ctx.el); if (g('aInv')) g('aInv').onclick = () => Cos.ledgerNew('sale', cust()); if (g('aDlv')) g('aDlv').onclick = () => Cos.deliverDoc({ customer: cust(), lines: [] }); });
      related = `<div class="card"><div class="card-h"><h3>Quick actions</h3></div><div class="row wrap" style="gap:8px"><a class="btn sm" href="#/orbit/quote/new?account=${id}">${icon('file-text', 14)} Quotation</a><button class="btn sm" id="aInv">${icon('receipt', 14)} Invoice</button>${Cos.dashNew ? `<button class="btn sm" id="aDlv">${icon('truck', 14)} Delivery</button>` : ''}</div><div class="kv one mt-16"><div><span>Delivery address</span><div>${esc(r.ship || [r.address, r.city].filter(Boolean).join(', ') || '—')}</div></div></div></div>
        <div class="card"><div class="card-h"><h3>Invoices (${invs.length})</h3>${due ? `<span class="chip danger">Due ${inr(due, 0)}</span>` : ''}</div>${invs.slice(0, 8).map((d) => `<a class="rel-row" href="#/ledger/invoice/${d.id}">${icon('receipt', 15)}<span class="grow small">${esc(d.no)} · ${fmtDate(d.date)}</span><b class="small num">${inr(d.total)}</b></a>`).join('') || '<p class="small muted">No invoices yet</p>'}</div>
        <div class="card"><div class="card-h"><h3>Contacts (${cs.length})</h3></div>${cs.map((c) => `<a class="rel-row" href="#/orbit/contacts/${c.id}">${avatar(c.first + ' ' + c.last, 'sm')}<span class="grow"><b class="small">${esc(c.first + ' ' + c.last)}</b><span class="xs muted"> · ${esc(c.title || '')}</span></span></a>`).join('') || '<p class="small muted">No contacts</p>'}</div>
        <div class="card"><div class="card-h"><h3>Deals (${ds.length})</h3></div>${ds.map((d) => `<a class="rel-row" href="#/orbit/deals/${d.id}"><span class="dot-s" style="background:${stageOf(d.stage).c}"></span><span class="grow small"><b>${esc(d.name)}</b></span><b class="small num">${inr(d.amount, 0)}</b></a>`).join('') || '<p class="small muted">No deals</p>'}</div>
        <div class="card"><div class="card-h"><h3>Quotes (${qs.length})</h3></div>${qs.map((q) => `<a class="rel-row" href="#/orbit/quote/${q.id}">${icon('file-text', 15)}<span class="grow small">${esc(q.no)}</span><b class="small num">${inr(q.total)}</b></a>`).join('') || '<p class="small muted">No quotes</p>'}</div>`;
    }
    if (mod === 'deals') {
      const qs = O().quotes.filter((q) => q.deal === id);
      related = `<div class="card"><div class="card-h"><h3>Quotes</h3><a class="btn sm" href="#/orbit/quote/new?deal=${id}">${icon('plus', 14)} Quote</a></div>${qs.map((q) => `<a class="rel-row" href="#/orbit/quote/${q.id}">${icon('file-text', 15)}<span class="grow small">${esc(q.no)} · ${esc(q.status)}</span><b class="small num">${inr(q.total)}</b></a>`).join('') || '<p class="small muted">No quotes yet</p>'}</div>`;
    }
    const stagebar = mod === 'deals' ? `<div class="stagebar mt-16">${STAGES.map((s) => `<button class="${s.id === r.stage ? 'on' : ''} ${STAGES.findIndex((x) => x.id === r.stage) > STAGES.indexOf(s) && !r.stage.includes('Lost') ? 'past' : ''}" data-stage="${esc(s.id)}" style="--sc:${s.c}">${esc(s.id)}</button>`).join('')}</div>` : '';
    ctx.actions(`<a class="btn" href="#/orbit/${mod}">${icon('arrow-left')}<span class="lbl">Back</span></a><button class="btn" id="ed">${icon('edit')}<span class="lbl">Edit</span></button>${mod === 'leads' && r.status !== 'Converted' ? `<button class="btn primary" id="conv">${icon('refresh-cw')}<span class="lbl">Convert</span></button>` : ''}<button class="icon-btn" id="mr">${icon('more-vertical')}</button>`);
    ctx.el.innerHTML = `<div class="rec-head card glass enter"><div class="row" style="gap:16px;align-items:flex-start">${mod === 'accounts' ? `<span class="acc-ic lg" style="background:${Cos.colorFor(r.name)}">${esc(r.name[0])}</span>` : mod === 'deals' ? `<span class="acc-ic lg" style="background:${stageOf(r.stage).c}">${icon('target', 22)}</span>` : avatar(M.title(r), 'lg')}
      <div class="grow"><span class="ac-cat">${M.noun}</span><h1 style="font-size:var(--fs-2xl)">${esc(M.title(r))}</h1><div class="row wrap mt-8" style="gap:8px">${mod === 'deals' ? `<b style="font-size:20px" class="num">${inr(r.amount, 0)}</b><span class="chip" style="color:${stageOf(r.stage).c}">${esc(r.stage)} · ${stageOf(r.stage).p}%</span>` : ''}${r.status ? `<span class="chip brand">${esc(r.status)}</span>` : ''}${r.company ? `<span class="chip fill">${icon('briefcase', 12)} ${esc(r.company)}</span>` : ''}${r.account ? `<span class="chip fill">${icon('briefcase', 12)} ${esc(accName(r.account))}</span>` : ''}<span class="xs muted">Owner: ${esc(Cos.userName(r.owner))}</span></div></div>
      <div class="row hide-m" style="gap:6px">${r.email ? `<button class="btn" id="em">${icon('mail')} Email</button>` : ''}${r.phone ? `<a class="btn" href="tel:${esc(r.phone)}">${icon('phone')} Call</a>` : ''}</div></div>${stagebar}</div>
      <div class="grid-21 mt-16"><div class="col" style="gap:16px">
        <div class="card"><div class="tabs" id="dtabs"><button class="on" data-t="tl">${icon('activity', 15)} Timeline</button><button data-t="info">${icon('info', 15)} Details</button></div>
          <div data-p="tl" class="mt-16"><div class="note-box"><textarea class="textarea" id="nt" placeholder="Add a note… (Ctrl+Enter to save)" style="min-height:70px"></textarea><div class="row end mt-8"><button class="btn sm" id="addAct">${icon('calendar', 14)} Schedule activity</button><button class="btn sm primary" id="addNote">Add note</button></div></div>
            <div class="timeline mt-16">${timeline.map((t) => `<div class="tl-i"><span class="tl-ic">${icon(t.ic, 14)}</span><div class="grow small">${t.html}<div class="xs muted">${ago(t.t)}</div></div></div>`).join('')}</div></div>
          <div data-p="info" class="hide mt-16"><div class="kv">${fields.map((f) => `<div><span>${esc(f.l)}</span><div>${val(f)}</div></div>`).join('')}</div></div></div>
      </div><div class="col" style="gap:16px">
        <div class="card"><div class="card-h"><h3>Key info</h3></div><div class="kv one">${fields.slice(0, 8).map((f) => `<div><span>${esc(f.l)}</span><div>${val(f)}</div></div>`).join('')}</div></div>${related}
      </div></div>`;
    const tabs = $$('#dtabs button', ctx.el);
    tabs.forEach((b) => b.onclick = () => { tabs.forEach((x) => x.classList.toggle('on', x === b)); $$('[data-p]', ctx.el).forEach((p) => p.classList.toggle('hide', p.dataset.p !== b.dataset.t)); });
    const addNote = () => { const t = $('#nt').value.trim(); if (!t) return; O().notes.push({ id: uid('nt'), rel: id, text: t, by: userId(), t: Date.now() }); Cos.log('orbit', 'Added note', M.title(r)); Cos.save(); ctx.refresh(); };
    $('#addNote').onclick = addNote; $('#nt').onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) addNote(); };
    $('#addAct').onclick = () => edit('activities', { relType: mod, relId: id, status: 'Open', kind: 'Task' }, () => ctx.refresh());
    $('#ed').onclick = () => edit(mod, r, () => ctx.refresh());
    if ($('#conv')) $('#conv').onclick = () => convertLead(r);
    if ($('#em')) $('#em').onclick = () => composeEmail({ to: r.email, rec: r });
    $('#mr').onclick = (e) => rowMenu(e.currentTarget, mod, r, () => Cos.go('#/orbit/' + mod));
    $$('[data-stage]', ctx.el).forEach((b) => b.onclick = () => { const was = r.stage; r.stage = b.dataset.stage; if (r.stage === 'Closed Won' && was !== r.stage) { r.wonAt = Date.now(); celebrate(r); } Cos.log('orbit', 'Moved deal to ' + r.stage, r.name); Cos.save(); ctx.refresh(); });
  }

  function convertLead(l) {
    Cos.modal({ title: 'Convert lead', body: `<p class="muted small">Creates an account, a contact and (optionally) a deal from <b>${esc(l.first + ' ' + (l.last || ''))}</b>.</p>
      <div class="form-grid mt-16"><label class="field"><span>Account</span><input class="input" id="cvA" value="${esc(l.company)}"></label><label class="field"><span>Contact</span><input class="input" value="${esc(l.first + ' ' + (l.last || ''))}" disabled></label>
      <label class="field wide row" style="display:flex"><input type="checkbox" id="cvD" checked> <span style="color:var(--text)">Create a deal</span></label><label class="field"><span>Deal name</span><input class="input" id="cvN" value="${esc(l.company)} — New opportunity"></label><label class="field"><span>Amount (₹)</span><input class="input" id="cvV" type="number" value="${l.value || 0}"></label></div>`, ok: 'Convert',
      onOk: (m) => {
        const o = O(); let acc = o.accounts.find((a) => a.name.toLowerCase() === $('#cvA', m).value.trim().toLowerCase());
        if (!acc) { acc = { id: uid('ac'), name: $('#cvA', m).value.trim(), industry: l.industry, type: 'Prospect', city: l.city, state: l.state, owner: l.owner, created: Date.now(), phone: l.phone, email: l.email }; o.accounts.unshift(acc); }
        const con = { id: uid('ct'), first: l.first, last: l.last, account: acc.id, title: l.title, email: l.email, phone: l.phone, source: l.source, owner: l.owner, created: Date.now() }; o.contacts.unshift(con);
        let deal = null; if ($('#cvD', m).checked) { deal = { id: uid('dl'), name: $('#cvN', m).value, account: acc.id, contact: con.id, amount: Number($('#cvV', m).value) || 0, stage: 'Qualification', close: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), source: l.source, owner: l.owner, created: Date.now(), type: 'New Business' }; o.deals.unshift(deal); }
        l.status = 'Converted'; l.convertedTo = con.id;
        Cos.log('orbit', 'Converted lead', l.first + ' ' + (l.last || '')); Cos.save(); Cos.toast('Lead converted'); Cos.go(deal ? '#/orbit/deals/' + deal.id : '#/orbit/contacts/' + con.id);
      } });
  }

  /* ---------- deals kanban ---------- */
  function dealsView(ctx) {
    const o = O(); const st = (o.views.dealsBoard = o.views.dealsBoard || { q: '' });
    ctx.actions(`<a class="btn" href="#/orbit/deals/list">${icon('list')}<span class="lbl">List</span></a><button class="btn primary" data-new="deals">${icon('plus')}<span class="lbl">New deal</span></button>`);
    const draw = () => {
      let deals = Cos.visible(o.deals); if (st.q) deals = deals.filter((d) => (d.name + accName(d.account)).toLowerCase().includes(st.q.toLowerCase()));
      $('#kb', ctx.el).innerHTML = STAGES.map((s) => { const ds = deals.filter((d) => d.stage === s.id); return `<div class="lane"><div class="lane-h"><span class="dot-s" style="background:${s.c}"></span><b>${esc(s.id)}</b><span class="lane-n">${ds.length}</span><span class="grow"></span><span class="xs muted num">${inr(ds.reduce((a, d) => a + d.amount, 0), 0)}</span></div><div class="lane-b" data-zone="${esc(s.id)}">${ds.map((d) => `<div class="kcard" draggable="true" data-id="${d.id}" style="--sc:${s.c}"><b>${esc(d.name)}</b><div class="xs muted mt-8">${icon('briefcase', 12)} ${esc(accName(d.account) || '—')}</div><div class="row between mt-8"><b class="num">${inr(d.amount, 0)}</b>${avatar(Cos.userName(d.owner), 'sm')}</div><div class="row between xs muted mt-8"><span>${icon('calendar', 12)} ${fmtDate(d.close)}</span>${d.next ? `<span class="ellipsis" style="max-width:55%">${esc(d.next)}</span>` : ''}</div></div>`).join('')}<button class="lane-add" data-add="${esc(s.id)}">${icon('plus', 14)} Add deal</button></div></div>`; }).join('');
      $$('.kcard', ctx.el).forEach((c) => c.onclick = () => Cos.go('#/orbit/deals/' + c.dataset.id));
      $$('[data-add]', ctx.el).forEach((b) => b.onclick = () => edit('deals', { stage: b.dataset.add }, draw));
    };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Deals pipeline</h1><p>Drag cards between stages. Closed Won triggers a celebration and a Billing reminder.</p></div><div class="input-group" style="width:260px">${icon('search', 16)}<input class="input" id="dq" placeholder="Filter deals…" value="${esc(st.q)}"></div></div><div class="kanban" id="kb"></div>`;
    $('#dq').oninput = (e) => { st.q = e.target.value; draw(); };
    Cos.dnd(ctx.el, '.kcard', '.lane-b', (id, zone) => { const d = o.deals.find((x) => x.id === id); if (d && d.stage !== zone) { const was = d.stage; d.stage = zone; if (zone === 'Closed Won' && was !== zone) { d.wonAt = Date.now(); celebrate(d); } Cos.log('orbit', 'Moved deal to ' + zone, d.name); Cos.save(); setTimeout(draw, 10); } });
    wireCommon(ctx); draw();
  }

  /* ---------- products (shared with Billing items) ---------- */
  function products(ctx) {
    const items = (Cos.db.ledger.items || []);
    ctx.actions(`<a class="btn primary" href="#/ledger/items">${icon('package')}<span class="lbl">Manage in Billing</span></a>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Products & price book</h1><p>One catalogue shared with Billing — prices, HSN codes, GST rates and live stock.</p></div></div>
      <div class="prod-grid stagger">${items.map((i) => `<div class="card prod"><div class="row between"><span class="acc-ic" style="background:${Cos.colorFor(i.name)}">${icon('package', 16)}</span><span class="chip ${i.stock <= (i.low || 0) ? 'danger' : 'success'}">${i.type === 'service' ? 'Service' : 'Stock ' + i.stock + ' ' + esc(i.unit)}</span></div><h4 class="mt-16">${esc(i.name)}</h4><p class="xs muted">HSN ${esc(i.hsn || '—')} · GST ${i.gst}%</p><div class="row between mt-16"><b class="num" style="font-size:18px">${inr(i.price)}</b><a class="btn sm" href="#/orbit/quote/new?item=${i.id}">Quote</a></div></div>`).join('') || Cos.empty('package', 'No products yet', 'Add items in Billing to build your price book.')}</div>`;
  }

  /* ---------- quotes ---------- */
  function quotesList(ctx) {
    const o = O(); const stc = { Draft: '', Sent: 'info', Accepted: 'success', Rejected: 'danger', Invoiced: 'brand', Expired: 'warning' };
    const v = (o.views.quotes = o.views.quotes || { q: '', s: '' });
    const stOf = (q) => ((q.status === 'Draft' || q.status === 'Sent') && q.valid && q.valid < today() ? 'Expired' : q.status);
    ctx.actions(`<a class="btn primary" href="#/orbit/quote/new">${icon('plus')}<span class="lbl">New quotation</span></a>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Quotations</h1><p>Make a quotation, send it, then turn it into an invoice in one click.</p></div></div>
      <div class="kpis stagger mb-16" id="qk"></div>
      <div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="q" placeholder="Search number, customer or phone" value="${esc(v.q)}"></div><div class="pill-tabs" id="qs">${['', 'Draft', 'Sent', 'Accepted', 'Invoiced', 'Expired', 'Rejected'].map((s) => `<button data-s="${s}" class="${v.s === s ? 'on' : ''}">${s || 'All'}</button>`).join('')}</div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Number</th><th>Customer</th><th>Date</th><th>Valid till</th><th>Status</th><th class="right">Amount</th><th></th></tr></thead><tbody id="qtb"></tbody></table></div>`;
    const draw = () => {
      const all = Cos.visible(o.quotes); let qs = all.slice(); const q = v.q.toLowerCase();
      if (q) qs = qs.filter((x) => (x.no + ' ' + x.customer.name + ' ' + (x.customer.phone || '')).toLowerCase().includes(q));
      if (v.s) qs = qs.filter((x) => stOf(x) === v.s);
      qs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.updated || 0) - (a.updated || 0)));
      $('#qk', ctx.el).innerHTML = [['Quoted', inr(all.reduce((s, x) => s + (x.total || 0), 0), 0)], ['Waiting for reply', all.filter((x) => stOf(x) === 'Sent').length], ['Accepted', all.filter((x) => x.status === 'Accepted').length], ['Invoiced', all.filter((x) => x.status === 'Invoiced').length]].map(([l, n]) => `<div class="kpi"><div class="k-label">${l}</div><div class="k-val">${n}</div></div>`).join('');
      $('#qtb', ctx.el).innerHTML = qs.map((x) => `<tr class="click" data-go="#/orbit/quote/${x.id}"><td><b>${esc(x.no)}</b></td><td>${esc(x.customer.name)}<div class="xs muted">${esc(x.customer.phone || '')}</div></td><td>${fmtDate(x.date)}</td><td>${fmtDate(x.valid)}</td><td><span class="chip ${stc[stOf(x)] || ''}">${esc(stOf(x))}</span>${Cos.deliveryChip ? Cos.deliveryChip(x) : ''}</td><td class="right num"><b>${inr(x.total)}</b></td><td class="acts"><button class="icon-btn" data-qm="${x.id}">${icon('more-horizontal')}</button></td></tr>`).join('') || `<tr><td colspan="7">${all.length ? Cos.empty('search', 'Nothing matches', 'Try another search or status.') : Cos.empty('file-text', 'No quotations yet', 'Create your first GST quotation.', '<a class="btn primary" href="#/orbit/quote/new">New quotation</a>')}</td></tr>`;
      wireCommon(ctx);
      $$('[data-qm]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const x = o.quotes.find((y) => y.id === b.dataset.qm); const set = (s) => () => { x.status = s; x.updated = Date.now(); Cos.log('orbit', 'Quote ' + s.toLowerCase(), x.no); Cos.save(); draw(); };
        Cos.menu(b, [{ label: 'Open', icon: 'edit', run: () => Cos.go('#/orbit/quote/' + x.id) },
          x.status !== 'Invoiced' ? { label: 'Make invoice', icon: 'receipt', run: () => Cos.ledgerFromQuote(x) } : null,
          x.status === 'Draft' ? { label: 'Mark as sent', icon: 'send', run: set('Sent') } : null,
          x.status === 'Draft' || x.status === 'Sent' ? { label: 'Mark as accepted', icon: 'check', run: set('Accepted') } : null,
          x.status === 'Sent' ? { label: 'Mark as rejected', icon: 'x', run: set('Rejected') } : null,
          Cos.deliverDoc && Cos.dashNew ? { label: 'Send for delivery', icon: 'truck', run: () => Cos.deliverDoc(x, draw) } : null,
          x.customer.phone ? { label: 'Send on WhatsApp', icon: 'message-circle', run: () => window.open('https://wa.me/' + x.customer.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1') + '?text=' + encodeURIComponent('Hello ' + x.customer.name + ',\n\nQuotation ' + x.no + ' for ' + inr(x.total) + ', valid till ' + fmtDate(x.valid) + '.\n\nThank you,\n' + ((Cos.db.meta.company || {}).name || '')), '_blank') } : null,
          { label: 'Duplicate', icon: 'copy', run: () => { const c = JSON.parse(JSON.stringify(x)); o.quoteSeq = (o.quoteSeq || 0) + 1; c.id = uid('qt'); c.no = 'QT-' + String(o.quoteSeq).padStart(4, '0'); c.date = today(); c.valid = new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10); c.status = 'Draft'; delete c.delivery; o.quotes.unshift(c); Cos.save(); Cos.toast('Copied as ' + c.no); draw(); } },
          '-', { label: 'Delete', icon: 'trash-2', danger: true, run: async () => { if (!(await Cos.confirm('Delete ' + x.no + '?', 'This cannot be undone.'))) return; o.quotes = o.quotes.filter((y) => y.id !== x.id); Cos.log('orbit', 'Deleted quote', x.no); Cos.save(); draw(); } }].filter(Boolean), { right: true }); });
    };
    $('#q', ctx.el).oninput = Cos.debounce((e) => { v.q = e.target.value; draw(); }, 150);
    $$('#qs button', ctx.el).forEach((b) => b.onclick = () => { v.s = b.dataset.s; $$('#qs button', ctx.el).forEach((y) => y.classList.toggle('on', y === b)); draw(); });
    draw();
  }
  function quoteEditor(ctx, id) {
    const o = O(); let q = o.quotes.find((x) => x.id === id);
    const co = Cos.db.meta.company || {};
    if (!q) {
      const n = (o.quoteSeq || 0) + 1;
      q = { id: null, no: 'QT-' + String(n).padStart(4, '0'), date: today(), valid: new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10), status: 'Draft', customer: { name: '', gstin: '', state: co.state, address: '', phone: '', email: '' }, lines: [], discount: 0, terms: 'Prices are valid for 15 days.\n50% advance with purchase order, balance before dispatch.\nWarranty: 2 years on UPS, 3 years on batteries.', notes: 'Thank you for the opportunity.', owner: userId() };
      const dealId = ctx.query.get('deal'), accId = ctx.query.get('account'), itemId = ctx.query.get('item');
      const deal = dealId && o.deals.find((d) => d.id === dealId); const acc = (accId && o.accounts.find((a) => a.id === accId)) || (deal && o.accounts.find((a) => a.id === deal.account));
      if (deal) q.deal = deal.id;
      if (acc) { q.account = acc.id; q.customer = { name: acc.name, gstin: acc.gstin || '', state: acc.state || co.state, address: [acc.address, acc.city].filter(Boolean).join(', '), ship: acc.ship || '', phone: acc.phone || '', email: acc.email || '' }; }
      const it = itemId && Cos.db.ledger.items.find((x) => x.id === itemId); if (it) q.lines.push({ name: it.name, hsn: it.hsn, qty: 1, unit: it.unit, rate: it.price, gst: it.gst, disc: 0, item: it.id });
      if (!q.lines.length) q.lines.push({ name: '', hsn: '', qty: 1, unit: 'Nos', rate: 0, gst: 18, disc: 0 });
    }
    ctx.crumb(q.no);
    Cos.docEditor(ctx, {
      doc: q, kind: 'Quotation', app: 'orbit',
      customers: Cos.customers(),
      statuses: ['Draft', 'Sent', 'Accepted', 'Rejected', 'Invoiced'],
      onSave(doc) {
        if (!doc.id) { doc.id = uid('qt'); o.quoteSeq = (o.quoteSeq || 0) + 1; o.quotes.unshift(doc); Cos.log('orbit', 'Created quote', doc.no); history.replaceState(null, '', '#/orbit/quote/' + doc.id); }
        else Cos.log('orbit', 'Updated quote', doc.no);
        const acc = o.accounts.find((a) => a.name === doc.customer.name); if (acc) doc.account = acc.id;
        Cos.save();
      },
      extraActions: [{ label: 'Make invoice', icon: 'receipt', run: (doc) => { if (!doc.id) return Cos.toast('Save the quotation first', null, 'error'); Cos.ledgerFromQuote(doc); } }, { label: 'Send for delivery', icon: 'truck', run: (doc) => Cos.deliverDoc(doc) }],
      onDelete: async (doc) => { if (!doc.id) return Cos.go('#/orbit/quotes'); if (!(await Cos.confirm('Delete ' + doc.no + '?', 'This cannot be undone.'))) return; o.quotes = o.quotes.filter((x) => x.id !== doc.id); Cos.save(); Cos.go('#/orbit/quotes'); }
    });
  }

  /* ---------- email ---------- */
  function composeEmail(opt) {
    const me = Cos.user(); const tps = O().templates;
    Cos.modal({ title: opt.bulk ? 'Email ' + opt.bulk.length + ' recipients' : 'New email', size: 'wide', ok: 'Open in mail app',
      body: `<div class="col" style="gap:12px"><label class="field"><span>Template</span><select class="select" id="etp"><option value="">— Blank —</option>${tps.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><label class="field"><span>To</span><input class="input" id="eto" value="${esc(opt.to || '')}"></label><label class="field"><span>Subject</span><input class="input" id="esu"></label><label class="field"><span>Message</span><textarea class="textarea" id="ebo" style="min-height:200px"></textarea></label><p class="xs muted">Opens your default mail app with everything filled in. The email is logged on the record timeline.</p></div>`,
      onOpen: (m) => { $('#etp', m).onchange = (e) => { const t = tps.find((x) => x.id === e.target.value); if (!t) return; const r = opt.rec || (opt.bulk && opt.bulk[0]) || {}; const fill = (s) => s.replace(/\{first\}/g, r.first || 'there').replace(/\{company\}/g, r.company || accName(r.account) || '').replace(/\{me\}/g, me.name); $('#esu', m).value = fill(t.subject); $('#ebo', m).value = fill(t.body); }; },
      onOk: (m) => { const to = $('#eto', m).value, su = $('#esu', m).value, bo = $('#ebo', m).value; location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(su)}&body=${encodeURIComponent(bo)}`; O().emails.unshift({ id: uid('em'), to, subject: su, body: bo, t: Date.now(), by: me.id }); if (opt.rec) O().notes.push({ id: uid('nt'), rel: opt.rec.id, text: 'Email sent: ' + su, by: me.id, t: Date.now() }); Cos.log('orbit', 'Sent email', su); Cos.save(); } });
  }
  function inbox(ctx) {
    const o = O();
    ctx.actions(`<button class="btn" id="ntp">${icon('plus')}<span class="lbl">Template</span></button><button class="btn primary" id="cmp">${icon('edit')}<span class="lbl">Compose</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Email & templates</h1><p>Compose with templates and merge fields. Messages open in your own mail app.</p></div></div>
      <div class="grid-2"><div class="card"><div class="card-h"><h3>Templates</h3></div>${o.templates.map((t) => `<div class="rel-row"><span class="act-ic">${icon('mail', 15)}</span><div class="grow"><b class="small">${esc(t.name)}</b><div class="xs muted ellipsis">${esc(t.subject)}</div></div><button class="icon-btn" data-et="${t.id}">${icon('edit', 16)}</button><button class="icon-btn" data-dt="${t.id}">${icon('trash-2', 16)}</button></div>`).join('')}</div>
      <div class="card"><div class="card-h"><h3>Sent log</h3></div>${o.emails.slice(0, 20).map((e) => `<div class="rel-row"><span class="act-ic">${icon('send', 15)}</span><div class="grow"><b class="small ellipsis">${esc(e.subject || '(no subject)')}</b><div class="xs muted ellipsis">${esc(e.to)} · ${ago(e.t)}</div></div></div>`).join('') || '<p class="small muted">No emails sent yet.</p>'}</div></div>`;
    const tf = [{ k: 'name', l: 'Template name', req: true, wide: true }, { k: 'subject', l: 'Subject', wide: true }, { k: 'body', l: 'Body — use {first}, {company}, {me}', type: 'textarea', wide: true }];
    const editT = (t) => Cos.editRecord({ noun: 'Template', fields: tf, rec: t, onSave: (r, n) => { if (n) { r.id = uid('tp'); o.templates.push(r); } else Object.assign(t, r); Cos.save(); ctx.refresh(); } });
    $('#ntp').onclick = () => editT(null); $('#cmp').onclick = () => composeEmail({});
    $$('[data-et]', ctx.el).forEach((b) => b.onclick = () => editT(o.templates.find((t) => t.id === b.dataset.et)));
    $$('[data-dt]', ctx.el).forEach((b) => b.onclick = () => { o.templates = o.templates.filter((t) => t.id !== b.dataset.dt); Cos.save(); ctx.refresh(); });
  }

  /* ---------- reports ---------- */
  function reports(ctx) {
    const o = O(); const months = Cos.monthKeys(6);
    const created = months.map((m) => o.deals.filter((d) => new Date(d.created).toISOString().startsWith(m.key)).reduce((s, d) => s + d.amount, 0));
    const won = months.map((m) => o.deals.filter((d) => d.stage === 'Closed Won' && (d.close || '').startsWith(m.key)).reduce((s, d) => s + d.amount, 0));
    const byOwner = Cos.db.users.map((u) => ({ l: u.name.split(' ')[0], v: o.deals.filter((d) => d.owner === u.id && d.stage === 'Closed Won').reduce((s, d) => s + d.amount, 0) + o.deals.filter((d) => d.owner === u.id && !d.stage.startsWith('Closed')).reduce((s, d) => s + d.amount * 0.3, 0) }));
    const ind = INDUSTRIES.map((n, i) => ({ l: n, v: o.deals.filter((d) => { const a = o.accounts.find((x) => x.id === d.account); return a && a.industry === n; }).reduce((s, d) => s + d.amount, 0), c: Cos.palette[i % 10] })).filter((x) => x.v);
    const actDone = o.activities.filter((a) => a.status === 'Completed').length;
    ctx.actions(`<button class="btn" id="xr">${icon('download')}<span class="lbl">Export report</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Reports & analytics</h1><p>Pipeline health, revenue trend, team performance and activity.</p></div></div>
      <div class="grid-2"><div class="card"><div class="card-h"><h3>Pipeline created vs won</h3><div class="row xs"><i class="dot-s" style="background:#2F6BFF"></i>Created <i class="dot-s" style="background:#16A34A;margin-left:8px"></i>Won</div></div>${Cos.chart.line([{ v: created, c: '#2F6BFF' }, { v: won, c: '#16A34A' }], months.map((m) => m.label), { fmt: (v) => inr(v, 0) })}</div>
      <div class="card"><div class="card-h"><h3>Revenue by industry</h3></div>${Cos.chart.donut(ind, { fmt: (v) => inr(v, 0), label: 'Pipeline', center: inr(ind.reduce((s, x) => s + x.v, 0) / 1e5, 1) + 'L' })}</div>
      <div class="card"><div class="card-h"><h3>Team performance (won + 30% of open)</h3></div>${Cos.chart.bars(byOwner, { color: 'var(--c-orbit)', fmt: (v) => inr(v, 0) })}</div>
      <div class="card"><div class="card-h"><h3>Activity completion</h3></div><div class="k-val" style="font-size:40px;font-weight:700">${o.activities.length ? Math.round((actDone / o.activities.length) * 100) : 0}%</div><div class="bar mt-8"><i style="width:${o.activities.length ? (actDone / o.activities.length) * 100 : 0}%"></i></div><div class="kv one mt-16">${['Task', 'Call', 'Meeting', 'Site visit', 'Demo', 'Email'].map((k) => `<div><span>${k}</span><div>${o.activities.filter((a) => a.kind === k && a.status === 'Completed').length} / ${o.activities.filter((a) => a.kind === k).length}</div></div>`).join('')}</div></div></div>
      <div class="card mt-16"><div class="card-h"><h3>Stage conversion</h3></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Stage</th><th>Deals</th><th>Value</th><th>Avg deal</th><th>Probability</th><th>Weighted</th></tr></thead><tbody>${STAGES.map((s) => { const ds = o.deals.filter((d) => d.stage === s.id); const v = ds.reduce((a, d) => a + d.amount, 0); return `<tr><td><span class="dot-s" style="background:${s.c}"></span> ${esc(s.id)}</td><td>${ds.length}</td><td class="num">${inr(v, 0)}</td><td class="num">${inr(ds.length ? v / ds.length : 0, 0)}</td><td>${s.p}%</td><td class="num">${inr((v * s.p) / 100, 0)}</td></tr>`; }).join('')}</tbody></table></div></div>`;
    $('#xr').onclick = () => Cos.download(Cos.xlsx.write([{ name: 'Stages', rows: [['Stage', 'Deals', 'Value', 'Probability']].concat(STAGES.map((s) => { const ds = o.deals.filter((d) => d.stage === s.id); return [s.id, ds.length, ds.reduce((a, d) => a + d.amount, 0), s.p]; })) }, { name: 'Deals', rows: [['Deal', 'Account', 'Stage', 'Amount', 'Close', 'Owner']].concat(o.deals.map((d) => [d.name, accName(d.account), d.stage, d.amount, d.close, Cos.userName(d.owner)])) }]), 'orbit-report.xlsx');
  }

  Cos.register('orbit', {
    name: 'Sales', cat: 'CRM, sales & GST billing', icon: 'target', tagline: 'Customers, deals, quotations, GST invoices, stock and payments — in one place.',
    nav: [{ id: 'dashboard', label: 'Home', icon: 'home' }, { section: 'Sales' }, { id: 'leads', label: 'Leads', icon: 'user-plus', badge: true }, { id: 'contacts', label: 'Contacts', icon: 'users' }, { id: 'accounts', label: 'Accounts', icon: 'briefcase' }, { id: 'deals', label: 'Deals', icon: 'target' }, { id: 'activities', label: 'Activities', icon: 'calendar', badge: true },
      { section: 'Revenue' }, { id: 'quotes', label: 'Quotations', icon: 'file-text' }, { id: 'products', label: 'Products', icon: 'package' }, { section: 'Marketing' }, { id: 'campaigns', label: 'Campaigns', icon: 'send' }, { id: 'inbox', label: 'Email', icon: 'mail' }, { id: 'reports', label: 'Reports', icon: 'bar-chart-2' }],
    navAlias: { quote: 'quotes' }, titles: { quote: 'Quotation' },
    init: ensure, seed, render,
    badges: () => [['leads', O().leads.filter((l) => l.status === 'New').length], ['activities', O().activities.filter((a) => a.status !== 'Completed' && a.due <= today()).length]],
    stat: (db) => ({ v: inr((db.orbit.deals || []).filter((d) => !d.stage.startsWith('Closed')).reduce((s, d) => s + d.amount, 0) / 1e5, 1) + 'L', l: 'open pipeline' }),
    search: (q) => { const o = O(); const r = []; o.contacts.forEach((c) => { if ((c.first + ' ' + c.last + c.email).toLowerCase().includes(q)) r.push({ label: c.first + ' ' + c.last, sub: 'Contact · ' + accName(c.account), icon: 'user', go: '#/orbit/contacts/' + c.id }); }); o.deals.forEach((d) => { if (d.name.toLowerCase().includes(q)) r.push({ label: d.name, sub: 'Deal · ' + d.stage, icon: 'target', go: '#/orbit/deals/' + d.id }); }); o.accounts.forEach((a) => { if (a.name.toLowerCase().includes(q)) r.push({ label: a.name, sub: 'Account', icon: 'briefcase', go: '#/orbit/accounts/' + a.id }); }); o.leads.forEach((l) => { if ((l.first + ' ' + l.last + l.company).toLowerCase().includes(q)) r.push({ label: l.first + ' ' + (l.last || ''), sub: 'Lead · ' + l.company, icon: 'user-plus', go: '#/orbit/leads/' + l.id }); }); return r; },
    STAGES
  });
})();
