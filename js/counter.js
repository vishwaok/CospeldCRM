/* Counter — locked, billing-only pop-up for salespeople. Several salespeople can share one counter and switch
   with their password; they only see the billing screen (no reports, settings or other apps). */
(function () {
  'use strict';
  const { $, $$, esc, inr, avatar, today } = Cos;
  const L = () => Cos.db.ledger;
  let state = null;

  function blank() { return { lines: [], customer: { name: '', phone: '' }, mode: 'Cash', disc: 0, q: '', cat: 'All' }; }
  const docOf = (b) => ({ type: 'sale', customer: { name: b.customer.name || 'Walk-in customer', phone: b.customer.phone, state: (Cos.db.meta.company || {}).state }, lines: b.lines.map((l) => ({ item: l.item, name: l.name, hsn: l.hsn, qty: l.qty, unit: l.unit, rate: l.rate, gst: l.gst, disc: 0 })), discount: b.disc || 0, taxMode: 'auto', incl: !!(L().settings || {}).countInclusive, mode: b.mode, owner: (Cos.user() || {}).id });

  Cos.openCounter = function (opts) {
    opts = opts || {}; if (!L().docs) Cos.apps.ledger.init(Cos.db);
    $$('.counter-ov').forEach((x) => x.remove());
    const ov = document.createElement('div'); ov.className = 'counter-ov'; document.body.appendChild(ov);
    state = { b: blank(), locked: !!opts.locked || (Cos.user() || {}).role === 'sales', ov };
    draw();
    const onKey = (e) => { if (!document.body.contains(ov)) return document.removeEventListener('keydown', onKey); if (e.key === 'F2') { e.preventDefault(); $('#cq', ov) && $('#cq', ov).focus(); } if (e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) { e.preventDefault(); charge(); } };
    document.addEventListener('keydown', onKey);
  };

  function mineToday() { const u = Cos.user(); return (L().docs || []).filter((d) => d.type === 'sale' && d.owner === (u || {}).id && d.date === today()); }
  function draw() {
    const { ov, b } = state; const u = Cos.user(); const items = (L().items || []);
    const cats = ['All'].concat([...new Set(items.map((i) => i.category).filter(Boolean))]);
    const q = b.q.toLowerCase(); const shown = items.filter((i) => (b.cat === 'All' || i.category === b.cat) && (!q || (i.name + ' ' + (i.sku || '') + ' ' + (i.hsn || '')).toLowerCase().includes(q))).slice(0, 60);
    const t = Cos.gst.calc(docOf(b)); const my = mineToday();
    ov.innerHTML = `<div class="mob-top"><span class="app-tile t-counter" style="width:30px;height:30px">${icon('shopping-cart', 15)}</span><div class="grow"><b>Counter</b><div class="xs muted">${esc((Cos.db.meta.company || {}).name || Cos.db.meta.workspace)} · ${my.length} bills today · ${inr(my.reduce((s, d) => s + d.total, 0), 0)}</div></div>
      <span class="c-lock hide-m">${icon(state.locked ? 'lock' : 'eye', 13)} ${state.locked ? 'Locked to billing' : 'Billing mode'}</span>
      <button class="btn sm" id="cu">${avatar(u.name, 'sm')} <span class="hide-m">${esc(u.name.split(' ')[0])}</span> ${icon('chevron-down', 13)}</button>
      ${state.locked ? '' : `<button class="btn sm" id="clk" title="Lock so only billing is visible">${icon('lock', 14)}<span class="hide-m"> Lock</span></button>`}
      <button class="btn sm ${state.locked ? '' : 'danger'}" id="cx">${icon(state.locked ? 'log-out' : 'x', 14)}<span class="hide-m"> ${state.locked ? 'Exit' : 'Close'}</span></button></div>
      <div class="counter"><section class="c-items"><div class="row" style="gap:8px"><div class="input-group grow">${icon('search', 16)}<input class="input" id="cq" placeholder="Search item, SKU or scan barcode (F2)" value="${esc(b.q)}" autocomplete="off"></div><button class="btn" id="cadd" title="Add a custom item">${icon('plus', 15)}</button></div>
        <div class="pill-tabs mt-8">${cats.map((c) => `<button class="${c === b.cat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <div class="c-grid">${shown.map((i) => `<button class="c-item" data-it="${i.id}"><b class="ellipsis">${esc(i.name)}</b><span>${inr(i.price, 0)} · GST ${i.gst}%${i.type !== 'service' ? ' · ' + (i.stock || 0) + ' ' + esc(i.unit || '') : ''}</span></button>`).join('') || `<p class="small muted">No items. ${Cos.isAdmin() ? 'Add items in Billing → Items & stock, or press + for a custom line.' : 'Press + to add a custom line.'}</p>`}</div></section>
      <section class="c-bill"><div style="padding:12px 16px;border-bottom:1px solid var(--line)" class="form-grid"><label class="field"><span>Customer phone</span><input class="input sm" id="cph" inputmode="tel" value="${esc(b.customer.phone)}" placeholder="Optional"></label><label class="field"><span>Customer name</span><input class="input sm" id="cnm" list="cpl" value="${esc(b.customer.name)}" placeholder="Walk-in customer"><datalist id="cpl">${(L().parties || []).filter((p) => p.kind !== 'supplier').slice(0, 200).map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist></label></div>
        <div class="c-lines">${b.lines.map((l, i) => `<div class="c-line"><div><b class="small">${esc(l.name)}</b><div class="xs muted">${inr(l.rate)} · GST ${l.gst}%</div></div><div class="row" style="gap:2px"><button class="icon-btn sm" data-dq="${i}" data-d="-1">${icon('minus', 13)}</button><input class="input sm" data-qq="${i}" value="${l.qty}" inputmode="decimal" style="width:44px;text-align:center;padding:0 4px"><button class="icon-btn sm" data-dq="${i}" data-d="1">${icon('plus', 13)}</button></div><b class="right num small">${inr(t.lines[i] ? t.lines[i]._amount : 0)}</b><button class="icon-btn sm" data-rm="${i}">${icon('x', 13)}</button></div>`).join('') || `<div class="empty small" style="padding:30px 0">${icon('shopping-cart', 22)}<p>Tap items to add them to the bill</p></div>`}</div>
        <div class="c-foot"><div class="row between small"><span class="muted">Taxable ${inr(t.taxable)} · GST ${inr(t.tax)}</span><label class="row" style="gap:6px"><span class="muted">Discount ₹</span><input class="input sm" id="cds" type="number" value="${b.disc || ''}" style="width:90px"></label></div>
          <div class="seg" id="cmode">${['Cash', 'UPI', 'Card', 'Credit'].map((m) => `<button class="${m === b.mode ? 'on' : ''}" data-m="${m}" style="flex:1">${m}</button>`).join('')}</div>
          <div class="c-total"><span>Total</span><span>${inr(t.total, 0)}</span></div>
          <div class="row" style="gap:8px"><button class="btn" id="cclr">Clear</button><button class="btn primary grow lg" id="cgo" ${b.lines.length ? '' : 'disabled'}>${icon('check', 16)} Save & print (F9)</button></div></div></section></div>`;
    wire();
    const cq = $('#cq', ov); if (cq && b.focusQ) { cq.focus(); cq.setSelectionRange(cq.value.length, cq.value.length); b.focusQ = false; }
  }
  function addItem(it) { const b = state.b; const ex = b.lines.find((l) => l.item === it.id); if (ex) ex.qty = +ex.qty + 1; else b.lines.push({ item: it.id, name: it.name, hsn: it.hsn || '', qty: 1, unit: it.unit || 'Nos', rate: it.price || 0, gst: it.gst != null ? it.gst : 18 }); }
  function wire() {
    const { ov, b } = state;
    $('#cq', ov).oninput = (e) => { b.q = e.target.value; b.focusQ = true; draw(); };
    $('#cq', ov).onkeydown = (e) => { if (e.key !== 'Enter') return; const v = e.target.value.trim().toLowerCase(); const it = (L().items || []).find((i) => (i.sku || '').toLowerCase() === v || i.name.toLowerCase() === v) || (L().items || []).filter((i) => i.name.toLowerCase().includes(v))[0]; if (it) { addItem(it); b.q = ''; b.focusQ = true; draw(); } };
    $$('[data-cat]', ov).forEach((x) => x.onclick = () => { b.cat = x.dataset.cat; draw(); });
    $$('[data-it]', ov).forEach((x) => x.onclick = () => { addItem(L().items.find((i) => i.id === x.dataset.it)); draw(); });
    $$('[data-dq]', ov).forEach((x) => x.onclick = () => { const l = b.lines[+x.dataset.dq]; l.qty = Math.max(0, +l.qty + +x.dataset.d); if (!l.qty) b.lines.splice(+x.dataset.dq, 1); draw(); });
    $$('[data-qq]', ov).forEach((x) => x.onchange = () => { const v = parseFloat(x.value); if (v > 0) b.lines[+x.dataset.qq].qty = v; else b.lines.splice(+x.dataset.qq, 1); draw(); });
    $$('[data-rm]', ov).forEach((x) => x.onclick = () => { b.lines.splice(+x.dataset.rm, 1); draw(); });
    $('#cph', ov).onchange = (e) => { b.customer.phone = e.target.value.trim(); const p = (L().parties || []).find((x) => x.phone && x.phone.replace(/\D/g, '').endsWith(b.customer.phone.replace(/\D/g, '').slice(-10))); if (p && b.customer.phone.length >= 10) { b.customer.name = p.name; draw(); } };
    $('#cnm', ov).onchange = (e) => { b.customer.name = e.target.value.trim(); };
    $('#cds', ov).onchange = (e) => { b.disc = Math.max(0, +e.target.value || 0); draw(); };
    $$('#cmode [data-m]', ov).forEach((x) => x.onclick = () => { b.mode = x.dataset.m; draw(); });
    $('#cclr', ov).onclick = () => { state.b = blank(); draw(); };
    $('#cgo', ov).onclick = charge;
    $('#cadd', ov).onclick = () => Cos.modal({ title: 'Custom item', size: 'sm', ok: 'Add', body: `<label class="field"><span>Item</span><input class="input" id="xn"></label><div class="form-grid mt-8"><label class="field"><span>Rate ₹</span><input class="input" type="number" id="xr"></label><label class="field"><span>GST %</span><select class="select" id="xg">${[0, 5, 12, 18, 28].map((g) => `<option ${g === 18 ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>`, onOk: (m) => { const n = $('#xn', m).value.trim(); if (!n) throw new Error('Enter item name'); b.lines.push({ name: n, hsn: '', qty: 1, unit: 'Nos', rate: +$('#xr', m).value || 0, gst: +$('#xg', m).value }); draw(); } });
    $('#cu', ov).onclick = (e) => switchUser(e.currentTarget);
    const lk = $('#clk', ov); if (lk) lk.onclick = () => { state.locked = true; Cos.toast('Counter locked — an admin password is needed to leave', 'lock'); draw(); };
    $('#cx', ov).onclick = async () => {
      if (!state.locked) { ov.remove(); return; }
      if ((Cos.user() || {}).role === 'sales') { if (await Cos.confirm('Sign out of the counter?', 'The next salesperson can sign in with their own password.', 'Sign out', false)) { ov.remove(); Cos.logout(); } return; }
      unlock(() => { ov.remove(); });
    };
  }
  function unlock(done) {
    Cos.modal({ title: 'Admin password to leave Counter', size: 'sm', ok: 'Unlock', body: `<label class="field"><span>Admin / owner username</span><input class="input" id="uu" value="${esc((Cos.user() || {}).username || '')}"></label><label class="field mt-8"><span>Password</span><input class="input" type="password" id="up"></label>`,
      onOk: async (m) => { const u = Cos.db.users.find((x) => x.username.toLowerCase() === $('#uu', m).value.trim().toLowerCase()); if (!u || !Cos.isAdmin(u) || u.pass !== (await Cos.hash($('#up', m).value))) throw new Error('Wrong admin username or password'); done(); } });
  }
  function switchUser(anchor) {
    const sellers = Cos.db.users.filter((u) => u.active !== false && (u.role === 'sales' || Cos.isAdmin(u) || (u.apps || []).includes('ledger')));
    Cos.menu(anchor, [{ label: 'Switch salesperson', header: true }].concat(sellers.map((u) => ({ label: u.name + (u.id === (Cos.user() || {}).id ? ' (current)' : ''), icon: 'user', run: () => {
      if (u.id === (Cos.user() || {}).id) return;
      Cos.modal({ title: 'Sign in as ' + u.name, size: 'sm', ok: 'Switch', body: `<label class="field"><span>Password</span><input class="input" type="password" id="sp"></label><p class="xs muted mt-8">The open bill stays on screen.</p>`, onOpen: (m) => { const i = $('#sp', m); setTimeout(() => i.focus(), 50); i.onkeydown = (e) => { if (e.key === 'Enter') m.querySelector('[data-ok]').click(); }; },
        onOk: async (m) => { await Cos.login(u.username, $('#sp', m).value, false); Cos.toast('Now billing as ' + u.name, 'user'); draw(); } });
    } }))));
  }
  async function charge() {
    const b = state.b; if (!b.lines.length) return;
    if (b.mode === 'Credit' && !b.customer.name) return Cos.toast('Enter the customer name for a credit sale', null, 'error');
    const d = Cos.ledgerQuickSale(Object.assign(docOf(b), { paidFull: b.mode !== 'Credit', mode: b.mode === 'Credit' ? 'Cash' : b.mode, notes: 'Counter · ' + (Cos.user() || {}).name }));
    state.b = blank(); draw();
    const phone = (d.customer.phone || '').replace(/\D/g, '');
    Cos.modal({ title: 'Saved ' + d.no, size: 'sm', foot: false, body: `<div class="center"><div style="font-size:30px;font-weight:700">${inr(d.total, 0)}</div><p class="muted small">${esc(d.customer.name)} · ${b.mode}</p></div><div class="col mt-16" style="gap:8px"><button class="btn primary" id="pt">${icon('printer', 15)} Print receipt (80 mm)</button><button class="btn" id="pa">${icon('printer', 15)} Print A4 invoice</button>${phone ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${phone.length === 10 ? '91' + phone : phone}?text=${encodeURIComponent('Thank you for shopping with ' + ((Cos.db.meta.company || {}).name || '') + '. Bill ' + d.no + ': ' + inr(d.total, 0))}">${icon('whatsapp', 15)} Send on WhatsApp</a>` : ''}<button class="btn ghost" data-x>New bill</button></div>`,
      onOpen: (m) => { $('#pt', m).onclick = () => Cos.printHTML(Cos.docHTML(d, { template: 'thermal' }), d.no, Cos.INV_CSS); $('#pa', m).onclick = () => Cos.printHTML(Cos.docHTML(d), d.no, Cos.INV_CSS); } });
  }
})();
