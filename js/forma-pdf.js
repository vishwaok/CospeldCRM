/* Docs PDF — reader & annotator. Uses PDF.js from CDN when online (lazy pages, search, annotate, export);
   falls back to the browser's built-in PDF viewer when offline. */
(function () {
  'use strict';
  const { $, $$, esc } = Cos;
  let pdfjsP = null;
  const loadPdfJs = () => {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!pdfjsP) pdfjsP = new Promise((res) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = () => { try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; res(window.pdfjsLib); } catch (e) { res(null); } }; s.onerror = () => res(null); document.head.appendChild(s); setTimeout(() => res(window.pdfjsLib || null), 8000); });
    return pdfjsP;
  };
  Cos.loadPdfJs = loadPdfJs;

  Cos.formaPdf = async function (ctx, f) {
    const blob = await Cos.forma.blob(f);
    const annKey = 'forma-' + f.id + '-ann';
    const ann = (await Cos.files.getJSON(annKey)) || { pages: {} };
    let tool = 'select', color = '#E11D48', width = 3, zoom = 1.2, rot = 0, pdf = null, pages = [], current = 1; const undo = [];
    const r = Cos.rb;
    const tabs = {
      View: r.group('Navigate', r.btn('prev', 'chevron-up', 'Previous page') + `<input class="rsel" id="pgIn" style="width:56px;text-align:center" value="1"><span class="xs muted" id="pgTot"></span>` + r.btn('next', 'chevron-down', 'Next page')) + r.group('Zoom', r.btn('zout', 'zoom-out', 'Zoom out') + r.sel('zoom', [{ v: 0.75, l: '75%' }, { v: 1, l: '100%' }, { v: 1.2, l: '120%' }, { v: 1.5, l: '150%' }, { v: 2, l: '200%' }, { v: 'fit', l: 'Fit width' }], 1.2, 96) + r.btn('zin', 'zoom-in', 'Zoom in')) + r.group('Page', r.big('rotate', 'rotate-cw', 'Rotate') + r.big('thumbs', 'sidebar', 'Thumbnails')) + r.group('Find', `<input class="rsel" id="findIn" placeholder="Search text" style="width:150px">` + r.btn('find', 'search', 'Find')),
      Annotate: r.group('Tools', ['select', 'pen', 'highlight', 'text', 'rect', 'arrow', 'eraser'].map((t) => `<button class="rb big ${t === tool ? 'on' : ''}" data-cmd="tool" data-v="${t}">${icon({ select: 'mouse-pointer', pen: 'pen', highlight: 'highlighter', text: 'type', rect: 'square', arrow: 'arrow-up-right', eraser: 'eraser' }[t], 22)}<span>${{ select: 'Select', pen: 'Draw', highlight: 'Highlight', text: 'Text', rect: 'Box', arrow: 'Arrow', eraser: 'Eraser' }[t]}</span></button>`).join('')) + r.group('Style', `<div class="rcol">${r.color('color', 'droplet', 'Colour', color)}${r.sel('width', [1, 2, 3, 5, 8, 12], width, 60)}</div>`) + r.group('Stamp', r.big('sign', 'pen-tool', 'Signature') + r.big('stamp', 'stamp', 'Stamp') + r.big('date', 'calendar', 'Date')) + r.group('Edit', r.btn('undo', 'rotate-ccw', 'Undo') + r.btn('clearpg', 'trash-2', 'Clear page')),
      Tools: r.group('Export', r.big('expAnn', 'download', 'Annotated PDF') + r.big('orig', 'file', 'Original') + r.big('print', 'printer', 'Print') + r.big('png', 'image', 'Page as image') + r.big('text', 'file-text', 'Extract text')) + r.group('Create', r.big('img2pdf', 'image', 'Images → PDF') + r.big('merge', 'layers', 'Merge PDFs') + r.big('todoc', 'file-plus', 'To document'))
    };
    const ui = Cos.formaChrome(ctx, f, { tabs, save: (m) => saveAnn(m), fileMenu: [{ label: 'Download original PDF', icon: 'download', run: () => Cos.download(blob, f.name + '.pdf') }, { label: 'Download annotated PDF', icon: 'download', run: () => handle('expAnn') }, { label: 'Print', icon: 'printer', run: () => handle('print') }] });
    ui.body.innerHTML = `<div class="pdfv"><aside class="pdf-th" id="pth"></aside><div class="pdf-scroll" id="psc"><div class="pdf-pages" id="pp"><div class="empty">${icon('file', 30)}<p>Loading PDF…</p></div></div></div></div>`;
    const psc = $('#psc', ui.body), pp = $('#pp', ui.body);
    if (!blob) { pp.innerHTML = Cos.empty('alert-circle', 'PDF file missing', 'The file content could not be found.'); return; }
    const lib = await loadPdfJs();
    if (!lib) {
      const url = URL.createObjectURL(blob);
      ui.body.innerHTML = `<div class="pdf-native"><div class="pdf-banner">${icon('wifi-off', 16)} Offline mode: showing the browser's built-in PDF viewer. Connect to the internet to unlock annotations, search and export.</div><iframe src="${url}#view=FitH" title="${esc(f.name)}"></iframe></div>`;
      ui.status.innerHTML = `<span>${esc(f.name)}</span><span>${(blob.size / 1048576).toFixed(2)} MB</span>`; return;
    }
    try { pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise; } catch (e) { pp.innerHTML = Cos.empty('alert-circle', 'Could not open this PDF', e.message); return; }
    $('#pgTot', ui.ribbon) && ($('#pgTot', ui.ribbon).textContent = '/ ' + pdf.numPages);
    const N = pdf.numPages; const sizes = [];
    for (let i = 1; i <= Math.min(N, 3); i++) { const pg = await pdf.getPage(i); sizes[i] = pg.getViewport({ scale: 1 }); }
    const base = sizes[1];
    const layout = () => {
      pp.innerHTML = Array.from({ length: N }, (_, i) => { const v = sizes[i + 1] || base; const w = (rot % 180 ? v.height : v.width) * zoom, h = (rot % 180 ? v.width : v.height) * zoom; return `<div class="pdf-page" data-p="${i + 1}" style="width:${w}px;height:${h}px"><canvas class="pc"></canvas><canvas class="ac"></canvas><span class="pg-no">${i + 1}</span></div>`; }).join('');
      pages = $$('.pdf-page', pp); io.disconnect(); pages.forEach((p) => io.observe(p)); status();
    };
    const rendered = new Map();
    const io = new IntersectionObserver((ents) => ents.forEach((en) => { const n = +en.target.dataset.p; if (en.isIntersecting) { renderPage(n, en.target); current = n; const i = $('#pgIn', ui.ribbon); if (i) i.value = n; status(); } }), { root: psc, rootMargin: '600px 0px' });
    async function renderPage(n, el) {
      const k = n + ':' + zoom + ':' + rot; if (rendered.get(n) === k) return; rendered.set(n, k);
      const pg = await pdf.getPage(n); const vp = pg.getViewport({ scale: zoom * (devicePixelRatio || 1), rotation: rot }); sizes[n] = pg.getViewport({ scale: 1 });
      const c = el.querySelector('.pc'); c.width = vp.width; c.height = vp.height; c.style.width = '100%'; c.style.height = '100%';
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      const a = el.querySelector('.ac'); a.width = vp.width; a.height = vp.height; drawAnn(n, a);
    }
    function drawAnn(n, a) {
      a = a || (pages[n - 1] && pages[n - 1].querySelector('.ac')); if (!a) return; const g = a.getContext('2d'); g.clearRect(0, 0, a.width, a.height); const S = a.width; // annotations stored in 0..1 coords
      for (const it of (ann.pages[n] || [])) {
        g.save(); g.strokeStyle = it.c; g.fillStyle = it.c; g.lineWidth = it.w * (S / 800); g.lineCap = 'round'; g.lineJoin = 'round';
        if (it.t === 'pen' || it.t === 'highlight') { if (it.t === 'highlight') { g.globalAlpha = 0.35; g.lineWidth = Math.max(14, it.w * 5) * (S / 800); } g.beginPath(); it.pts.forEach((p, i) => (i ? g.lineTo(p[0] * S, p[1] * a.height) : g.moveTo(p[0] * S, p[1] * a.height))); g.stroke(); }
        else if (it.t === 'rect') g.strokeRect(it.x * S, it.y * a.height, it.w2 * S, it.h2 * a.height);
        else if (it.t === 'arrow') { const x1 = it.x * S, y1 = it.y * a.height, x2 = it.x2 * S, y2 = it.y2 * a.height; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); const ang = Math.atan2(y2 - y1, x2 - x1), L = 14 * (S / 800); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - L * Math.cos(ang - 0.5), y2 - L * Math.sin(ang - 0.5)); g.lineTo(x2 - L * Math.cos(ang + 0.5), y2 - L * Math.sin(ang + 0.5)); g.closePath(); g.fill(); }
        else if (it.t === 'text') { g.font = `${Math.round(16 * (S / 800) * (it.size || 1))}px Inter, Arial`; String(it.text).split('\n').forEach((l, i) => g.fillText(l, it.x * S, it.y * a.height + i * 20 * (S / 800))); }
        else if (it.t === 'img') { const im = new Image(); im.onload = () => g.drawImage(im, it.x * S, it.y * a.height, it.w2 * S, it.h2 * a.height); im.src = it.src; }
        g.restore();
      }
    }
    const saveAnn = Cos.debounce(async (manual) => { await Cos.files.put(annKey, JSON.stringify(ann)); f.updated = Date.now(); Cos.save(); ui.setSaved('Saved'); if (manual === true) Cos.toast('Annotations saved'); }, 500);
    const push = (n, it) => { (ann.pages[n] = ann.pages[n] || []).push(it); undo.push(n); drawAnn(n); ui.setSaved('Saving…'); saveAnn(); };
    /* drawing */
    pp.addEventListener('mousedown', async (e) => {
      const pg = e.target.closest('.pdf-page'); if (!pg || tool === 'select') return; e.preventDefault();
      const n = +pg.dataset.p; const rc = pg.getBoundingClientRect(); const P = (ev) => [(ev.clientX - rc.left) / rc.width, (ev.clientY - rc.top) / rc.height];
      const p0 = P(e);
      if (tool === 'text') { const t = await Cos.prompt('Add text', '', 'Text'); if (t) push(n, { t: 'text', x: p0[0], y: p0[1], text: t, c: color, w: width }); return; }
      if (tool === 'eraser') { const list = ann.pages[n] || []; const idx = list.findIndex((it) => { const pts = it.pts || [[it.x, it.y], [it.x + (it.w2 || 0.1), it.y + (it.h2 || 0.03)], [it.x2 || it.x, it.y2 || it.y]]; return pts.some((p) => Math.hypot(p[0] - p0[0], p[1] - p0[1]) < 0.03); }); if (idx >= 0) { list.splice(idx, 1); drawAnn(n); saveAnn(); } return; }
      const it = tool === 'pen' || tool === 'highlight' ? { t: tool, pts: [p0], c: tool === 'highlight' && color === '#E11D48' ? '#FDE047' : color, w: width } : tool === 'rect' ? { t: 'rect', x: p0[0], y: p0[1], w2: 0, h2: 0, c: color, w: width } : { t: 'arrow', x: p0[0], y: p0[1], x2: p0[0], y2: p0[1], c: color, w: width };
      (ann.pages[n] = ann.pages[n] || []).push(it);
      const mv = (ev) => { const p = P(ev); if (it.pts) it.pts.push(p); else if (it.t === 'rect') { it.w2 = p[0] - it.x; it.h2 = p[1] - it.y; } else { it.x2 = p[0]; it.y2 = p[1]; } drawAnn(n); };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); undo.push(n); ui.setSaved('Saving…'); saveAnn(); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    const status = () => { ui.status.innerHTML = `<span>Page ${current} of ${N}</span><span>${(blob.size / 1048576).toFixed(2)} MB</span><span>${Object.values(ann.pages).reduce((s, l) => s + l.length, 0)} annotations</span><span class="grow"></span><span>Tool: ${tool}</span><span>${Math.round(zoom * 100)}%</span>`; };
    const thumbs = async () => { const T = $('#pth', ui.body); T.innerHTML = Array.from({ length: Math.min(N, 300) }, (_, i) => `<button class="pt" data-p="${i + 1}"><canvas></canvas><span>${i + 1}</span></button>`).join(''); $$('.pt', T).forEach((b) => b.onclick = () => goto(+b.dataset.p)); const tio = new IntersectionObserver((ents) => ents.forEach(async (en) => { if (!en.isIntersecting || en.target.dataset.done) return; en.target.dataset.done = 1; const pg = await pdf.getPage(+en.target.dataset.p); const vp = pg.getViewport({ scale: 0.22 }); const c = en.target.querySelector('canvas'); c.width = vp.width; c.height = vp.height; pg.render({ canvasContext: c.getContext('2d'), viewport: vp }); }), { root: T }); $$('.pt', T).forEach((b) => tio.observe(b)); };
    const goto = (n) => { n = Math.max(1, Math.min(N, n)); const el = pages[n - 1]; if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const setZoom = (z) => { zoom = z; rendered.clear(); layout(); };
    ui.ribbon.addEventListener('mousedown', (e) => { if (e.target.closest('button.rb')) e.preventDefault(); });
    async function handle(cmd, val, btn) {
      switch (cmd) {
        case 'prev': return goto(current - 1); case 'next': return goto(current + 1);
        case 'zin': return setZoom(Math.min(4, zoom + 0.2)); case 'zout': return setZoom(Math.max(0.4, zoom - 0.2));
        case 'zoom': return setZoom(val === 'fit' ? (psc.clientWidth - 60) / base.width : +val);
        case 'rotate': rot = (rot + 90) % 360; rendered.clear(); return layout();
        case 'thumbs': return $('#pth', ui.body).classList.toggle('hide');
        case 'find': { const q = ($('#findIn', ui.ribbon).value || '').trim().toLowerCase(); if (!q) return; const t = Cos.toastProgress('Searching ' + N + ' pages…'); for (let i = 1; i <= N; i++) { const n = ((current + i - 1) % N) + 1; const tc = await (await pdf.getPage(n)).getTextContent(); if (tc.items.map((x) => x.str).join(' ').toLowerCase().includes(q)) { t.done('Found on page ' + n); goto(n); return; } } t.fail('No matches for "' + q + '"'); return; }
        case 'tool': tool = val; $$('[data-cmd="tool"]', ui.ribbon).forEach((b) => b.classList.toggle('on', b.dataset.v === val)); pp.dataset.tool = val; return status();
        case 'color': color = val; return; case 'width': width = +val; return;
        case 'undo': { const n = undo.pop(); if (n && ann.pages[n]) { ann.pages[n].pop(); drawAnn(n); saveAnn(); } return; }
        case 'clearpg': if (await Cos.confirm('Clear annotations on page ' + current + '?', '')) { ann.pages[current] = []; drawAnn(current); saveAnn(); } return;
        case 'sign': return signature();
        case 'stamp': return Cos.menu(btn, ['APPROVED', 'PAID', 'RECEIVED', 'REJECTED', 'DRAFT', 'CONFIDENTIAL'].map((s) => ({ label: s, icon: 'stamp', run: () => { const c = document.createElement('canvas'); c.width = 360; c.height = 110; const g = c.getContext('2d'); const col = s === 'REJECTED' ? '#E11D48' : s === 'DRAFT' || s === 'CONFIDENTIAL' ? '#D97706' : '#16A34A'; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 6; g.strokeRect(6, 6, 348, 98); g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.fillText(s, 180, 72); push(current, { t: 'img', x: 0.55, y: 0.08, w2: 0.32, h2: 0.08, src: c.toDataURL() }); } })));
        case 'date': return push(current, { t: 'text', x: 0.7, y: 0.95, text: new Date().toLocaleDateString('en-IN'), c: color, w: width });
        case 'orig': return Cos.download(blob, f.name + '.pdf');
        case 'print': { const u = URL.createObjectURL(blob); const w = window.open(u); if (!w) Cos.download(blob, f.name + '.pdf'); return; }
        case 'expAnn': return exportAnnotated();
        case 'png': { const c = pages[current - 1].querySelector('.pc'), a = pages[current - 1].querySelector('.ac'); const out = document.createElement('canvas'); out.width = c.width; out.height = c.height; const g = out.getContext('2d'); g.drawImage(c, 0, 0); g.drawImage(a, 0, 0); out.toBlob((b) => Cos.download(b, f.name + ' - page ' + current + '.png')); return; }
        case 'text': case 'todoc': { const t = Cos.toastProgress('Extracting text…'); let html = '', txt = ''; for (let i = 1; i <= N; i++) { const tc = await (await pdf.getPage(i)).getTextContent(); const lines = []; let lastY = null, line = ''; tc.items.forEach((it) => { const y = Math.round(it.transform[5]); if (lastY !== null && Math.abs(y - lastY) > 4) { lines.push(line); line = ''; } line += it.str + (it.hasEOL ? '' : ''); lastY = y; }); lines.push(line); txt += lines.join('\n') + '\n\n'; html += `<h3>Page ${i}</h3>` + lines.filter((l) => l.trim()).map((l) => `<p>${esc(l)}</p>`).join(''); } t.done('Text extracted'); if (cmd === 'text') return Cos.download(new Blob([txt], { type: 'text/plain' }), f.name + '.txt'); const nf = await Cos.forma.create('doc', f.name + ' (text)', { html, page: { size: 'A4', orient: 'portrait', margin: 72 } }); return Cos.go('#/forma/doc/' + nf.id); }
        case 'img2pdf': { const files = await Cos.pickFile('image/*', true); if (!files || !files.length) return; const t = Cos.toastProgress('Building PDF…'); const pagesOut = []; for (const file of files) { const url = await Cos.blobToDataURL(file); const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = url; }); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); const sc = 595 / im.width; pagesOut.push({ dataURL: c.toDataURL('image/jpeg', 0.9), w: 595, h: Math.round(im.height * sc), pw: im.width, ph: im.height }); } const out = await Cos.pdfFromImages(pagesOut); const nf = await Cos.forma.create('pdf', 'Images ' + new Date().toLocaleDateString('en-IN'), out); t.done('PDF created'); return Cos.go('#/forma/pdf/' + nf.id); }
        case 'merge': { const other = await Cos.pickFile('.pdf'); if (!other) return; const t = Cos.toastProgress('Merging…'); const o = await lib.getDocument({ data: new Uint8Array(await other.arrayBuffer()) }).promise; const out = []; for (const d of [pdf, o]) for (let i = 1; i <= d.numPages; i++) out.push(await pageImage(d, i, null)); const b = await Cos.pdfFromImages(out); const nf = await Cos.forma.create('pdf', f.name + ' + ' + other.name.replace(/\.pdf$/i, ''), b); t.done('Merged ' + out.length + ' pages'); return Cos.go('#/forma/pdf/' + nf.id); }
      }
    }
    async function pageImage(doc, n, annots) { const pg = await doc.getPage(n); const v1 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: 2 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: g, viewport: vp }).promise; if (annots) { const a = document.createElement('canvas'); a.width = c.width; a.height = c.height; const savedPages = pages; pages = []; drawAnnTo(n, a); pages = savedPages; await new Promise((r) => setTimeout(r, 60)); g.drawImage(a, 0, 0); } return { dataURL: c.toDataURL('image/jpeg', 0.88), w: Math.round(v1.width), h: Math.round(v1.height), pw: c.width, ph: c.height }; }
    function drawAnnTo(n, canvas) { drawAnn(n, canvas); }
    async function exportAnnotated() { const t = Cos.toastProgress('Exporting ' + N + ' pages…'); const out = []; for (let i = 1; i <= N; i++) out.push(await pageImage(pdf, i, true)); Cos.download(await Cos.pdfFromImages(out), f.name + ' (annotated).pdf'); t.done('Annotated PDF ready'); }
    function signature() {
      Cos.modal({ title: 'Draw your signature', body: `<canvas id="sig" width="520" height="180" style="width:100%;border:1px dashed var(--line-2);border-radius:8px;background:#fff;touch-action:none;cursor:crosshair"></canvas><div class="row mt-8"><button class="btn sm" id="sclr">Clear</button><span class="xs muted">Draw with mouse or finger</span></div>`, ok: 'Place on page',
        onOpen: (m) => { const c = $('#sig', m), g = c.getContext('2d'); g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = '#0B3D91'; let dn = false; const P = (e) => { const r2 = c.getBoundingClientRect(); const t = e.touches ? e.touches[0] : e; return [(t.clientX - r2.left) * (c.width / r2.width), (t.clientY - r2.top) * (c.height / r2.height)]; }; const s = (e) => { dn = true; g.beginPath(); g.moveTo(...P(e)); }; const mv = (e) => { if (!dn) return; e.preventDefault(); g.lineTo(...P(e)); g.stroke(); }; c.onmousedown = s; c.onmousemove = mv; window.addEventListener('mouseup', () => (dn = false)); c.ontouchstart = s; c.ontouchmove = mv; c.ontouchend = () => (dn = false); $('#sclr', m).onclick = () => g.clearRect(0, 0, c.width, c.height); },
        onOk: (m) => push(current, { t: 'img', x: 0.6, y: 0.82, w2: 0.3, h2: 0.1, src: $('#sig', m).toDataURL() }) });
    }
    ui.ribbon.addEventListener('click', (e) => { const b = e.target.closest('button[data-cmd]'); if (b) handle(b.dataset.cmd, b.dataset.v, b); });
    ui.ribbon.addEventListener('change', (e) => { const el = e.target.closest('[data-cmd]'); if (el) handle(el.dataset.cmd, el.value, el); if (e.target.id === 'pgIn') goto(+e.target.value); });
    ui.ribbon.addEventListener('keydown', (e) => { if (e.target.id === 'findIn' && e.key === 'Enter') handle('find'); if (e.target.id === 'pgIn' && e.key === 'Enter') goto(+e.target.value); });
    $$('.fx-q [data-cmd]', ctx.el).forEach((b) => b.onclick = () => handle(b.dataset.cmd === 'undo' ? 'undo' : 'noop'));
    zoom = Math.min(1.5, (psc.clientWidth - 60) / base.width) || 1.2;
    layout(); thumbs();
  };
})();
