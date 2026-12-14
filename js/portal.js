/* Customer portal — customer portal page. Reads only this customer's data through /api/portal?k=… */
(function () {
  'use strict';
  const k = new URLSearchParams(location.search).get('k') || '';
  const SRV = (new URLSearchParams(location.search).get('s') || '').replace(/\/$/, ''); const API = /^https?:\/\/[^\s"'<>]+$/.test(SRV) ? SRV + '/' : '';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const dt = (d) => (d ? new Date(typeof d === 'number' ? d : d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const ic = (n, z) => (window.icon ? window.icon(n, z || 16) : '');
  const app = document.getElementById('app'); let D = null; let tab = 'docs';
  const badge = (s) => { const t = String(s || '').toLowerCase(); const c = /paid|delivered|resolved|closed|accepted|won/.test(t) ? 'ok' : /overdue|failed|rejected|cancel/.test(t) ? 'bad' : /due|pending|open|progress|sent|picked|offered|received|waiting/.test(t) ? 'warn' : 'pri'; return `<span class="gp-b ${c}">${esc(s)}</span>`; };
  const docStatus = (d) => (d.kind !== 'sale' ? d.type : d.paid >= d.total - 0.5 ? 'Paid' : d.due && d.due < new Date().toISOString().slice(0, 10) ? 'Overdue' : d.paid > 0 ? 'Part paid' : 'Due');
  async function load() {
    try { const r = await fetch(API + 'api/portal?k=' + encodeURIComponent(k), { cache: 'no-store' }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Not found'); D = j; draw(); }
    catch (e) { app.innerHTML = `<div class="gp-err">${ic('lock', 28)}<p>${esc(e.message)}</p></div>`; }
  }
  function draw() {
    const inv = D.docs.filter((d) => d.kind === 'sale'); const due = inv.reduce((s, d) => s + Math.max(0, d.total - d.paid), 0);
    const tabs = [['docs', 'Invoices & bills', D.docs.length], ['quotes', 'Quotations', D.quotes.length], ['tickets', 'Requests', D.tickets.length], ['orders', 'Deliveries', D.orders.length]];
    document.title = (D.company.name ? D.company.name + ' · ' : '') + 'Customer portal';
    app.innerHTML = `<header class="gp-top"><div class="gp-in"><div class="gp-co"><span class="gp-logo">${esc((D.company.name || 'C').slice(0, 1))}</span><div><b>${esc(D.company.name || 'Customer portal')}</b><small>${esc([D.company.phone, D.company.email].filter(Boolean).join(' · '))}</small></div></div>
      <h1 class="gp-hi">Hello, ${esc(D.customer)}</h1><p class="gp-sub">Your invoices, quotations, requests and deliveries in one place.</p>
      <div class="gp-kpis"><div class="gp-kpi ${due > 0 ? 'due' : ''}"><span>Balance due</span><b>${inr(due)}</b></div><div class="gp-kpi"><span>Invoices</span><b>${inv.length}</b></div><div class="gp-kpi"><span>Open requests</span><b>${D.tickets.filter((t) => !/resolved|closed/i.test(t.status)).length}</b></div></div></div></header>
      <main class="gp-main"><nav class="gp-tabs" role="tablist">${tabs.map(([id, l, n]) => `<button role="tab" data-t="${id}" class="${id === tab ? 'on' : ''}" aria-selected="${id === tab}">${l}<em>${n}</em></button>`).join('')}</nav><div id="gpBody"></div></main>
      <footer class="gp-foot">This page is private to you. ${D.company.gstin ? 'GSTIN ' + esc(D.company.gstin) + ' · ' : ''}Powered by Cospeld</footer>`;
    app.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { tab = b.dataset.t; draw(); });
    const body = document.getElementById('gpBody');
    if (tab === 'docs') { body.innerHTML = D.docs.length ? `<div class="gp-list">${D.docs.map((d, i) => `<button class="gp-row" data-d="${i}"><div class="g"><b>${esc(d.type)} ${esc(d.no)}</b><small>${dt(d.date)}${d.kind === 'sale' && d.due ? ' · due ' + dt(d.due) : ''}</small></div>${badge(docStatus(d))}<span class="gp-amt">${inr(d.total)}</span></button>`).join('')}</div>` : `<div class="gp-list gp-empty">No invoices yet.</div>`; body.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => showDoc(D.docs[+b.dataset.d])); }
    if (tab === 'quotes') body.innerHTML = D.quotes.length ? `<div class="gp-list">${D.quotes.map((q) => `<div class="gp-row"><div class="g"><b>Quotation ${esc(q.no)}</b><small>${dt(q.date)}${q.valid ? ' · valid till ' + dt(q.valid) : ''}</small></div>${q.status ? badge(q.status) : ''}<span class="gp-amt">${inr(q.total)}</span></div>`).join('')}</div>` : `<div class="gp-list gp-empty">No quotations yet.</div>`;
    if (tab === 'orders') body.innerHTML = D.orders.length ? `<div class="gp-list">${D.orders.map((o) => `<a class="gp-row" ${o.trk ? `href="track.html?k=${encodeURIComponent(o.trk)}${SRV ? '&s=' + encodeURIComponent(SRV) : ''}"` : ''}><div class="g"><b>Delivery ${esc(o.no)}</b><small>${dt(o.created)} · ${esc(o.drop || '')}</small></div>${badge(o.status)}${o.trk ? ic('chevron-right', 16) : ''}</a>`).join('')}</div>` : `<div class="gp-list gp-empty">No deliveries yet.</div>`;
    if (tab === 'tickets') {
      body.innerHTML = `<form class="gp-form" id="gpF"><b>Raise a request</b><label>Subject<input id="gpS" maxlength="200" placeholder="e.g. UPS showing battery fault" required></label><label>Details<textarea id="gpX" rows="4" placeholder="What happened, where, and the best time to call you"></textarea></label><div><button class="gp-btn pri" type="submit">${ic('send', 16)} Send request</button></div></form>
        ${D.tickets.length ? `<div class="gp-list">${D.tickets.map((t) => `<div class="gp-row"><div class="g"><b>${esc(t.subject)}</b><small>${esc(t.no)} · ${dt(t.created)}</small></div>${badge(t.status)}</div>`).join('')}</div>` : ''}`;
      document.getElementById('gpF').onsubmit = async (e) => { e.preventDefault(); const btn = e.target.querySelector('button'); btn.disabled = true; try { const r = await fetch(API + 'api/portal/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, subject: document.getElementById('gpS').value, details: document.getElementById('gpX').value }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); await load(); tab = 'tickets'; draw(); alertBox('Thank you — your request has been sent. We will contact you soon.'); } catch (x) { btn.disabled = false; alertBox(x.message || 'Could not send'); } };
    }
  }
  function alertBox(t) { const d = document.createElement('div'); d.className = 'gp-ov'; d.innerHTML = `<div class="gp-doc" style="max-width:420px;text-align:center"><p>${esc(t)}</p><button class="gp-btn pri">OK</button></div>`; document.body.appendChild(d); d.querySelector('button').onclick = () => d.remove(); }
  function showDoc(d) {
    const ov = document.createElement('div'); ov.className = 'gp-ov';
    ov.innerHTML = `<div class="gp-doc" role="dialog" aria-label="${esc(d.type)}"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b style="font-size:18px">${esc(D.company.name)}</b><div style="color:#6e6a80;font-size:13px">${esc(D.company.address)}${D.company.gstin ? '<br>GSTIN ' + esc(D.company.gstin) : ''}</div></div><div style="text-align:right"><b style="font-size:18px">${esc(d.type)}</b><div style="font-size:13px">${esc(d.no)}<br>${dt(d.date)}${d.due && d.kind === 'sale' ? '<br>Due ' + dt(d.due) : ''}</div></div></div>
      <p style="margin:16px 0 0">Bill to: <b>${esc(D.customer)}</b></p>
      <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">GST</th><th class="r">Amount</th></tr></thead><tbody>${d.lines.map((l) => { const amt = (l.qty || 0) * (l.rate || 0) * (1 - (l.disc || 0) / 100); return `<tr><td>${esc(l.name)}${l.hsn ? '<br><small style="color:#6e6a80">HSN ' + esc(l.hsn) + '</small>' : ''}</td><td class="r">${esc(l.qty)} ${esc(l.unit)}</td><td class="r">${inr(l.rate)}</td><td class="r">${esc(l.gst)}%</td><td class="r">${inr(amt)}</td></tr>`; }).join('')}</tbody></table>
      <table style="width:auto;margin-left:auto"><tr><td>Taxable</td><td class="r">${inr(d.taxable)}</td></tr><tr><td>GST</td><td class="r">${inr(d.tax)}</td></tr><tr><td><b>Total</b></td><td class="r"><b>${inr(d.total)}</b></td></tr>${d.kind === 'sale' ? `<tr><td>Paid</td><td class="r">${inr(d.paid)}</td></tr><tr><td><b>Balance</b></td><td class="r"><b>${inr(Math.max(0, d.total - d.paid))}</b></td></tr>` : ''}</table>
      ${d.terms ? `<p style="font-size:12.5px;color:#6e6a80;white-space:pre-wrap">${esc(d.terms)}</p>` : ''}<div class="acts"><button class="gp-btn" data-x>Close</button><button class="gp-btn pri" data-p>${ic('printer', 16)} Print / save PDF</button></div></div>`;
    document.body.appendChild(ov); ov.querySelector('[data-x]').onclick = () => ov.remove(); ov.querySelector('[data-p]').onclick = () => window.print(); ov.onmousedown = (e) => { if (e.target === ov) ov.remove(); };
  }
  load();
})();
