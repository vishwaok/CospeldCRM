/* Docs — office suite home, editor chrome, file storage and Office format readers/writers (no external libraries). */
(function () {
  'use strict';
  const { $, $$, esc, uid, ago, avatar, fmtDate } = Cos;
  const F = () => Cos.db.forma;
  const TYPES = {
    doc: { label: 'Document', icon: 'file-text', ext: 'docx', color: '#2F6BFF' },
    sheet: { label: 'Spreadsheet', icon: 'spreadsheet', ext: 'xlsx', color: '#16A34A' },
    slides: { label: 'Presentation', icon: 'presentation', ext: 'pptx', color: '#F97316' },
    pdf: { label: 'PDF', icon: 'file', ext: 'pdf', color: '#E11D48' }
  };
  Cos.FORMA_TYPES = TYPES;
  Cos.formaIcon = (t) => (TYPES[t] || TYPES.doc).icon;
  const key = (id) => 'forma-' + id;

  /* ================= file ops ================= */
  Cos.forma = {
    async create(type, name, content, extra) {
      const f = Object.assign({ id: uid('f'), type, name: name || 'Untitled ' + TYPES[type].label.toLowerCase(), owner: (Cos.user() || {}).id, created: Date.now(), updated: Date.now(), folder: '', starred: false, shared: false, size: 0 }, extra || {});
      F().files.unshift(f);
      if (content !== undefined) { const s = content instanceof Blob ? content : JSON.stringify(content); f.size = s.size || s.length; await Cos.files.put(key(f.id), content instanceof Blob ? content : s, content instanceof Blob ? content.type : 'application/json'); }
      Cos.log('forma', 'Created ' + TYPES[type].label.toLowerCase(), f.name); Cos.save(); return f;
    },
    async load(f) { return Cos.files.getJSON(key(f.id)); },
    async blob(f) { return Cos.files.get(key(f.id)); },
    async saveContent(f, content) { const s = JSON.stringify(content); f.size = s.length; f.updated = Date.now(); await Cos.files.put(key(f.id), s); Cos.save(); },
    async remove(f) { F().files = F().files.filter((x) => x.id !== f.id); await Cos.files.del(key(f.id)); await Cos.files.del(key(f.id) + '-ann'); Cos.log('forma', 'Deleted file', f.name); Cos.save(); },
    get(id) { return F().files.find((x) => x.id === id); }
  };
  Cos.formaNew = async function (type, tpl) {
    const content = tpl ? tpl.content() : (type === 'doc' ? { html: '<p><br></p>', page: { size: 'A4', orient: 'portrait', margin: 72 } } : type === 'sheet' ? { sheets: [{ name: 'Sheet1', cells: {}, colW: {}, rowH: {} }] } : type === 'slides' ? Cos.slidesBlank ? Cos.slidesBlank() : { slides: [] } : undefined);
    const f = await Cos.forma.create(type, tpl ? tpl.name : null, content);
    Cos.go('#/forma/' + type + '/' + f.id);
  };

  /* ================= templates ================= */
  const TPL = [
    { type: 'doc', name: 'Business proposal', tag: 'DOCX', color: '#2F6BFF', content: () => ({ html: `<h1 style="color:#2F6BFF">Business Proposal</h1><p><b>Prepared for:</b> Client name<br><b>Prepared by:</b> ${esc((Cos.db.meta.company || {}).name || 'Your company')}<br><b>Date:</b> ${fmtDate(Date.now())}</p><h2>1. Executive summary</h2><p>Summarise the client's challenge and the outcome your proposal delivers in two or three sentences.</p><h2>2. Scope of work</h2><ul><li>Site survey and load analysis</li><li>Supply of equipment</li><li>Installation, testing and commissioning</li></ul><h2>3. Commercials</h2><table style="width:100%;border-collapse:collapse" border="1"><tr><th style="padding:6px">Item</th><th style="padding:6px">Qty</th><th style="padding:6px">Amount (₹)</th></tr><tr><td style="padding:6px">Equipment</td><td style="padding:6px">1</td><td style="padding:6px">0.00</td></tr><tr><td style="padding:6px">Installation</td><td style="padding:6px">1</td><td style="padding:6px">0.00</td></tr></table><h2>4. Timeline</h2><p>Delivery within 2 weeks of purchase order.</p><h2>5. Terms</h2><p>50% advance, balance on delivery. Prices exclusive of GST.</p>`, page: { size: 'A4', orient: 'portrait', margin: 72 } }) },
    { type: 'doc', name: 'Meeting minutes', tag: 'DOCX', color: '#5B3FD1', content: () => ({ html: `<h1>Meeting minutes</h1><p><b>Date:</b> ${fmtDate(Date.now())} &nbsp; <b>Time:</b> 10:00 &nbsp; <b>Venue:</b> Conference room</p><h3>Attendees</h3><ul><li>Name — role</li></ul><h3>Agenda</h3><ol><li>Review of last month</li><li>Pipeline update</li><li>Open issues</li></ol><h3>Decisions</h3><p>…</p><h3>Action items</h3><table style="width:100%;border-collapse:collapse" border="1"><tr><th style="padding:6px">Action</th><th style="padding:6px">Owner</th><th style="padding:6px">Due</th></tr><tr><td style="padding:6px">&nbsp;</td><td style="padding:6px">&nbsp;</td><td style="padding:6px">&nbsp;</td></tr></table>`, page: { size: 'A4', orient: 'portrait', margin: 72 } }) },
    { type: 'doc', name: 'Cover letter', tag: 'DOCX', color: '#0EA5E9', content: () => ({ html: `<p style="text-align:right">${fmtDate(Date.now())}</p><p>Hiring Manager<br>Company name<br>City</p><p>Dear Hiring Manager,</p><p>I am writing to apply for the position of … I bring … years of experience in …</p><p>In my current role at …, I …</p><p>I would welcome the chance to discuss how I can contribute to your team.</p><p>Sincerely,<br><b>Your name</b></p>`, page: { size: 'A4', orient: 'portrait', margin: 72 } }) },
    { type: 'sheet', name: 'Monthly budget', tag: 'XLSX', color: '#16A34A', content: () => sheetFrom([['Category', 'Budget', 'Actual', 'Difference'], ['Rent', 35000, 35000, '=B2-C2'], ['Salaries', 90000, 84000, '=B3-C3'], ['Electricity', 7000, 6200, '=B4-C4'], ['Marketing', 20000, 22000, '=B5-C5'], ['Travel', 8000, 5400, '=B6-C6'], ['Total', '=SUM(B2:B6)', '=SUM(C2:C6)', '=SUM(D2:D6)']], { bold: [0, 6] }) },
    { type: 'sheet', name: 'Employee leave tracker', tag: 'XLSX', color: '#059669', content: () => sheetFrom([['ID', 'Name', 'Vacation', 'Sick', 'Personal', 'Total'], [1, 'Name 1', 1.5, 3.5, 0, '=SUM(C2:E2)'], [2, 'Name 2', 0, 0, 3, '=SUM(C3:E3)'], [3, 'Name 3', 2, 0, 0, '=SUM(C4:E4)'], [4, 'Name 4', 0, 1, 0, '=SUM(C5:E5)'], [5, 'Name 5', 0, 0, 0, '=SUM(C6:E6)']], { bold: [0] }) },
    { type: 'sheet', name: 'Sales tracker', tag: 'XLSX', color: '#22C55E', content: () => sheetFrom([['Month', 'Units', 'Price', 'Revenue', 'Target', 'Achieved %'], ['Jan', 42, 24500, '=B2*C2', 1000000, '=D2/E2*100'], ['Feb', 38, 24500, '=B3*C3', 1000000, '=D3/E3*100'], ['Mar', 51, 24500, '=B4*C4', 1100000, '=D4/E4*100'], ['Apr', 47, 24500, '=B5*C5', 1100000, '=D5/E5*100'], ['Total', '=SUM(B2:B5)', '', '=SUM(D2:D5)', '=SUM(E2:E5)', '=AVERAGE(F2:F5)']], { bold: [0, 5] }) },
    { type: 'slides', name: 'Pitch deck', tag: 'PPTX', color: '#F97316', content: () => Cos.slidesTemplate ? Cos.slidesTemplate('pitch') : { slides: [] } },
    { type: 'slides', name: 'Project status', tag: 'PPTX', color: '#E0329A', content: () => Cos.slidesTemplate ? Cos.slidesTemplate('status') : { slides: [] } }
  ];
  function sheetFrom(rows, o) { const cells = {}; rows.forEach((r, ri) => r.forEach((v, ci) => { if (v === '' || v == null) return; const k = Cos.colName(ci) + (ri + 1); const c = typeof v === 'string' && v.startsWith('=') ? { f: v } : { v }; if (o && o.bold && o.bold.includes(ri)) c.s = { b: 1, bg: ri === 0 ? '#E8F5E9' : '' }; cells[k] = c; })); return { sheets: [{ name: 'Sheet1', cells, colW: { 0: 150, 1: 120 }, rowH: {} }] }; }
  Cos.sheetFrom = sheetFrom;
  Cos.colName = (n) => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - m) / 26); } return s; };
  Cos.colIndex = (s) => { let n = 0; for (const c of s.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };

  function tplThumb(t) {
    if (t.type === 'doc') return `<div class="tp-doc"><b style="color:${t.color}">${esc(t.name)}</b><i></i><i></i><i style="width:70%"></i><i></i><i style="width:50%"></i></div>`;
    if (t.type === 'sheet') return `<div class="tp-sheet">${Array.from({ length: 24 }).map((_, i) => `<i style="${i < 4 ? `background:${t.color}33` : ''}"></i>`).join('')}</div>`;
    return `<div class="tp-slide" style="background:linear-gradient(135deg,${t.color},#1e1b4b)"><b>${esc(t.name)}</b><span>Cospeld</span></div>`;
  }

  /* ================= home ================= */
  function home(ctx) {
    const fm = F(); const st = (fm.view = fm.view || { tab: 'all', folder: '', q: '', layout: 'list' });
    ctx.actions(`<button class="btn" id="fUp">${icon('upload')}<span class="lbl">Open file</span></button><button class="btn primary" id="fNew">${icon('plus')}<span class="lbl">New</span></button>`);
    ctx.el.innerHTML = `<div class="forma-home">
      <label class="drop enter" id="drop"><input type="file" id="fi" multiple accept=".docx,.doc,.xlsx,.xls,.csv,.pptx,.pdf,.txt,.md,.html,.htm,.json,.png,.jpg,.jpeg"><span class="drop-ic">${icon('upload-cloud', 26)}</span><b>Choose a file</b><span class="small muted">Drag and drop an Office document here, or click to browse. Supports DOCX, XLSX, CSV, PPTX, PDF, TXT, MD and HTML — large files load progressively.</span></label>
      <h3 class="sec-t">New</h3><div class="new-row stagger">${Object.entries(TYPES).map(([k, t]) => `<button class="new-card" data-new="${k}"><span class="ft ft-${k}" style="width:44px;height:44px">${icon(t.icon, 22)}</span><b>${t.label}</b><span class="xs muted">${k === 'pdf' ? 'Open, read and annotate' : 'Blank ' + t.label.toLowerCase()}</span></button>`).join('')}<button class="new-card" data-new="note"><span class="ft ft-note" style="width:44px;height:44px">${icon('edit-3', 22)}</span><b>Note</b><span class="xs muted">Quick notes in Tasks</span></button></div>
      <div class="row between"><h3 class="sec-t">Recommended templates</h3></div><div class="tpl-row stagger">${TPL.map((t, i) => `<button class="tpl" data-tpl="${i}"><div class="tpl-th">${tplThumb(t)}<span class="tpl-tag" style="background:${t.color}">${t.tag}</span></div><b>${esc(t.name)}</b></button>`).join('')}</div>
      <div class="row between wrap mt-24" style="gap:10px"><h3 class="sec-t" style="margin:0">Files</h3><div class="row wrap" style="gap:8px"><div class="input-group" style="width:240px">${icon('search', 16)}<input class="input sm" id="fq" placeholder="Search files" value="${esc(st.q)}"></div>
        <div class="seg" id="ftab">${[['all', 'All'], ['doc', 'Docs'], ['sheet', 'Sheets'], ['slides', 'Slides'], ['pdf', 'PDF'], ['starred', 'Starred'], ['shared', 'Shared']].map(([k, t]) => `<button data-t="${k}" class="${st.tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="seg"><button data-lay="list" class="${st.layout === 'list' ? 'on' : ''}">${icon('list', 15)}</button><button data-lay="grid" class="${st.layout === 'grid' ? 'on' : ''}">${icon('grid', 15)}</button></div><button class="btn sm" id="nFold">${icon('folder-plus', 15)} Folder</button></div></div>
      <div class="crumbs mt-8" id="fcr"></div><div id="flist" class="mt-8"></div></div>`;
    const draw = () => {
      let files = Cos.visible(fm.files).slice();
      if (st.q) files = files.filter((f) => f.name.toLowerCase().includes(st.q.toLowerCase()));
      else files = files.filter((f) => (f.folder || '') === st.folder);
      if (TYPES[st.tab]) files = files.filter((f) => f.type === st.tab); if (st.tab === 'starred') files = files.filter((f) => f.starred); if (st.tab === 'shared') files = files.filter((f) => f.shared);
      files.sort((a, b) => b.updated - a.updated);
      const folders = st.q ? [] : fm.folders.filter((x) => (x.parent || '') === st.folder);
      const path = []; let cur = st.folder; while (cur) { const fo = fm.folders.find((x) => x.id === cur); if (!fo) break; path.unshift(fo); cur = fo.parent; }
      $('#fcr').innerHTML = `<a data-fo="">${icon('home', 14)} My files</a>${path.map((p) => `${icon('chevron-right', 14)}<a data-fo="${p.id}">${esc(p.name)}</a>`).join('')}`;
      const fh = (f) => st.layout === 'grid'
        ? `<div class="fgrid-i" data-open="${f.id}" draggable="true" data-id="${f.id}"><div class="fg-th ft-${f.type}">${icon(TYPES[f.type].icon, 34)}</div><div class="row" style="gap:6px;padding:10px"><div class="grow"><b class="ellipsis small" style="display:block">${esc(f.name)}</b><span class="xs muted">${ago(f.updated)}</span></div><button class="icon-btn" data-fm="${f.id}">${icon('more-vertical', 16)}</button></div></div>`
        : `<tr data-open="${f.id}" class="click" draggable="true" data-id="${f.id}"><td><div class="row" style="gap:10px"><span class="ft ft-${f.type}">${icon(TYPES[f.type].icon, 16)}</span><b>${esc(f.name)}</b>${f.starred ? `<span style="color:#F5A524">${icon('star', 14)}</span>` : ''}${f.shared ? `<span class="chip fill">${icon('users', 12)} Shared</span>` : ''}</div></td><td>${avatar(Cos.userName(f.owner), 'sm')} <span class="small">${esc(Cos.userName(f.owner))}</span></td><td class="small muted">${ago(f.updated)}</td><td class="small muted">${f.size ? (f.size / 1024).toFixed(1) + ' KB' : '—'}</td><td class="acts"><button class="icon-btn" data-fm="${f.id}">${icon('more-horizontal')}</button></td></tr>`;
      const foh = (fo) => st.layout === 'grid' ? `<div class="fgrid-i folder" data-fo="${fo.id}" data-zone="${fo.id}"><div class="fg-th">${icon('folder', 34)}</div><div style="padding:10px"><b class="small">${esc(fo.name)}</b><div class="xs muted">${fm.files.filter((f) => f.folder === fo.id).length} files</div></div></div>` : `<tr class="click" data-fo="${fo.id}" data-zone="${fo.id}"><td><div class="row" style="gap:10px"><span class="ft" style="background:#F5A524">${icon('folder', 16)}</span><b>${esc(fo.name)}</b></div></td><td></td><td class="small muted">${fm.files.filter((f) => f.folder === fo.id).length} files</td><td></td><td class="acts"><button class="icon-btn" data-fom="${fo.id}">${icon('more-horizontal')}</button></td></tr>`;
      $('#flist').innerHTML = !files.length && !folders.length ? Cos.empty('folder', 'Nothing here yet', 'Create a document or drop files above.') : st.layout === 'grid' ? `<div class="fgrid">${folders.map(foh).join('')}${files.map(fh).join('')}</div>` : `<div class="table-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Owner</th><th>Modified</th><th>Size</th><th></th></tr></thead><tbody>${folders.map(foh).join('')}${files.map(fh).join('')}</tbody></table></div>`;
      $$('[data-open]', ctx.el).forEach((r) => r.onclick = (e) => { if (e.target.closest('[data-fm]')) return; const f = Cos.forma.get(r.dataset.open); Cos.go('#/forma/' + f.type + '/' + f.id); });
      $$('[data-fo]', ctx.el).forEach((r) => r.onclick = (e) => { if (e.target.closest('[data-fom]')) return; st.folder = r.dataset.fo; draw(); });
      $$('[data-fm]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); fileMenu(b, Cos.forma.get(b.dataset.fm), draw); });
      $$('[data-fom]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const fo = fm.folders.find((x) => x.id === b.dataset.fom); Cos.menu(b, [{ label: 'Rename', icon: 'edit', run: async () => { const n = await Cos.prompt('Rename folder', fo.name); if (n) { fo.name = n; Cos.save(); draw(); } } }, { label: 'Delete folder', icon: 'trash-2', danger: true, run: () => { fm.files.forEach((f) => { if (f.folder === fo.id) f.folder = fo.parent || ''; }); fm.folders = fm.folders.filter((x) => x !== fo); Cos.save(); draw(); } }], { right: true }); });
      // drag files into folders
      $$('[draggable="true"]', ctx.el).forEach((r) => r.ondragstart = (e) => e.dataTransfer.setData('text/cos-file', r.dataset.id));
      $$('[data-zone]', ctx.el).forEach((z) => { z.ondragover = (e) => { e.preventDefault(); z.classList.add('over'); }; z.ondragleave = () => z.classList.remove('over'); z.ondrop = (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/cos-file'); const f = Cos.forma.get(id); if (f) { f.folder = z.dataset.zone; Cos.save(); Cos.toast('Moved to folder'); draw(); } }; });
    };
    $('#fq').oninput = Cos.debounce((e) => { st.q = e.target.value; draw(); }, 120);
    $$('#ftab button').forEach((b) => b.onclick = () => { st.tab = b.dataset.t; $$('#ftab button').forEach((x) => x.classList.toggle('on', x === b)); draw(); });
    $$('[data-lay]').forEach((b) => b.onclick = () => { st.layout = b.dataset.lay; $$('[data-lay]').forEach((x) => x.classList.toggle('on', x === b)); Cos.save(); draw(); });
    $('#nFold').onclick = async () => { const n = await Cos.prompt('New folder', 'New folder'); if (n) { fm.folders.push({ id: uid('fo'), name: n, parent: st.folder, owner: (Cos.user() || {}).id }); Cos.save(); draw(); } };
    $$('[data-new]').forEach((b) => b.onclick = async () => { const t = b.dataset.new; if (t === 'note') return Cos.go('#/tempo/notes'); if (t === 'pdf') { const f = await Cos.pickFile('.pdf'); if (f) importFiles([f]); return; } Cos.formaNew(t); });
    $$('[data-tpl]').forEach((b) => b.onclick = () => { const t = TPL[+b.dataset.tpl]; Cos.formaNew(t.type, t); });
    $('#fNew').onclick = (e) => Cos.menu(e.currentTarget, Object.entries(TYPES).filter(([k]) => k !== 'pdf').map(([k, t]) => ({ label: 'New ' + t.label.toLowerCase(), icon: t.icon, run: () => Cos.formaNew(k) })).concat([{ label: 'Open PDF…', icon: 'file', run: async () => { const f = await Cos.pickFile('.pdf'); if (f) importFiles([f]); } }]), { right: true });
    $('#fUp').onclick = () => $('#fi').click();
    $('#fi').onchange = (e) => importFiles(Array.from(e.target.files));
    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => importFiles(Array.from(e.dataTransfer.files)));
    draw();
    async function importFiles(list) {
      for (const file of list) {
        const n = file.name; const ext = n.split('.').pop().toLowerCase(); const base = n.replace(/\.[^.]+$/, '');
        const t = Cos.toastProgress('Opening ' + n + '…');
        try {
          let f;
          if (ext === 'docx') f = await Cos.forma.create('doc', base, { html: await Cos.docxToHtml(await file.arrayBuffer()), page: { size: 'A4', orient: 'portrait', margin: 72 } });
          else if (['txt', 'md'].includes(ext)) { const txt = await file.text(); f = await Cos.forma.create('doc', base, { html: ext === 'md' ? Cos.mdToHtml(txt) : txt.split(/\r?\n/).map((l) => `<p>${esc(l) || '<br>'}</p>`).join(''), page: { size: 'A4', orient: 'portrait', margin: 72 } }); }
          else if (['html', 'htm'].includes(ext)) { const d = new DOMParser().parseFromString(await file.text(), 'text/html'); d.querySelectorAll('script,style,link,meta').forEach((x) => x.remove()); f = await Cos.forma.create('doc', base, { html: d.body.innerHTML, page: { size: 'A4', orient: 'portrait', margin: 72 } }); }
          else if (ext === 'xlsx') { const sh = await Cos.xlsx.read(await file.arrayBuffer()); f = await Cos.forma.create('sheet', base, { sheets: sh.map((s) => ({ name: s.name, cells: s.cells, colW: s.colW || {}, rowH: {} })) }); }
          else if (ext === 'csv') { const rows = Cos.parseCSV(await file.text()); const cells = {}; rows.forEach((r, ri) => r.forEach((v, ci) => { if (v !== '') { const nv = v !== '' && !isNaN(v) && v.trim() !== '' ? Number(v) : v; cells[Cos.colName(ci) + (ri + 1)] = { v: nv }; } })); f = await Cos.forma.create('sheet', base, { sheets: [{ name: base.slice(0, 30), cells, colW: {}, rowH: {} }] }); }
          else if (ext === 'pptx') f = await Cos.forma.create('slides', base, await Cos.pptxRead(await file.arrayBuffer()));
          else if (ext === 'pdf') f = await Cos.forma.create('pdf', base, new Blob([await file.arrayBuffer()], { type: 'application/pdf' }));
          else if (ext === 'json') { const j = JSON.parse(await file.text()); if (j.format === 'cospeld-file' && j.file) f = await Cos.forma.create(j.file.type, j.file.name, j.content); else throw new Error('Unknown JSON file'); }
          else if (['png', 'jpg', 'jpeg'].includes(ext)) { const url = await Cos.blobToDataURL(file); f = await Cos.forma.create('doc', base, { html: `<p><img src="${url}" style="max-width:100%"></p>`, page: { size: 'A4', orient: 'portrait', margin: 72 } }); }
          else if (ext === 'doc' || ext === 'xls' || ext === 'ppt') throw new Error('Old binary Office formats (.' + ext + ') are not supported. Save as .' + ext + 'x first.');
          else throw new Error('Unsupported file type: .' + ext);
          t.done(n + ' opened'); f.folder = st.folder; Cos.save();
          if (list.length === 1) Cos.go('#/forma/' + f.type + '/' + f.id); else draw();
        } catch (err) { console.error(err); t.fail(err.message); }
      }
    }
  }
  Cos.toastProgress = function (msg) {
    const box = $('#toasts'); const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = `<svg class="ic spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg><span>${esc(msg)}</span>`; box.appendChild(el);
    const end = (m, err) => { el.innerHTML = icon(err ? 'alert-circle' : 'check-circle', 18) + '<span>' + esc(m) + '</span>'; if (err) el.classList.add('error'); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, err ? 5000 : 2200); };
    return { done: (m) => end(m), fail: (m) => end(m, true) };
  };

  function fileMenu(btn, f, after) {
    const users = Cos.db.users.filter((u) => u.id !== f.owner);
    Cos.menu(btn, [{ label: 'Open', icon: 'external-link', run: () => Cos.go('#/forma/' + f.type + '/' + f.id) }, { label: 'Rename', icon: 'edit', run: async () => { const n = await Cos.prompt('Rename', f.name); if (n) { f.name = n; Cos.save(); after(); } } },
      { label: f.starred ? 'Remove star' : 'Star', icon: 'star', run: () => { f.starred = !f.starred; Cos.save(); after(); } }, { label: f.shared ? 'Stop sharing with team' : 'Share with team', icon: 'users', run: () => { f.shared = !f.shared; Cos.log('forma', f.shared ? 'Shared file' : 'Unshared file', f.name); Cos.save(); Cos.toast(f.shared ? 'Everyone in the workspace can open this file' : 'File is private again'); after(); } },
      { label: 'Duplicate', icon: 'copy', run: async () => { const c = await Cos.forma.load(f); const b = !c ? await Cos.forma.blob(f) : null; await Cos.forma.create(f.type, f.name + ' (copy)', c || b); after(); } },
      { label: 'Move to folder', icon: 'folder', run: () => { const fos = F().folders; Cos.modal({ title: 'Move to folder', size: 'sm', body: `<select class="select" id="mf"><option value="">My files (root)</option>${fos.map((x) => `<option value="${x.id}" ${f.folder === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`, ok: 'Move', onOk: (m) => { f.folder = $('#mf', m).value; Cos.save(); after(); } }); } },
      { label: 'Download as .' + TYPES[f.type].ext, icon: 'download', run: () => Cos.formaExport(f, TYPES[f.type].ext) }, { label: 'Download as Cospeld JSON', icon: 'code', run: () => Cos.formaExport(f, 'json') },
      users.length && Cos.isAdmin() ? { label: 'Transfer ownership', icon: 'user-check', run: () => Cos.modal({ title: 'Transfer ownership', size: 'sm', body: `<select class="select" id="to">${users.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>`, ok: 'Transfer', onOk: (m) => { f.owner = $('#to', m).value; Cos.save(); after(); } }) } : null,
      '-', { label: 'Delete', icon: 'trash-2', danger: true, run: async () => { if (await Cos.confirm('Delete "' + f.name + '"?', 'The file will be permanently removed.')) { await Cos.forma.remove(f); after(); } } }].filter(Boolean), { right: true });
  }

  Cos.formaExport = async function (f, fmt) {
    const c = await Cos.forma.load(f); const name = f.name.replace(/[\\/:*?"<>|]/g, '_');
    if (fmt === 'json') { const blob = f.type === 'pdf' ? await Cos.forma.blob(f) : null; return Cos.download(new Blob([JSON.stringify({ format: 'cospeld-file', version: 1, file: f, content: c || (blob ? await Cos.blobToDataURL(blob) : null) })], { type: 'application/json' }), name + '.cospeld.json'); }
    if (f.type === 'doc') { if (fmt === 'docx') return Cos.download(Cos.htmlToDocx(c.html, c.page), name + '.docx'); if (fmt === 'html') return Cos.download(new Blob([`<!doctype html><meta charset="utf-8"><title>${esc(f.name)}</title><body style="max-width:800px;margin:40px auto;font-family:Calibri,Arial">${c.html}</body>`], { type: 'text/html' }), name + '.html'); if (fmt === 'txt') { const d = document.createElement('div'); d.innerHTML = c.html; return Cos.download(new Blob([d.innerText], { type: 'text/plain' }), name + '.txt'); } if (fmt === 'md') return Cos.download(new Blob([Cos.htmlToMd(c.html)], { type: 'text/markdown' }), name + '.md'); }
    if (f.type === 'sheet') { if (fmt === 'xlsx') return Cos.download(Cos.xlsx.writeSheets(c.sheets), name + '.xlsx'); if (fmt === 'csv') { const s = c.sheets[0]; const { rows } = Cos.sheetToRows(s, true); return Cos.download(new Blob(['﻿' + rows.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n')], { type: 'text/csv' }), name + '.csv'); } }
    if (f.type === 'slides' && fmt === 'pptx') return Cos.download(await Cos.pptxWrite(c), name + '.pptx');
    if (f.type === 'pdf') return Cos.download(await Cos.forma.blob(f), name + '.pdf');
  };

  /* ================= shared editor chrome (ZIZIYI-style) ================= */
  Cos.formaChrome = function (ctx, f, cfg) {
    const tabs = Object.keys(cfg.tabs);
    ctx.el.innerHTML = `<div class="fx fx-${f.type}">
      <header class="fx-top"><a class="fx-logo" href="#/forma" data-tip="Back to Docs">${Cos.appTile('forma', 28)}</a><div class="fx-title"><input id="fxName" value="${esc(f.name)}" spellcheck="false"><div class="fx-sub"><span class="ft-dot" style="background:${TYPES[f.type].color}"></span>${TYPES[f.type].label} · <span id="fxSave">Saved</span></div></div>
        <div class="fx-q"><button class="icon-btn" data-cmd="undo" data-tip="Undo (Ctrl+Z)">${icon('rotate-ccw', 17)}</button><button class="icon-btn" data-cmd="redo" data-tip="Redo (Ctrl+Y)">${icon('rotate-cw', 17)}</button><button class="icon-btn" id="fxSaveBtn" data-tip="Save (Ctrl+S)">${icon('save', 17)}</button></div>
        <span class="grow"></span><div class="row" style="gap:6px"><button class="icon-btn" data-search data-tip="Search">${icon('search', 18)}</button><button class="icon-btn muse-btn" data-muse data-tip="Assistant">${icon('sparkles', 18)}</button><button class="btn sm" id="fxShare">${icon('users', 15)}<span class="hide-m">${f.shared ? 'Shared' : 'Share'}</span></button>${cfg.present ? `<button class="btn sm primary" id="fxPresent">${icon('play', 15)}<span class="hide-m">Present</span></button>` : ''}<a class="icon-btn" href="#/forma" data-tip="Close">${icon('x', 18)}</a></div></header>
      <nav class="fx-tabs"><button class="fx-file" id="fxFile">File</button>${tabs.map((t, i) => `<button data-tab="${t}" class="${i === 0 ? 'on' : ''}">${t}</button>`).join('')}</nav>
      <div class="fx-ribbon" id="fxRibbon"></div>
      <div class="fx-body" id="fxBody"></div>
      <footer class="fx-status" id="fxStatus"></footer></div>`;
    const ribbon = $('#fxRibbon', ctx.el);
    const showTab = (t) => { ribbon.innerHTML = cfg.tabs[t]; ribbon.classList.remove('swap'); void ribbon.offsetWidth; ribbon.classList.add('swap'); $$('.fx-tabs [data-tab]', ctx.el).forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); if (cfg.onTab) cfg.onTab(t, ribbon); };
    $$('.fx-tabs [data-tab]', ctx.el).forEach((b) => b.onclick = () => showTab(b.dataset.tab));
    $('#fxName', ctx.el).onchange = (e) => { f.name = e.target.value.trim() || f.name; Cos.log('forma', 'Renamed file', f.name); Cos.save(); };
    $('#fxShare', ctx.el).onclick = () => { f.shared = !f.shared; Cos.save(); $('#fxShare', ctx.el).innerHTML = icon('users', 15) + '<span class="hide-m">' + (f.shared ? 'Shared' : 'Share') + '</span>'; Cos.toast(f.shared ? 'Shared with your workspace' : 'Now private'); };
    $('#fxFile', ctx.el).onclick = (e) => Cos.menu(e.currentTarget, [{ label: 'New document', icon: 'file-text', run: () => Cos.formaNew('doc') }, { label: 'New spreadsheet', icon: 'spreadsheet', run: () => Cos.formaNew('sheet') }, { label: 'New presentation', icon: 'presentation', run: () => Cos.formaNew('slides') }, '-', ...(cfg.fileMenu || []), '-', { label: 'Download Cospeld JSON', icon: 'code', run: () => Cos.formaExport(f, 'json') }, { label: 'Make a copy', icon: 'copy', run: async () => { await cfg.save(); const c = await Cos.forma.load(f); const n = await Cos.forma.create(f.type, f.name + ' (copy)', c); Cos.go('#/forma/' + f.type + '/' + n.id); } }, { label: 'File info', icon: 'info', run: () => Cos.modal({ title: 'File info', size: 'sm', foot: false, body: `<div class="kv one"><div><span>Name</span><div>${esc(f.name)}</div></div><div><span>Type</span><div>${TYPES[f.type].label}</div></div><div><span>Owner</span><div>${esc(Cos.userName(f.owner))}</div></div><div><span>Created</span><div>${Cos.fmtTime(f.created)}</div></div><div><span>Modified</span><div>${Cos.fmtTime(f.updated)}</div></div><div><span>Size</span><div>${(f.size / 1024).toFixed(1)} KB</div></div></div>` }) }, { label: 'Close', icon: 'x', run: () => Cos.go('#/forma') }]);
    $('#fxSaveBtn', ctx.el).onclick = () => cfg.save(true);
    $$('[data-search]', ctx.el).forEach((b) => b.onclick = Cos.openSearch); $$('[data-muse]', ctx.el).forEach((b) => b.onclick = () => Cos.openMusePanel && Cos.openMusePanel());
    if (cfg.present) $('#fxPresent', ctx.el).onclick = cfg.present;
    const setSaved = (s) => { const el = $('#fxSave', ctx.el); if (el) el.textContent = s; };
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); cfg.save(true); } };
    document.addEventListener('keydown', onKey);
    const prevClean = Cos.cleanup; Cos.cleanup = () => { document.removeEventListener('keydown', onKey); if (cfg.cleanup) cfg.cleanup(); if (prevClean) prevClean(); };
    showTab(tabs[0]);
    return { body: $('#fxBody', ctx.el), status: $('#fxStatus', ctx.el), ribbon, setSaved, showTab };
  };
  /* ribbon helpers */
  Cos.rb = {
    group: (label, inner) => `<div class="rg"><div class="rg-b">${inner}</div><div class="rg-l">${esc(label)}</div></div>`,
    btn: (cmd, ic, tip, extra) => `<button class="rb" data-cmd="${cmd}" data-tip="${esc(tip)}" ${extra || ''}>${icon(ic, 17)}</button>`,
    big: (cmd, ic, label, extra) => `<button class="rb big" data-cmd="${cmd}" ${extra || ''}>${icon(ic, 22)}<span>${esc(label)}</span></button>`,
    sel: (cmd, opts, val, w) => `<select class="rsel" data-cmd="${cmd}" style="width:${w || 110}px">${opts.map((o) => { const v = typeof o === 'object' ? o.v : o; const l = typeof o === 'object' ? o.l : o; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`,
    color: (cmd, ic, tip, val) => `<label class="rb rcolor" data-tip="${esc(tip)}">${icon(ic, 17)}<i style="background:${val}"></i><input type="color" data-cmd="${cmd}" value="${val}"></label>`
  };

  /* ================= render ================= */
  function render(view, ctx) {
    if (view === 'home' || !ctx.params[0]) return home(ctx);
    const f = Cos.forma.get(ctx.params[0]);
    if (!f) { ctx.el.innerHTML = Cos.empty('alert-circle', 'File not found', 'It may have been deleted.'); return; }
    if (!Cos.isAdmin() && f.owner !== (Cos.user() || {}).id && !f.shared) { ctx.el.innerHTML = Cos.empty('lock', 'This file is private', 'Ask the owner to share it with the workspace.'); return; }
    Cos.log('forma', 'Opened ' + TYPES[f.type].label.toLowerCase(), f.name);
    const ed = { doc: Cos.formaDoc, sheet: Cos.formaSheet, slides: Cos.formaSlides, pdf: Cos.formaPdf }[f.type];
    if (f.type !== 'pdf' && f.size) { Cos.files.get(key(f.id)).then((b) => { if (!b) { ctx.el.innerHTML = `<div style="padding:40px">${Cos.empty('alert-circle', 'This file could not be loaded', 'Its content is missing from storage. Restore a backup from Settings → Data & storage.', '<a class="btn" href="#/forma">Back to Docs</a>')}</div>`; return; } ed(ctx, f); }); return; }
    if (!ed) { ctx.el.innerHTML = Cos.empty('alert-circle', 'Editor not available', ''); return; }
    ed(ctx, f);
  }

  Cos.register('forma', {
    name: 'Docs', cat: 'Office suite', icon: 'layers', tagline: 'Write, build, present and calculate — together, with large files in mind.',
    nav: [{ id: 'home', label: 'Home', icon: 'home' }],
    full: (view, parts) => !!parts[1] && ['doc', 'sheet', 'slides', 'pdf'].includes(view),
    init: (db) => { if (!db.forma.files) db.forma.files = []; if (!db.forma.folders) db.forma.folders = []; },
    seed: async (db, u) => {
      await Cos.forma.create('doc', 'Proposal — Sunrise Hospital', TPL[0].content(), { owner: u.id, shared: true });
      await Cos.forma.create('sheet', 'Monthly budget', TPL[3].content(), { owner: u.id });
      if (Cos.slidesTemplate) await Cos.forma.create('slides', 'Q4 sales review', Cos.slidesTemplate('pitch'), { owner: u.id, shared: true });
      const other = db.users[2] || u; await Cos.forma.create('doc', 'Site survey notes — Apex', { html: '<h1>Site survey — Apex Textiles</h1><p>Load measured: 96 kW peak. Recommend 3 × 40 kVA in parallel redundant config.</p><ul><li>Battery room needs ventilation</li><li>Earthing pit to be re-done</li></ul>', page: { size: 'A4', orient: 'portrait', margin: 72 } }, { owner: other.id });
    },
    render,
    stat: (db) => ({ v: Cos.visible(db.forma.files || []).length, l: 'files' }),
    search: (q) => Cos.visible(F().files).filter((f) => f.name.toLowerCase().includes(q)).map((f) => ({ label: f.name, sub: TYPES[f.type].label + ' · ' + ago(f.updated), icon: TYPES[f.type].icon, go: '#/forma/' + f.type + '/' + f.id }))
  });

  /* ================= XML helpers ================= */
  const xmlEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  Cos.xmlEsc = xmlEsc;
  const parseXML = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const byTag = (el, tag) => Array.from(el.getElementsByTagName(tag));
  const firstTag = (el, tag) => el.getElementsByTagName(tag)[0];

  /* ================= XLSX ================= */
  Cos.xlsx = {
    write(sheets) { // [{name, rows:[[]]}]
      return this.writeSheets(sheets.map((s) => { const cells = {}; s.rows.forEach((r, ri) => r.forEach((v, ci) => { if (v !== '' && v != null) cells[Cos.colName(ci) + (ri + 1)] = { v, s: ri === 0 ? { b: 1 } : undefined }; })); return { name: s.name, cells }; }));
    },
    writeSheets(sheets) {
      const files = [];
      const ws = sheets.map((s, i) => {
        const rows = {}; for (const [k, c] of Object.entries(s.cells || {})) { const m = k.match(/^([A-Z]+)(\d+)$/); if (!m) continue; (rows[m[2]] = rows[m[2]] || []).push([Cos.colIndex(m[1]), k, c]); }
        const body = Object.keys(rows).map(Number).sort((a, b) => a - b).map((r) => `<row r="${r}">${rows[r].sort((a, b) => a[0] - b[0]).map(([, k, c]) => {
          const st = c.s && c.s.b ? ' s="1"' : '';
          const val = c.f ? Cos.sheetValue ? Cos.sheetValue(s, k) : c.v : c.v;
          if (c.f) return `<c r="${k}"${st}${typeof val === 'number' ? '' : ' t="str"'}><f>${xmlEsc(c.f.replace(/^=/, ''))}</f>${val !== undefined && val !== '' ? `<v>${xmlEsc(val)}</v>` : ''}</c>`;
          if (typeof c.v === 'number') return `<c r="${k}"${st}><v>${c.v}</v></c>`;
          if (typeof c.v === 'boolean') return `<c r="${k}" t="b"${st}><v>${c.v ? 1 : 0}</v></c>`;
          return `<c r="${k}" t="inlineStr"${st}><is><t xml:space="preserve">${xmlEsc(c.v)}</t></is></c>`;
        }).join('')}</row>`).join('');
        const cols = s.colW && Object.keys(s.colW).length ? `<cols>${Object.entries(s.colW).map(([c, w]) => `<col min="${+c + 1}" max="${+c + 1}" width="${(w / 7).toFixed(1)}" customWidth="1"/>`).join('')}</cols>` : '';
        files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${body}</sheetData></worksheet>` });
        return s;
      });
      files.unshift(
        { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ws.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
        { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
        { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${ws.map((s, i) => `<sheet name="${xmlEsc(String(s.name || 'Sheet' + (i + 1)).slice(0, 31).replace(/[\\/?*[\]:]/g, ''))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
        { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ws.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${ws.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
        { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>` }
      );
      return new Blob([Cos.zip.create(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    },
    async read(buf) {
      const z = await Cos.zip.read(buf); const T = Cos.zip.text;
      const wb = parseXML(T(z['xl/workbook.xml'])); const rels = parseXML(T(z['xl/_rels/workbook.xml.rels']));
      const relMap = {}; byTag(rels, 'Relationship').forEach((r) => (relMap[r.getAttribute('Id')] = r.getAttribute('Target')));
      const ss = z['xl/sharedStrings.xml'] ? byTag(parseXML(T(z['xl/sharedStrings.xml'])), 'si').map((si) => byTag(si, 't').map((t) => t.textContent).join('')) : [];
      const styles = z['xl/styles.xml'] ? parseXML(T(z['xl/styles.xml'])) : null; const boldFonts = new Set(); let xfs = [];
      if (styles) { const fonts = firstTag(styles, 'fonts'); if (fonts) byTag(fonts, 'font').forEach((f, i) => { if (firstTag(f, 'b')) boldFonts.add(i); }); const cx = firstTag(styles, 'cellXfs'); if (cx) xfs = byTag(cx, 'xf').map((x) => +x.getAttribute('fontId') || 0); }
      return byTag(wb, 'sheet').map((sh) => {
        const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        let path = relMap[rid] || ''; path = path.startsWith('/') ? path.slice(1) : 'xl/' + path.replace(/^\.\//, '');
        const doc = parseXML(T(z[path])); const cells = {}; const rowsArr = []; const colW = {};
        byTag(doc, 'col').forEach((c) => { const w = parseFloat(c.getAttribute('width')); for (let i = +c.getAttribute('min'); i <= Math.min(+c.getAttribute('max'), 200); i++) colW[i - 1] = Math.round(w * 7); });
        byTag(doc, 'c').forEach((c) => {
          const r = c.getAttribute('r'); const t = c.getAttribute('t'); const vEl = firstTag(c, 'v'); const fEl = firstTag(c, 'f'); let v = vEl ? vEl.textContent : '';
          if (t === 's') v = ss[+v] || ''; else if (t === 'inlineStr') v = byTag(c, 't').map((x) => x.textContent).join(''); else if (t === 'b') v = v === '1'; else if (t !== 'str' && t !== 'e' && v !== '') v = Number(v);
          const cell = {}; if (fEl && fEl.textContent) { cell.f = '=' + fEl.textContent; cell.v = v; } else cell.v = v;
          const s = +c.getAttribute('s') || 0; if (boldFonts.has(xfs[s])) cell.s = { b: 1 };
          if (cell.v === '' && !cell.f) return; cells[r] = cell;
          const m = r.match(/^([A-Z]+)(\d+)$/); const ri = +m[2] - 1, ci = Cos.colIndex(m[1]); (rowsArr[ri] = rowsArr[ri] || [])[ci] = v;
        });
        return { name: sh.getAttribute('name'), cells, rows: Array.from(rowsArr, (r) => Array.from(r || [], (x) => (x == null ? '' : x))), colW };
      });
    }
  };

  /* ================= DOCX ================= */
  Cos.htmlToDocx = function (html, page) {
    const div = document.createElement('div'); div.innerHTML = html; const media = []; let rid = 10;
    const hexOf = (c) => { if (!c) return ''; if (c.startsWith('#')) return c.slice(1, 7).toUpperCase(); const m = c.match(/\d+/g); return m ? m.slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() : ''; };
    const runs = (node, st) => {
      let out = '';
      node.childNodes.forEach((n) => {
        if (n.nodeType === 3) { const t = n.textContent; if (!t) return; out += `<w:r><w:rPr>${st.b ? '<w:b/>' : ''}${st.i ? '<w:i/>' : ''}${st.u ? '<w:u w:val="single"/>' : ''}${st.s ? '<w:strike/>' : ''}${st.color ? `<w:color w:val="${st.color}"/>` : ''}${st.hl ? `<w:shd w:val="clear" w:color="auto" w:fill="${st.hl}"/>` : ''}${st.sz ? `<w:sz w:val="${st.sz}"/>` : ''}${st.font ? `<w:rFonts w:ascii="${xmlEsc(st.font)}" w:hAnsi="${xmlEsc(st.font)}"/>` : ''}${st.sup ? '<w:vertAlign w:val="superscript"/>' : ''}${st.sub ? '<w:vertAlign w:val="subscript"/>' : ''}</w:rPr><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`; return; }
        if (n.nodeType !== 1) return; const tag = n.tagName.toLowerCase(); const s2 = Object.assign({}, st); const css = n.style || {};
        if (tag === 'b' || tag === 'strong' || +css.fontWeight >= 600 || css.fontWeight === 'bold') s2.b = 1; if (tag === 'i' || tag === 'em' || css.fontStyle === 'italic') s2.i = 1; if (tag === 'u' || (css.textDecoration || '').includes('underline')) s2.u = 1; if (tag === 's' || tag === 'strike' || (css.textDecoration || '').includes('line-through')) s2.s = 1; if (tag === 'sup') s2.sup = 1; if (tag === 'sub') s2.sub = 1;
        if (css.color) s2.color = hexOf(css.color); if (tag === 'font' && n.getAttribute('color')) s2.color = hexOf(n.getAttribute('color')); if (css.backgroundColor) s2.hl = hexOf(css.backgroundColor);
        if (css.fontSize) { const px = parseFloat(css.fontSize); if (px) s2.sz = Math.round((css.fontSize.endsWith('pt') ? px : px * 0.75) * 2); } if (tag === 'font' && n.getAttribute('size')) s2.sz = [0, 16, 20, 24, 28, 36, 48, 72][+n.getAttribute('size')] || 22;
        if (css.fontFamily) s2.font = css.fontFamily.split(',')[0].replace(/['"]/g, ''); if (tag === 'font' && n.getAttribute('face')) s2.font = n.getAttribute('face');
        if (tag === 'br') { out += '<w:r><w:br/></w:r>'; return; }
        if (tag === 'img') { const src = n.getAttribute('src') || ''; const m = src.match(/^data:image\/(png|jpe?g|gif);base64,(.*)$/); if (m) { const id = 'rId' + rid++; const ext = m[1] === 'jpeg' ? 'jpg' : m[1]; const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)); const w = n.naturalWidth || n.width || parseFloat(n.style.width) || 400, h = n.naturalHeight || n.height || 300; const maxW = 600; const sc = Math.min(1, maxW / w); const cx = Math.round(w * sc * 9525), cy = Math.round(h * sc * 9525); media.push({ id, name: `media/image${media.length + 1}.${ext}`, data: bin, ext }); out += `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${rid}" name="Picture ${rid}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${rid}" name="img"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`; } return; }
        if (tag === 'a' && n.getAttribute('href')) s2.color = s2.color || '2F6BFF', s2.u = 1;
        out += runs(n, s2);
      });
      return out;
    };
    const pPr = (n, style, extra) => { const al = { center: 'center', right: 'right', justify: 'both' }[(n.style && n.style.textAlign) || n.getAttribute && n.getAttribute('align')]; const ind = n.style && parseFloat(n.style.marginLeft || n.style.paddingLeft); return `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${al ? `<w:jc w:val="${al}"/>` : ''}${ind ? `<w:ind w:left="${Math.round(ind * 15)}"/>` : ''}${extra || ''}</w:pPr>`; };
    const block = (n, listCtx) => {
      if (n.nodeType === 3) { return n.textContent.trim() ? `<w:p>${runs({ childNodes: [n] }, {})}</w:p>` : ''; }
      if (n.nodeType !== 1) return ''; const tag = n.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) return `<w:p>${pPr(n, 'Heading' + tag[1])}${runs(n, {})}</w:p>`;
      if (tag === 'p' || tag === 'div' && !n.querySelector('p,div,table,ul,ol,h1,h2,h3')) { if (n.classList && n.classList.contains('page-break')) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; return `<w:p>${pPr(n)}${runs(n, {})}</w:p>`; }
      if (tag === 'blockquote') return `<w:p>${pPr(n, 'Quote')}${runs(n, { i: 1 })}</w:p>`;
      if (tag === 'pre') return n.textContent.split('\n').map((l) => `<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(l)}</w:t></w:r></w:p>`).join('');
      if (tag === 'hr') return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>';
      if (tag === 'ul' || tag === 'ol') { let i = 0; return Array.from(n.children).map((li) => { i++; const nested = Array.from(li.children).filter((c) => /^(ul|ol)$/i.test(c.tagName)); const clone = li.cloneNode(true); clone.querySelectorAll('ul,ol').forEach((x) => x.remove()); const lvl = (listCtx || 0); return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:ind w:left="${720 + lvl * 360}" w:hanging="360"/></w:pPr><w:r><w:t xml:space="preserve">${tag === 'ol' ? i + '.' : '•'}\t</w:t></w:r>${runs(clone, {})}</w:p>` + nested.map((x) => block(x, lvl + 1)).join(''); }).join(''); }
      if (tag === 'table') { const rows = Array.from(n.querySelectorAll('tr')); const cols = Math.max(1, ...rows.map((r) => r.children.length)); return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:color="BFBFBF"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${Array.from({ length: cols }).map(() => `<w:gridCol w:w="${Math.round(9000 / cols)}"/>`).join('')}</w:tblGrid>${rows.map((r) => `<w:tr>${Array.from(r.children).map((c) => `<w:tc><w:tcPr><w:tcW w:w="${Math.round(9000 / cols)}" w:type="dxa"/>${c.style.backgroundColor ? `<w:shd w:val="clear" w:fill="${hexOf(c.style.backgroundColor)}"/>` : ''}</w:tcPr><w:p>${runs(c, c.tagName === 'TH' ? { b: 1 } : {})}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`; }
      if (n.children.length) return Array.from(n.childNodes).map((c) => block(c, listCtx)).join('');
      return `<w:p>${runs(n, {})}</w:p>`;
    };
    const body = Array.from(div.childNodes).map((n) => block(n)).join('') || '<w:p/>';
    const pg = page || {}; const land = pg.orient === 'landscape'; const sizes = { A4: [11906, 16838], Letter: [12240, 15840], Legal: [12240, 20160], A5: [8391, 11906] }; let [w, h] = sizes[pg.size] || sizes.A4; if (land) [w, h] = [h, w]; const mar = Math.round((pg.margin || 72) * 20);
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
      { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media.map((m) => `<Relationship Id="${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.name}"/>`).join('')}</Relationships>` },
      { name: 'word/document.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="${w}" w:h="${h}"${land ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mar}" w:right="${mar}" w:bottom="${mar}" w:left="${mar}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>` },
      { name: 'word/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${[1, 2, 3, 4, 5, 6].map((i) => `<w:style w:type="paragraph" w:styleId="Heading${i}"><w:name w:val="heading ${i}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${360 - i * 40}" w:after="120"/><w:outlineLvl w:val="${i - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="${i < 3 ? '1F3864' : '2F5496'}"/><w:sz w:val="${[0, 40, 32, 28, 26, 24, 22][i]}"/></w:rPr></w:style>`).join('')}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style><w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>` }
    ];
    media.forEach((m) => files.push({ name: 'word/' + m.name, data: m.data }));
    return new Blob([Cos.zip.create(files)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  };
  Cos.docxToHtml = async function (buf) {
    const z = await Cos.zip.read(buf); const T = Cos.zip.text;
    const doc = parseXML(T(z['word/document.xml'])); const relsX = z['word/_rels/document.xml.rels'] ? parseXML(T(z['word/_rels/document.xml.rels'])) : null; const rels = {};
    if (relsX) byTag(relsX, 'Relationship').forEach((r) => (rels[r.getAttribute('Id')] = r.getAttribute('Target')));
    const styleMap = {}; if (z['word/styles.xml']) byTag(parseXML(T(z['word/styles.xml'])), 'w:style').forEach((s) => { const n = firstTag(s, 'w:name'); styleMap[s.getAttribute('w:styleId')] = n ? n.getAttribute('w:val').toLowerCase() : ''; });
    const A = (el, n) => el && (el.getAttribute('w:' + n) || el.getAttribute(n));
    const imgURL = (rid) => { const t = rels[rid]; if (!t) return ''; const p = 'word/' + t.replace(/^\.?\//, ''); const d = z[p]; if (!d) return ''; let b = ''; for (let i = 0; i < d.length; i += 32768) b += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); const ext = p.split('.').pop().toLowerCase(); return 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + btoa(b); };
    const runHTML = (r) => {
      let txt = ''; for (const c of Array.from(r.childNodes)) { const n = c.nodeName; if (n === 'w:t') txt += esc(c.textContent); else if (n === 'w:tab') txt += '&emsp;'; else if (n === 'w:br') txt += A(c, 'type') === 'page' ? '</p><div class="page-break"></div><p>' : '<br>'; else if (n === 'w:drawing' || n === 'w:pict') { const bl = firstTag(c, 'a:blip') || firstTag(c, 'v:imagedata'); if (bl) { const rid = bl.getAttribute('r:embed') || bl.getAttribute('r:id'); const ext = firstTag(c, 'wp:extent'); const w = ext ? Math.round(+ext.getAttribute('cx') / 9525) : null; const u = imgURL(rid); if (u) txt += `<img src="${u}" style="${w ? `width:${Math.min(w, 640)}px;` : ''}max-width:100%">`; } } }
      if (!txt) return ''; const pr = firstTag(r, 'w:rPr'); let css = ''; let open = '', close = '';
      if (pr) { if (firstTag(pr, 'w:b') && A(firstTag(pr, 'w:b'), 'val') !== '0') { open += '<b>'; close = '</b>' + close; } if (firstTag(pr, 'w:i') && A(firstTag(pr, 'w:i'), 'val') !== '0') { open += '<i>'; close = '</i>' + close; } if (firstTag(pr, 'w:u') && A(firstTag(pr, 'w:u'), 'val') !== 'none') { open += '<u>'; close = '</u>' + close; } if (firstTag(pr, 'w:strike')) { open += '<s>'; close = '</s>' + close; }
        const col = firstTag(pr, 'w:color'); if (col && A(col, 'val') && A(col, 'val') !== 'auto') css += `color:#${A(col, 'val')};`; const sz = firstTag(pr, 'w:sz'); if (sz) css += `font-size:${+A(sz, 'val') / 2}pt;`; const hl = firstTag(pr, 'w:highlight'); if (hl) css += `background:${A(hl, 'val')};`; const sh = firstTag(pr, 'w:shd'); if (sh && A(sh, 'fill') && A(sh, 'fill') !== 'auto') css += `background:#${A(sh, 'fill')};`; const fo = firstTag(pr, 'w:rFonts'); if (fo && A(fo, 'ascii')) css += `font-family:'${A(fo, 'ascii')}';`; const va = firstTag(pr, 'w:vertAlign'); if (va) { const v = A(va, 'val') === 'superscript' ? 'sup' : 'sub'; open += `<${v}>`; close = `</${v}>` + close; } }
      return css ? `<span style="${css}">${open}${txt}${close}</span>` : open + txt + close;
    };
    const paraHTML = (p) => {
      const pr = firstTag(p, 'w:pPr'); let tag = 'p', css = ''; let list = null;
      if (pr) { const ps = firstTag(pr, 'w:pStyle'); const sn = ps ? (styleMap[A(ps, 'val')] || A(ps, 'val')).toLowerCase() : ''; const hm = sn.match(/heading\s*(\d)/); if (hm) tag = 'h' + Math.min(6, +hm[1]); else if (sn === 'title') tag = 'h1'; else if (sn.includes('quote')) tag = 'blockquote';
        const jc = firstTag(pr, 'w:jc'); if (jc) css += `text-align:${{ both: 'justify', center: 'center', right: 'right', end: 'right' }[A(jc, 'val')] || 'left'};`; if (firstTag(pr, 'w:numPr')) { const il = firstTag(pr, 'w:ilvl'); list = { lvl: il ? +A(il, 'val') : 0 }; } }
      let inner = ''; for (const c of Array.from(p.childNodes)) { if (c.nodeName === 'w:r') inner += runHTML(c); else if (c.nodeName === 'w:hyperlink') { const href = rels[c.getAttribute('r:id')] || '#'; inner += `<a href="${esc(href)}">${byTag(c, 'w:r').map(runHTML).join('')}</a>`; } else if (c.nodeName === 'w:ins' || c.nodeName === 'w:smartTag') inner += byTag(c, 'w:r').map(runHTML).join(''); }
      return { html: `<${tag}${css ? ` style="${css}"` : ''}>${inner || '<br>'}</${tag}>`, list, inner };
    };
    const out = []; let inList = false;
    const walk = (parent) => {
      for (const n of Array.from(parent.childNodes)) {
        if (n.nodeName === 'w:p') { const r = paraHTML(n); if (r.list) { if (!inList) { out.push('<ul>'); inList = true; } out.push(`<li style="margin-left:${r.list.lvl * 24}px">${r.inner}</li>`); } else { if (inList) { out.push('</ul>'); inList = false; } out.push(r.html); } }
        else if (n.nodeName === 'w:tbl') { if (inList) { out.push('</ul>'); inList = false; } out.push('<table style="width:100%;border-collapse:collapse" border="1">' + Array.from(n.childNodes).filter((x) => x.nodeName === 'w:tr').map((tr) => '<tr>' + Array.from(tr.childNodes).filter((x) => x.nodeName === 'w:tc').map((tc) => { const sh = firstTag(tc, 'w:shd'); const span = firstTag(tc, 'w:gridSpan'); return `<td style="padding:6px;${sh && A(sh, 'fill') && A(sh, 'fill') !== 'auto' ? 'background:#' + A(sh, 'fill') : ''}" ${span ? `colspan="${A(span, 'val')}"` : ''}>${byTag(tc, 'w:p').map((p) => paraHTML(p).inner).join('<br>')}</td>`; }).join('') + '</tr>').join('') + '</table>'); }
        else if (n.nodeName === 'w:sdt' || n.nodeName === 'w:sdtContent') walk(n);
      }
    };
    walk(firstTag(doc, 'w:body'));
    if (inList) out.push('</ul>');
    return out.join('');
  };

  /* markdown helpers */
  Cos.mdToHtml = function (md) {
    const lines = md.split(/\r?\n/); let html = '', list = null, code = false, buf = [];
    const inline = (s) => esc(s).replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img alt="$1" src="$2">').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
    const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const l of lines) {
      if (l.startsWith('```')) { if (code) { html += `<pre>${esc(buf.join('\n'))}</pre>`; buf = []; code = false; } else { closeList(); code = true; } continue; }
      if (code) { buf.push(l); continue; }
      let m;
      if ((m = l.match(/^(#{1,6})\s+(.*)/))) { closeList(); html += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; }
      else if ((m = l.match(/^\s*[-*]\s+\[( |x)\]\s+(.*)/i))) { if (list !== 'ul') { closeList(); html += '<ul class="todo">'; list = 'ul'; } html += `<li class="${m[1] !== ' ' ? 'done' : ''}">${inline(m[2])}</li>`; }
      else if ((m = l.match(/^\s*[-*+]\s+(.*)/))) { if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^\s*\d+\.\s+(.*)/))) { if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^>\s?(.*)/))) { closeList(); html += `<blockquote>${inline(m[1])}</blockquote>`; }
      else if (/^(-{3,}|\*{3,})$/.test(l.trim())) { closeList(); html += '<hr>'; }
      else if (l.trim() === '') { closeList(); }
      else { closeList(); html += `<p>${inline(l)}</p>`; }
    }
    closeList(); return html || '<p><br></p>';
  };
  Cos.htmlToMd = function (html) {
    const d = document.createElement('div'); d.innerHTML = html;
    const walk = (n) => { if (n.nodeType === 3) return n.textContent; if (n.nodeType !== 1) return ''; const t = n.tagName.toLowerCase(); const inner = Array.from(n.childNodes).map(walk).join('');
      if (/^h[1-6]$/.test(t)) return '\n' + '#'.repeat(+t[1]) + ' ' + inner + '\n'; if (t === 'p' || t === 'div') return '\n' + inner + '\n'; if (t === 'b' || t === 'strong') return '**' + inner + '**'; if (t === 'i' || t === 'em') return '*' + inner + '*'; if (t === 'code') return '`' + inner + '`'; if (t === 'a') return `[${inner}](${n.getAttribute('href')})`; if (t === 'li') return (n.parentElement.tagName === 'OL' ? '1. ' : '- ') + inner + '\n'; if (t === 'ul' || t === 'ol') return '\n' + inner; if (t === 'br') return '\n'; if (t === 'blockquote') return '\n> ' + inner + '\n'; if (t === 'hr') return '\n---\n'; if (t === 'img') return `![](${n.getAttribute('src')})`; if (t === 'tr') return '| ' + Array.from(n.children).map(walk).join(' | ') + ' |\n'; if (t === 'td' || t === 'th') return inner; return inner; };
    return walk(d).replace(/\n{3,}/g, '\n\n').trim() + '\n';
  };

  /* ================= PPTX ================= */
  Cos.pptxRead = async function (buf) {
    const z = await Cos.zip.read(buf); const T = Cos.zip.text;
    const pres = parseXML(T(z['ppt/presentation.xml'])); const sz = firstTag(pres, 'p:sldSz'); const cx = sz ? +sz.getAttribute('cx') : 12192000, cy = sz ? +sz.getAttribute('cy') : 6858000;
    const sx = 960 / cx, sy = 540 / cy;
    const presRels = parseXML(T(z['ppt/_rels/presentation.xml.rels'])); const rmap = {}; byTag(presRels, 'Relationship').forEach((r) => (rmap[r.getAttribute('Id')] = r.getAttribute('Target')));
    const order = byTag(pres, 'p:sldId').map((s) => 'ppt/' + rmap[s.getAttribute('r:id')].replace(/^\.?\//, ''));
    const slides = [];
    for (const path of order) {
      if (!z[path]) continue; const x = parseXML(T(z[path])); const relP = path.replace('slides/', 'slides/_rels/') + '.rels'; const rels = {};
      if (z[relP]) byTag(parseXML(T(z[relP])), 'Relationship').forEach((r) => (rels[r.getAttribute('Id')] = r.getAttribute('Target')));
      const els = []; const slide = { id: uid('s'), bg: '#FFFFFF', els, notes: '', transition: 'fade' };
      const bgc = firstTag(x, 'p:bg'); if (bgc) { const c = firstTag(bgc, 'a:srgbClr'); if (c) slide.bg = '#' + c.getAttribute('val'); }
      const pos = (el) => { const off = firstTag(el, 'a:off'), ext = firstTag(el, 'a:ext'); return off && ext ? { x: +off.getAttribute('x') * sx, y: +off.getAttribute('y') * sy, w: +ext.getAttribute('cx') * sx, h: +ext.getAttribute('cy') * sy } : null; };
      byTag(x, 'p:sp').forEach((sp) => {
        let p = pos(sp); const ph = firstTag(sp, 'p:ph'); const phType = ph ? ph.getAttribute('type') : '';
        if (!p) p = phType === 'title' || phType === 'ctrTitle' ? { x: 60, y: 40, w: 840, h: 90 } : { x: 60, y: 150, w: 840, h: 340 };
        const fill = firstTag(firstTag(sp, 'p:spPr') || sp, 'a:solidFill'); const fc = fill && firstTag(fill, 'a:srgbClr');
        const paras = byTag(sp, 'a:p').map((ap) => { const runs = byTag(ap, 'a:r').map((r) => { const rp = firstTag(r, 'a:rPr'); const t = esc(byTag(r, 'a:t').map((q) => q.textContent).join('')); let css = ''; if (rp) { if (rp.getAttribute('sz')) css += `font-size:${(+rp.getAttribute('sz') / 100) * 1.33}px;`; if (rp.getAttribute('b') === '1') css += 'font-weight:700;'; if (rp.getAttribute('i') === '1') css += 'font-style:italic;'; const c = firstTag(rp, 'a:srgbClr'); if (c) css += `color:#${c.getAttribute('val')};`; } return css ? `<span style="${css}">${t}</span>` : t; }).join(''); const al = firstTag(ap, 'a:pPr'); const algn = al && al.getAttribute('algn'); return `<div${algn ? ` style="text-align:${{ ctr: 'center', r: 'right', just: 'justify' }[algn] || 'left'}"` : ''}>${runs || '<br>'}</div>`; });
        const hasText = byTag(sp, 'a:t').some((t) => t.textContent.trim());
        const geom = firstTag(sp, 'a:prstGeom'); const prst = geom ? geom.getAttribute('prst') : 'rect';
        if (hasText) els.push({ id: uid('e'), type: 'text', x: p.x, y: p.y, w: p.w, h: p.h, html: paras.join(''), style: { fontSize: phType.includes('itle') ? 36 : 20, color: '#111827', bold: phType.includes('itle'), fill: fc ? '#' + fc.getAttribute('val') : '' } });
        else if (fc) els.push({ id: uid('e'), type: 'shape', shape: prst === 'ellipse' ? 'ellipse' : prst === 'roundRect' ? 'round' : prst === 'triangle' ? 'triangle' : 'rect', x: p.x, y: p.y, w: p.w, h: p.h, style: { fill: '#' + fc.getAttribute('val'), stroke: '' } });
      });
      for (const pic of byTag(x, 'p:pic')) {
        const p = pos(pic); const bl = firstTag(pic, 'a:blip'); if (!p || !bl) continue; const t = rels[bl.getAttribute('r:embed')]; if (!t) continue;
        const mp = 'ppt/' + t.replace(/^\.\.\//, '').replace(/^\.?\//, ''); const d = z[mp]; if (!d) continue;
        let b = ''; for (let i = 0; i < d.length; i += 32768) b += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); const ext = mp.split('.').pop().toLowerCase();
        if (['png', 'jpg', 'jpeg', 'gif', 'svg'].includes(ext)) els.push({ id: uid('e'), type: 'image', x: p.x, y: p.y, w: p.w, h: p.h, src: 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext) + ';base64,' + btoa(b) });
      }
      slides.push(slide);
    }
    return { theme: 'light', slides: slides.length ? slides : (Cos.slidesBlank ? Cos.slidesBlank().slides : []) };
  };
  Cos.pptxWrite = async function (deck) {
    const E = 12700; // px(1/96in)->EMU ~ 9525; we use slide 960x540 -> 12192000x6858000 so factor 12700
    const files = []; const media = [];
    const hex = (c) => { c = String(c || '#000000').trim(); const m = c.match(/rgba?\(([^)]+)\)/); if (m) return m[1].split(',').slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); if (c[0] === '#' && c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return c.replace('#', '').slice(0, 6).toUpperCase().padEnd(6, '0'); };
    const clr = (c) => { const m = String(c || '').match(/rgba\(([^)]+)\)/); const a = m ? parseFloat(m[1].split(',')[3]) : 1; return `<a:srgbClr val="${hex(c)}">${a < 1 ? `<a:alpha val="${Math.round(a * 100000)}"/>` : ''}</a:srgbClr>`; };
    const theme0 = (Cos.SLIDE_THEMES || {})[deck.theme] || { bg: '#FFFFFF' };
    const bgXML = (bg) => { bg = bg || theme0.bg; if (/gradient/.test(bg)) { const cols = bg.match(/#[0-9a-fA-F]{3,6}|rgba?\([^)]+\)/g) || ['#FFFFFF']; return `<p:bg><p:bgPr><a:gradFill rotWithShape="1"><a:gsLst>${cols.map((c, i) => `<a:gs pos="${Math.round((i / Math.max(1, cols.length - 1)) * 100000)}">${clr(c)}</a:gs>`).join('')}</a:gsLst><a:lin ang="2700000" scaled="0"/></a:gradFill><a:effectLst/></p:bgPr></p:bg>`; } const c = (bg.match(/#[0-9a-fA-F]{3,6}|rgba?\([^)]+\)/) || ['#FFFFFF'])[0]; return `<p:bg><p:bgPr><a:solidFill>${clr(c)}</a:solidFill><a:effectLst/></p:bgPr></p:bg>`; };
    const geom = { rect: 'rect', round: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', diamond: 'diamond', arrow: 'rightArrow', star: 'star5', line: 'line', hexagon: 'hexagon' };
    const slideXML = (s, si) => {
      let id = 2; const rels = [];
      const spTree = s.els.map((e) => {
        const off = `<a:off x="${Math.round(e.x * E)}" y="${Math.round(e.y * E)}"/><a:ext cx="${Math.max(1, Math.round(e.w * E))}" cy="${Math.max(1, Math.round(e.h * E))}"/>`; id++;
        const rot = e.rot ? ` rot="${Math.round(e.rot * 60000)}"` : '';
        if (e.type === 'image') { const m = (e.src || '').match(/^data:image\/(png|jpe?g|gif);base64,(.*)$/); if (!m) return ''; const ext = m[1] === 'jpeg' ? 'jpg' : m[1]; const name = `image${media.length + 1}.${ext}`; media.push({ name, data: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) }); const rid = 'rId' + (rels.length + 2); rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${name}"/>`); return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm${rot}>${off}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`; }
        const st = e.style || {};
        const fill = st.fill && !/gradient/.test(st.fill) ? `<a:solidFill>${clr(st.fill)}</a:solidFill>` : '<a:noFill/>';
        const ln = st.stroke ? `<a:ln w="${Math.round((st.strokeW || 2) * E)}"><a:solidFill><a:srgbClr val="${hex(st.stroke)}"/></a:solidFill></a:ln>` : '<a:ln><a:noFill/></a:ln>';
        let tx = '';
        if (e.type === 'text' || e.html) {
          const d = document.createElement('div'); d.innerHTML = e.html || ''; const blocks = d.children.length ? Array.from(d.children) : [d];
          tx = `<p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${st.valign === 'middle' ? 'ctr' : st.valign === 'bottom' ? 'b' : 't'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${blocks.map((b) => { const al = (b.style && b.style.textAlign) || st.align || 'left'; const isLi = b.tagName === 'UL' || b.tagName === 'OL'; const items = isLi ? Array.from(b.children) : [b]; return items.map((it) => `<a:p><a:pPr algn="${{ center: 'ctr', right: 'r', justify: 'just' }[al] || 'l'}">${isLi ? '<a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr><a:r><a:rPr lang="en-IN" sz="${Math.round((st.fontSize || 20) * 75)}"${st.bold || /<b>|font-weight/.test(it.innerHTML) ? ' b="1"' : ''}${st.italic ? ' i="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${hex(st.color || theme0.text || '#111827')}"/></a:solidFill><a:latin typeface="${xmlEsc(st.font || 'Calibri')}"/></a:rPr><a:t>${xmlEsc(it.innerText || it.textContent || '')}</a:t></a:r></a:p>`).join(''); }).join('')}</p:txBody>`;
        }
        return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Shape ${id}"/><p:cNvSpPr${e.type === 'text' ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm${rot}>${off}</a:xfrm><a:prstGeom prst="${e.type === 'text' ? 'rect' : geom[e.shape] || 'rect'}"><a:avLst/></a:prstGeom>${fill}${ln}</p:spPr>${tx || '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-IN"/></a:p></p:txBody>'}</p:sp>`;
      }).join('');
      const bg = bgXML(s.bg && !/^url/.test(s.bg) ? s.bg : '');
      files.push({ name: `ppt/slides/slide${si + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld>${bg}<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${spTree}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>` });
      files.push({ name: `ppt/slides/_rels/slide${si + 1}.xml.rels`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>${rels.join('')}</Relationships>` });
    };
    deck.slides.forEach(slideXML);
    const n = deck.slides.length;
    const A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"', R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const emptyTree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
    const theme = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme ${A} name="Cospeld"><a:themeElements><a:clrScheme name="Cospeld"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="7B3FE4"/></a:accent1><a:accent2><a:srgbClr val="00C2A8"/></a:accent2><a:accent3><a:srgbClr val="2F6BFF"/></a:accent3><a:accent4><a:srgbClr val="F97316"/></a:accent4><a:accent5><a:srgbClr val="E0329A"/></a:accent5><a:accent6><a:srgbClr val="F5A524"/></a:accent6><a:hlink><a:srgbClr val="2F6BFF"/></a:hlink><a:folHlink><a:srgbClr val="7B3FE4"/></a:folHlink></a:clrScheme><a:fontScheme name="Cospeld"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Cospeld"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
    files.unshift(
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${deck.slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>` },
      { name: 'ppt/presentation.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ${A} ${R} ${P} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${deck.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="en-IN"/></a:defPPr></p:defaultTextStyle></p:presentation>` },
      { name: 'ppt/_rels/presentation.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>${deck.slides.map((_, i) => `<Relationship Id="rId${i + 3}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>` },
      { name: 'ppt/slideMasters/slideMaster1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ${A} ${R} ${P}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${emptyTree}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="4400"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2000"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>` },
      { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>` },
      { name: 'ppt/slideLayouts/slideLayout1.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ${A} ${R} ${P} type="blank" preserve="1"><p:cSld name="Blank">${emptyTree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` },
      { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>` },
      { name: 'ppt/theme/theme1.xml', data: theme }
    );
    media.forEach((m) => files.push({ name: 'ppt/media/' + m.name, data: m.data }));
    void n;
    return new Blob([Cos.zip.create(files)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  };

  /* ================= minimal PDF writer (JPEG pages) ================= */
  Cos.pdfFromImages = async function (pages) { // pages: [{dataURL (jpeg), w, h}] in points
    const enc = new TextEncoder(); const parts = []; const offsets = []; let len = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const objs = []; const N = pages.length; // objects: 1 catalog, 2 pages, then per page: page, content, image
    const pageIds = pages.map((_, i) => 3 + i * 3);
    const add = (id, body) => { offsets[id] = len; push(id + ' 0 obj\n'); if (typeof body === 'string') push(body); else body.forEach(push); push('\nendobj\n'); };
    add(1, '<< /Type /Catalog /Pages 2 0 R >>');
    add(2, `<< /Type /Pages /Kids [${pageIds.map((i) => i + ' 0 R').join(' ')}] /Count ${N} >>`);
    for (let i = 0; i < N; i++) {
      const p = pages[i]; const pid = pageIds[i]; const bin = Uint8Array.from(atob(p.dataURL.split(',')[1]), (c) => c.charCodeAt(0));
      const content = `q ${p.w} 0 0 ${p.h} 0 0 cm /Im${i} Do Q`;
      add(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Resources << /XObject << /Im${i} ${pid + 2} 0 R >> >> /Contents ${pid + 1} 0 R >>`);
      add(pid + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      add(pid + 2, [`<< /Type /XObject /Subtype /Image /Width ${p.pw} /Height ${p.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bin.length} >>\nstream\n`, bin, '\nendstream']);
    }
    const total = 3 + N * 3; const xref = len;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) push(String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    void objs;
    return new Blob(parts, { type: 'application/pdf' });
  };
})();
