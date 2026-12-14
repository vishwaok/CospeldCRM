/* Billing — GST billing & accounting (Vyapar-style). Also hosts the shared GST engine and document editor used by Sales quotes. */
(function () {
  'use strict';
  const { $, $$, esc, uid, inr, fmtDate, ago, avatar, today, round2 } = Cos;
  const L = () => Cos.db.ledger;
  const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];
  const UNITS = ['Nos', 'Pcs', 'Box', 'Kg', 'Gm', 'Ltr', 'Mtr', 'Set', 'Pair', 'Hrs', 'Days', 'Bag', 'Dozen', 'Sqft'];
  const MODES = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Card'];
  const DOC = {
    sale: { label: 'Sale invoice', short: 'Invoice', prefix: 'INV-', stock: -1, party: 'Customer', title: 'TAX INVOICE' },
    estimate: { label: 'Estimate / Quotation', short: 'Estimate', prefix: 'EST-', stock: 0, party: 'Customer', title: 'ESTIMATE' },
    proforma: { label: 'Proforma invoice', short: 'Proforma', prefix: 'PI-', stock: 0, party: 'Customer', title: 'PROFORMA INVOICE' },
    challan: { label: 'Delivery challan', short: 'Challan', prefix: 'DC-', stock: 0, party: 'Customer', title: 'DELIVERY CHALLAN' },
    credit: { label: 'Credit note (sale return)', short: 'Credit note', prefix: 'CN-', stock: 1, party: 'Customer', title: 'CREDIT NOTE' },
    purchase: { label: 'Purchase bill', short: 'Purchase', prefix: 'PUR-', stock: 1, party: 'Supplier', title: 'PURCHASE BILL' },
    debit: { label: 'Debit note (purchase return)', short: 'Debit note', prefix: 'DN-', stock: -1, party: 'Supplier', title: 'DEBIT NOTE' },
    po: { label: 'Purchase order', short: 'PO', prefix: 'PO-', stock: 0, party: 'Supplier', title: 'PURCHASE ORDER' }
  };
  Cos.LEDGER_DOC = DOC;

  /* ================= GST engine ================= */
  Cos.gst = {
    isInter(doc) { const co = Cos.db.meta.company || {}; if (doc.taxMode === 'inter') return true; if (doc.taxMode === 'intra' || doc.taxMode === 'none') return false; const pos = (doc.customer && doc.customer.state) || co.state; return !!(pos && co.state && pos !== co.state); },
    calc(doc) {
      const inter = this.isInter(doc); const none = doc.taxMode === 'none';
      let taxable = 0, cgst = 0, sgst = 0, igst = 0, gross = 0, lineDisc = 0, qty = 0; const slabs = {}; const hsn = {};
      const lines = (doc.lines || []).map((l) => {
        const q = Number(l.qty) || 0, r = Number(l.rate) || 0, g = none ? 0 : Number(l.gst) || 0, d = Number(l.disc) || 0;
        let base = q * r; const disc = base * d / 100; let tx = base - disc;
        if (doc.incl && g) tx = tx / (1 + g / 100);
        const tax = tx * g / 100; const c = inter ? 0 : tax / 2, s = inter ? 0 : tax / 2, ig = inter ? tax : 0;
        gross += base; lineDisc += disc; taxable += tx; cgst += c; sgst += s; igst += ig; qty += q;
        const k = String(g); slabs[k] = slabs[k] || { rate: g, taxable: 0, cgst: 0, sgst: 0, igst: 0 }; slabs[k].taxable += tx; slabs[k].cgst += c; slabs[k].sgst += s; slabs[k].igst += ig;
        const h = l.hsn || '—'; hsn[h + '|' + g] = hsn[h + '|' + g] || { hsn: h, rate: g, qty: 0, taxable: 0, tax: 0 }; hsn[h + '|' + g].qty += q; hsn[h + '|' + g].taxable += tx; hsn[h + '|' + g].tax += tax;
        return Object.assign({}, l, { _taxable: tx, _tax: tax, _amount: tx + tax, _cgst: c, _sgst: s, _igst: ig, _disc: disc });
      });
      const charges = Number(doc.charges) || 0; const disc = Number(doc.discount) || 0;
      const pre = taxable + cgst + sgst + igst + charges - disc;
      const total = doc.noRound ? round2(pre) : Math.round(pre);
      return { lines, inter, none, gross: round2(gross), lineDisc: round2(lineDisc), taxable: round2(taxable), cgst: round2(cgst), sgst: round2(sgst), igst: round2(igst), tax: round2(cgst + sgst + igst), charges, discount: disc, roundOff: round2(total - pre), total, qty, slabs: Object.values(slabs).filter((s) => s.taxable), hsn: Object.values(hsn) };
    }
  };

  /* ================= printable document ================= */
  Cos.INV_CSS = `
  .inv{--ac:#5B3FD1;font:12px/1.45 Inter,Segoe UI,Arial,sans-serif;color:#111827;background:#fff;width:210mm;min-height:297mm;padding:14mm 13mm;box-sizing:border-box;margin:0 auto;position:relative}
  .inv *{box-sizing:border-box}.inv h1{font-size:22px;margin:0;color:var(--ac);letter-spacing:-.01em}.inv .inv-top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:3px solid var(--ac);padding-bottom:12px}
  .inv .biz .bn{font-size:17px;display:block}.inv .biz{max-width:60%}.inv .logo{max-height:56px;max-width:140px;margin-bottom:6px;display:block}.inv .meta{text-align:right}.inv .meta .t{font-size:16px;font-weight:800;color:var(--ac);letter-spacing:.06em}
  .inv .parties{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:14px 0}.inv .box{border:1px solid #e5e7eb;border-radius:6px;padding:10px}.inv .lbl{font-size:10px;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;font-weight:700;margin-bottom:4px}
  .inv table{width:100%;border-collapse:collapse;font-size:11.5px}.inv td.r,.inv th.r{white-space:nowrap}.inv .parties{grid-template-columns:1fr 1fr 1fr!important}.inv th{background:var(--ac);color:#fff;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;padding:7px 6px;text-align:left}.inv td{padding:7px 6px;border-bottom:1px solid #eef0f3;vertical-align:top}.inv .r{text-align:right}.inv .c{text-align:center}
  .inv tbody tr:nth-child(even) td{background:#fafafb}.inv .sum{display:grid;grid-template-columns:1fr 260px;gap:18px;margin-top:12px}.inv .tot div{display:flex;justify-content:space-between;padding:4px 0}.inv .tot .g{border-top:2px solid var(--ac);margin-top:4px;padding-top:8px;font-size:15px;font-weight:800;color:var(--ac)}
  .inv .words{font-style:italic;margin-top:6px}.inv .slab th{background:#f3f4f6;color:#374151}.inv .foot{display:grid;grid-template-columns:1fr 1fr auto;gap:16px;margin-top:18px;align-items:end}.inv .sign{text-align:center;border-top:1px solid #9ca3af;padding-top:6px;min-width:160px}.inv .qr{width:92px;height:92px}
  .inv .stamp{position:absolute;left:30mm;bottom:85mm;border:3px solid #16a34a;color:#16a34a;font-weight:800;font-size:22px;padding:4px 14px;transform:rotate(-14deg);opacity:.75;border-radius:6px;letter-spacing:.1em}
  .inv.classic th{background:#fff;color:#111;border-top:1px solid #111;border-bottom:1px solid #111}.inv.classic .inv-top{border-bottom:1px solid #111}.inv.classic h1,.inv.classic .meta .t{color:#111}.inv.classic td{border-bottom:1px dashed #ddd}.inv.classic tbody tr:nth-child(even) td{background:none}
  .inv.minimal .inv-top{border:0}.inv.minimal th{background:none;color:#6b7280;border-bottom:1px solid #e5e7eb}.inv.minimal .tot .g{border-top:1px solid #111;color:#111}
  .inv.thermal{width:80mm;min-height:0;padding:4mm 3mm;font:11px/1.35 'Courier New',monospace}.inv.thermal .center{text-align:center}.inv.thermal hr{border:0;border-top:1px dashed #000;margin:5px 0}.inv.thermal table td,.inv.thermal table th{padding:2px 0;background:none;color:#000;border:0;font-size:10.5px}
  @media print{@page{size:auto;margin:0}.inv{margin:0;box-shadow:none}}`;

  (function () { const st = document.createElement('style'); st.id = 'inv-css'; st.textContent = Cos.INV_CSS.replace(/@media print\{[^}]*\{[^}]*\}[^}]*\}/, ''); document.head.appendChild(st); })();
  Cos.docHTML = function (doc, opts) {
    opts = opts || {}; const co = Object.assign({}, Cos.db.meta.company || {}, L().business || {}); const t = Cos.gst.calc(doc);
    const tpl = opts.template || doc.template || (L().settings || {}).template || 'modern'; const ac = opts.color || doc.color || (L().settings || {}).color || '#5B3FD1';
    const title = opts.title || (DOC[doc.type] ? DOC[doc.type].title : 'QUOTATION');
    const qr = opts.qr || '';
    if (tpl === 'thermal') {
      return `<div class="inv thermal" style="--ac:${ac}"><div class="center"><b style="font-size:14px">${esc(co.name || '')}</b><br>${esc(co.address || '')}<br>${co.phone ? 'Ph: ' + esc(co.phone) + '<br>' : ''}${co.gstin ? 'GSTIN: ' + esc(co.gstin) : ''}</div><hr><div class="center"><b>${esc(title)}</b></div>
        <div>No: ${esc(doc.no)}  Date: ${esc(fmtDate(doc.date))}</div><div>To: ${esc(doc.customer.name || 'Cash')}</div><hr>
        <table><tr><th style="text-align:left">Item</th><th>Qty</th><th style="text-align:right">Amt</th></tr>${t.lines.filter((l) => l.name).map((l) => `<tr><td>${esc(l.name)}<br><small>${l.qty} x ${Number(l.rate).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})} @${l.gst}%</small></td><td style="text-align:center">${l.qty}</td><td style="text-align:right">${l._amount.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>`).join('')}</table><hr>
        <div style="display:flex;justify-content:space-between"><span>Taxable</span><span>${t.taxable.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>${t.inter ? `<div style="display:flex;justify-content:space-between"><span>IGST</span><span>${t.igst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>` : `<div style="display:flex;justify-content:space-between"><span>CGST</span><span>${t.cgst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div><div style="display:flex;justify-content:space-between"><span>SGST</span><span>${t.sgst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>`}
        <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:14px"><span>TOTAL</span><span>₹${t.total.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div><hr><div class="center">${qr ? `<img class="qr" src="${qr}" style="width:90px;height:90px"><br>` : ''}Thank you! Visit again.</div></div>`;
    }
    const paid = Number(doc.paid) || 0;
    return `<div class="inv ${tpl}" style="--ac:${ac}">${doc.type === 'sale' && paid >= t.total && t.total > 0 ? '<div class="stamp">PAID</div>' : ''}
      <div class="inv-top"><div class="biz">${co.logo ? `<img class="logo" src="${co.logo}">` : ''}<b class="bn">${esc(co.name || 'Your Business')}</b><div>${esc(co.address || '')}</div><div>${[co.phone && 'Ph: ' + co.phone, co.email].filter(Boolean).map(esc).join(' · ')}</div>${co.gstin ? `<div><b>GSTIN:</b> ${esc(co.gstin)}</div>` : ''}<div><b>State:</b> ${esc(co.state || '')}</div></div>
        <div class="meta"><div class="t">${esc(title)}</div><div style="font-size:15px;font-weight:700;margin-top:4px">${esc(doc.no)}</div><div>Date: ${esc(fmtDate(doc.date))}</div>${doc.due ? `<div>Due: ${esc(fmtDate(doc.due))}</div>` : ''}${doc.valid ? `<div>Valid till: ${esc(fmtDate(doc.valid))}</div>` : ''}${doc.ref ? `<div>Ref: ${esc(doc.ref)}</div>` : ''}</div></div>
      <div class="parties"><div class="box"><div class="lbl">Bill from</div><b style="font-size:13.5px">${esc(co.name || '')}</b><div>${esc(co.address || '')}</div>${co.phone ? `<div>Ph: ${esc(co.phone)}</div>` : ''}${co.gstin ? `<div><b>GSTIN:</b> ${esc(co.gstin)}</div>` : ''}<div><b>State:</b> ${esc(co.state || '')}</div></div><div class="box"><div class="lbl">${DOC[doc.type] && DOC[doc.type].party === 'Supplier' ? 'Supplier' : 'Bill to'}</div><b style="font-size:13.5px">${esc(doc.customer.name || '—')}</b><div>${esc(doc.customer.address || '')}</div>${doc.customer.ship && doc.customer.ship !== doc.customer.address ? `<div><b>Deliver to:</b> ${esc(doc.customer.ship)}</div>` : ''}${doc.customer.phone ? `<div>Ph: ${esc(doc.customer.phone)}</div>` : ''}${doc.customer.gstin ? `<div><b>GSTIN:</b> ${esc(doc.customer.gstin)}</div>` : ''}</div>
        <div class="box"><div class="lbl">Supply details</div><div><b>Place of supply:</b> ${esc(doc.customer.state || co.state || '')}</div><div><b>Tax type:</b> ${t.none ? 'Non-GST' : t.inter ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)'}</div>${doc.incl ? '<div>Rates are inclusive of tax</div>' : ''}${doc.mode ? `<div><b>Payment:</b> ${esc(doc.mode)}</div>` : ''}</div></div>
      <table><thead><tr><th style="width:28px">#</th><th>Item / description</th><th>HSN/SAC</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Disc</th><th class="r">Taxable</th><th class="r">GST</th><th class="r">Amount</th></tr></thead>
        <tbody>${t.lines.filter((l) => l.name).map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(l.name)}</b>${l.desc ? `<div style="color:#6b7280">${esc(l.desc)}</div>` : ''}</td><td>${esc(l.hsn || '')}</td><td class="r">${l.qty} ${esc(l.unit || '')}</td><td class="r">${Number(l.rate).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td><td class="r">${l.disc ? l.disc + '%' : '—'}</td><td class="r">${l._taxable.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td><td class="r">${t.none ? '—' : l.gst + '%'}<div style="color:#6b7280;font-size:10px">${l._tax.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</div></td><td class="r"><b>${l._amount.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></td></tr>`).join('')}</tbody></table>
      <div class="sum"><div>${t.slabs.length && !t.none ? `<table class="slab"><thead><tr><th>GST %</th><th class="r">Taxable</th>${t.inter ? '<th class="r">IGST</th>' : '<th class="r">CGST</th><th class="r">SGST</th>'}<th class="r">Total tax</th></tr></thead><tbody>${t.slabs.map((s) => `<tr><td>${s.rate}%</td><td class="r">${s.taxable.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>${t.inter ? `<td class="r">${s.igst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>` : `<td class="r">${s.cgst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td><td class="r">${s.sgst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>`}<td class="r">${(s.cgst + s.sgst + s.igst).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>`).join('')}</tbody></table>` : ''}
          <div class="words"><b>Amount in words:</b> ${esc(Cos.numberToWords(t.total))}</div>
          ${doc.notes ? `<div style="margin-top:10px"><div class="lbl">Notes</div>${esc(doc.notes).replace(/\n/g, '<br>')}</div>` : ''}</div>
        <div class="tot"><div><span>Sub total</span><span>${t.gross.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>${t.lineDisc ? `<div><span>Item discount</span><span>− ${t.lineDisc.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>` : ''}<div><span>Taxable value</span><span>${t.taxable.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>
          ${t.none ? '' : t.inter ? `<div><span>IGST</span><span>${t.igst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>` : `<div><span>CGST</span><span>${t.cgst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div><div><span>SGST</span><span>${t.sgst.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>`}
          ${t.charges ? `<div><span>${esc(doc.chargesLabel || 'Shipping / other')}</span><span>${t.charges.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>` : ''}${t.discount ? `<div><span>Discount</span><span>− ${t.discount.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>` : ''}${t.roundOff ? `<div><span>Round off</span><span>${t.roundOff.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div>` : ''}
          <div class="g"><span>Grand total</span><span>₹ ${t.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span></div>
          ${doc.type === 'sale' || doc.type === 'purchase' ? `<div><span>Paid</span><span>${paid.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></div><div><b>Balance due</b><b>${Math.max(0, t.total - paid).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}</b></div>` : ''}</div></div>
      <div class="foot"><div>${doc.terms ? `<div class="lbl">Terms & conditions</div><div style="font-size:11px;color:#374151">${esc(doc.terms).replace(/\n/g, '<br>')}</div>` : ''}${co.bank ? `<div style="margin-top:8px"><div class="lbl">Bank details</div><div style="font-size:11px">${esc(co.bank).replace(/\n/g, '<br>')}</div></div>` : ''}</div>
        <div>${qr ? `<div class="lbl">Scan to pay (UPI)</div><img class="qr" src="${qr}"><div style="font-size:10px">${esc(co.upi || '')}</div>` : ''}</div>
        <div class="sign">${co.signature ? `<img src="${co.signature}" style="max-height:44px;display:block;margin:0 auto 4px">` : '<div style="height:40px"></div>'}For ${esc(co.name || '')}<br><span style="font-size:10px;color:#6b7280">Authorised signatory</span></div></div></div>`;
  };

  /* UPI QR — uses a QR library from CDN when online; skipped silently offline */
  let qrLib = null;
  Cos.upiQR = function (amount, note) {
    const co = Object.assign({}, Cos.db.meta.company || {}, L().business || {}); if (!co.upi) return Promise.resolve('');
    const url = `upi://pay?pa=${encodeURIComponent(co.upi)}&pn=${encodeURIComponent(co.name || '')}&am=${Number(amount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note || '')}`;
    const make = () => { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); return q.createDataURL(4, 2); } catch (e) { return ''; } };
    if (window.qrcode) return Promise.resolve(make());
    if (!qrLib) qrLib = new Promise((res) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); setTimeout(() => res(!!window.qrcode), 5000); });
    return qrLib.then((ok) => (ok && window.qrcode ? make() : ''));
  };

  /* ================= shared document editor ================= */
  Cos.docEditor = function (ctx, cfg) {
    const doc = JSON.parse(JSON.stringify(cfg.doc)); const isLedger = cfg.app === 'ledger';
    const items = L().items || []; const co = Cos.db.meta.company || {};
    doc.template = doc.template || (L().settings || {}).template || 'modern'; doc.color = doc.color || (L().settings || {}).color || '#5B3FD1';
    ctx.el.classList.add('flush');
    ctx.actions(`<button class="btn" id="dPrint">${icon('printer')}<span class="lbl">Print / PDF</span></button><button class="btn" id="dShare">${icon('share-2')}<span class="lbl">Share</span></button><button class="btn primary" id="dSave">${icon('save')}<span class="lbl">Save</span></button><button class="icon-btn" id="dMore">${icon('more-vertical')}</button>`);
    ctx.el.innerHTML = `<div class="doc-ed">
      <div class="de-form">
        <div class="card"><div class="card-h"><h3 class="row" style="gap:8px">${icon('user', 18)} ${esc(isLedger ? DOC[doc.type].party : 'Customer')}</h3>${isLedger || cfg.statuses ? `<select class="select sm" id="dStatus" style="width:auto">${(cfg.statuses || []).map((s) => `<option ${doc.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}</div>
          <div class="form-grid"><label class="field wide"><span>Name</span><input class="input" id="cName" list="custList" value="${esc(doc.customer.name)}" placeholder="Start typing to pick a saved party"><datalist id="custList">${cfg.customers.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist></label>
            <label class="field"><span>Phone</span><input class="input" id="cPhone" value="${esc(doc.customer.phone || '')}"></label><label class="field"><span>GSTIN</span><input class="input" id="cGst" maxlength="15" value="${esc(doc.customer.gstin || '')}" placeholder="Optional"></label>
            <label class="field wide"><span>Address</span><input class="input" id="cAddr" value="${esc(doc.customer.address || '')}"></label>${cfg.noShip ? '' : `<label class="field wide"><span>Delivery address</span><input class="input" id="cShip" value="${esc(doc.customer.ship || '')}" placeholder="Same as address — fill only if goods go somewhere else"></label>`}
            <label class="field"><span>Place of supply (state)</span><select class="select" id="cState">${Cos.STATES.map((s) => `<option ${s === (doc.customer.state || co.state) ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
            <label class="field"><span>GST mode</span><select class="select" id="tMode"><option value="auto" ${!doc.taxMode || doc.taxMode === 'auto' ? 'selected' : ''}>Auto from state</option><option value="intra" ${doc.taxMode === 'intra' ? 'selected' : ''}>Intra-state (CGST + SGST)</option><option value="inter" ${doc.taxMode === 'inter' ? 'selected' : ''}>Inter-state (IGST)</option><option value="none" ${doc.taxMode === 'none' ? 'selected' : ''}>Non-GST / Bill of supply</option></select></label></div></div>
        <div class="card"><div class="card-h"><h3 class="row" style="gap:8px">${icon('file-text', 18)} ${esc(cfg.kind)} details</h3><span class="chip brand" id="taxBadge"></span></div>
          <div class="form-grid three"><label class="field"><span>Number</span><input class="input" id="dNo" value="${esc(doc.no)}"></label><label class="field"><span>Date</span><input class="input" type="date" id="dDate" value="${esc(doc.date)}"></label>
            ${cfg.kind === 'Quotation' || doc.type === 'estimate' || doc.type === 'proforma' ? `<label class="field"><span>Valid till</span><input class="input" type="date" id="dValid" value="${esc(doc.valid || '')}"></label>` : `<label class="field"><span>Due date</span><input class="input" type="date" id="dDue" value="${esc(doc.due || '')}"></label>`}
            <label class="field"><span>Reference / PO no.</span><input class="input" id="dRef" value="${esc(doc.ref || '')}"></label><label class="field row" style="display:flex;align-self:end;height:42px"><input type="checkbox" id="dIncl" ${doc.incl ? 'checked' : ''}><span style="color:var(--text);font-size:13.5px">Rates include GST</span></label><label class="field row" style="display:flex;align-self:end;height:42px"><input type="checkbox" id="dRound" ${doc.noRound ? '' : 'checked'}><span style="color:var(--text);font-size:13.5px">Round off total</span></label></div></div>
        <div class="card"><div class="card-h"><h3 class="row" style="gap:8px">${icon('package', 18)} Items <span class="chip fill" id="lnCount"></span></h3><div class="row" style="gap:6px"><button class="btn sm" id="scan">${icon('search', 14)} Pick from catalogue</button></div></div>
          <div class="lines-wrap"><table class="lines"><thead><tr><th>Item</th><th>HSN</th><th>Qty</th><th>Unit</th><th>Rate ₹</th><th>Disc %</th><th>GST %</th><th class="right">Amount</th><th></th></tr></thead><tbody id="lines"></tbody></table></div>
          <datalist id="itemList">${items.map((i) => `<option value="${esc(i.name)}">${esc(i.hsn || '')} · ₹${i.price}</option>`).join('')}</datalist>
          <button class="btn sm mt-8" id="addLine">${icon('plus', 14)} Add item</button>
          <div class="form-grid three mt-16"><label class="field"><span>Shipping / other charges ₹</span><input class="input" type="number" id="dChg" value="${doc.charges || ''}"></label><label class="field"><span>Discount on total ₹</span><input class="input" type="number" id="dDisc" value="${doc.discount || ''}"></label>
            ${isLedger && (doc.type === 'sale' || doc.type === 'purchase') ? `<label class="field"><span>Amount ${doc.type === 'sale' ? 'received' : 'paid'} ₹</span><input class="input" type="number" id="dPaid" value="${doc.paid || ''}"></label>` : '<span></span>'}</div>
          ${isLedger && (doc.type === 'sale' || doc.type === 'purchase') ? `<div class="row wrap mt-16" style="gap:8px"><div class="seg" id="paySeg"><button data-p="paid">${icon('check', 14)} Paid</button><button data-p="partial">Partial</button><button data-p="unpaid">Unpaid</button></div><select class="select sm" id="dMode" style="width:auto">${MODES.map((m) => `<option ${doc.mode === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>` : ''}
        </div>
        <div class="card"><div class="form-grid"><label class="field"><span>Notes</span><textarea class="textarea" id="dNotes">${esc(doc.notes || '')}</textarea></label><label class="field"><span>Terms & conditions</span><textarea class="textarea" id="dTerms">${esc(doc.terms || '')}</textarea></label></div></div>
        <div class="de-total card glass"><div><span class="xs muted">Taxable</span><b id="tTax">0</b></div><div id="tGstBox"></div><div><span class="xs muted">Grand total</span><b class="big" id="tTot">0</b></div></div>
      </div>
      <div class="de-prev"><div class="prev-bar"><div class="seg" id="tplSeg">${[['modern', 'A4 Modern'], ['classic', 'Classic'], ['minimal', 'Minimal'], ['thermal', 'Thermal 80mm']].map(([k, l]) => `<button data-tpl="${k}" class="${doc.template === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="row" style="gap:5px">${['#5B3FD1', '#2F6BFF', '#00A884', '#E11D48', '#F97316', '#111827'].map((c) => `<button class="swatch sm ${doc.color === c ? 'on' : ''}" data-col="${c}" style="background:${c}"></button>`).join('')}</div><div class="row" style="gap:2px"><button class="icon-btn" id="zOut">${icon('zoom-out', 16)}</button><span class="xs muted" id="zl">70%</span><button class="icon-btn" id="zIn">${icon('zoom-in', 16)}</button></div></div>
        <div class="prev-scroll"><div class="prev-fit" id="pfit"><div class="prev-paper" id="paper"></div></div></div></div></div>`;
    const lnBody = $('#lines', ctx.el); let zoom = innerWidth < 1300 ? 0.55 : 0.7; let qr = '';
    const drawLines = () => {
      lnBody.innerHTML = doc.lines.map((l, i) => `<tr data-i="${i}"><td><input class="input sm" data-f="name" list="itemList" value="${esc(l.name)}" placeholder="Item name"><input class="input sm mt-4 desc" data-f="desc" value="${esc(l.desc || '')}" placeholder="Description (optional)"></td><td><input class="input sm" data-f="hsn" value="${esc(l.hsn || '')}" style="width:80px"></td><td><input class="input sm" type="number" data-f="qty" value="${l.qty}" style="width:70px"></td><td><select class="select sm" data-f="unit" style="width:78px">${UNITS.map((u) => `<option ${u === l.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></td><td><input class="input sm" type="number" data-f="rate" value="${l.rate}" style="width:100px"></td><td><input class="input sm" type="number" data-f="disc" value="${l.disc || 0}" style="width:64px"></td><td><select class="select sm" data-f="gst" style="width:74px">${GST_RATES.map((g) => `<option value="${g}" ${Number(l.gst) === g ? 'selected' : ''}>${g}%</option>`).join('')}</select></td><td class="right num"><b data-amt="${i}"></b></td><td><button class="icon-btn" data-del="${i}">${icon('trash-2', 15)}</button></td></tr>`).join('');
      $('#lnCount', ctx.el).textContent = doc.lines.filter((l) => l.name).length + ' items';
      update();
    };
    const update = Cos.debounce(async () => {
      readHeader(); const t = Cos.gst.calc(doc);
      t.lines.forEach((l, i) => { const b = $(`[data-amt="${i}"]`, ctx.el); if (b) b.textContent = inr(l._amount); });
      $('#tTax', ctx.el).textContent = inr(t.taxable); $('#tTot', ctx.el).textContent = inr(t.total);
      $('#tGstBox', ctx.el).innerHTML = t.none ? '<span class="xs muted">GST</span><b>Non-GST</b>' : t.inter ? `<span class="xs muted">IGST</span><b>${inr(t.igst)}</b>` : `<span class="xs muted">CGST + SGST</span><b>${inr(t.cgst)} + ${inr(t.sgst)}</b>`;
      $('#taxBadge', ctx.el).textContent = t.none ? 'Non-GST' : t.inter ? 'IGST · inter-state' : 'CGST + SGST · intra-state';
      if (isLedger && $('#paySeg', ctx.el)) { const p = Number(doc.paid) || 0; $$('#paySeg button', ctx.el).forEach((b) => b.classList.toggle('on', b.dataset.p === (p >= t.total && t.total > 0 ? 'paid' : p > 0 ? 'partial' : 'unpaid'))); }
      const co2 = Object.assign({}, Cos.db.meta.company, L().business || {});
      if (co2.upi && (doc.type === 'sale' || cfg.kind === 'Quotation')) qr = await Cos.upiQR(t.total, doc.no);
      $('#paper', ctx.el).innerHTML = Cos.docHTML(doc, { title: cfg.kind === 'Quotation' ? 'QUOTATION' : null, qr });
      const pp = $('#paper', ctx.el); pp.style.transform = `scale(${zoom})`; const pf = $('#pfit', ctx.el); pf.style.width = pp.offsetWidth * zoom + 'px'; pf.style.height = pp.offsetHeight * zoom + 'px'; $('#lnCount', ctx.el).textContent = doc.lines.filter((l) => l.name).length + ' items'; $('#zl', ctx.el).textContent = Math.round(zoom * 100) + '%';
    }, 120);
    const readHeader = () => {
      doc.customer = { name: $('#cName').value.trim(), phone: $('#cPhone').value.trim(), gstin: $('#cGst').value.trim().toUpperCase(), address: $('#cAddr').value.trim(), ship: $('#cShip') ? $('#cShip').value.trim() : (doc.customer.ship || ''), state: $('#cState').value, email: doc.customer.email || '' };
      doc.taxMode = $('#tMode').value; doc.no = $('#dNo').value.trim(); doc.date = $('#dDate').value; if ($('#dValid')) doc.valid = $('#dValid').value; if ($('#dDue')) doc.due = $('#dDue').value;
      doc.ref = $('#dRef').value.trim(); doc.incl = $('#dIncl').checked; doc.noRound = !$('#dRound').checked; doc.charges = Number($('#dChg').value) || 0; doc.discount = Number($('#dDisc').value) || 0;
      if ($('#dPaid')) doc.paid = Number($('#dPaid').value) || 0; if ($('#dMode')) doc.mode = $('#dMode').value; doc.notes = $('#dNotes').value; doc.terms = $('#dTerms').value; if ($('#dStatus')) doc.status = $('#dStatus').value;
    };
    lnBody.addEventListener('input', (e) => {
      const tr = e.target.closest('tr'); const f = e.target.dataset.f; if (!tr || !f) return; const l = doc.lines[+tr.dataset.i];
      l[f] = ['qty', 'rate', 'disc', 'gst'].includes(f) ? Number(e.target.value) || 0 : e.target.value;
      if (f === 'name') { const it = items.find((x) => x.name.toLowerCase() === e.target.value.trim().toLowerCase()); if (it) { const price = isLedger && (doc.type === 'purchase' || doc.type === 'po' || doc.type === 'debit') ? (it.cost || it.price) : it.price; Object.assign(l, { item: it.id, hsn: it.hsn, unit: it.unit, rate: price, gst: it.gst }); tr.querySelector('[data-f="hsn"]').value = it.hsn || ''; tr.querySelector('[data-f="unit"]').value = it.unit; tr.querySelector('[data-f="rate"]').value = price; tr.querySelector('[data-f="gst"]').value = it.gst; if (isLedger && doc.type === 'sale' && it.type !== 'service' && it.stock <= 0) Cos.toast(it.name + ' is out of stock', 'alert-triangle', 'error'); } }
      update();
    });
    lnBody.addEventListener('change', (e) => { const tr = e.target.closest('tr'); const f = e.target.dataset.f; if (tr && f && e.target.tagName === 'SELECT') { doc.lines[+tr.dataset.i][f] = f === 'gst' ? Number(e.target.value) : e.target.value; update(); } });
    lnBody.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; doc.lines.splice(+b.dataset.del, 1); if (!doc.lines.length) doc.lines.push({ name: '', qty: 1, unit: 'Nos', rate: 0, gst: 18, disc: 0 }); drawLines(); });
    $('#addLine').onclick = () => { doc.lines.push({ name: '', hsn: '', qty: 1, unit: 'Nos', rate: 0, gst: 18, disc: 0 }); drawLines(); const ins = $$('[data-f="name"]', ctx.el); ins[ins.length - 1].focus(); };
    $('#scan').onclick = () => {
      Cos.modal({ title: 'Pick items', size: 'wide', foot: false, body: `<div class="input-group mb-16">${icon('search', 16)}<input class="input" id="pq" placeholder="Search items or HSN"></div><div class="pick-list" id="pl"></div>`, onOpen: (m, close) => {
        const draw = () => { const q = $('#pq', m).value.toLowerCase(); $('#pl', m).innerHTML = items.filter((i) => (i.name + i.hsn).toLowerCase().includes(q)).map((i) => `<button class="pick" data-id="${i.id}"><span class="acc-ic" style="background:${Cos.colorFor(i.name)}">${icon('package', 15)}</span><span class="grow"><b>${esc(i.name)}</b><span class="xs muted">HSN ${esc(i.hsn || '—')} · GST ${i.gst}% · ${i.type === 'service' ? 'Service' : 'Stock ' + i.stock}</span></span><b class="num">${inr(i.price)}</b>${icon('plus-circle', 18)}</button>`).join('') || '<p class="muted">No items. Add items in Billing → Items.</p>'; $$('.pick', m).forEach((b) => b.onclick = () => { const it = items.find((x) => x.id === b.dataset.id); const empty = doc.lines.findIndex((l) => !l.name); const ln = { item: it.id, name: it.name, hsn: it.hsn, qty: 1, unit: it.unit, rate: it.price, gst: it.gst, disc: 0 }; if (empty >= 0) doc.lines[empty] = ln; else doc.lines.push(ln); drawLines(); b.classList.add('added'); Cos.toast(it.name + ' added'); }); };
        $('#pq', m).oninput = draw; draw(); } });
    };
    $('#cName').addEventListener('change', () => { const c = cfg.customers.find((x) => x.name.toLowerCase() === $('#cName').value.trim().toLowerCase()); if (c) { $('#cPhone').value = c.phone || ''; $('#cGst').value = c.gstin || ''; $('#cAddr').value = c.address || ''; if ($('#cShip')) $('#cShip').value = c.ship || ''; if (c.state) $('#cState').value = c.state; doc.customer.email = c.email || ''; } update(); });
    $('#cGst').addEventListener('input', (e) => { const g = e.target.value.trim(); if (g.length >= 2) { const st = STATE_CODES[g.slice(0, 2)]; if (st) $('#cState').value = st; } update(); });
    $$('.de-form input, .de-form select, .de-form textarea', ctx.el).forEach((el) => { if (!el.closest('#lines')) el.addEventListener('input', update); if (el.tagName === 'SELECT') el.addEventListener('change', update); });
    if ($('#paySeg', ctx.el)) $$('#paySeg button', ctx.el).forEach((b) => b.onclick = () => { const t = Cos.gst.calc(doc); $('#dPaid').value = b.dataset.p === 'paid' ? t.total : b.dataset.p === 'unpaid' ? 0 : Math.round(t.total / 2); update(); });
    $$('#tplSeg button', ctx.el).forEach((b) => b.onclick = () => { doc.template = b.dataset.tpl; $$('#tplSeg button', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); update(); });
    $$('[data-col]', ctx.el).forEach((b) => b.onclick = () => { doc.color = b.dataset.col; $$('[data-col]', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); update(); });
    $('#zIn').onclick = () => { zoom = Math.min(1.4, zoom + 0.1); update(); }; $('#zOut').onclick = () => { zoom = Math.max(0.3, zoom - 0.1); update(); };
    const save = (silent) => { readHeader(); if (!doc.customer.name) { Cos.toast('Add a customer name', null, 'error'); return false; } doc.lines = doc.lines.filter((l) => l.name || doc.lines.length === 1); const t = Cos.gst.calc(doc); doc.total = t.total; doc.taxable = t.taxable; doc.tax = t.tax; doc.updated = Date.now(); cfg.onSave(doc); Object.assign(cfg.doc, doc); if (!silent) Cos.toast(cfg.kind + ' saved'); return true; };
    $('#dSave').onclick = () => save();
    const printIt = () => { readHeader(); Cos.printHTML(Cos.docHTML(doc, { title: cfg.kind === 'Quotation' ? 'QUOTATION' : null, qr }), doc.no, Cos.INV_CSS); };
    $('#dPrint').onclick = printIt;
    $('#dShare').onclick = (e) => { readHeader(); const t = Cos.gst.calc(doc); const co2 = Cos.db.meta.company || {}; const msg = `Hello ${doc.customer.name},\n\nPlease find ${cfg.kind.toLowerCase()} ${doc.no} dated ${fmtDate(doc.date)} for ${inr(t.total)}.\n\nThank you,\n${co2.name || ''}`;
      Cos.menu(e.currentTarget, [{ label: 'WhatsApp message', icon: 'message-circle', run: () => window.open('https://wa.me/' + (doc.customer.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1') + '?text=' + encodeURIComponent(msg), '_blank') }, { label: 'Email', icon: 'mail', run: () => (location.href = `mailto:${doc.customer.email || ''}?subject=${encodeURIComponent(cfg.kind + ' ' + doc.no)}&body=${encodeURIComponent(msg)}`) }, { label: 'Copy summary', icon: 'copy', run: () => { navigator.clipboard.writeText(msg); Cos.toast('Copied'); } }, { label: 'Download as HTML file', icon: 'download', run: () => Cos.download(new Blob([`<!doctype html><meta charset="utf-8"><title>${esc(doc.no)}</title><style>body{background:#eee;padding:20px}${Cos.INV_CSS}</style>${Cos.docHTML(doc, { qr })}`], { type: 'text/html' }), doc.no + '.html') }, { label: 'Save as Word (.docx)', icon: 'file-text', run: () => Cos.htmlToDocx && Cos.download(Cos.htmlToDocx(Cos.docHTML(doc, {})), doc.no + '.docx') }], { right: true }); };
    $('#dMore').onclick = (e) => Cos.menu(e.currentTarget, [...(cfg.extraActions || []).map((a) => ({ label: a.label, icon: a.icon, run: () => { if (save(true)) a.run(doc); } })), { label: 'Duplicate', icon: 'copy', run: () => { const c = JSON.parse(JSON.stringify(doc)); c.id = null; c.no = c.no + '-copy'; cfg.doc = c; Object.assign(doc, c); Cos.toast('Duplicated — edit and save'); } }, cfg.onDelete ? '-' : null, cfg.onDelete ? { label: 'Delete', icon: 'trash-2', danger: true, run: () => cfg.onDelete(doc) } : null].filter(Boolean), { right: true });
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } if ((e.ctrlKey || e.metaKey) && e.key === 'p') { e.preventDefault(); printIt(); } };
    document.addEventListener('keydown', onKey); Cos.cleanup = () => { document.removeEventListener('keydown', onKey); ctx.el.classList.remove('flush'); };
    drawLines();
  };
  /* ---------- one customer list for CRM, billing and delivery ---------- */
  Cos.customers = function () {
    const out = new Map(); const norm = (n) => String(n || '').trim().toLowerCase();
    const add = (c) => { if (!c.name) return; const p = out.get(norm(c.name)); if (!p) out.set(norm(c.name), c); else Object.keys(c).forEach((f) => { if ((p[f] == null || p[f] === '') && c[f] != null && c[f] !== '') p[f] = c[f]; }); };
    ((Cos.db.ledger || {}).parties || []).filter((p) => p.kind !== 'supplier').forEach((p) => add({ name: p.name, phone: p.phone || '', gstin: p.gstin || '', state: p.state, address: p.address || '', ship: p.ship || '', email: p.email || '', lat: p.lat, lng: p.lng, llFor: p.llFor }));
    ((Cos.db.orbit || {}).accounts || []).forEach((a) => add({ name: a.name, phone: a.phone || '', gstin: a.gstin || '', state: a.state, address: [a.address, a.city].filter(Boolean).join(', '), ship: a.ship || '', email: a.email || '', lat: a.lat, lng: a.lng, llFor: a.llFor, id: a.id }));
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  };
  Cos.customerByName = (name) => Cos.customers().find((c) => c.name.trim().toLowerCase() === String(name || '').trim().toLowerCase());
  Cos.customerSetLL = function (name, lat, lng, addr) {
    const k = String(name || '').trim().toLowerCase(); if (!k || lat == null) return;
    ((Cos.db.ledger || {}).parties || []).concat((Cos.db.orbit || {}).accounts || []).forEach((p) => { if (String(p.name || '').trim().toLowerCase() === k) { p.lat = lat; p.lng = lng; p.llFor = addr || ''; } });
  };
  Cos.deliveryOf = function (doc) { if (!doc || !doc.delivery || !Cos.dashOrders) return null; try { return Cos.dashOrders().find((o) => o.id === doc.delivery) || null; } catch (e) { return null; } };
  Cos.deliveryChip = function (doc) { const o = Cos.deliveryOf(doc); if (!o) return ''; const c = o.status === 'Delivered' ? 'success' : ['Failed', 'Cancelled', 'Rejected'].includes(o.status) ? 'danger' : 'info'; return ` <span class="chip ${c}" title="Delivery ${esc(o.no)}">${icon('truck', 12)} ${esc(o.status)}</span>`; };
  Cos.deliverDoc = function (doc, after) {
    if (!Cos.dashNew) return Cos.toast('Delivery is not available for your login', null, 'error');
    const c = doc.customer || {}; if (!c.name) return Cos.toast('Add a customer first', null, 'error');
    const dir = Cos.customerByName(c.name) || {}; const t = Cos.gst.calc(doc);
    const bal = doc.type === 'sale' ? Math.max(0, t.total - (doc.paid || 0)) : 0;
    const drop = c.ship || c.address || dir.ship || dir.address || '';
    const known = dir.lat != null && (dir.llFor ? dir.llFor === drop : drop === (dir.ship || dir.address));
    Cos.dashNew({ customer: c.name, phone: c.phone || dir.phone || '', drop, dropLat: known ? dir.lat : null, dropLng: known ? dir.lng : null,
      items: (doc.lines || []).filter((l) => l.name).map((l) => l.qty + ' × ' + l.name).join(', ').slice(0, 300), value: t.total, cod: bal, inv: doc.no, amount: t.total, pay: bal > 0 ? 'Cash on delivery' : 'Prepaid', ref: doc.no,
      hint: drop ? '' : 'This customer has no address saved. Type it below — it is remembered for next time.',
      onBooked: (ord) => { const real = ((Cos.db.ledger || {}).docs || []).find((x) => x.id === doc.id) || ((Cos.db.orbit || {}).quotes || []).find((x) => x.id === doc.id); if (real) real.delivery = ord.id; doc.delivery = ord.id;
        if (!c.ship && !c.address && ord.drop) { const p = ((Cos.db.ledger || {}).parties || []).find((x) => x.name === c.name); if (p && !p.address) p.address = ord.drop; const a = ((Cos.db.orbit || {}).accounts || []).find((x) => x.name === c.name); if (a && !a.address) a.address = ord.drop; }
        Cos.save(); if (after) after(ord); } });
  };
  Cos.ledgerNew = function (type, customer, lines) { const co = Cos.db.meta.company || {}; const c = { id: null, type, no: nextNo(type), date: today(), due: new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10), customer: Object.assign({ name: '', state: co.state }, customer || {}), lines: lines && lines.length ? lines : [{ name: '', hsn: '', qty: 1, unit: 'Nos', rate: 0, gst: 18, disc: 0 }], taxMode: 'auto', terms: (L().settings || {}).terms || '', notes: '', paid: 0, mode: 'Cash', owner: (Cos.user() || {}).id }; sessionStorage.setItem('cos.draftdoc', JSON.stringify(c)); Cos.go('#/ledger/invoice/new?type=' + type + '&draft=1'); };
  const STATE_CODES = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh' };
  Cos.STATE_CODES = STATE_CODES;

  /* ================= data helpers ================= */
  function ensure(db) {
    const l = db.ledger; for (const k of ['items', 'parties', 'docs', 'payments', 'expenses', 'accounts', 'adjust']) if (!Array.isArray(l[k])) l[k] = [];
    if (!l.seq) l.seq = {}; if (!l.settings) l.settings = { template: 'modern', color: '#5B3FD1', terms: 'Goods once sold will not be taken back.\nInterest @18% p.a. on overdue payments.\nSubject to local jurisdiction.' };
    if (!l.business) l.business = {}; if (!l.expenseCats) l.expenseCats = ['Rent', 'Salary', 'Electricity', 'Transport', 'Internet & Phone', 'Office supplies', 'Repairs', 'Marketing', 'Travel', 'Other'];
    if (!l.accounts.length) l.accounts.push({ id: 'cash', name: 'Cash in hand', type: 'cash', opening: 0 }, { id: 'bank1', name: 'Current account', type: 'bank', opening: 0, bank: '' });
  }
  const nextNo = (type) => { const l = L(); const n = (l.seq[type] || 0) + 1; return ((l.settings.prefix || {})[type] || DOC[type].prefix) + String(n).padStart(4, '0'); };
  const partyOf = (name) => L().parties.find((p) => p.name.toLowerCase() === String(name || '').toLowerCase());
  function applyStock(doc, sign) { const k = DOC[doc.type] ? DOC[doc.type].stock : 0; if (!k) return; for (const ln of doc.lines || []) { const it = L().items.find((i) => i.id === ln.item || i.name.toLowerCase() === String(ln.name).toLowerCase()); if (it && it.type !== 'service') it.stock = round2((Number(it.stock) || 0) + k * sign * (Number(ln.qty) || 0)); } }
  /* one-call sale used by Counter (locked billing) and Delivery (cash on delivery) */
  Cos.ledgerQuickSale = function (d) {
    const l = L(); if (!l.docs) Cos.apps.ledger.init(Cos.db);
    const doc = Object.assign({ type: 'sale', date: today(), due: today(), customer: { name: 'Walk-in customer', state: (Cos.db.meta.company || {}).state }, lines: [], taxMode: 'auto', terms: (l.settings || {}).terms || '', notes: '', paid: 0, mode: 'Cash', owner: (Cos.user() || {}).id }, d);
    doc.no = nextNo('sale'); doc.id = uid('dc'); doc.created = Date.now();
    const t = Cos.gst.calc(doc); doc.total = t.total; doc.taxable = t.taxable; doc.tax = t.tax;
    if (d.paidFull) doc.paid = doc.total; delete doc.paidFull;
    doc.account = doc.mode === 'Cash' ? 'cash' : 'bank1';
    applyStock(doc, 1); l.seq.sale = (l.seq.sale || 0) + 1; l.docs.unshift(doc);
    if (doc.customer.name && doc.customer.name !== 'Walk-in customer' && !partyOf(doc.customer.name)) l.parties.push({ id: uid('pt'), name: doc.customer.name, kind: 'customer', phone: doc.customer.phone || '', state: doc.customer.state, opening: 0, created: Date.now() });
    Cos.log('ledger', 'Counter sale', doc.no + ' · ' + Cos.inr(doc.total, 0)); Cos.save(); return doc;
  };
  function partyBalance(p) {
    const l = L(); let bal = Number(p.opening) || 0; // + receivable / - payable
    for (const d of l.docs) { if (d.customer.name !== p.name) continue; if (d.type === 'sale') bal += d.total - (d.paid || 0); if (d.type === 'credit') bal -= d.total; if (d.type === 'purchase') bal -= d.total - (d.paid || 0); if (d.type === 'debit') bal += d.total; }
    for (const pm of l.payments) { if (pm.party !== p.id) continue; bal += pm.dir === 'in' ? -pm.amount : pm.amount; }
    return round2(bal);
  }
  Cos.partyBalance = partyBalance;
  function accountBalance(a) { const l = L(); let b = Number(a.opening) || 0; for (const d of l.docs) { if ((d.account || 'cash') !== a.id || !d.paid) continue; if (d.type === 'sale') b += d.paid; if (d.type === 'purchase') b -= d.paid; } for (const p of l.payments) if ((p.account || 'cash') === a.id) b += p.dir === 'in' ? p.amount : -p.amount; for (const e of l.expenses) if ((e.account || 'cash') === a.id) b -= e.total; for (const x of l.adjust) { if (x.from === a.id) b -= x.amount; if (x.to === a.id) b += x.amount; } return round2(b); }

  /* ================= seed ================= */
  function seed(db, u) {
    ensure(db); const l = db.ledger; const co = db.meta.company; const D = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    l.business = { address: '45, Anna Salai, Chennai 600002', upi: '', bank: 'Bank: HDFC Bank\nA/c: 50200012345678\nIFSC: HDFC0001234' };
    co.address = co.address || l.business.address;
    l.items = [['Online UPS 1 kVA', '8504', 18, 24500, 18900, 14, 'Nos'], ['Online UPS 3 kVA', '8504', 18, 58500, 46000, 8, 'Nos'], ['Online UPS 10 kVA (3:1)', '8504', 18, 185000, 151000, 3, 'Nos'], ['SMF Battery 12V 100Ah', '8507', 28, 13200, 10400, 64, 'Nos'], ['Lithium Battery Pack 48V 100Ah', '8507', 18, 96000, 78000, 5, 'Nos'], ['Servo Stabiliser 10 kVA', '8504', 18, 42000, 33500, 2, 'Nos'], ['Battery Rack (32 cells)', '7308', 18, 18500, 13000, 6, 'Nos'], ['Installation & commissioning', '998719', 18, 4500, 0, 0, 'Nos', 'service'], ['Annual maintenance contract', '998713', 18, 12000, 0, 0, 'Nos', 'service'], ['Copper cable 16 sq mm', '8544', 18, 420, 330, 240, 'Mtr']]
      .map(([name, hsn, gst, price, cost, stock, unit, type]) => ({ id: uid('it'), name, hsn, gst, price, cost, stock, unit, type: type || 'goods', low: 3, sku: 'SKU-' + Math.floor(1000 + Math.random() * 9000), category: type ? 'Services' : name.includes('Battery') ? 'Batteries' : 'UPS & Power' }));
    l.parties = [['Sunrise Multispeciality Hospital', 'customer', '33AABCS1234F1Z5', 'Tamil Nadu', 'Chennai'], ['Apex Textiles Pvt Ltd', 'customer', '33AACCA5566K1Z2', 'Tamil Nadu', 'Coimbatore'], ['Coastal Bank — Zonal Office', 'customer', '32AAACC9911M1Z3', 'Kerala', 'Kochi'], ['Nimbus IT Park', 'customer', '29AAFCN7788L1Z9', 'Karnataka', 'Bengaluru'], ['Walk-in Customer', 'customer', '', 'Tamil Nadu', ''], ['PowerCell Distributors', 'supplier', '33AAKCP2211Q1Z6', 'Tamil Nadu', 'Chennai'], ['Voltix Electronics', 'supplier', '27AABCV3344R1Z8', 'Maharashtra', 'Pune']]
      .map(([name, kind, gstin, state, city]) => ({ id: uid('pt'), name, kind, gstin, state, address: city, phone: '+91 9' + Math.floor(100000000 + Math.random() * 899999999), email: '', opening: 0, credit: 30, created: Date.now() }));
    const I = l.items, P = l.parties;
    const mk = (type, pi, lines, d, paid, mode) => { const p = P[pi]; const doc = { id: uid('dc'), type, no: nextNo(type), date: D(d), due: D(d + 15), customer: { name: p.name, gstin: p.gstin, state: p.state, address: p.address, phone: p.phone }, lines: lines.map(([ii, q, disc]) => ({ item: I[ii].id, name: I[ii].name, hsn: I[ii].hsn, qty: q, unit: I[ii].unit, rate: type === 'purchase' ? I[ii].cost : I[ii].price, gst: I[ii].gst, disc: disc || 0 })), taxMode: 'auto', terms: l.settings.terms, notes: '', owner: u.id, created: Date.now() + d * 864e5, mode: mode || 'Bank Transfer', account: mode === 'Cash' ? 'cash' : 'bank1' }; const t = Cos.gst.calc(doc); doc.total = t.total; doc.taxable = t.taxable; doc.tax = t.tax; doc.paid = paid === true ? t.total : paid || 0; l.seq[type] = (l.seq[type] || 0) + 1; l.docs.unshift(doc); return doc; };
    mk('purchase', 5, [[3, 32], [0, 4]], -75, true); mk('purchase', 6, [[1, 3], [2, 1]], -50, true);
    mk('sale', 0, [[2, 1], [3, 32], [6, 1], [7, 1]], -62, true); mk('sale', 1, [[1, 2], [3, 8, 5]], -40, 80000); mk('sale', 2, [[8, 1]], -21, true); mk('sale', 3, [[0, 6], [9, 60]], -9, 0); mk('purchase', 5, [[3, 16]], -1, true); mk('sale', 2, [[0, 2], [7, 2]], -1, true); mk('sale', 4, [[0, 1]], 0, true, 'Cash'); mk('estimate', 1, [[5, 2], [7, 2]], 0, 0);
    l.expenses = [['Rent', 'Office rent — October', 35000, -30], ['Salary', 'Technician salaries', 84000, -28], ['Electricity', 'TNEB bill', 6200, -18], ['Transport', 'Delivery to Coimbatore', 4800, -38], ['Marketing', 'Trade show stall', 22000, -12], ['Internet & Phone', 'Broadband + mobiles', 3400, -6]].map(([cat, note, amt, d]) => ({ id: uid('ex'), cat, note, amount: amt, gst: 0, total: amt, date: D(d), mode: 'Bank Transfer', account: 'bank1', created: Date.now() }));
    l.payments.push({ id: uid('pm'), dir: 'in', party: P[1].id, amount: 50000, date: D(-10), mode: 'UPI', account: 'bank1', note: 'Part payment against ' + l.docs.find((d) => d.customer.name === P[1].name && d.type === 'sale').no, created: Date.now() });
    l.accounts[1].opening = 350000; l.accounts[0].opening = 25000;
    for (const d of l.docs) applyStock(d, 0); // stock already reflects history
  }

  /* ================= render ================= */
  function render(view, ctx) {
    ensure(Cos.db);
    const p = ctx.params;
    switch (view) {
      case 'dashboard': return dashboard(ctx);
      case 'sale': case 'purchase': case 'estimate': case 'credit': case 'debit': case 'challan': case 'proforma': case 'po': return docList(ctx, view);
      case 'invoice': return docEdit(ctx, p[0] === 'new' ? null : p[0], ctx.query.get('type') || 'sale');
      case 'parties': return p[0] ? partyDetail(ctx, p[0]) : parties(ctx);
      case 'items': return itemsView(ctx);
      case 'payments': return payments(ctx);
      case 'expenses': return expenses(ctx);
      case 'cash': return cashBank(ctx);
      case 'reports': return reports(ctx, p[0]);
      case 'gst': return gstReturns(ctx, p[0]);
      case 'settings': return settings(ctx);
      default: return dashboard(ctx);
    }
  }

  function dashboard(ctx) {
    const l = L(); const sales = l.docs.filter((d) => d.type === 'sale'); const purch = l.docs.filter((d) => d.type === 'purchase');
    const recv = l.parties.reduce((s, p) => { const b = partyBalance(p); return s + (b > 0 ? b : 0); }, 0); const pay = l.parties.reduce((s, p) => { const b = partyBalance(p); return s + (b < 0 ? -b : 0); }, 0);
    const months = Cos.monthKeys(6); const sm = months.map((m) => sales.filter((d) => d.date.startsWith(m.key)).reduce((s, d) => s + d.total, 0)); const pmn = months.map((m) => purch.filter((d) => d.date.startsWith(m.key)).reduce((s, d) => s + d.total, 0));
    const low = l.items.filter((i) => i.type !== 'service' && i.stock <= (i.low || 0));
    const cash = l.accounts.reduce((s, a) => s + accountBalance(a), 0);
    const thisM = new Date().toISOString().slice(0, 7);
    const gstOut = sales.filter((d) => d.date.startsWith(thisM)).reduce((s, d) => s + (d.tax || 0), 0); const gstIn = purch.filter((d) => d.date.startsWith(thisM)).reduce((s, d) => s + (d.tax || 0), 0);
    ctx.actions(`<button class="btn" id="qp">${icon('plus')}<span class="lbl">Add</span></button><a class="btn primary" href="#/ledger/invoice/new?type=sale">${icon('receipt')}<span class="lbl">New sale</span></a>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>${esc((Cos.db.meta.company || {}).name || 'Business')} — overview</h1><p>${esc(new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }))} · GSTIN ${esc((Cos.db.meta.company || {}).gstin || 'not set')}</p></div></div>
      <div class="quick stagger">${[['receipt', 'Sale invoice', '#/ledger/invoice/new?type=sale'], ['shopping-cart', 'Purchase', '#/ledger/invoice/new?type=purchase'], ['file-text', 'Estimate', '#/ledger/invoice/new?type=estimate'], ['arrow-down', 'Payment in', 'pin'], ['arrow-up', 'Payment out', 'pout'], ['credit-card', 'Expense', 'exp'], ['rotate-ccw', 'Sale return', '#/ledger/invoice/new?type=credit'], ['truck', 'Challan', '#/ledger/invoice/new?type=challan']].map(([i, t, g]) => `<button class="qa" data-q="${g}"><span>${icon(i, 20)}</span>${t}</button>`).join('')}</div>
      <div class="kpis stagger mt-16">
        <div class="kpi"><div class="k-label">Total sales</div><div class="k-val">${inr(sales.reduce((s, d) => s + d.total, 0), 0)}</div><div class="k-sub">${sales.length} invoices</div><span class="k-ic" style="background:#00A88420;color:#00A884">${icon('trending-up', 17)}</span></div>
        <div class="kpi"><div class="k-label">You'll receive</div><div class="k-val" style="color:var(--success)">${inr(recv, 0)}</div><div class="k-sub">from customers</div><span class="k-ic" style="background:#16A34A20;color:#16A34A">${icon('arrow-down', 17)}</span></div>
        <div class="kpi"><div class="k-label">You'll pay</div><div class="k-val" style="color:var(--danger)">${inr(pay, 0)}</div><div class="k-sub">to suppliers</div><span class="k-ic" style="background:#E11D4820;color:#E11D48">${icon('arrow-up', 17)}</span></div>
        <div class="kpi"><div class="k-label">Cash + bank</div><div class="k-val">${inr(cash, 0)}</div><div class="k-sub">${l.accounts.length} accounts</div><span class="k-ic">${icon('credit-card', 17)}</span></div>
      </div>
      <div class="grid-21 mt-16"><div class="card"><div class="card-h"><h3>Sales vs purchases</h3><div class="row xs"><i class="dot-s" style="background:#00A884"></i>Sales <i class="dot-s" style="background:#F97316;margin-left:8px"></i>Purchases</div></div>${Cos.chart.line([{ v: sm, c: '#00A884' }, { v: pmn, c: '#F97316' }], months.map((m) => m.label), { fmt: (v) => inr(v, 0) })}</div>
        <div class="card"><div class="card-h"><h3>GST this month</h3><a class="btn sm ghost" href="#/ledger/gst">Returns</a></div><div class="kv one"><div><span>Output GST (sales)</span><div class="num">${inr(gstOut)}</div></div><div><span>Input tax credit</span><div class="num">${inr(gstIn)}</div></div><div><span><b>Net GST payable</b></span><div class="num"><b>${inr(Math.max(0, gstOut - gstIn))}</b></div></div></div>
          <div class="card-h mt-24"><h3>Low stock</h3><a class="btn sm ghost" href="#/ledger/items">Items</a></div>${low.slice(0, 5).map((i) => `<div class="rel-row"><span class="dot-s" style="background:var(--danger)"></span><span class="grow small">${esc(i.name)}</span><b class="small">${i.stock} ${esc(i.unit)}</b></div>`).join('') || '<p class="small muted">All items are well stocked.</p>'}</div></div>
      <div class="card mt-16"><div class="card-h"><h3>Recent transactions</h3><a class="btn sm ghost" href="#/ledger/sale">All sales</a></div>${docTable(l.docs.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8), true)}</div>`;
    wireQuick(ctx); wireDocTable(ctx);
    $('#qp').onclick = (e) => Cos.menu(e.currentTarget, Object.keys(DOC).map((k) => ({ label: DOC[k].label, icon: 'file-plus', run: () => Cos.go('#/ledger/invoice/new?type=' + k) })).concat(['-', { label: 'Party', icon: 'user-plus', run: () => editParty(null, () => ctx.refresh()) }, { label: 'Item', icon: 'package', run: () => editItem(null, () => ctx.refresh()) }]), { right: true });
  }
  function wireQuick(ctx) { $$('[data-q]', ctx.el).forEach((b) => b.onclick = () => { const q = b.dataset.q; if (q === 'pin') payModal('in', null, () => ctx.refresh()); else if (q === 'pout') payModal('out', null, () => ctx.refresh()); else if (q === 'exp') expenseModal(null, () => ctx.refresh()); else Cos.go(q); }); }
  function statusOf(d) { if (d.type !== 'sale' && d.type !== 'purchase') return d.status || 'Open'; const p = d.paid || 0; if (p >= d.total) return 'Paid'; if (d.due && d.due < today()) return 'Overdue'; return p > 0 ? 'Partial' : 'Unpaid'; }
  const stCls = { Paid: 'success', Partial: 'warning', Unpaid: 'info', Overdue: 'danger', Open: '', Converted: 'brand' };
  function docTable(docs, showType) {
    if (!docs.length) return Cos.empty('receipt', 'Nothing here yet', 'Create your first document to see it here.');
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Number</th>${showType ? '<th>Type</th>' : ''}<th>Party</th><th class="right">Amount</th><th class="right">Balance</th><th>Status</th><th></th></tr></thead><tbody>${docs.map((d) => `<tr class="click" data-doc="${d.id}"><td>${fmtDate(d.date)}</td><td><b>${esc(d.no)}</b></td>${showType ? `<td><span class="chip fill">${esc(DOC[d.type].short)}</span></td>` : ''}<td>${esc(d.customer.name)}</td><td class="right num"><b>${inr(d.total)}</b></td><td class="right num">${d.type === 'sale' || d.type === 'purchase' ? inr(Math.max(0, d.total - (d.paid || 0))) : '—'}</td><td><span class="chip ${stCls[statusOf(d)] || ''}">${statusOf(d)}</span>${Cos.deliveryChip(d)}</td><td class="acts"><button class="icon-btn" data-dm="${d.id}">${icon('more-horizontal')}</button></td></tr>`).join('')}</tbody></table></div>`;
  }
  function wireDocTable(ctx) {
    $$('[data-doc]', ctx.el).forEach((r) => r.onclick = (e) => { if (e.target.closest('button')) return; Cos.go('#/ledger/invoice/' + r.dataset.doc); });
    $$('[data-dm]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const d = L().docs.find((x) => x.id === b.dataset.dm); docMenu(b, d, () => ctx.refresh()); });
  }
  function docMenu(btn, d, after) {
    const items = [{ label: 'Open / edit', icon: 'edit', run: () => Cos.go('#/ledger/invoice/' + d.id) }, { label: 'Print / PDF', icon: 'printer', run: async () => Cos.printHTML(Cos.docHTML(d, { qr: await Cos.upiQR(d.total, d.no) }), d.no, Cos.INV_CSS) }];
    if ((d.type === 'sale' || d.type === 'purchase') && (d.paid || 0) < d.total) items.push({ label: d.type === 'sale' ? 'Receive payment' : 'Make payment', icon: 'credit-card', run: () => payModal(d.type === 'sale' ? 'in' : 'out', d, after) });
    if (d.type === 'estimate' || d.type === 'proforma' || d.type === 'challan') items.push({ label: 'Convert to sale invoice', icon: 'refresh-cw', run: () => convertDoc(d, 'sale') });
    if (d.type === 'po') items.push({ label: 'Convert to purchase bill', icon: 'refresh-cw', run: () => convertDoc(d, 'purchase') });
    if (d.type === 'sale' || d.type === 'challan') items.push(Cos.deliveryOf(d) ? { label: 'Track delivery', icon: 'truck', run: () => Cos.go('#/dash/orders?q=' + encodeURIComponent(d.no)) } : { label: 'Send for delivery', icon: 'truck', run: () => Cos.deliverDoc(d, after) });
    if (d.type === 'sale') items.push({ label: 'Create credit note', icon: 'rotate-ccw', run: () => convertDoc(d, 'credit') });
    items.push({ label: 'Duplicate', icon: 'copy', run: () => convertDoc(d, d.type) }, '-', { label: 'Delete', icon: 'trash-2', danger: true, run: async () => { if (!(await Cos.confirm('Delete ' + d.no + '?', 'Stock will be restored.'))) return; applyStock(d, -1); L().docs = L().docs.filter((x) => x.id !== d.id); Cos.log('ledger', 'Deleted ' + DOC[d.type].short.toLowerCase(), d.no); Cos.save(); after(); } });
    Cos.menu(btn, items, { right: true });
  }
  function convertDoc(d, type) { const c = JSON.parse(JSON.stringify(d)); delete c.id; c.type = type; c.no = nextNo(type); c.date = today(); c.paid = 0; c.from = d.id; sessionStorage.setItem('cos.draftdoc', JSON.stringify(c)); if (d.type === 'estimate' && type === 'sale') { d.status = 'Converted'; Cos.save(); } Cos.go('#/ledger/invoice/new?type=' + type + '&draft=1'); }
  Cos.ledgerFromQuote = function (q) { const c = JSON.parse(JSON.stringify(q)); delete c.id; c.type = 'sale'; c.no = nextNo('sale'); c.date = today(); c.paid = 0; c.fromQuote = q.id; c.due = new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10); sessionStorage.setItem('cos.draftdoc', JSON.stringify(c)); q.status = 'Invoiced'; Cos.save(); Cos.go('#/ledger/invoice/new?type=sale&draft=1'); };

  function docList(ctx, type) {
    const l = L(); const D = DOC[type]; const st = (l.view = l.view || {})[type] || (l.view[type] = { q: '', s: '', from: '', to: '' });
    ctx.crumb(D.label);
    ctx.actions(`<button class="btn" id="xp">${icon('download')}<span class="lbl">Export</span></button><a class="btn primary" href="#/ledger/invoice/new?type=${type}">${icon('plus')}<span class="lbl">New ${esc(D.short.toLowerCase())}</span></a>`);
    const all = Cos.visible(l.docs.filter((d) => d.type === type));
    const draw = () => {
      let docs = all.slice(); if (st.q) docs = docs.filter((d) => (d.no + d.customer.name).toLowerCase().includes(st.q.toLowerCase())); if (st.s) docs = docs.filter((d) => statusOf(d) === st.s); if (st.from) docs = docs.filter((d) => d.date >= st.from); if (st.to) docs = docs.filter((d) => d.date <= st.to);
      docs.sort((a, b) => (a.date < b.date ? 1 : -1));
      $('#dt', ctx.el).innerHTML = docTable(docs); wireDocTable(ctx);
      $('#sumT', ctx.el).textContent = inr(docs.reduce((s, d) => s + d.total, 0)); $('#sumB', ctx.el).textContent = inr(docs.reduce((s, d) => s + (d.type === 'sale' || d.type === 'purchase' ? Math.max(0, d.total - (d.paid || 0)) : 0), 0)); $('#sumN', ctx.el).textContent = docs.length;
    };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>${esc(D.label)}</h1><p>${type === 'sale' ? 'Tax invoices with automatic CGST/SGST or IGST.' : type === 'purchase' ? 'Bills from suppliers — stock and input tax credit update automatically.' : 'Create, convert and share.'}</p></div></div>
      <div class="kpis mb-16"><div class="kpi"><div class="k-label">Documents</div><div class="k-val" id="sumN"></div></div><div class="kpi"><div class="k-label">Total value</div><div class="k-val" id="sumT"></div></div><div class="kpi"><div class="k-label">Balance outstanding</div><div class="k-val" id="sumB"></div></div></div>
      <div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="q" placeholder="Search number or party" value="${esc(st.q)}"></div>${type === 'sale' || type === 'purchase' ? `<select class="select" id="s" style="width:auto"><option value="">All status</option>${['Paid', 'Partial', 'Unpaid', 'Overdue'].map((s) => `<option ${st.s === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}<input class="input" type="date" id="f" value="${st.from}" style="width:auto"><span class="muted">to</span><input class="input" type="date" id="t" value="${st.to}" style="width:auto"></div><div id="dt"></div>`;
    $('#q').oninput = (e) => { st.q = e.target.value; draw(); }; if ($('#s')) $('#s').onchange = (e) => { st.s = e.target.value; draw(); };
    $('#f').onchange = (e) => { st.from = e.target.value; draw(); }; $('#t').onchange = (e) => { st.to = e.target.value; draw(); };
    $('#xp').onclick = () => { const rows = [['Date', 'Number', 'Party', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Paid', 'Status']].concat(all.map((d) => { const t = Cos.gst.calc(d); return [d.date, d.no, d.customer.name, d.customer.gstin || '', t.taxable, t.cgst, t.sgst, t.igst, t.total, d.paid || 0, statusOf(d)]; })); Cos.download(Cos.xlsx.write([{ name: D.short, rows }]), 'ledger-' + type + '.xlsx'); };
    draw();
  }

  function docEdit(ctx, id, type) {
    const l = L(); let doc = id && l.docs.find((d) => d.id === id); const old = doc ? JSON.parse(JSON.stringify(doc)) : null;
    if (!doc) {
      const draft = ctx.query.get('draft') && sessionStorage.getItem('cos.draftdoc');
      if (draft) { doc = JSON.parse(draft); sessionStorage.removeItem('cos.draftdoc'); }
      else doc = { id: null, type, no: nextNo(type), date: today(), due: new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10), customer: { name: '', state: (Cos.db.meta.company || {}).state }, lines: [{ name: '', hsn: '', qty: 1, unit: 'Nos', rate: 0, gst: 18, disc: 0 }], taxMode: 'auto', terms: l.settings.terms, notes: '', paid: 0, mode: 'Cash', owner: (Cos.user() || {}).id };
    }
    type = doc.type; ctx.crumb((doc.id ? '' : 'New ') + DOC[type].short + ' · ' + doc.no);
    Cos.docEditor(ctx, {
      doc, kind: DOC[type].short, app: 'ledger', statuses: type === 'sale' || type === 'purchase' ? null : ['Open', 'Sent', 'Accepted', 'Converted', 'Cancelled'],
      noShip: DOC[type].party === 'Supplier', customers: DOC[type].party === 'Supplier' ? l.parties.filter((p) => p.kind !== 'customer').map((p) => ({ name: p.name, gstin: p.gstin, state: p.state, address: p.address, phone: p.phone, email: p.email })) : Cos.customers(),
      onSave(d) {
        if (old) applyStock(old, -1);
        applyStock(d, 1);
        d.account = d.mode === 'Cash' ? 'cash' : (d.account && d.account !== 'cash' ? d.account : 'bank1');
        if (!partyOf(d.customer.name) && d.customer.name) l.parties.push({ id: uid('pt'), name: d.customer.name, kind: DOC[type].party === 'Supplier' ? 'supplier' : 'customer', gstin: d.customer.gstin, state: d.customer.state, address: d.customer.address, ship: d.customer.ship || '', phone: d.customer.phone, opening: 0, created: Date.now() }); else if (d.customer.ship && partyOf(d.customer.name) && !partyOf(d.customer.name).ship) partyOf(d.customer.name).ship = d.customer.ship;
        if (!d.id) { d.id = uid('dc'); d.created = Date.now(); l.seq[type] = (l.seq[type] || 0) + 1; l.docs.unshift(d); Cos.log('ledger', 'Created ' + DOC[type].short.toLowerCase(), d.no); history.replaceState(null, '', '#/ledger/invoice/' + d.id); }
        else { const i = l.docs.findIndex((x) => x.id === d.id); l.docs[i] = d; Cos.log('ledger', 'Updated ' + DOC[type].short.toLowerCase(), d.no); }
        const low = l.items.filter((i) => i.type !== 'service' && i.stock <= (i.low || 0) && d.lines.some((x) => x.item === i.id));
        low.forEach((i) => Cos.notify({ title: 'Low stock: ' + i.name, body: i.stock + ' ' + i.unit + ' left', icon: 'alert-triangle', app: 'ledger', go: '#/ledger/items', quiet: true }));
        Cos.save();
      },
      onDelete: async (d) => { if (!d.id) return Cos.go('#/ledger/' + type); if (!(await Cos.confirm('Delete ' + d.no + '?', 'Stock changes will be reversed.'))) return; applyStock(d, -1); l.docs = l.docs.filter((x) => x.id !== d.id); Cos.log('ledger', 'Deleted ' + DOC[type].short.toLowerCase(), d.no); Cos.save(); Cos.go('#/ledger/' + type); },
      extraActions: [type === 'estimate' || type === 'proforma' || type === 'challan' ? { label: 'Convert to sale invoice', icon: 'refresh-cw', run: (d) => convertDoc(d, 'sale') } : null, type === 'sale' ? { label: 'Receive payment', icon: 'credit-card', run: (d) => payModal('in', d, () => ctx.refresh()) } : null, type === 'sale' ? { label: 'Create credit note', icon: 'rotate-ccw', run: (d) => convertDoc(d, 'credit') } : null, type === 'sale' || type === 'challan' ? { label: 'Send for delivery', icon: 'truck', run: (d) => Cos.deliverDoc(d) } : null].filter(Boolean)
    });
  }

  /* ---------- parties ---------- */
  const partyFields = () => [{ k: 'name', l: 'Party name', req: true }, { k: 'kind', l: 'Type', type: 'select', opts: [{ v: 'customer', l: 'Customer' }, { v: 'supplier', l: 'Supplier' }, { v: 'both', l: 'Both' }] }, { k: 'gstin', l: 'GSTIN' }, { k: 'gstType', l: 'GST type', type: 'select', opts: ['Registered — Regular', 'Registered — Composition', 'Unregistered / Consumer', 'Overseas', 'SEZ'] }, { k: 'phone', l: 'Phone' }, { k: 'email', l: 'Email' }, { k: 'address', l: 'Billing address', wide: true }, { k: 'ship', l: 'Delivery address (only if different)', wide: true }, { k: 'state', l: 'State', type: 'select', opts: Cos.STATES, def: (Cos.db.meta.company || {}).state }, { k: 'opening', l: 'Opening balance ₹ (+ receivable / − payable)', type: 'number' }, { k: 'credit', l: 'Credit period (days)', type: 'number', def: 30 }, { k: 'limit', l: 'Credit limit ₹', type: 'number' }];
  function editParty(p, after) { Cos.editRecord({ noun: 'Party', fields: partyFields(), rec: p, onSave: (r, n) => { if (n) { r.id = uid('pt'); r.created = Date.now(); L().parties.push(r); } else Object.assign(p, r); Cos.log('ledger', (n ? 'Added' : 'Updated') + ' party', r.name); Cos.save(); after && after(); } }); }
  function parties(ctx) {
    const l = L(); let tab = 'all';
    ctx.actions(`<button class="btn" id="imp">${icon('upload')}<span class="lbl">Import</span></button><button class="btn primary" id="np">${icon('user-plus')}<span class="lbl">Add party</span></button>`);
    const draw = () => {
      const q = ($('#q', ctx.el).value || '').toLowerCase();
      const list = l.parties.filter((p) => (tab === 'all' || p.kind === tab || p.kind === 'both') && (p.name + (p.phone || '') + (p.gstin || '')).toLowerCase().includes(q));
      $('#pl', ctx.el).innerHTML = list.map((p) => { const b = partyBalance(p); return `<a class="party-row" href="#/ledger/parties/${p.id}">${avatar(p.name)}<div class="grow"><b>${esc(p.name)}</b><div class="xs muted">${esc(p.phone || '')} ${p.gstin ? '· ' + esc(p.gstin) : ''}</div></div><div class="right"><b class="num" style="color:${b > 0 ? 'var(--success)' : b < 0 ? 'var(--danger)' : 'var(--muted)'}">${inr(Math.abs(b))}</b><div class="xs muted">${b > 0 ? "You'll get" : b < 0 ? "You'll give" : 'Settled'}</div></div></a>`; }).join('') || Cos.empty('users', 'No parties', 'Add customers and suppliers to track balances.');
    };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Parties</h1><p>Customer and supplier khata with running balances.</p></div></div><div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="q" placeholder="Search name, phone or GSTIN"></div><div class="seg" id="pk">${[['all', 'All'], ['customer', 'Customers'], ['supplier', 'Suppliers']].map(([k, t]) => `<button data-k="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div></div><div class="card" style="padding:6px" id="pl"></div>`;
    $('#q', ctx.el).oninput = draw; $$('#pk button', ctx.el).forEach((b) => b.onclick = () => { tab = b.dataset.k; $$('#pk button', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    $('#np').onclick = () => editParty(null, draw);
    $('#imp').onclick = async () => { const f = await Cos.pickFile('.csv,.xlsx'); if (!f) return; const rows = f.name.endsWith('.csv') ? Cos.parseCSV(await f.text()) : (await Cos.xlsx.read(await f.arrayBuffer()))[0].rows; const h = rows[0].map((x) => String(x).toLowerCase()); const ix = (k) => h.findIndex((x) => x.includes(k)); let n = 0; rows.slice(1).forEach((r) => { const name = r[ix('name')]; if (!name) return; l.parties.push({ id: uid('pt'), name: String(name), kind: 'customer', phone: String(r[ix('phone')] || ''), gstin: String(r[ix('gst')] || ''), state: String(r[ix('state')] || (Cos.db.meta.company || {}).state), address: String(r[ix('address')] || ''), opening: Number(r[ix('opening')]) || 0, created: Date.now() }); n++; }); Cos.save(); Cos.toast('Imported ' + n + ' parties'); draw(); };
    draw();
  }
  function partyDetail(ctx, id) {
    const l = L(); const p = l.parties.find((x) => x.id === id); if (!p) return (ctx.el.innerHTML = Cos.empty('alert-circle', 'Party not found', ''));
    ctx.crumb(p.name); const b = partyBalance(p);
    const rows = []; let run = Number(p.opening) || 0;
    rows.push({ date: '', txt: 'Opening balance', dr: run > 0 ? run : 0, cr: run < 0 ? -run : 0 });
    const evts = [];
    l.docs.filter((d) => d.customer.name === p.name && ['sale', 'purchase', 'credit', 'debit'].includes(d.type)).forEach((d) => { evts.push({ date: d.date, txt: DOC[d.type].short + ' ' + d.no, dr: d.type === 'sale' || d.type === 'debit' ? d.total : 0, cr: d.type === 'purchase' || d.type === 'credit' ? d.total : 0, id: d.id }); if (d.paid && (d.type === 'sale' || d.type === 'purchase')) evts.push({ date: d.date, txt: 'Paid with ' + d.no + ' (' + (d.mode || '') + ')', dr: d.type === 'purchase' ? d.paid : 0, cr: d.type === 'sale' ? d.paid : 0 }); });
    l.payments.filter((x) => x.party === id).forEach((x) => evts.push({ date: x.date, txt: 'Payment ' + (x.dir === 'in' ? 'received' : 'made') + ' · ' + x.mode + (x.note ? ' · ' + x.note : ''), dr: x.dir === 'out' ? x.amount : 0, cr: x.dir === 'in' ? x.amount : 0 }));
    evts.sort((a, c) => (a.date > c.date ? 1 : -1)).forEach((e) => rows.push(e));
    ctx.actions(`<a class="btn" href="#/ledger/parties">${icon('arrow-left')}<span class="lbl">Back</span></a><button class="btn" id="ep">${icon('edit')}<span class="lbl">Edit</span></button><button class="btn" id="st">${icon('printer')}<span class="lbl">Statement</span></button><button class="btn" id="rem">${icon('message-circle')}<span class="lbl">Reminder</span></button><button class="btn primary" id="pay">${icon('credit-card')}<span class="lbl">${p.kind === 'supplier' ? 'Pay' : 'Receive'}</span></button>`);
    const tableHTML = `<table class="tbl"><thead><tr><th>Date</th><th>Particulars</th><th class="right">Debit (₹)</th><th class="right">Credit (₹)</th><th class="right">Balance</th></tr></thead><tbody>${rows.map((r) => { run = rows.indexOf(r) === 0 ? r.dr - r.cr : run + r.dr - r.cr; return `<tr ${r.id ? `class="click" data-doc="${r.id}"` : ''}><td>${r.date ? fmtDate(r.date) : ''}</td><td>${esc(r.txt)}</td><td class="right num">${r.dr ? r.dr.toFixed(2) : ''}</td><td class="right num">${r.cr ? r.cr.toFixed(2) : ''}</td><td class="right num"><b>${Math.abs(run).toFixed(2)} ${run >= 0 ? 'Dr' : 'Cr'}</b></td></tr>`; }).join('')}</tbody></table>`;
    ctx.el.innerHTML = `<div class="rec-head card glass"><div class="row" style="gap:14px">${avatar(p.name, 'lg')}<div class="grow"><span class="ac-cat">${esc(p.kind)}</span><h1 style="font-size:var(--fs-2xl)">${esc(p.name)}</h1><div class="xs muted">${esc(p.phone || '')} · ${esc(p.gstin || 'Unregistered')} · ${esc(p.state || '')}</div></div><div class="right"><div class="xs muted">${b > 0 ? "You'll receive" : b < 0 ? "You'll pay" : 'Settled'}</div><b style="font-size:28px;color:${b > 0 ? 'var(--success)' : b < 0 ? 'var(--danger)' : 'inherit'}" class="num">${inr(Math.abs(b))}</b></div></div></div>
      <div class="card mt-16"><div class="card-h"><h3>Billing statement</h3></div><div class="table-wrap">${tableHTML}</div></div>`;
    $$('[data-doc]', ctx.el).forEach((r) => r.onclick = () => Cos.go('#/ledger/invoice/' + r.dataset.doc));
    $('#ep').onclick = () => editParty(p, () => ctx.refresh());
    $('#pay').onclick = () => payModal(p.kind === 'supplier' ? 'out' : 'in', null, () => ctx.refresh(), p.id);
    $('#st').onclick = () => { const co = Cos.db.meta.company || {}; Cos.printHTML(`<div style="padding:16mm"><h2 style="margin:0">${esc(co.name || '')}</h2><div>${esc(co.address || '')} · GSTIN ${esc(co.gstin || '')}</div><h3 style="margin-top:18px">Statement of account — ${esc(p.name)}</h3><div>As on ${fmtDate(today())}</div><br>${tableHTML.replace('class="tbl"', 'style="width:100%;border-collapse:collapse" border="1" cellpadding="6"')}<h3 style="text-align:right">Closing balance: ${inr(Math.abs(b))} ${b >= 0 ? 'Dr' : 'Cr'}</h3></div>`, 'Statement - ' + p.name); };
    $('#rem').onclick = () => { const co = Cos.db.meta.company || {}; window.open('https://wa.me/' + (p.phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1') + '?text=' + encodeURIComponent(`Dear ${p.name},\nThis is a friendly reminder that ${inr(Math.abs(b))} is pending with ${co.name || 'us'}. Kindly arrange the payment at the earliest.\nThank you.`), '_blank'); };
  }

  /* ---------- items ---------- */
  const itemFields = () => [{ k: 'name', l: 'Item name', req: true }, { k: 'type', l: 'Type', type: 'select', opts: [{ v: 'goods', l: 'Product (goods)' }, { v: 'service', l: 'Service' }] }, { k: 'sku', l: 'Item code / SKU' }, { k: 'category', l: 'Category' }, { k: 'hsn', l: 'HSN / SAC code' }, { k: 'gst', l: 'GST rate %', type: 'select', opts: GST_RATES.map((g) => ({ v: g, l: g + '%' })), def: 18 }, { k: 'unit', l: 'Unit', type: 'select', opts: UNITS }, { k: 'price', l: 'Sale price ₹', type: 'number', req: true }, { k: 'cost', l: 'Purchase price ₹', type: 'number' }, { k: 'mrp', l: 'MRP ₹', type: 'number' }, { k: 'stock', l: 'Opening / current stock', type: 'number' }, { k: 'low', l: 'Low stock alert at', type: 'number', def: 3 }, { k: 'location', l: 'Storage location' }, { k: 'desc', l: 'Description', type: 'textarea', wide: true }];
  function editItem(it, after) { Cos.editRecord({ noun: 'Item', fields: itemFields(), rec: it, onSave: (r, n) => { r.gst = Number(r.gst); if (n) { r.id = uid('it'); L().items.push(r); } else Object.assign(it, r); Cos.log('ledger', (n ? 'Added' : 'Updated') + ' item', r.name); Cos.save(); after && after(); } }); }
  function itemsView(ctx) {
    const l = L(); let cat = '';
    ctx.actions(`<button class="btn" id="imp">${icon('upload')}<span class="lbl">Import</span></button><button class="btn" id="xp">${icon('download')}<span class="lbl">Export</span></button><button class="btn primary" id="ni">${icon('plus')}<span class="lbl">Add item</span></button>`);
    const cats = [...new Set(l.items.map((i) => i.category).filter(Boolean))];
    const draw = () => {
      const q = ($('#q', ctx.el).value || '').toLowerCase(); const list = l.items.filter((i) => (!cat || i.category === cat) && (i.name + i.hsn + (i.sku || '')).toLowerCase().includes(q));
      const val = l.items.filter((i) => i.type !== 'service').reduce((s, i) => s + (i.cost || i.price) * (i.stock || 0), 0);
      $('#sv', ctx.el).textContent = inr(val, 0);
      $('#it', ctx.el).innerHTML = list.map((i) => `<tr><td><b>${esc(i.name)}</b><div class="xs muted">${esc(i.sku || '')} ${i.category ? '· ' + esc(i.category) : ''}</div></td><td>${esc(i.hsn || '')}</td><td>${i.gst}%</td><td class="right num">${inr(i.price)}</td><td class="right num">${i.cost ? inr(i.cost) : '—'}</td><td class="right">${i.type === 'service' ? '<span class="chip fill">Service</span>' : `<span class="chip ${i.stock <= (i.low || 0) ? 'danger' : 'success'}">${i.stock} ${esc(i.unit)}</span>`}</td><td class="acts"><button class="icon-btn" data-adj="${i.id}" data-tip="Adjust stock">${icon('sliders', 16)}</button><button class="icon-btn" data-ei="${i.id}">${icon('edit', 16)}</button><button class="icon-btn" data-di="${i.id}">${icon('trash-2', 16)}</button></td></tr>`).join('') || `<tr><td colspan="7">${Cos.empty('package', 'No items', 'Add products and services.')}</td></tr>`;
      $$('[data-ei]', ctx.el).forEach((b) => b.onclick = () => editItem(l.items.find((x) => x.id === b.dataset.ei), draw));
      $$('[data-di]', ctx.el).forEach((b) => b.onclick = async () => { const it = l.items.find((x) => x.id === b.dataset.di); if (await Cos.confirm('Delete item?', it.name)) { l.items = l.items.filter((x) => x !== it); Cos.save(); draw(); } });
      $$('[data-adj]', ctx.el).forEach((b) => b.onclick = () => { const it = l.items.find((x) => x.id === b.dataset.adj); Cos.modal({ title: 'Adjust stock — ' + it.name, size: 'sm', body: `<p class="muted small">Current stock: <b>${it.stock} ${esc(it.unit)}</b></p><div class="form-grid mt-16"><label class="field"><span>Action</span><select class="select" id="aa"><option value="1">Add stock</option><option value="-1">Reduce stock</option></select></label><label class="field"><span>Quantity</span><input class="input" type="number" id="aq" value="1"></label><label class="field wide"><span>Reason</span><input class="input" id="ar" placeholder="Damaged, opening, found…"></label></div>`, onOk: (m) => { const q = Number($('#aq', m).value) * Number($('#aa', m).value); it.stock = round2((it.stock || 0) + q); Cos.log('ledger', 'Adjusted stock', it.name + ' ' + (q > 0 ? '+' : '') + q + ' ' + ($('#ar', m).value || '')); Cos.save(); draw(); } }); });
    };
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Items & inventory</h1><p>Stock value <b id="sv"></b> · ${l.items.length} items · shared with Sales products</p></div></div>
      <div class="toolbar"><div class="input-group">${icon('search', 16)}<input class="input" id="q" placeholder="Search name, HSN, SKU"></div><div class="seg" id="cs"><button class="on" data-c="">All</button>${cats.map((c) => `<button data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Item</th><th>HSN</th><th>GST</th><th class="right">Sale price</th><th class="right">Purchase</th><th class="right">Stock</th><th></th></tr></thead><tbody id="it"></tbody></table></div>`;
    $('#q', ctx.el).oninput = draw; $$('#cs button', ctx.el).forEach((b) => b.onclick = () => { cat = b.dataset.c; $$('#cs button', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    $('#ni').onclick = () => editItem(null, draw);
    $('#xp').onclick = () => Cos.download(Cos.xlsx.write([{ name: 'Items', rows: [['Name', 'SKU', 'Category', 'HSN', 'GST %', 'Unit', 'Sale price', 'Purchase price', 'Stock', 'Low stock']].concat(l.items.map((i) => [i.name, i.sku || '', i.category || '', i.hsn, i.gst, i.unit, i.price, i.cost || 0, i.stock || 0, i.low || 0])) }]), 'ledger-items.xlsx');
    $('#imp').onclick = async () => { const f = await Cos.pickFile('.csv,.xlsx'); if (!f) return; const rows = f.name.endsWith('.csv') ? Cos.parseCSV(await f.text()) : (await Cos.xlsx.read(await f.arrayBuffer()))[0].rows; const h = rows[0].map((x) => String(x).toLowerCase()); const ix = (k) => h.findIndex((x) => x.includes(k)); let n = 0; rows.slice(1).forEach((r) => { if (!r[ix('name')]) return; l.items.push({ id: uid('it'), name: String(r[ix('name')]), hsn: String(r[ix('hsn')] || ''), gst: Number(r[ix('gst')]) || 18, unit: String(r[ix('unit')] || 'Nos'), price: Number(r[ix('sale')] >= 0 ? r[ix('sale')] : r[ix('price')]) || 0, cost: Number(r[ix('purchase')]) || 0, stock: Number(r[ix('stock')]) || 0, low: 3, type: 'goods', category: String(r[ix('categ')] || '') }); n++; }); Cos.save(); Cos.toast('Imported ' + n + ' items'); ctx.refresh(); };
    draw();
  }

  /* ---------- payments ---------- */
  function payModal(dir, doc, after, partyId) {
    const l = L(); const pid = partyId || (doc && (partyOf(doc.customer.name) || {}).id) || '';
    const due = doc ? Math.max(0, doc.total - (doc.paid || 0)) : 0;
    Cos.modal({ title: dir === 'in' ? 'Payment in' : 'Payment out', body: `<div class="form-grid"><label class="field wide"><span>Party</span><select class="select" id="pp">${l.parties.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(p.name)} (${inr(partyBalance(p))})</option>`).join('')}</select></label>
      <label class="field"><span>Amount ₹</span><input class="input" type="number" id="pa" value="${due || ''}"></label><label class="field"><span>Date</span><input class="input" type="date" id="pd" value="${today()}"></label>
      <label class="field"><span>Mode</span><select class="select" id="pm">${MODES.map((m) => `<option>${m}</option>`).join('')}</select></label><label class="field"><span>Account</span><select class="select" id="pac">${l.accounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>
      <label class="field wide"><span>Against invoice</span><select class="select" id="pi"><option value="">— On account —</option>${l.docs.filter((d) => d.type === (dir === 'in' ? 'sale' : 'purchase') && (d.paid || 0) < d.total).map((d) => `<option value="${d.id}" ${doc && doc.id === d.id ? 'selected' : ''}>${esc(d.no)} · ${esc(d.customer.name)} · due ${inr(d.total - (d.paid || 0))}</option>`).join('')}</select></label>
      <label class="field wide"><span>Note / reference</span><input class="input" id="pn" placeholder="UTR, cheque no…"></label></div>`, ok: 'Save payment',
      onOk: (m) => { const amt = Number($('#pa', m).value); if (!amt) throw new Error('Enter an amount'); const inv = $('#pi', m).value && l.docs.find((d) => d.id === $('#pi', m).value);
        if (inv) { inv.paid = round2((inv.paid || 0) + amt); inv.mode = $('#pm', m).value; Cos.log('ledger', 'Recorded payment', inv.no + ' ' + inr(amt)); }
        else { l.payments.unshift({ id: uid('pm'), dir, party: $('#pp', m).value, amount: amt, date: $('#pd', m).value, mode: $('#pm', m).value, account: $('#pac', m).value, note: $('#pn', m).value, created: Date.now() }); Cos.log('ledger', 'Payment ' + dir, inr(amt)); }
        Cos.save(); Cos.toast('Payment saved'); after && after(); } });
  }
  function payments(ctx) {
    const l = L();
    const list = [...l.payments.map((p) => ({ date: p.date, party: (l.parties.find((x) => x.id === p.party) || {}).name, dir: p.dir, amount: p.amount, mode: p.mode, note: p.note, id: p.id })), ...l.docs.filter((d) => d.paid && (d.type === 'sale' || d.type === 'purchase')).map((d) => ({ date: d.date, party: d.customer.name, dir: d.type === 'sale' ? 'in' : 'out', amount: d.paid, mode: d.mode, note: 'With ' + d.no }))].sort((a, b) => (a.date < b.date ? 1 : -1));
    ctx.actions(`<button class="btn" id="po">${icon('arrow-up')}<span class="lbl">Payment out</span></button><button class="btn primary" id="pi">${icon('arrow-down')}<span class="lbl">Payment in</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Payments</h1><p>Money received from customers and paid to suppliers.</p></div></div><div class="kpis mb-16"><div class="kpi"><div class="k-label">Received</div><div class="k-val" style="color:var(--success)">${inr(list.filter((x) => x.dir === 'in').reduce((s, x) => s + x.amount, 0), 0)}</div></div><div class="kpi"><div class="k-label">Paid out</div><div class="k-val" style="color:var(--danger)">${inr(list.filter((x) => x.dir === 'out').reduce((s, x) => s + x.amount, 0), 0)}</div></div></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Party</th><th>Type</th><th>Mode</th><th>Note</th><th class="right">Amount</th><th></th></tr></thead><tbody>${list.map((p) => `<tr><td>${fmtDate(p.date)}</td><td>${esc(p.party || '—')}</td><td><span class="chip ${p.dir === 'in' ? 'success' : 'danger'}">${p.dir === 'in' ? 'Payment in' : 'Payment out'}</span></td><td>${esc(p.mode || '')}</td><td class="muted">${esc(p.note || '')}</td><td class="right num"><b>${inr(p.amount)}</b></td><td class="acts">${p.id ? `<button class="icon-btn" data-dp="${p.id}">${icon('trash-2', 15)}</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="7">${Cos.empty('credit-card', 'No payments yet', '')}</td></tr>`}</tbody></table></div>`;
    $('#pi').onclick = () => payModal('in', null, () => ctx.refresh()); $('#po').onclick = () => payModal('out', null, () => ctx.refresh());
    $$('[data-dp]', ctx.el).forEach((b) => b.onclick = async () => { if (await Cos.confirm('Delete payment?', '')) { l.payments = l.payments.filter((p) => p.id !== b.dataset.dp); Cos.save(); ctx.refresh(); } });
  }

  /* ---------- expenses ---------- */
  function expenseModal(e, after) {
    const l = L();
    Cos.modal({ title: e ? 'Edit expense' : 'New expense', body: `<div class="form-grid"><label class="field"><span>Category</span><select class="select" id="ec">${l.expenseCats.map((c) => `<option ${e && e.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label class="field"><span>Date</span><input class="input" type="date" id="ed" value="${e ? e.date : today()}"></label>
      <label class="field"><span>Amount (before GST) ₹</span><input class="input" type="number" id="ea" value="${e ? e.amount : ''}"></label><label class="field"><span>GST %</span><select class="select" id="eg">${GST_RATES.map((g) => `<option value="${g}" ${e && e.gst === g ? 'selected' : ''}>${g}%</option>`).join('')}</select></label>
      <label class="field"><span>Paid from</span><select class="select" id="eac">${l.accounts.map((a) => `<option value="${a.id}" ${e && e.account === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><label class="field"><span>Mode</span><select class="select" id="em">${MODES.map((m) => `<option ${e && e.mode === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="field wide"><span>Description</span><input class="input" id="en" value="${esc(e ? e.note : '')}"></label></div>`,
      onOk: (m) => { const amount = Number($('#ea', m).value); if (!amount) throw new Error('Enter an amount'); const gst = Number($('#eg', m).value); const r = { cat: $('#ec', m).value, date: $('#ed', m).value, amount, gst, total: round2(amount * (1 + gst / 100)), account: $('#eac', m).value, mode: $('#em', m).value, note: $('#en', m).value };
        if (e) Object.assign(e, r); else l.expenses.unshift(Object.assign({ id: uid('ex'), created: Date.now() }, r)); Cos.log('ledger', 'Recorded expense', r.cat + ' ' + inr(r.total)); Cos.save(); after && after(); } });
  }
  function expenses(ctx) {
    const l = L(); const cats = l.expenseCats.map((c, i) => ({ l: c, v: l.expenses.filter((e) => e.cat === c).reduce((s, e) => s + e.total, 0), c: Cos.palette[i % 10] })).filter((x) => x.v);
    ctx.actions(`<button class="btn" id="cat">${icon('tag')}<span class="lbl">Categories</span></button><button class="btn primary" id="ne">${icon('plus')}<span class="lbl">Add expense</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Expenses</h1><p>Track business spending, with GST input where applicable.</p></div></div><div class="grid-21"><div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Mode</th><th class="right">GST</th><th class="right">Total</th><th></th></tr></thead><tbody>${l.expenses.sort((a, b) => (a.date < b.date ? 1 : -1)).map((e) => `<tr><td>${fmtDate(e.date)}</td><td><span class="chip fill">${esc(e.cat)}</span></td><td>${esc(e.note)}</td><td>${esc(e.mode)}</td><td class="right">${e.gst}%</td><td class="right num"><b>${inr(e.total)}</b></td><td class="acts"><button class="icon-btn" data-ee="${e.id}">${icon('edit', 15)}</button><button class="icon-btn" data-de="${e.id}">${icon('trash-2', 15)}</button></td></tr>`).join('') || `<tr><td colspan="7">${Cos.empty('credit-card', 'No expenses', '')}</td></tr>`}</tbody></table></div>
      <div class="card"><div class="card-h"><h3>By category</h3></div>${Cos.chart.donut(cats, { fmt: (v) => inr(v, 0), label: 'Spent' })}</div></div>`;
    $('#ne').onclick = () => expenseModal(null, () => ctx.refresh());
    $('#cat').onclick = async () => { const n = await Cos.prompt('Add expense category', '', 'Category name'); if (n) { l.expenseCats.push(n); Cos.save(); Cos.toast('Category added'); } };
    $$('[data-ee]', ctx.el).forEach((b) => b.onclick = () => expenseModal(l.expenses.find((x) => x.id === b.dataset.ee), () => ctx.refresh()));
    $$('[data-de]', ctx.el).forEach((b) => b.onclick = async () => { if (await Cos.confirm('Delete expense?', '')) { l.expenses = l.expenses.filter((x) => x.id !== b.dataset.de); Cos.save(); ctx.refresh(); } });
  }

  /* ---------- cash & bank ---------- */
  function cashBank(ctx) {
    const l = L();
    ctx.actions(`<button class="btn" id="tr">${icon('refresh-cw')}<span class="lbl">Transfer</span></button><button class="btn primary" id="na">${icon('plus')}<span class="lbl">Bank account</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Cash & bank</h1><p>Balances update from invoices, payments and expenses.</p></div></div><div class="grid-3 stagger">${l.accounts.map((a) => `<div class="card bank-card ${a.type}"><div class="row between"><span class="acc-ic" style="background:${a.type === 'cash' ? '#16A34A' : '#2F6BFF'}">${icon(a.type === 'cash' ? 'dollar-sign' : 'credit-card', 16)}</span><span class="chip fill">${a.type === 'cash' ? 'Cash' : 'Bank'}</span></div><div class="xs muted mt-16">${esc(a.name)}</div><div class="k-val" style="font-size:28px;font-weight:700" class="num">${inr(accountBalance(a))}</div><div class="xs muted">Opening ${inr(a.opening || 0)}</div></div>`).join('')}</div>
      <div class="card mt-16"><div class="card-h"><h3>Transfers & adjustments</h3></div>${l.adjust.length ? `<table class="tbl"><tbody>${l.adjust.map((x) => `<tr><td>${fmtDate(x.date)}</td><td>${esc((l.accounts.find((a) => a.id === x.from) || {}).name || 'Adjustment')} → ${esc((l.accounts.find((a) => a.id === x.to) || {}).name || 'Adjustment')}</td><td>${esc(x.note || '')}</td><td class="right num"><b>${inr(x.amount)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">No transfers yet.</p>'}</div>`;
    $('#na').onclick = () => Cos.editRecord({ noun: 'Bank account', size: '', fields: [{ k: 'name', l: 'Account name', req: true, wide: true }, { k: 'bank', l: 'Bank & branch' }, { k: 'number', l: 'Account number' }, { k: 'ifsc', l: 'IFSC' }, { k: 'opening', l: 'Opening balance ₹', type: 'number' }], onSave: (r) => { r.id = uid('ba'); r.type = 'bank'; l.accounts.push(r); Cos.save(); ctx.refresh(); } });
    $('#tr').onclick = () => Cos.modal({ title: 'Transfer / adjust', body: `<div class="form-grid"><label class="field"><span>From</span><select class="select" id="tf"><option value="">— Add money (adjustment) —</option>${l.accounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label><label class="field"><span>To</span><select class="select" id="tt"><option value="">— Reduce (adjustment) —</option>${l.accounts.map((a, i) => `<option value="${a.id}" ${i === 1 ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label><label class="field"><span>Amount ₹</span><input class="input" type="number" id="ta"></label><label class="field"><span>Date</span><input class="input" type="date" id="td" value="${today()}"></label><label class="field wide"><span>Note</span><input class="input" id="tn"></label></div>`, onOk: (m) => { l.adjust.unshift({ id: uid('aj'), from: $('#tf', m).value, to: $('#tt', m).value, amount: Number($('#ta', m).value) || 0, date: $('#td', m).value, note: $('#tn', m).value }); Cos.save(); ctx.refresh(); } });
  }

  /* ---------- reports ---------- */
  function reports(ctx, rep) {
    const l = L(); rep = rep || 'pl';
    const range = (l.repRange = l.repRange || { from: new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1).toISOString().slice(0, 10), to: today() });
    const inR = (d) => d >= range.from && d <= range.to;
    const reps = [['pl', 'Profit & loss', 'trending-up'], ['sales', 'Sale report', 'receipt'], ['purchase', 'Purchase report', 'shopping-cart'], ['daybook', 'Day book', 'book'], ['stock', 'Stock summary', 'package'], ['itemwise', 'Item-wise sales', 'bar-chart-2'], ['partywise', 'Party-wise', 'users'], ['outstanding', 'Outstanding', 'clock'], ['expense', 'Expense report', 'credit-card']];
    let head = [], rows = [], extra = '';
    const sales = l.docs.filter((d) => d.type === 'sale' && inR(d.date)), purch = l.docs.filter((d) => d.type === 'purchase' && inR(d.date)), exps = l.expenses.filter((e) => inR(e.date)), cn = l.docs.filter((d) => d.type === 'credit' && inR(d.date));
    if (rep === 'pl') {
      const s = sales.reduce((a, d) => a + d.taxable, 0), r = cn.reduce((a, d) => a + d.taxable, 0), p = purch.reduce((a, d) => a + d.taxable, 0), e = exps.reduce((a, x) => a + x.amount, 0);
      const cogs = sales.reduce((a, d) => a + d.lines.reduce((b, ln) => { const it = l.items.find((i) => i.id === ln.item); return b + (it && it.cost ? it.cost * ln.qty : 0); }, 0), 0);
      head = ['Particulars', 'Amount (₹)']; rows = [['Sales (taxable value)', s], ['Less: sale returns', -r], ['Net sales', s - r], ['Cost of goods sold (at purchase price)', -cogs], ['Gross profit', s - r - cogs], ['Operating expenses', -e], ['Net profit', s - r - cogs - e], ['', ''], ['Purchases in period (taxable)', p]];
      extra = `<div class="kpis mb-16"><div class="kpi"><div class="k-label">Net sales</div><div class="k-val">${inr(s - r, 0)}</div></div><div class="kpi"><div class="k-label">Gross profit</div><div class="k-val">${inr(s - r - cogs, 0)}</div><div class="k-sub">${s ? Math.round(((s - r - cogs) / s) * 100) : 0}% margin</div></div><div class="kpi"><div class="k-label">Net profit</div><div class="k-val" style="color:${s - r - cogs - e >= 0 ? 'var(--success)' : 'var(--danger)'}">${inr(s - r - cogs - e, 0)}</div></div></div>`;
    } else if (rep === 'sales' || rep === 'purchase') { const ds = rep === 'sales' ? sales : purch; head = ['Date', 'Number', 'Party', 'GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Paid', 'Balance']; rows = ds.map((d) => { const t = Cos.gst.calc(d); return [d.date, d.no, d.customer.name, d.customer.gstin || '', t.taxable, t.cgst, t.sgst, t.igst, t.total, d.paid || 0, t.total - (d.paid || 0)]; }); }
    else if (rep === 'daybook') { head = ['Date', 'Type', 'Ref', 'Party / note', 'Money in', 'Money out']; const ev = []; l.docs.filter((d) => inR(d.date)).forEach((d) => ev.push([d.date, DOC[d.type].short, d.no, d.customer.name, d.type === 'sale' ? d.paid || 0 : 0, d.type === 'purchase' ? d.paid || 0 : 0])); l.payments.filter((p) => inR(p.date)).forEach((p) => ev.push([p.date, 'Payment ' + p.dir, '', (l.parties.find((x) => x.id === p.party) || {}).name || '', p.dir === 'in' ? p.amount : 0, p.dir === 'out' ? p.amount : 0])); exps.forEach((e) => ev.push([e.date, 'Expense', e.cat, e.note, 0, e.total])); rows = ev.sort((a, b) => (a[0] < b[0] ? 1 : -1)); }
    else if (rep === 'stock') { head = ['Item', 'HSN', 'Unit', 'Stock', 'Purchase price', 'Stock value', 'Sale price', 'Status']; rows = l.items.filter((i) => i.type !== 'service').map((i) => [i.name, i.hsn, i.unit, i.stock, i.cost || 0, (i.cost || 0) * i.stock, i.price, i.stock <= (i.low || 0) ? 'LOW' : 'OK']); }
    else if (rep === 'itemwise') { const m = {}; sales.forEach((d) => Cos.gst.calc(d).lines.forEach((ln) => { const k = ln.name; m[k] = m[k] || [k, 0, 0, 0]; m[k][1] += Number(ln.qty); m[k][2] += ln._taxable; m[k][3] += ln._amount; })); head = ['Item', 'Qty sold', 'Taxable', 'Amount incl. GST']; rows = Object.values(m).sort((a, b) => b[3] - a[3]); }
    else if (rep === 'partywise') { head = ['Party', 'Type', 'Sales', 'Purchases', 'Balance']; rows = l.parties.map((p) => [p.name, p.kind, sales.filter((d) => d.customer.name === p.name).reduce((a, d) => a + d.total, 0), purch.filter((d) => d.customer.name === p.name).reduce((a, d) => a + d.total, 0), partyBalance(p)]); }
    else if (rep === 'outstanding') { head = ['Invoice', 'Party', 'Date', 'Due', 'Days overdue', 'Total', 'Balance']; rows = l.docs.filter((d) => d.type === 'sale' && (d.paid || 0) < d.total).map((d) => [d.no, d.customer.name, d.date, d.due || '', d.due ? Math.max(0, Math.floor((Date.now() - new Date(d.due)) / 864e5)) : 0, d.total, d.total - (d.paid || 0)]); }
    else if (rep === 'expense') { head = ['Date', 'Category', 'Description', 'Amount', 'GST', 'Total']; rows = exps.map((e) => [e.date, e.cat, e.note, e.amount, e.gst + '%', e.total]); }
    const fmt = (v) => (typeof v === 'number' ? (Math.abs(v) >= 1 || v === 0 ? v.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v) : esc(v));
    ctx.actions(`<button class="btn" id="pr">${icon('printer')}<span class="lbl">Print</span></button><button class="btn primary" id="xr">${icon('download')}<span class="lbl">Excel</span></button>`);
    ctx.el.innerHTML = `<div class="rep-layout"><nav class="rep-nav card">${reps.map(([k, t, i]) => `<a href="#/ledger/reports/${k}" class="${k === rep ? 'on' : ''}">${icon(i, 16)}<span>${t}</span></a>`).join('')}<a href="#/ledger/gst">${icon('percent', 16)}<span>GST returns →</span></a></nav>
      <section><div class="page-h"><div><h1>${reps.find((r) => r[0] === rep)[1]}</h1></div><div class="row"><input class="input" type="date" id="rf" value="${range.from}" style="width:auto"><span class="muted">to</span><input class="input" type="date" id="rt" value="${range.to}" style="width:auto"></div></div>${extra}
      <div class="table-wrap" id="rtab"><table class="tbl"><thead><tr>${head.map((h, i) => `<th class="${i && typeof (rows[0] || [])[i] === 'number' ? 'right' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td class="${typeof v === 'number' ? 'right num' : ''}">${fmt(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length}" class="muted center">No data in this period</td></tr>`}</tbody>${rows.length && head.length > 3 && rep !== 'pl' && rep !== 'stock' ? `<tfoot><tr>${head.map((h, i) => { const nums = rows.map((r) => r[i]).filter((v) => typeof v === 'number'); return `<td class="right num"><b>${i === 0 ? 'Total' : nums.length === rows.length && i > 1 && !/days|qty/i.test(h) ? fmt(nums.reduce((a, b) => a + b, 0)) : ''}</b></td>`; }).join('')}</tr></tfoot>` : ''}</table></div></section></div>`;
    $('#rf').onchange = (e) => { range.from = e.target.value; Cos.save(); ctx.refresh(); }; $('#rt').onchange = (e) => { range.to = e.target.value; Cos.save(); ctx.refresh(); };
    $('#xr').onclick = () => Cos.download(Cos.xlsx.write([{ name: rep, rows: [head].concat(rows) }]), 'ledger-' + rep + '.xlsx');
    $('#pr').onclick = () => Cos.printHTML(`<div style="padding:12mm"><h2>${esc((Cos.db.meta.company || {}).name || '')} — ${esc(reps.find((r) => r[0] === rep)[1])}</h2><p>${fmtDate(range.from)} to ${fmtDate(range.to)}</p>${$('#rtab').innerHTML.replace('<table class="tbl"', '<table border="1" cellpadding="5" style="border-collapse:collapse;width:100%;font-size:11px"')}</div>`, rep);
  }

  /* ---------- GST returns ---------- */
  function gstReturns(ctx, tab) {
    const l = L(); tab = tab || 'gstr1'; const per = (l.gstPeriod = l.gstPeriod || new Date().toISOString().slice(0, 7));
    const inP = (d) => d.date.startsWith(per);
    const sales = l.docs.filter((d) => d.type === 'sale' && inP(d)), cns = l.docs.filter((d) => d.type === 'credit' && inP(d)), purch = l.docs.filter((d) => d.type === 'purchase' && inP(d)), dns = l.docs.filter((d) => d.type === 'debit' && inP(d));
    const T = (ds) => ds.reduce((a, d) => { const t = Cos.gst.calc(d); a.taxable += t.taxable; a.cgst += t.cgst; a.sgst += t.sgst; a.igst += t.igst; a.total += t.total; return a; }, { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
    const b2b = sales.filter((d) => d.customer.gstin), b2c = sales.filter((d) => !d.customer.gstin);
    const out = T(sales), cr = T(cns), inp = T(purch), dr = T(dns);
    const hsn = {}; sales.forEach((d) => Cos.gst.calc(d).lines.forEach((ln) => { const k = (ln.hsn || '—') + '|' + ln.gst; hsn[k] = hsn[k] || { hsn: ln.hsn || '—', rate: ln.gst, uqc: ln.unit, qty: 0, val: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 }; const h = hsn[k]; h.qty += Number(ln.qty); h.val += ln._amount; h.taxable += ln._taxable; h.igst += ln._igst; h.cgst += ln._cgst; h.sgst += ln._sgst; }));
    const f = (v) => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    let body = '';
    if (tab === 'gstr1') {
      body = `<div class="card"><div class="card-h"><h3>4A — B2B invoices (registered buyers)</h3><span class="chip">${b2b.length}</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>GSTIN</th><th>Party</th><th>Invoice</th><th>Date</th><th>Place of supply</th><th class="right">Value</th><th class="right">Taxable</th><th class="right">IGST</th><th class="right">CGST</th><th class="right">SGST</th></tr></thead><tbody>${b2b.map((d) => { const t = Cos.gst.calc(d); return `<tr><td class="mono xs">${esc(d.customer.gstin)}</td><td>${esc(d.customer.name)}</td><td>${esc(d.no)}</td><td>${fmtDate(d.date)}</td><td>${esc(d.customer.state)}</td><td class="right num">${f(t.total)}</td><td class="right num">${f(t.taxable)}</td><td class="right num">${f(t.igst)}</td><td class="right num">${f(t.cgst)}</td><td class="right num">${f(t.sgst)}</td></tr>`; }).join('') || '<tr><td colspan="10" class="muted center">No B2B invoices</td></tr>'}</tbody></table></div></div>
        <div class="card mt-16"><div class="card-h"><h3>7 — B2C (small) summary</h3></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Place of supply</th><th>Rate</th><th class="right">Taxable</th><th class="right">IGST</th><th class="right">CGST</th><th class="right">SGST</th></tr></thead><tbody>${(() => { const m = {}; b2c.forEach((d) => Cos.gst.calc(d).slabs.forEach((s) => { const k = d.customer.state + '|' + s.rate; m[k] = m[k] || { st: d.customer.state, rate: s.rate, t: 0, i: 0, c: 0, s: 0 }; m[k].t += s.taxable; m[k].i += s.igst; m[k].c += s.cgst; m[k].s += s.sgst; })); return Object.values(m).map((x) => `<tr><td>${esc(x.st)}</td><td>${x.rate}%</td><td class="right num">${f(x.t)}</td><td class="right num">${f(x.i)}</td><td class="right num">${f(x.c)}</td><td class="right num">${f(x.s)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted center">No B2C sales</td></tr>'; })()}</tbody></table></div></div>
        <div class="card mt-16"><div class="card-h"><h3>9B — Credit notes</h3><span class="chip">${cns.length}</span></div><p class="small">Taxable ${inr(cr.taxable)} · Tax ${inr(cr.cgst + cr.sgst + cr.igst)}</p></div>
        <div class="card mt-16"><div class="card-h"><h3>12 — HSN-wise summary</h3></div><div class="table-wrap"><table class="tbl"><thead><tr><th>HSN</th><th>UQC</th><th>Rate</th><th class="right">Qty</th><th class="right">Total value</th><th class="right">Taxable</th><th class="right">IGST</th><th class="right">CGST</th><th class="right">SGST</th></tr></thead><tbody>${Object.values(hsn).map((h) => `<tr><td>${esc(h.hsn)}</td><td>${esc(h.uqc || '')}</td><td>${h.rate}%</td><td class="right">${h.qty}</td><td class="right num">${f(h.val)}</td><td class="right num">${f(h.taxable)}</td><td class="right num">${f(h.igst)}</td><td class="right num">${f(h.cgst)}</td><td class="right num">${f(h.sgst)}</td></tr>`).join('') || '<tr><td colspan="9" class="muted center">No data</td></tr>'}</tbody></table></div></div>`;
    } else if (tab === 'gstr3b') {
      const netI = Math.max(0, out.igst - cr.igst - (inp.igst - dr.igst)), netC = Math.max(0, out.cgst - cr.cgst - (inp.cgst - dr.cgst)), netS = Math.max(0, out.sgst - cr.sgst - (inp.sgst - dr.sgst));
      body = `<div class="card"><div class="card-h"><h3>3.1 — Outward supplies</h3></div><table class="tbl"><thead><tr><th>Nature</th><th class="right">Taxable</th><th class="right">IGST</th><th class="right">CGST</th><th class="right">SGST</th></tr></thead><tbody><tr><td>(a) Outward taxable supplies</td><td class="right num">${f(out.taxable - cr.taxable)}</td><td class="right num">${f(out.igst - cr.igst)}</td><td class="right num">${f(out.cgst - cr.cgst)}</td><td class="right num">${f(out.sgst - cr.sgst)}</td></tr></tbody></table></div>
        <div class="card mt-16"><div class="card-h"><h3>4 — Eligible ITC</h3></div><table class="tbl"><thead><tr><th>Details</th><th class="right">IGST</th><th class="right">CGST</th><th class="right">SGST</th></tr></thead><tbody><tr><td>(A)(5) All other ITC</td><td class="right num">${f(inp.igst - dr.igst)}</td><td class="right num">${f(inp.cgst - dr.cgst)}</td><td class="right num">${f(inp.sgst - dr.sgst)}</td></tr></tbody></table></div>
        <div class="card mt-16 glass"><div class="card-h"><h3>6.1 — Tax payable (after ITC)</h3></div><div class="kpis"><div class="kpi"><div class="k-label">IGST</div><div class="k-val">${inr(netI)}</div></div><div class="kpi"><div class="k-label">CGST</div><div class="k-val">${inr(netC)}</div></div><div class="kpi"><div class="k-label">SGST</div><div class="k-val">${inr(netS)}</div></div><div class="kpi"><div class="k-label">Total payable</div><div class="k-val" style="color:var(--brand)">${inr(netI + netC + netS)}</div></div></div><p class="xs muted mt-16">Summary prepared from your Billing data for reference. Verify with your tax consultant before filing on the GST portal.</p></div>`;
    } else {
      body = `<div class="card"><div class="card-h"><h3>Purchase register (GSTR-2 reconciliation)</h3></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Supplier GSTIN</th><th>Supplier</th><th>Bill</th><th>Date</th><th class="right">Taxable</th><th class="right">IGST</th><th class="right">CGST</th><th class="right">SGST</th></tr></thead><tbody>${purch.map((d) => { const t = Cos.gst.calc(d); return `<tr><td class="mono xs">${esc(d.customer.gstin || '—')}</td><td>${esc(d.customer.name)}</td><td>${esc(d.no)}</td><td>${fmtDate(d.date)}</td><td class="right num">${f(t.taxable)}</td><td class="right num">${f(t.igst)}</td><td class="right num">${f(t.cgst)}</td><td class="right num">${f(t.sgst)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted center">No purchases this period</td></tr>'}</tbody></table></div></div>`;
    }
    ctx.actions(`<button class="btn" id="gj">${icon('code')}<span class="lbl">GSTR-1 JSON</span></button><button class="btn primary" id="gx">${icon('download')}<span class="lbl">Excel</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>GST returns</h1><p>Return-ready summaries with CGST, SGST and IGST split.</p></div><input class="input" type="month" id="gp" value="${per}" style="width:auto"></div>
      <div class="kpis stagger mb-16"><div class="kpi"><div class="k-label">Output tax</div><div class="k-val">${inr(out.cgst + out.sgst + out.igst)}</div><div class="k-sub">CGST ${inr(out.cgst, 0)} · SGST ${inr(out.sgst, 0)} · IGST ${inr(out.igst, 0)}</div></div><div class="kpi"><div class="k-label">Input tax credit</div><div class="k-val">${inr(inp.cgst + inp.sgst + inp.igst)}</div><div class="k-sub">from ${purch.length} purchase bills</div></div><div class="kpi"><div class="k-label">Taxable turnover</div><div class="k-val">${inr(out.taxable, 0)}</div><div class="k-sub">${sales.length} invoices (${b2b.length} B2B)</div></div></div>
      <div class="tabs mb-16">${[['gstr1', 'GSTR-1'], ['gstr3b', 'GSTR-3B'], ['gstr2', 'Purchases / ITC']].map(([k, t]) => `<button onclick="location.hash='#/ledger/gst/${k}'" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>${body}`;
    $('#gp').onchange = (e) => { l.gstPeriod = e.target.value; Cos.save(); ctx.refresh(); };
    $('#gx').onclick = () => Cos.download(Cos.xlsx.write([{ name: 'B2B', rows: [['GSTIN', 'Party', 'Invoice', 'Date', 'POS', 'Value', 'Taxable', 'IGST', 'CGST', 'SGST']].concat(b2b.map((d) => { const t = Cos.gst.calc(d); return [d.customer.gstin, d.customer.name, d.no, d.date, d.customer.state, t.total, t.taxable, t.igst, t.cgst, t.sgst]; })) }, { name: 'HSN', rows: [['HSN', 'UQC', 'Rate', 'Qty', 'Value', 'Taxable', 'IGST', 'CGST', 'SGST']].concat(Object.values(hsn).map((h) => [h.hsn, h.uqc, h.rate, h.qty, h.val, h.taxable, h.igst, h.cgst, h.sgst])) }, { name: 'Summary', rows: [['Head', 'Taxable', 'IGST', 'CGST', 'SGST'], ['Outward', out.taxable, out.igst, out.cgst, out.sgst], ['Credit notes', cr.taxable, cr.igst, cr.cgst, cr.sgst], ['Inward (ITC)', inp.taxable, inp.igst, inp.cgst, inp.sgst]] }]), 'GST-' + per + '.xlsx');
    $('#gj').onclick = () => { const co = Cos.db.meta.company || {}; const j = { gstin: co.gstin || '', fp: per.slice(5) + per.slice(0, 4), b2b: Object.values(b2b.reduce((m, d) => { const t = Cos.gst.calc(d); const k = d.customer.gstin; m[k] = m[k] || { ctin: k, inv: [] }; m[k].inv.push({ inum: d.no, idt: d.date.split('-').reverse().join('-'), val: t.total, pos: (Object.entries(STATE_CODES).find(([, v]) => v === d.customer.state) || ['00'])[0], rchrg: 'N', inv_typ: 'R', itms: t.slabs.map((s, i) => ({ num: i + 1, itm_det: { rt: s.rate, txval: round2(s.taxable), iamt: round2(s.igst), camt: round2(s.cgst), samt: round2(s.sgst), csamt: 0 } })) }); return m; }, {})), hsn: { data: Object.values(hsn).map((h, i) => ({ num: i + 1, hsn_sc: h.hsn, uqc: 'NOS', qty: h.qty, val: round2(h.val), txval: round2(h.taxable), iamt: round2(h.igst), camt: round2(h.cgst), samt: round2(h.sgst), csamt: 0 })) } }; Cos.download(new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' }), 'GSTR1-' + per + '.json'); };
  }

  /* ---------- settings ---------- */
  function settings(ctx) {
    const l = L(); const co = Cos.db.meta.company; const b = l.business; const s = l.settings; s.prefix = s.prefix || {};
    ctx.actions(`<button class="btn primary" id="ss">${icon('save')}<span class="lbl">Save settings</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Billing settings</h1><p>Business profile, invoice numbering, print templates and payment details.</p></div></div>
      <div class="grid-2"><div class="card"><div class="card-h"><h3>Business profile</h3></div><div class="form-grid">
        <label class="field wide"><span>Business name</span><input class="input" id="bn" value="${esc(co.name || '')}"></label><label class="field"><span>GSTIN</span><input class="input" id="bg" maxlength="15" value="${esc(co.gstin || '')}"></label><label class="field"><span>State</span><select class="select" id="bs">${Cos.STATES.map((x) => `<option ${x === co.state ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field wide"><span>Address</span><input class="input" id="ba" value="${esc(co.address || b.address || '')}"></label><label class="field"><span>Phone</span><input class="input" id="bp" value="${esc(co.phone || '')}"></label><label class="field"><span>Email</span><input class="input" id="be" value="${esc(co.email || '')}"></label>
        <label class="field"><span>PAN</span><input class="input" id="bpan" value="${esc(co.pan || '')}"></label><label class="field"><span>Business type</span><select class="select" id="bt">${['Retail', 'Wholesale', 'Distributor', 'Manufacturer', 'Services', 'Trading'].map((x) => `<option ${x === co.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <div class="field"><span>Logo</span><div class="row"><div class="img-slot" id="lgv">${co.logo ? `<img src="${co.logo}">` : icon('image', 20)}</div><button class="btn sm" id="lgu">Upload</button>${co.logo ? '<button class="btn sm ghost" id="lgx">Remove</button>' : ''}</div></div>
        <div class="field"><span>Signature</span><div class="row"><div class="img-slot" id="sgv">${co.signature ? `<img src="${co.signature}">` : icon('pen', 20)}</div><button class="btn sm" id="sgu">Upload</button></div></div></div></div>
      <div class="col" style="gap:16px"><div class="card"><div class="card-h"><h3>Payments on invoice</h3></div><div class="form-grid"><label class="field wide"><span>UPI ID (prints a scan-to-pay QR)</span><input class="input" id="bu" value="${esc(b.upi || '')}" placeholder="business@upi"></label><label class="field wide"><span>Bank details</span><textarea class="textarea" id="bb">${esc(b.bank || '')}</textarea></label></div></div>
        <div class="card"><div class="card-h"><h3>Print & numbering</h3></div><div class="form-grid"><label class="field"><span>Default template</span><select class="select" id="st">${['modern', 'classic', 'minimal', 'thermal'].map((x) => `<option ${x === s.template ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="field"><span>Theme colour</span><input type="color" id="sc" value="${s.color || '#5B3FD1'}"></label>
          ${Object.keys(DOC).map((k) => `<label class="field"><span>${esc(DOC[k].short)} prefix</span><input class="input" data-pf="${k}" value="${esc(s.prefix[k] || DOC[k].prefix)}"></label>`).join('')}
          <label class="field wide"><span>Default terms</span><textarea class="textarea" id="sterms">${esc(s.terms || '')}</textarea></label></div></div></div></div>`;
    const up = async (key, slot) => { const f = await Cos.pickFile('image/*'); if (!f) return; if (f.size > 600000) return Cos.toast('Please use an image under 600 KB', null, 'error'); co[key] = await Cos.blobToDataURL(f); $(slot).innerHTML = `<img src="${co[key]}">`; Cos.save(); };
    $('#lgu').onclick = () => up('logo', '#lgv'); $('#sgu').onclick = () => up('signature', '#sgv'); if ($('#lgx')) $('#lgx').onclick = () => { co.logo = ''; Cos.save(); ctx.refresh(); };
    $('#bg').oninput = (e) => { const st = STATE_CODES[e.target.value.slice(0, 2)]; if (st) $('#bs').value = st; };
    $('#ss').onclick = () => { Object.assign(co, { name: $('#bn').value.trim(), gstin: $('#bg').value.trim().toUpperCase(), state: $('#bs').value, address: $('#ba').value.trim(), phone: $('#bp').value.trim(), email: $('#be').value.trim(), pan: $('#bpan').value.trim(), type: $('#bt').value }); b.upi = $('#bu').value.trim(); b.bank = $('#bb').value; b.address = co.address; s.template = $('#st').value; s.color = $('#sc').value; s.terms = $('#sterms').value; $$('[data-pf]', ctx.el).forEach((i) => (s.prefix[i.dataset.pf] = i.value)); Cos.log('ledger', 'Updated settings', ''); Cos.save(); Cos.toast('Settings saved'); };
  }

  Cos.register('ledger', {
    name: 'Billing', cat: 'Finance & GST', icon: 'rupee', tagline: 'GST billing with CGST, SGST and IGST, stock, khata, expenses and return-ready reports.',
    nav: [{ id: 'dashboard', label: 'Dashboard', icon: 'home' }, { section: 'Sales' }, { id: 'sale', label: 'Sale invoices', icon: 'receipt' }, { id: 'estimate', label: 'Estimates', icon: 'file-text' }, { id: 'proforma', label: 'Proforma', icon: 'file' }, { id: 'challan', label: 'Delivery challans', icon: 'truck' }, { id: 'credit', label: 'Sale returns', icon: 'rotate-ccw' },
      { section: 'Purchase' }, { id: 'purchase', label: 'Purchase bills', icon: 'shopping-cart' }, { id: 'po', label: 'Purchase orders', icon: 'clipboard' }, { id: 'debit', label: 'Purchase returns', icon: 'rotate-cw' }, { id: 'expenses', label: 'Expenses', icon: 'credit-card' },
      { section: 'Books' }, { id: 'parties', label: 'Parties', icon: 'users' }, { id: 'items', label: 'Items & stock', icon: 'package', badge: true }, { id: 'payments', label: 'Payments', icon: 'dollar-sign' }, { id: 'cash', label: 'Cash & bank', icon: 'briefcase' }, { section: 'Insights' }, { id: 'reports', label: 'Reports', icon: 'bar-chart-2' }, { id: 'gst', label: 'GST returns', icon: 'percent' }, { id: 'settings', label: 'Settings', icon: 'settings' }],
    navAlias: { invoice: 'sale' }, titles: { invoice: 'Document' },
    init: ensure, seed, render,
    badges: () => [['items', L().items.filter((i) => i.type !== 'service' && i.stock <= (i.low || 0)).length]],
    stat: (db) => ({ v: inr((db.ledger.docs || []).filter((d) => d.type === 'sale').reduce((s, d) => s + d.total, 0) / 1e5, 1) + 'L', l: 'total sales' }),
    search: (q) => { const l = L(); const r = []; l.docs.forEach((d) => { if ((d.no + d.customer.name).toLowerCase().includes(q)) r.push({ label: d.no + ' · ' + d.customer.name, sub: DOC[d.type].short + ' · ' + inr(d.total), icon: 'receipt', go: '#/ledger/invoice/' + d.id }); }); l.parties.forEach((p) => { if (p.name.toLowerCase().includes(q)) r.push({ label: p.name, sub: 'Party · balance ' + inr(partyBalance(p)), icon: 'users', go: '#/ledger/parties/' + p.id }); }); l.items.forEach((i) => { if ((i.name + i.hsn).toLowerCase().includes(q)) r.push({ label: i.name, sub: 'Item · ' + inr(i.price) + ' · stock ' + i.stock, icon: 'package', go: '#/ledger/items' }); }); return r; }
  });
})();
