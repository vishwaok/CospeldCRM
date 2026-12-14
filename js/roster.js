/* HR — People & HR: directory, attendance (geo check-in), leave, work assignment with industry catalogues,
   performance reviews, feedback & kudos, and simple attendance-based payroll. */
(function () {
  'use strict';
  const { $, $$, esc, uid, avatar, today, fmtDate, inr, ago } = Cos;
  const R = () => Cos.db.roster;
  const me = () => Cos.user();
  const people = () => Cos.db.users.filter((u) => u.active !== false);
  const prof = (id) => (R().people[id] = R().people[id] || {});
  const dkey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

  Cos.geo = function (timeout) {
    return new Promise((res) => {
      if (!navigator.geolocation) return res(null);
      let done = false; const t = setTimeout(() => { if (!done) { done = true; res(null); } }, timeout || 9000);
      navigator.geolocation.getCurrentPosition((p) => { if (done) return; done = true; clearTimeout(t); res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }); }, () => { if (!done) { done = true; clearTimeout(t); res(null); } }, { enableHighAccuracy: true, maximumAge: 20000, timeout: timeout || 9000 });
    });
  };

  /* ---------- industry catalogue: services, products, works ---------- */
  const CAT = {
    'Power & UPS / Electricals': { Service: ['UPS installation & commissioning', 'Preventive maintenance visit', 'Breakdown call', 'Battery health test', 'Power quality audit', 'AMC renewal visit'], Product: ['Online UPS 1–10 kVA', 'Online UPS 20–200 kVA', 'SMF battery bank', 'Lithium-ion battery', 'Servo stabilizer', 'Isolation transformer'], Work: ['Site survey', 'Cable laying & earthing', 'Load test report', 'Customer training', 'Quotation preparation'] },
    'Solar & Renewable energy': { Service: ['Rooftop survey', 'Panel cleaning', 'Inverter service', 'Net-meter application'], Product: ['Solar panels', 'On-grid inverter', 'Hybrid inverter', 'Mounting structure'], Work: ['Structure installation', 'DC/AC wiring', 'Subsidy documentation', 'Commissioning'] },
    'IT services / Software': { Service: ['Support ticket', 'Server maintenance', 'Network setup', 'Backup check'], Product: ['Laptop', 'Firewall', 'Software licence', 'CCTV kit'], Work: ['Requirement gathering', 'Development sprint', 'Testing', 'Deployment', 'User training'] },
    'Retail / Kirana': { Service: ['Home delivery', 'Shelf refill', 'Billing counter'], Product: ['Groceries', 'Dairy', 'Household items'], Work: ['Stock count', 'Vendor order', 'Expiry check', 'Store cleaning'] },
    'Restaurant / Cloud kitchen': { Service: ['Dine-in service', 'Delivery dispatch', 'Catering event'], Product: ['Meal combo', 'Tiffin plan', 'Beverages'], Work: ['Prep list', 'Kitchen deep-clean', 'Inventory count', 'Menu photo shoot'] },
    'Healthcare / Clinic': { Service: ['Consultation', 'Home sample collection', 'Health camp', 'Follow-up call'], Product: ['Health package', 'Medical device'], Work: ['Patient registration', 'Report dispatch', 'Insurance claim filing', 'Equipment calibration'] },
    'Manufacturing': { Service: ['Machine maintenance', 'Quality inspection', 'Job work'], Product: ['Raw material', 'Finished goods', 'Spare parts'], Work: ['Production batch', 'Dispatch packing', 'Calibration', 'Safety audit'] },
    'Construction / Interiors': { Service: ['Site visit', 'Measurement', 'Snag fixing'], Product: ['Cement & steel', 'Tiles', 'Modular kitchen', 'Furniture'], Work: ['Civil work', 'Electrical work', 'Plumbing', 'Painting', 'Handover'] },
    'Logistics / Courier': { Service: ['Pickup', 'Last-mile delivery', 'Return pickup', 'Warehousing'], Product: ['Packaging material'], Work: ['Route planning', 'Vehicle check', 'POD collection', 'COD reconciliation'] },
    'Education / Training': { Service: ['Class session', 'Counselling', 'Doubt clearing'], Product: ['Course', 'Study material', 'Test series'], Work: ['Lesson plan', 'Paper correction', 'Parent meeting', 'Admission follow-up'] },
    'Facility / Security services': { Service: ['Security guard shift', 'Housekeeping shift', 'Pest control', 'CCTV AMC'], Product: ['Cleaning supplies', 'CCTV camera'], Work: ['Patrol round', 'Incident report', 'Attendance audit'] },
    'Automobile service': { Service: ['Periodic service', 'Breakdown assistance', 'Wheel alignment', 'Insurance claim'], Product: ['Spare parts', 'Accessories', 'Tyres'], Work: ['Job card', 'Test drive', 'Washing', 'Delivery to customer'] },
    'Salon / Fitness': { Service: ['Haircut & styling', 'Spa', 'Personal training session', 'Group class'], Product: ['Membership', 'Retail product'], Work: ['Slot booking', 'Equipment cleaning', 'Member follow-up'] },
    'General / Office': { Service: ['Customer visit', 'Support call', 'Installation'], Product: ['Product sale', 'Demo unit'], Work: ['Report', 'Follow-up', 'Meeting', 'Documentation', 'Bank work', 'Collection'] }
  };
  Cos.WORK_CAT = CAT;
  const LT = [{ k: 'CL', n: 'Casual leave', q: 12 }, { k: 'SL', n: 'Sick leave', q: 8 }, { k: 'EL', n: 'Earned leave', q: 15 }, { k: 'CO', n: 'Comp-off', q: 0 }, { k: 'LOP', n: 'Loss of pay', q: 0 }];
  const CRIT = ['Quality of work', 'Productivity', 'Customer focus', 'Teamwork', 'Punctuality', 'Initiative'];

  function ensure(db) {
    const r = db.roster;
    for (const k of ['leaves', 'reviews', 'feedback', 'work', 'holidays', 'shifts']) if (!Array.isArray(r[k])) r[k] = [];
    if (!r.people) r.people = {}; if (!r.leaveTypes) r.leaveTypes = LT; if (!r.settings) r.settings = { industry: 'Power & UPS / Electricals', officeStart: '09:30', weekOff: [0], geofence: null };
    if (!r.shifts.length) r.shifts.push({ id: 'gen', name: 'General', start: '09:30', end: '18:30' }, { id: 'eve', name: 'Evening', start: '14:00', end: '22:00' });
  }

  /* ---------- attendance (event based so phones never overwrite office data) ---------- */
  function attMap() {
    const m = {}; // uid|date -> {in, out, inLoc, outLoc}
    Cos.events.of('att').forEach((e) => { const k = e.uid + '|' + dkey(new Date(e.t + 19800000)); const x = m[k] = m[k] || {}; if (e.act === 'in' && (!x.in || e.t < x.in)) { x.in = e.t; x.inLoc = e.lat != null ? [e.lat, e.lng] : null; x.inNote = e.note; } if (e.act === 'out' && (!x.out || e.t > x.out)) { x.out = e.t; x.outLoc = e.lat != null ? [e.lat, e.lng] : null; } });
    return m;
  }
  const istDay = (t) => dkey(new Date((t || Date.now()) + 19800000));
  function leaveOn(uidv, d) { return R().leaves.find((l) => l.uid === uidv && l.status === 'Approved' && l.from <= d && l.to >= d); }
  function statusOn(uidv, d, am) {
    const a = am[uidv + '|' + d]; if (a && a.in) return 'P';
    if (R().holidays.some((h) => h.date === d)) return 'H';
    if (leaveOn(uidv, d)) return 'L';
    const wd = new Date(d + 'T00:00:00').getDay(); if ((R().settings.weekOff || [0]).includes(wd)) return 'W';
    return d < istDay() ? 'A' : '';
  }
  Cos.rosterCheck = async function (act, extra) {
    const u = me(); const loc = await Cos.geo(); await Cos.events.post(Object.assign({ kind: 'att', uid: u.id, act, lat: loc ? loc.lat : null, lng: loc ? loc.lng : null, acc: loc ? loc.acc : null }, extra || {}));
    if (loc) Cos.live.ping({ lat: loc.lat, lng: loc.lng, acc: loc.acc, status: act === 'in' ? 'free' : 'off' });
    Cos.toast(act === 'in' ? 'Checked in' + (loc ? ' · location saved' : ' · location not available') : 'Checked out', 'clock');
    return loc;
  };
  function myToday(am) { return am[me().id + '|' + istDay()] || {}; }
  const hm = (t) => (t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
  const hrs = (a) => (a.in && a.out ? ((a.out - a.in) / 36e5).toFixed(1) + ' h' : a.in ? 'On shift' : '—');

  /* ---------- views ---------- */
  async function home(ctx) {
    await Cos.events.pull(); const am = attMap(); const d = istDay(); const ps = people();
    const st = ps.map((u) => statusOn(u.id, d, am)); const present = st.filter((x) => x === 'P').length, onLeave = st.filter((x) => x === 'L').length;
    const pend = R().leaves.filter((l) => l.status === 'Pending'); const mine = myToday(am);
    const openWork = R().work.filter((w) => w.status !== 'Done' && w.status !== 'Cancelled');
    const myWork = openWork.filter((w) => (w.assignees || []).includes(me().id));
    const hol = R().holidays.filter((h) => h.date >= d).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>People today</h1><p>${esc(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }))}</p></div><div class="row" style="gap:8px"><button class="btn" id="aw">${icon('plus', 15)} Assign work</button><button class="btn" id="al">${icon('calendar', 15)} Apply leave</button></div></div>
      <div class="stat-row"><div class="stat"><div class="s-l">Present</div><div class="s-v">${present}<span class="small muted"> / ${ps.length}</span></div></div><div class="stat"><div class="s-l">On leave</div><div class="s-v">${onLeave}</div></div><div class="stat"><div class="s-l">Leave requests</div><div class="s-v">${pend.length}</div><div class="s-s">awaiting approval</div></div><div class="stat"><div class="s-l">Open work</div><div class="s-v">${openWork.length}</div><div class="s-s">${myWork.length} assigned to you</div></div></div>
      <div class="two-col mt-16"><div class="col" style="gap:16px">
        <div class="card"><div class="card-h"><h3>My attendance</h3><span class="badge ${mine.in && !mine.out ? 'g' : 'n'}">${mine.in && !mine.out ? 'On shift' : mine.out ? 'Checked out' : 'Not checked in'}</span></div>
          <div class="row wrap" style="gap:16px"><div><div class="xs muted">In</div><b>${hm(mine.in)}</b></div><div><div class="xs muted">Out</div><b>${hm(mine.out)}</b></div><div><div class="xs muted">Worked</div><b>${hrs(mine)}</b></div><div class="grow"></div>
          ${!mine.in ? `<button class="btn primary" data-ck="in">${icon('log-in', 15)} Check in</button>` : !mine.out ? `<button class="btn danger" data-ck="out">${icon('log-out', 15)} Check out</button>` : ''}</div><p class="xs muted mt-8">Your location is captured at check-in/out (allow location when the browser asks).</p></div>
        <div class="card"><div class="card-h"><h3>Who is in</h3><a class="btn sm ghost" href="#/roster/attendance">Register</a></div>${ps.map((u, i) => { const a = am[u.id + '|' + d] || {}; const s = st[i]; return `<div class="list-i">${avatar(u.name, 'sm')}<div class="grow"><b class="small">${esc(u.name)}</b><div class="xs muted">${esc(prof(u.id).designation || u.title || u.role)}</div></div><span class="xs muted">${a.in ? hm(a.in) + (a.out ? ' – ' + hm(a.out) : '') : ''}</span>${s === 'P' ? '<span class="badge g">Present</span>' : s === 'L' ? '<span class="badge b">Leave</span>' : s === 'H' ? '<span class="badge y">Holiday</span>' : s === 'W' ? '<span class="badge n">Week off</span>' : '<span class="badge r">Not in</span>'}</div>`; }).join('')}</div></div>
      <div class="col" style="gap:16px">
        ${Cos.isAdmin() ? `<div class="card"><div class="card-h"><h3>Leave approvals</h3><a class="btn sm ghost" href="#/roster/leave">All</a></div>${pend.slice(0, 5).map((l) => `<div class="list-i">${avatar(Cos.userName(l.uid), 'sm')}<div class="grow"><b class="small">${esc(Cos.userName(l.uid))}</b><div class="xs muted">${esc(l.type)} · ${fmtDate(l.from)}${l.to !== l.from ? ' → ' + fmtDate(l.to) : ''} · ${l.days}d</div></div><button class="btn sm" data-lv="${l.id}" data-s="Approved">${icon('check', 13)}</button><button class="btn sm" data-lv="${l.id}" data-s="Rejected">${icon('x', 13)}</button></div>`).join('') || '<p class="small muted">Nothing pending.</p>'}</div>` : ''}
        <div class="card"><div class="card-h"><h3>My work</h3><a class="btn sm ghost" href="#/roster/work">All work</a></div>${myWork.slice(0, 6).map((w) => `<div class="list-i"><span class="badge ${w.priority === 'High' ? 'r' : w.priority === 'Low' ? 'n' : 'y'}">${esc(w.priority)}</span><div class="grow"><b class="small">${esc(w.title)}</b><div class="xs muted">${esc(w.kind)}${w.due ? ' · due ' + fmtDate(w.due) : ''}</div></div><span class="badge b">${esc(w.status)}</span></div>`).join('') || '<p class="small muted">No open work for you.</p>'}</div>
        <div class="card"><div class="card-h"><h3>Upcoming holidays</h3><a class="btn sm ghost" href="#/roster/settings">Edit</a></div>${hol.map((h) => `<div class="list-i">${icon('calendar', 15)}<span class="grow small">${esc(h.name)}</span><span class="xs muted">${fmtDate(h.date)}</span></div>`).join('') || '<p class="small muted">No holidays added.</p>'}</div></div></div>`;
    $$('[data-ck]', ctx.el).forEach((b) => b.onclick = async () => { b.disabled = true; await Cos.rosterCheck(b.dataset.ck); ctx.refresh(); });
    $$('[data-lv]', ctx.el).forEach((b) => b.onclick = () => decideLeave(b.dataset.lv, b.dataset.s, ctx));
    $('#aw', ctx.el).onclick = () => editWork(null, ctx); $('#al', ctx.el).onclick = () => applyLeave(ctx);
  }

  function peopleView(ctx) {
    const q = (ctx.query.get('q') || '').toLowerCase();
    const list = people().filter((u) => !q || (u.name + ' ' + (prof(u.id).dept || '')).toLowerCase().includes(q));
    ctx.actions(Cos.isAdmin() ? `<a class="btn primary" href="#/keystone/people">${icon('user-plus')}<span class="lbl">Add person</span></a>` : '');
    ctx.el.innerHTML = `<div class="page-h"><div><h1>People</h1><p>${people().length} people · HR profiles, departments, shifts and reporting.</p></div><input class="input" id="q" placeholder="Search people or departments" style="max-width:280px" value="${esc(q)}"></div>
      <div class="tbl-wrap"><table><thead><tr><th>Name</th><th>Emp ID</th><th>Department</th><th>Designation</th><th>Shift</th><th>Manager</th><th>Joined</th><th>Phone</th><th></th></tr></thead><tbody>${list.map((u) => { const p = prof(u.id); return `<tr><td><div class="row" style="gap:10px">${avatar(u.name, 'sm')}<div><b>${esc(u.name)}</b><div class="xs muted">@${esc(u.username)} · ${esc(u.role)}</div></div></div></td><td>${esc(p.emp || '—')}</td><td>${esc(p.dept || '—')}</td><td>${esc(p.designation || u.title || '—')}</td><td>${esc((R().shifts.find((s) => s.id === p.shift) || R().shifts[0]).name)}</td><td>${esc(p.manager ? Cos.userName(p.manager) : '—')}</td><td>${p.joined ? fmtDate(p.joined) : '—'}</td><td>${esc(p.phone || '—')}</td><td>${Cos.isAdmin() || u.id === me().id ? `<button class="btn sm" data-ed="${u.id}">${icon('edit', 13)} Edit</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
    $('#q', ctx.el).onchange = (e) => Cos.go('#/roster/people?q=' + encodeURIComponent(e.target.value));
    $$('[data-ed]', ctx.el).forEach((b) => b.onclick = () => {
      const u = Cos.db.users.find((x) => x.id === b.dataset.ed); const p = prof(u.id); const adm = Cos.isAdmin();
      const fields = [{ k: 'emp', l: 'Employee ID' }, { k: 'dept', l: 'Department', list: 'depts' }, { k: 'designation', l: 'Designation' }, { k: 'phone', l: 'Phone' }, { k: 'joined', l: 'Joining date', type: 'date' }, { k: 'dob', l: 'Date of birth', type: 'date' },
        { k: 'shift', l: 'Shift', type: 'select', opts: R().shifts.map((s) => ({ v: s.id, l: s.name + ' (' + s.start + '–' + s.end + ')' })) }, { k: 'manager', l: 'Reports to', type: 'select', opts: [{ v: '', l: '—' }].concat(people().filter((x) => x.id !== u.id).map((x) => ({ v: x.id, l: x.name }))) },
        { k: 'emergency', l: 'Emergency contact' }, { k: 'address', l: 'Address', wide: true }].concat(adm ? [{ k: 'ctc', l: 'Monthly salary ₹ (for payroll)', type: 'number' }, { k: 'bank', l: 'Bank A/c & IFSC (for payroll)' }] : []);
      Cos.editRecord({ noun: 'HR profile · ' + u.name, fields, rec: Object.assign({ id: u.id }, p), onSave: (d) => { delete d.id; Object.assign(p, d); Cos.log('roster', 'Updated profile', u.name); Cos.save(); ctx.refresh(); } });
      setTimeout(() => { const dl = document.createElement('datalist'); dl.id = 'depts'; dl.innerHTML = ['Sales', 'Service', 'Accounts', 'Operations', 'Delivery', 'HR', 'Admin', 'Stores'].map((x) => `<option value="${x}">`).join(''); document.body.appendChild(dl); }, 30);
    });
  }

  async function attendanceView(ctx) {
    await Cos.events.pull(); const am = attMap();
    const ym = ctx.query.get('m') || istDay().slice(0, 7); const [y, mo] = ym.split('-').map(Number); const days = new Date(y, mo, 0).getDate();
    const ds = Array.from({ length: days }, (_, i) => ym + '-' + String(i + 1).padStart(2, '0'));
    const ps = Cos.isAdmin() ? people() : people().filter((u) => u.id === me().id);
    const shift = (m) => { const d = new Date(y, mo - 1 + m, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    ctx.actions(`<button class="btn" id="csv">${icon('download')}<span class="lbl">Export CSV</span></button>`);
    const tot = (u) => { const c = { P: 0, A: 0, L: 0, H: 0, W: 0 }; ds.forEach((d) => { const s = statusOn(u.id, d, am); if (c[s] != null) c[s]++; }); return c; };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Attendance register</h1><p>P present · A absent · L leave · H holiday · W week-off. Click a day to see check-in time and location.</p></div><div class="row" style="gap:6px"><a class="btn sm" href="#/roster/attendance?m=${shift(-1)}">${icon('chevron-left', 14)}</a><b>${new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><a class="btn sm" href="#/roster/attendance?m=${shift(1)}">${icon('chevron-right', 14)}</a></div></div>
      <div class="tbl-wrap" style="padding:12px"><div class="att-grid" style="grid-template-columns:180px repeat(${days},minmax(24px,1fr)) 60px;min-width:${180 + days * 26 + 60}px"><div class="c" style="justify-content:start;padding-left:6px">Person</div>${ds.map((d) => `<div class="c">${+d.slice(8)}</div>`).join('')}<div class="c">P / A / L</div>
        ${ps.map((u) => { const t = tot(u); return `<div class="c" style="justify-content:start;padding-left:6px;display:flex;gap:6px;background:none">${esc(u.name)}</div>` + ds.map((d) => { const s = statusOn(u.id, d, am); return `<div class="c ${s}" data-day="${u.id}|${d}" style="cursor:pointer" title="${d}">${s}</div>`; }).join('') + `<div class="c">${t.P}/${t.A}/${t.L}</div>`; }).join('')}</div></div>
      ${Cos.isAdmin() ? `<div class="card mt-16"><div class="card-h"><h3>Mark attendance manually</h3></div><div class="row wrap" style="gap:8px"><select class="select sm" id="mu" style="width:200px">${people().map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select><input class="input sm" type="date" id="md" value="${istDay()}" style="width:170px"><input class="input sm" type="time" id="mi" value="09:30" style="width:120px"><input class="input sm" type="time" id="mo2" value="18:30" style="width:120px"><button class="btn sm primary" id="mk">Mark present</button></div><p class="xs muted mt-8">Use for staff without phones or when a check-in was missed. Recorded in the audit log.</p></div>` : ''}`;
    $$('[data-day]', ctx.el).forEach((c) => c.onclick = () => { const [u, d] = c.dataset.day.split('|'); const a = am[c.dataset.day] || {}; const l = leaveOn(u, d); Cos.modal({ title: Cos.userName(u) + ' · ' + fmtDate(d), size: 'sm', foot: false, body: `<div class="col" style="gap:8px"><div class="row between"><span>Check in</span><b>${hm(a.in)}</b></div><div class="row between"><span>Check out</span><b>${hm(a.out)}</b></div><div class="row between"><span>Hours</span><b>${hrs(a)}</b></div>${a.inLoc ? `<a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${a.inLoc[0]},${a.inLoc[1]}">${icon('map-pin', 14)} Check-in location</a>` : '<p class="xs muted">No location captured.</p>'}${l ? `<span class="badge b">${esc(l.type)} — ${esc(l.reason || '')}</span>` : ''}</div>` }); });
    $('#csv').onclick = () => { const rows = [['Name'].concat(ds).concat(['Present', 'Absent', 'Leave'])].concat(ps.map((u) => { const t = tot(u); return [u.name].concat(ds.map((d) => statusOn(u.id, d, am))).concat([t.P, t.A, t.L]); })); Cos.download(new Blob([rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }), 'attendance-' + ym + '.csv'); };
    const mk = $('#mk', ctx.el); if (mk) mk.onclick = async () => { const u = $('#mu').value, d = $('#md').value; const at = (t) => new Date(d + 'T' + t + ':00+05:30').getTime(); await Cos.events.post({ kind: 'att', uid: u, act: 'in', t: at($('#mi').value), note: 'Manual by ' + me().name }); await Cos.events.post({ kind: 'att', uid: u, act: 'out', t: at($('#mo2').value), note: 'Manual' }); Cos.log('roster', 'Marked attendance', Cos.userName(u) + ' ' + d); Cos.toast('Attendance marked'); ctx.refresh(); };
  }

  /* ---------- leave ---------- */
  const daysBetween = (a, b) => { let n = 0; const d = new Date(a + 'T00:00:00'), e = new Date(b + 'T00:00:00'); while (d <= e) { if (!(R().settings.weekOff || [0]).includes(d.getDay()) && !R().holidays.some((h) => h.date === dkey(new Date(d.getTime() + 19800000)))) n++; d.setDate(d.getDate() + 1); } return n; };
  function balance(uidv) { const y = istDay().slice(0, 4); return R().leaveTypes.map((t) => { const used = R().leaves.filter((l) => l.uid === uidv && l.type === t.k && l.status === 'Approved' && l.from.startsWith(y)).reduce((s, l) => s + (l.half ? 0.5 : l.days), 0); return Object.assign({}, t, { used, left: t.q ? t.q - used : null }); }); }
  function applyLeave(ctx, forUid) {
    const u = forUid || me().id; const b = balance(u);
    Cos.modal({ title: 'Apply for leave', body: `<div class="stat-row mb-16">${b.filter((x) => x.q).map((x) => `<div class="stat"><div class="s-l">${esc(x.n)}</div><div class="s-v">${x.left}</div><div class="s-s">of ${x.q} left</div></div>`).join('')}</div><div class="form-grid">${Cos.isAdmin() ? `<label class="field"><span>For</span><select class="select" id="lu">${people().map((p) => `<option value="${p.id}" ${p.id === u ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}<label class="field"><span>Leave type</span><select class="select" id="lt">${R().leaveTypes.map((t) => `<option value="${t.k}">${esc(t.n)}</option>`).join('')}</select></label><label class="field"><span>From</span><input class="input" type="date" id="lf" value="${istDay()}"></label><label class="field"><span>To</span><input class="input" type="date" id="lto" value="${istDay()}"></label><label class="field row" style="display:flex;align-self:end;height:42px"><input type="checkbox" id="lh"><span style="color:var(--text);font-size:13.5px">Half day</span></label><label class="field wide"><span>Reason</span><textarea class="textarea" id="lr" placeholder="Short reason"></textarea></label></div>`, ok: 'Submit request',
      onOk: (m) => { const from = $('#lf', m).value, to = $('#lto', m).value; if (!from || !to || to < from) throw new Error('Check the dates'); const who = $('#lu', m) ? $('#lu', m).value : u; const days = daysBetween(from, to); if (!days) throw new Error('Those dates are holidays / week-offs'); const lv = { id: uid('lv'), uid: who, type: $('#lt', m).value, from, to, days, half: $('#lh', m).checked, reason: $('#lr', m).value.trim(), status: Cos.isAdmin() && who !== me().id ? 'Approved' : 'Pending', at: Date.now(), by: me().id }; R().leaves.unshift(lv); Cos.log('roster', 'Leave request', Cos.userName(who) + ' ' + lv.type + ' ' + days + 'd'); Cos.db.users.filter((x) => Cos.isAdmin(x)).forEach((a) => Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: a.id, icon: 'calendar', title: 'Leave request: ' + Cos.userName(who), body: lv.type + ' · ' + from + ' → ' + to, go: '#/roster/leave' })); Cos.save(); Cos.updateBell(); Cos.toast('Leave request sent'); ctx && ctx.refresh(); } });
  }
  function decideLeave(id, s, ctx) { const l = R().leaves.find((x) => x.id === id); if (!l) return; l.status = s; l.decidedBy = me().id; l.decidedAt = Date.now(); Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: l.uid, icon: 'calendar', title: 'Leave ' + s.toLowerCase(), body: l.type + ' · ' + l.from + ' → ' + l.to, go: '#/roster/leave' }); Cos.log('roster', 'Leave ' + s.toLowerCase(), Cos.userName(l.uid)); Cos.save(); Cos.toast('Leave ' + s.toLowerCase()); ctx.refresh(); }
  function leaveView(ctx) {
    const adm = Cos.isAdmin(); const list = R().leaves.filter((l) => adm || l.uid === me().id); const b = balance(me().id);
    ctx.actions(`<button class="btn primary" id="ap">${icon('plus')}<span class="lbl">Apply leave</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Leave</h1><p>Apply, approve and track balances. Approved leave shows on the attendance register.</p></div></div>
      <div class="stat-row">${b.filter((x) => x.q).map((x) => `<div class="stat"><div class="s-l">${esc(x.n)}</div><div class="s-v">${x.left}</div><div class="s-s">${x.used} used of ${x.q}</div></div>`).join('')}</div>
      <div class="tbl-wrap mt-16"><table><thead><tr><th>Person</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>${list.map((l) => `<tr><td>${esc(Cos.userName(l.uid))}</td><td>${esc(l.type)}</td><td>${fmtDate(l.from)}${l.to !== l.from ? ' → ' + fmtDate(l.to) : ''}</td><td>${l.half ? '½' : l.days}</td><td class="small">${esc(l.reason || '')}</td><td><span class="badge ${l.status === 'Approved' ? 'g' : l.status === 'Rejected' ? 'r' : 'y'}">${esc(l.status)}</span></td><td>${adm && l.status === 'Pending' ? `<button class="btn sm" data-lv="${l.id}" data-s="Approved">Approve</button> <button class="btn sm" data-lv="${l.id}" data-s="Rejected">Reject</button>` : l.uid === me().id && l.status === 'Pending' ? `<button class="btn sm ghost" data-cx="${l.id}">Cancel</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted small">No leave requests yet.</td></tr>'}</tbody></table></div>`;
    $('#ap').onclick = () => applyLeave(ctx);
    $$('[data-lv]', ctx.el).forEach((x) => x.onclick = () => decideLeave(x.dataset.lv, x.dataset.s, ctx));
    $$('[data-cx]', ctx.el).forEach((x) => x.onclick = () => { R().leaves = R().leaves.filter((l) => l.id !== x.dataset.cx); Cos.save(); ctx.refresh(); });
  }

  /* ---------- work assignment ---------- */
  const STAT = ['Assigned', 'Accepted', 'In progress', 'On hold', 'Done', 'Cancelled'];
  function editWork(w, ctx, preset) {
    const isNew = !w; w = w || Object.assign({ title: '', kind: 'Service', item: '', industry: R().settings.industry, assignees: [], priority: 'Medium', due: istDay(), status: 'Assigned', location: '', customer: '', phone: '', steps: [], notes: '', qty: 1, value: 0 }, preset || {});
    const inds = Object.keys(CAT);
    const itemsOf = (ind, k) => (CAT[ind] || CAT['General / Office'])[k] || [];
    Cos.modal({ title: isNew ? 'Assign work' : 'Edit work', size: 'wide', ok: isNew ? 'Assign' : 'Save',
      body: `<div class="form-grid"><label class="field"><span>Industry catalogue</span><select class="select" id="wi">${inds.map((i) => `<option ${i === w.industry ? 'selected' : ''}>${esc(i)}</option>`).join('')}</select></label>
        <label class="field"><span>Type</span><select class="select" id="wk">${['Service', 'Product', 'Work'].map((k) => `<option ${k === w.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        <label class="field wide"><span>Pick from catalogue</span><div class="pill-tabs" id="wc"></div></label>
        <label class="field wide"><span>Title *</span><input class="input" id="wt" value="${esc(w.title)}" placeholder="e.g. UPS preventive maintenance at Sunrise Hospital"></label>
        <label class="field wide"><span>Assign to (pick one or more)</span><div class="chips-in" id="wa" style="display:flex;flex-wrap:wrap;gap:6px">${people().map((u) => `<label class="badge n" style="cursor:pointer;padding:5px 10px"><input type="checkbox" value="${u.id}" ${w.assignees.includes(u.id) ? 'checked' : ''}> ${esc(u.name)}</label>`).join('')}</div></label>
        <label class="field"><span>Priority</span><select class="select" id="wp">${['High', 'Medium', 'Low'].map((k) => `<option ${k === w.priority ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        <label class="field"><span>Due date</span><input class="input" type="date" id="wd" value="${esc(w.due || '')}"></label>
        <label class="field"><span>Customer</span><input class="input" id="wcu" value="${esc(w.customer)}" list="wcl"><datalist id="wcl">${((Cos.db.ledger || {}).parties || []).map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist></label>
        <label class="field"><span>Customer phone</span><input class="input" id="wph" value="${esc(w.phone)}"></label>
        <label class="field wide"><span>Site / location</span><div class="row" style="gap:6px"><input class="input grow" id="wl" value="${esc(w.location)}" placeholder="Address, Google Maps link or lat, lng"><button type="button" class="btn" id="wpk">${icon('map-pin', 14)} Pick on map</button></div></label>
        <label class="field"><span>Quantity</span><input class="input" type="number" id="wq" value="${w.qty}"></label><label class="field"><span>Value ₹ (optional)</span><input class="input" type="number" id="wv" value="${w.value}"></label>
        <label class="field"><span>Status</span><select class="select" id="ws">${STAT.map((k) => `<option ${k === w.status ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        <label class="field wide"><span>Checklist (one step per line)</span><textarea class="textarea" id="wst" rows="4">${esc((w.steps || []).map((x) => x.t).join('\n'))}</textarea></label>
        <label class="field wide"><span>Notes</span><textarea class="textarea" id="wn">${esc(w.notes)}</textarea></label></div>`,
      onOpen: (m) => {
        const drawC = () => { $('#wc', m).innerHTML = itemsOf($('#wi', m).value, $('#wk', m).value).map((it) => `<button type="button" data-it="${esc(it)}">${esc(it)}</button>`).join(''); };
        drawC(); $('#wi', m).onchange = drawC; $('#wpk', m).onclick = async () => { if (!Cos.mapPick) return; const r = await Cos.mapPick({ title: 'Mark the site', query: $('#wl', m).value.trim() }); if (r) { $('#wl', m).value = r.lat + ', ' + r.lng + (r.address ? ' · ' + r.address.split(',').slice(0, 3).join(',') : ''); } }; $('#wk', m).onchange = drawC;
        $('#wc', m).onclick = (e) => { const b = e.target.closest('[data-it]'); if (!b) return; $$('#wc button', m).forEach((x) => x.classList.toggle('on', x === b)); const cu = $('#wcu', m).value.trim(); $('#wt', m).value = b.dataset.it + (cu ? ' — ' + cu : ''); if (!$('#wst', m).value.trim() && Cos.museBreakdown) $('#wst', m).value = Cos.museBreakdown(b.dataset.it).join('\n'); };
      },
      onOk: (m) => {
        const title = $('#wt', m).value.trim(); if (!title) throw new Error('Enter a title'); const as = $$('#wa input:checked', m).map((i) => i.value); if (!as.length) throw new Error('Assign to at least one person');
        const old = (w.steps || []);
        Object.assign(w, { title, industry: $('#wi', m).value, kind: $('#wk', m).value, assignees: as, priority: $('#wp', m).value, due: $('#wd', m).value, customer: $('#wcu', m).value.trim(), phone: $('#wph', m).value.trim(), location: $('#wl', m).value.trim(), qty: +$('#wq', m).value || 1, value: +$('#wv', m).value || 0, status: $('#ws', m).value, notes: $('#wn', m).value.trim(), steps: $('#wst', m).value.split('\n').map((x) => x.trim()).filter(Boolean).map((t) => old.find((o) => o.t === t) || { t, done: false }) });
        if (isNew) { w.id = uid('wk'); w.no = 'WO-' + String(R().work.length + 1).padStart(4, '0'); w.created = Date.now(); w.by = me().id; R().work.unshift(w); as.forEach((a) => Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: a, icon: 'clipboard', title: 'New work assigned: ' + title, body: (w.due ? 'Due ' + w.due + ' · ' : '') + w.priority + ' priority', go: '#/roster/work' })); Cos.log('roster', 'Assigned work', w.no + ' ' + title); }
        else Cos.log('roster', 'Updated work', w.no);
        Cos.save(); Cos.updateBell(); Cos.toast(isNew ? 'Work assigned to ' + as.length + ' ' + (as.length > 1 ? 'people' : 'person') : 'Saved'); ctx && ctx.refresh && ctx.refresh();
      } });
  }
  Cos.rosterAssign = (preset) => { const p = Object.assign({}, preset); if (p.steps) p.steps = p.steps.map((t) => ({ t, done: false })); if (p.desc) { p.notes = p.desc; delete p.desc; } editWork(null, { refresh: () => {} }, p); };
  function workView(ctx) {
    const f = ctx.query.get('f') || (Cos.isAdmin() ? 'all' : 'mine'); const st = ctx.query.get('s') || 'open';
    let list = R().work.slice(); if (f === 'mine') list = list.filter((w) => (w.assignees || []).includes(me().id)); if (f === 'byme') list = list.filter((w) => w.by === me().id);
    if (st === 'open') list = list.filter((w) => w.status !== 'Done' && w.status !== 'Cancelled'); if (st === 'done') list = list.filter((w) => w.status === 'Done');
    ctx.actions(`<button class="btn primary" id="nw">${icon('plus')}<span class="lbl">Assign work</span></button>`);
    const tab = (k, v, l, cur) => `<a class="btn sm ${cur === v ? 'primary' : ''}" href="#/roster/work?f=${k === 'f' ? v : f}&s=${k === 's' ? v : st}">${l}</a>`;
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Work & tasks</h1><p>Assign services, products and jobs to one or many people, using industry-standard catalogues.</p></div><div class="row wrap" style="gap:6px">${tab('f', 'all', 'All', f)}${tab('f', 'mine', 'Assigned to me', f)}${tab('f', 'byme', 'Created by me', f)}<span style="width:8px"></span>${tab('s', 'open', 'Open', st)}${tab('s', 'done', 'Done', st)}${tab('s', 'any', 'Any status', st)}</div></div>
      <div class="tbl-wrap"><table><thead><tr><th>No.</th><th>Work</th><th>Type</th><th>Assigned to</th><th>Due</th><th>Priority</th><th>Progress</th><th>Status</th><th></th></tr></thead><tbody>${list.map((w) => { const dn = (w.steps || []).filter((x) => x.done).length, tot = (w.steps || []).length; const late = w.due && w.due < istDay() && w.status !== 'Done'; return `<tr><td class="xs mono">${esc(w.no || '')}</td><td><b class="small">${esc(w.title)}</b><div class="xs muted">${esc(w.customer || '')}${w.location ? ' · ' + esc(w.location.slice(0, 40)) : ''}</div></td><td><span class="badge p">${esc(w.kind)}</span></td><td><div class="row" style="gap:2px">${(w.assignees || []).map((a) => avatar(Cos.userName(a), 'sm')).join('')}</div></td><td class="${late ? '' : ''}">${w.due ? fmtDate(w.due) : '—'}${late ? ' <span class="badge r">Late</span>' : ''}</td><td><span class="badge ${w.priority === 'High' ? 'r' : w.priority === 'Low' ? 'n' : 'y'}">${esc(w.priority)}</span></td><td class="small">${tot ? dn + '/' + tot : '—'}</td><td><select class="select sm" data-st="${w.id}" style="width:130px">${STAT.map((k) => `<option ${k === w.status ? 'selected' : ''}>${k}</option>`).join('')}</select></td><td><button class="btn sm" data-open="${w.id}">Open</button></td></tr>`; }).join('') || '<tr><td colspan="9" class="small muted">Nothing here. Press “Assign work”.</td></tr>'}</tbody></table></div>`;
    $('#nw').onclick = () => editWork(null, ctx);
    $$('[data-st]', ctx.el).forEach((s) => s.onchange = () => { const w = R().work.find((x) => x.id === s.dataset.st); w.status = s.value; if (s.value === 'Done') w.doneAt = Date.now(); Cos.log('roster', 'Work ' + s.value.toLowerCase(), w.no); if (w.by && w.by !== me().id) Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: w.by, icon: 'clipboard', title: w.no + ' → ' + s.value, body: w.title + ' · by ' + me().name, go: '#/roster/work' }); Cos.save(); });
    $$('[data-open]', ctx.el).forEach((b) => b.onclick = () => openWork(R().work.find((x) => x.id === b.dataset.open), ctx));
  }
  function openWork(w, ctx) {
    Cos.modal({ title: (w.no || '') + ' · ' + w.title, size: 'wide', foot: `<button class="btn" data-x>Close</button>${Cos.isAdmin() || w.by === me().id ? '<button class="btn" id="we">Edit</button>' : ''}<button class="btn primary" data-ok>Save progress</button>`,
      body: `<div class="two-col"><div><div class="row wrap" style="gap:6px"><span class="badge p">${esc(w.kind)}</span><span class="badge ${w.priority === 'High' ? 'r' : 'y'}">${esc(w.priority)}</span><span class="badge b">${esc(w.status)}</span></div>${w.notes ? `<p class="small mt-8">${esc(w.notes)}</p>` : ''}<div class="label mt-16">Checklist</div>${(w.steps || []).map((s, i) => `<label class="list-i" style="cursor:pointer"><input type="checkbox" data-sp="${i}" ${s.done ? 'checked' : ''}><span class="grow small">${esc(s.t)}</span></label>`).join('') || '<p class="small muted">No steps.</p>'}<label class="field mt-16"><span>Add an update</span><textarea class="textarea" id="wu" placeholder="What was done, parts used, next step…"></textarea></label>${(w.log || []).map((l) => `<div class="list-i xs">${avatar(Cos.userName(l.by), 'sm')}<div class="grow"><b>${esc(Cos.userName(l.by))}</b> · ${ago(l.t)}<div>${esc(l.text)}</div></div></div>`).join('')}</div>
        <div class="card" style="padding:14px"><div class="small col" style="gap:8px"><div class="row between"><span class="muted">Customer</span><b>${esc(w.customer || '—')}</b></div><div class="row between"><span class="muted">Phone</span>${w.phone ? `<a href="tel:${esc(w.phone)}"><b>${esc(w.phone)}</b></a>` : '—'}</div><div class="row between"><span class="muted">Due</span><b>${w.due ? fmtDate(w.due) : '—'}</b></div><div class="row between"><span class="muted">Qty / value</span><b>${w.qty} · ${inr(w.value, 0)}</b></div><div><span class="muted">Assigned to</span><div class="row wrap mt-4" style="gap:6px">${w.assignees.map((a) => `<span class="badge n">${esc(Cos.userName(a))}</span>`).join('')}</div></div>${w.location ? `<a class="btn sm block" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(w.location)}">${icon('map-pin', 14)} Navigate</a>` : ''}${w.kind !== 'Work' ? `<button class="btn sm block" id="wdisp">${icon('truck', 14)} Send for delivery (Delivery)</button>` : ''}</div></div></div>`,
      onOpen: (m, close) => { const e = $('#we', m); if (e) e.onclick = () => { close(); editWork(w, ctx); }; const d = $('#wdisp', m); if (d) d.onclick = () => { close(); Cos.dashNew && Cos.dashNew({ customer: w.customer, phone: w.phone, drop: w.location, items: w.title, value: w.value, ref: w.no }); }; },
      onOk: (m) => { $$('[data-sp]', m).forEach((c) => { w.steps[+c.dataset.sp].done = c.checked; }); const t = $('#wu', m).value.trim(); if (t) (w.log = w.log || []).unshift({ t: Date.now(), by: me().id, text: t }); if (w.steps.length && w.steps.every((s) => s.done) && w.status !== 'Done') { w.status = 'Done'; w.doneAt = Date.now(); Cos.toast('All steps done — marked Done'); } else if (w.status === 'Assigned' && w.steps.some((s) => s.done)) w.status = 'In progress'; Cos.save(); ctx.refresh(); } });
  }

  /* ---------- reviews & feedback ---------- */
  const stars = (n) => `<span class="stars">${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}</span>`;
  function reviewsView(ctx) {
    const adm = Cos.isAdmin(); const tab = ctx.query.get('t') || 'summary';
    const avgOf = (u) => { const rs = R().reviews.filter((r) => r.uid === u); if (!rs.length) return null; return rs.reduce((s, r) => s + r.avg, 0) / rs.length; };
    ctx.actions(`<button class="btn" id="kd">${icon('award')}<span class="lbl">Give kudos</span></button>${adm ? `<button class="btn primary" id="nr">${icon('star')}<span class="lbl">New review</span></button>` : `<button class="btn primary" id="fb">${icon('message-square')}<span class="lbl">Give feedback</span></button>`}`);
    const vis = (x) => adm || x.uid === me().id || x.to === me().id || x.by === me().id || x.from === me().id || x.kind === 'kudos';
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Reviews & feedback</h1><p>Performance reviews on ${CRIT.length} criteria, 360° feedback and public kudos.</p></div><div class="pill-tabs">${[['summary', 'Team summary'], ['reviews', 'Reviews'], ['feedback', 'Feedback & kudos']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div></div>
      ${tab === 'summary' ? `<div class="tbl-wrap"><table><thead><tr><th>Person</th><th>Avg rating</th><th>Reviews</th><th>Kudos</th><th>Work done (90d)</th><th>Attendance (30d)</th></tr></thead><tbody>${(adm ? people() : people().filter((u) => u.id === me().id)).map((u) => { const a = avgOf(u.id); const kd = R().feedback.filter((f) => f.to === u.id && f.kind === 'kudos').length; const wd = R().work.filter((w) => w.status === 'Done' && (w.assignees || []).includes(u.id) && (w.doneAt || 0) > Date.now() - 90 * 864e5).length; const am = attMap(); let pr = 0; for (let i = 0; i < 30; i++) { const d = istDay(Date.now() - i * 864e5); if (statusOn(u.id, d, am) === 'P') pr++; } return `<tr><td><div class="row" style="gap:8px">${avatar(u.name, 'sm')}<b>${esc(u.name)}</b></div></td><td>${a ? stars(a) + ' <b>' + a.toFixed(1) + '</b>' : '<span class="muted small">—</span>'}</td><td>${R().reviews.filter((r) => r.uid === u.id).length}</td><td>${kd}</td><td>${wd}</td><td>${pr} days</td></tr>`; }).join('')}</tbody></table></div>`
      : tab === 'reviews' ? `<div class="grid-2">${R().reviews.filter(vis).map((r) => `<div class="card"><div class="row between"><div class="row" style="gap:8px">${avatar(Cos.userName(r.uid), 'sm')}<div><b>${esc(Cos.userName(r.uid))}</b><div class="xs muted">${esc(r.period)} · by ${esc(Cos.userName(r.by))}</div></div></div>${stars(r.avg)}</div><div class="col mt-8" style="gap:4px">${CRIT.map((c) => `<div class="row between small"><span class="muted">${c}</span>${stars(r.ratings[c] || 0)}</div>`).join('')}</div>${r.strengths ? `<p class="small mt-8"><b>Strengths:</b> ${esc(r.strengths)}</p>` : ''}${r.improve ? `<p class="small"><b>To improve:</b> ${esc(r.improve)}</p>` : ''}${r.goals ? `<p class="small"><b>Goals:</b> ${esc(r.goals)}</p>` : ''}${r.uid === me().id && !r.ack ? `<button class="btn sm mt-8" data-ack="${r.id}">Acknowledge</button>` : r.ack ? '<span class="badge g mt-8">Acknowledged</span>' : ''}</div>`).join('') || Cos.empty('star', 'No reviews yet', adm ? 'Press “New review”.' : 'Your manager will add reviews here.')}</div>`
      : `<div class="grid-2">${R().feedback.filter(vis).map((f) => `<div class="card"><div class="row" style="gap:8px">${f.kind === 'kudos' ? `<span class="badge y">${icon('award', 12)} Kudos</span>` : '<span class="badge b">Feedback</span>'}<b class="small">to ${esc(Cos.userName(f.to))}</b><span class="xs muted grow">from ${f.anon ? 'Anonymous' : esc(Cos.userName(f.from))} · ${ago(f.t)}</span></div><p class="small mt-8">${esc(f.text)}</p></div>`).join('') || Cos.empty('award', 'No feedback yet', 'Recognise a teammate with kudos.')}</div>`}`;
    $$('[data-tab]', ctx.el).forEach((b) => b.onclick = () => Cos.go('#/roster/reviews?t=' + b.dataset.tab));
    $$('[data-ack]', ctx.el).forEach((b) => b.onclick = () => { R().reviews.find((r) => r.id === b.dataset.ack).ack = Date.now(); Cos.save(); ctx.refresh(); });
    const fbModal = (kind) => Cos.modal({ title: kind === 'kudos' ? 'Give kudos' : 'Give feedback', body: `<div class="form-grid"><label class="field wide"><span>To</span><select class="select" id="ft">${people().filter((u) => u.id !== me().id).map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></label><label class="field wide"><span>${kind === 'kudos' ? 'What did they do well?' : 'Your feedback'}</span><textarea class="textarea" id="fx" rows="4"></textarea></label>${kind !== 'kudos' ? '<label class="field row" style="display:flex"><input type="checkbox" id="fa"><span style="color:var(--text);font-size:13.5px">Send anonymously</span></label>' : ''}</div>`, ok: 'Send',
      onOk: (m) => { const text = $('#fx', m).value.trim(); if (!text) throw new Error('Write something'); const f = { id: uid('fb'), kind, to: $('#ft', m).value, from: me().id, anon: kind !== 'kudos' && $('#fa', m).checked, text, t: Date.now() }; R().feedback.unshift(f); Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: f.to, icon: kind === 'kudos' ? 'award' : 'message-square', title: kind === 'kudos' ? 'You got kudos from ' + me().name : 'New feedback for you', body: text.slice(0, 80), go: '#/roster/reviews?t=feedback' }); Cos.save(); Cos.toast('Sent'); ctx.refresh(); } });
    $('#kd').onclick = () => fbModal('kudos'); const fbb = $('#fb'); if (fbb) fbb.onclick = () => fbModal('feedback');
    const nr = $('#nr'); if (nr) nr.onclick = () => Cos.modal({ title: 'Performance review', size: 'wide', ok: 'Save review',
      body: `<div class="form-grid"><label class="field"><span>Employee</span><select class="select" id="ru">${people().map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></label><label class="field"><span>Period</span><input class="input" id="rp" value="${new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}"></label></div>
        <div class="col mt-16" style="gap:8px">${CRIT.map((c, i) => `<div class="row between"><span class="small">${c}</span><div class="seg" data-rc="${i}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" class="${n === 3 ? 'on' : ''}">${n}</button>`).join('')}</div></div>`).join('')}</div>
        <div class="form-grid mt-16"><label class="field wide"><span>Strengths</span><textarea class="textarea" id="rs"></textarea></label><label class="field wide"><span>Areas to improve</span><textarea class="textarea" id="ri"></textarea></label><label class="field wide"><span>Goals for next period</span><textarea class="textarea" id="rg"></textarea></label></div>`,
      onOpen: (m) => $$('[data-rc]', m).forEach((sg) => sg.onclick = (e) => { const b = e.target.closest('[data-n]'); if (!b) return; $$('button', sg).forEach((x) => x.classList.toggle('on', x === b)); }),
      onOk: (m) => { const ratings = {}; CRIT.forEach((c, i) => { ratings[c] = +$(`[data-rc="${i}"] button.on`, m).dataset.n; }); const avg = Object.values(ratings).reduce((s, v) => s + v, 0) / CRIT.length; const r = { id: uid('rv'), uid: $('#ru', m).value, period: $('#rp', m).value, by: me().id, ratings, avg, strengths: $('#rs', m).value.trim(), improve: $('#ri', m).value.trim(), goals: $('#rg', m).value.trim(), t: Date.now() }; R().reviews.unshift(r); Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: r.uid, icon: 'star', title: 'New performance review (' + r.period + ')', go: '#/roster/reviews?t=reviews' }); Cos.log('roster', 'Review added', Cos.userName(r.uid)); Cos.save(); ctx.refresh(); } });
  }

  /* ---------- payroll (attendance based) ---------- */
  async function payrollView(ctx) {
    if (!Cos.isAdmin()) { ctx.el.innerHTML = Cos.empty('lock', 'Admins only', 'Payroll is visible to owners and admins.'); return; }
    await Cos.events.pull(); const am = attMap();
    const ym = ctx.query.get('m') || istDay().slice(0, 7); const [y, mo] = ym.split('-').map(Number); const days = new Date(y, mo, 0).getDate();
    const ds = Array.from({ length: days }, (_, i) => ym + '-' + String(i + 1).padStart(2, '0'));
    const rows = people().map((u) => { const p = prof(u.id); const c = { P: 0, A: 0, L: 0, H: 0, W: 0 }; ds.forEach((d) => { const s = statusOn(u.id, d, am); if (c[s] != null) c[s]++; }); const lop = R().leaves.filter((l) => l.uid === u.id && l.type === 'LOP' && l.status === 'Approved' && l.from.startsWith(ym)).reduce((s, l) => s + l.days, 0); const paid = c.P + c.H + c.W + c.L - lop; const ctc = +p.ctc || 0; const net = Math.round((ctc / days) * Math.min(days, paid)); return { u, c, lop, paid, ctc, net }; });
    ctx.actions(`<button class="btn" id="csv">${icon('download')}<span class="lbl">Export CSV</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Payroll</h1><p>Pay = monthly salary ÷ days in month × paid days (present + holidays + week-offs + paid leave − LOP − absences). Set salaries in People → Edit.</p></div><input class="input" type="month" id="pm" value="${ym}" style="width:180px"></div>
      <div class="tbl-wrap"><table><thead><tr><th>Person</th><th>Present</th><th>Leave</th><th>Absent</th><th>LOP</th><th>Paid days</th><th class="right">Monthly salary</th><th class="right">Net payable</th></tr></thead><tbody>${rows.map((r) => `<tr><td><b>${esc(r.u.name)}</b></td><td>${r.c.P}</td><td>${r.c.L}</td><td>${r.c.A}</td><td>${r.lop}</td><td>${r.paid}</td><td class="right num">${r.ctc ? inr(r.ctc, 0) : '<span class="muted small">not set</span>'}</td><td class="right num"><b>${inr(r.net, 0)}</b></td></tr>`).join('')}<tr><td colspan="7"><b>Total</b></td><td class="right num"><b>${inr(rows.reduce((s, r) => s + r.net, 0), 0)}</b></td></tr></tbody></table></div>`;
    $('#pm', ctx.el).onchange = (e) => Cos.go('#/roster/payroll?m=' + e.target.value);
    $('#csv').onclick = () => { const out = [['Name', 'Present', 'Leave', 'Absent', 'LOP', 'Paid days', 'Salary', 'Net', 'Bank']].concat(rows.map((r) => [r.u.name, r.c.P, r.c.L, r.c.A, r.lop, r.paid, r.ctc, r.net, prof(r.u.id).bank || ''])); Cos.download(new Blob([out.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }), 'payroll-' + ym + '.csv'); };
  }

  function settingsView(ctx) {
    const s = R().settings; const adm = Cos.isAdmin();
    ctx.el.innerHTML = `<div class="page-h"><div><h1>HR settings</h1><p>Holidays, week-offs, shifts, leave quotas and the default work catalogue.</p></div></div>
      <div class="grid-2"><div class="card"><div class="card-h"><h3>Holidays</h3>${adm ? '<button class="btn sm" id="ah">Add</button>' : ''}</div>${R().holidays.slice().sort((a, b) => a.date.localeCompare(b.date)).map((h) => `<div class="list-i"><span class="grow small">${esc(h.name)}</span><span class="xs muted">${fmtDate(h.date)}</span>${adm ? `<button class="icon-btn sm" data-dh="${h.date}">${icon('x', 13)}</button>` : ''}</div>`).join('') || '<p class="small muted">None yet.</p>'}</div>
      <div class="card"><div class="card-h"><h3>Week-off days</h3></div><div class="pill-tabs" id="wo">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<button class="${(s.weekOff || []).includes(i) ? 'on' : ''}" data-wd="${i}" ${adm ? '' : 'disabled'}>${d}</button>`).join('')}</div>
        <div class="card-h mt-24"><h3>Default work catalogue</h3></div><select class="select" id="di" ${adm ? '' : 'disabled'}>${Object.keys(CAT).map((k) => `<option ${k === s.industry ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
      <div class="card"><div class="card-h"><h3>Leave quotas (per year)</h3></div>${R().leaveTypes.map((t, i) => `<div class="list-i"><span class="grow small">${esc(t.n)} (${t.k})</span><input class="input sm" type="number" data-lq="${i}" value="${t.q}" style="width:90px" ${adm ? '' : 'disabled'}></div>`).join('')}</div>
      <div class="card"><div class="card-h"><h3>Shifts</h3>${adm ? '<button class="btn sm" id="as">Add</button>' : ''}</div>${R().shifts.map((x) => `<div class="list-i"><span class="grow small">${esc(x.name)}</span><span class="xs muted">${x.start} – ${x.end}</span></div>`).join('')}</div></div>`;
    if (!adm) return;
    $('#ah').onclick = () => Cos.modal({ title: 'Add holiday', size: 'sm', body: '<label class="field"><span>Name</span><input class="input" id="hn" placeholder="Diwali"></label><label class="field mt-8"><span>Date</span><input class="input" type="date" id="hd"></label>', onOk: (m) => { if (!$('#hd', m).value) throw new Error('Pick a date'); R().holidays.push({ date: $('#hd', m).value, name: $('#hn', m).value.trim() || 'Holiday' }); Cos.save(); ctx.refresh(); } });
    $$('[data-dh]', ctx.el).forEach((b) => b.onclick = () => { R().holidays = R().holidays.filter((h) => h.date !== b.dataset.dh); Cos.save(); ctx.refresh(); });
    $$('[data-wd]', ctx.el).forEach((b) => b.onclick = () => { const i = +b.dataset.wd; s.weekOff = (s.weekOff || []).includes(i) ? s.weekOff.filter((x) => x !== i) : (s.weekOff || []).concat(i); Cos.save(); ctx.refresh(); });
    $('#di', ctx.el).onchange = (e) => { s.industry = e.target.value; Cos.save(); Cos.toast('Saved'); };
    $$('[data-lq]', ctx.el).forEach((x) => x.onchange = () => { R().leaveTypes[+x.dataset.lq].q = +x.value || 0; Cos.save(); });
    $('#as').onclick = () => Cos.modal({ title: 'Add shift', size: 'sm', body: '<label class="field"><span>Name</span><input class="input" id="sn"></label><div class="form-grid mt-8"><label class="field"><span>Start</span><input class="input" type="time" id="ss" value="09:00"></label><label class="field"><span>End</span><input class="input" type="time" id="se" value="18:00"></label></div>', onOk: (m) => { R().shifts.push({ id: uid('sh'), name: $('#sn', m).value.trim() || 'Shift', start: $('#ss', m).value, end: $('#se', m).value }); Cos.save(); ctx.refresh(); } });
  }

  function render(view, ctx) {
    ensure(Cos.db);
    if (view === 'people') return peopleView(ctx);
    if (view === 'attendance') return attendanceView(ctx);
    if (view === 'leave') return leaveView(ctx);
    if (view === 'work') return workView(ctx);
    if (view === 'reviews') return reviewsView(ctx);
    if (view === 'payroll') return payrollView(ctx);
    if (view === 'settings') return settingsView(ctx);
    return home(ctx);
  }
  Cos.register('roster', {
    name: 'HR', cat: 'People & HR', icon: 'users', tagline: 'Attendance with location, leave, work assignment, reviews, kudos and payroll.',
    nav: [{ id: 'today', label: 'Today', icon: 'home' }, { section: 'People' }, { id: 'people', label: 'Directory', icon: 'users' }, { id: 'attendance', label: 'Attendance', icon: 'clock' }, { id: 'leave', label: 'Leave', icon: 'calendar', badge: true }, { section: 'Work' }, { id: 'work', label: 'Work & tasks', icon: 'clipboard', badge: true }, { id: 'reviews', label: 'Reviews & feedback', icon: 'star' }, { section: 'Admin' }, { id: 'payroll', label: 'Payroll', icon: 'credit-card' }, { id: 'settings', label: 'HR settings', icon: 'settings' }],
    init: ensure, render,
    seed: async (db, u) => { ensure(db); const y = new Date().getFullYear(); db.roster.holidays.push({ date: y + '-01-26', name: 'Republic Day' }, { date: y + '-08-15', name: 'Independence Day' }, { date: y + '-10-02', name: 'Gandhi Jayanti' }, { date: y + '-12-25', name: 'Christmas' }); db.roster.people[u.id] = { emp: 'EMP001', dept: 'Admin', designation: 'Owner', joined: today() }; },
    badges: () => [['leave', Cos.isAdmin() ? R().leaves.filter((l) => l.status === 'Pending').length : 0], ['work', R().work.filter((w) => w.status !== 'Done' && w.status !== 'Cancelled' && (w.assignees || []).includes((me() || {}).id)).length]],
    stat: (db) => ({ v: (db.roster.work || []).filter((w) => w.status !== 'Done' && w.status !== 'Cancelled').length, l: 'open work orders' }),
    search: (q) => R().work.filter((w) => (w.title + (w.customer || '')).toLowerCase().includes(q)).map((w) => ({ label: w.title, sub: (w.no || '') + ' · ' + w.status, icon: 'clipboard', go: '#/roster/work' }))
  });
})();
