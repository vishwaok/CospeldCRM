/* Files — Cospeld file manager. Upload any file, group it in folders, find it by type (documents, PDFs, images,
   video, audio, archives), rename, move, star, restore from the bin and preview almost anything in place. */
(function () {
  'use strict';
  const { $, $$, esc, uid } = Cos;
  const V = () => Cos.db.vault;
  const me = () => Cos.user();

  const KINDS = {
    doc: { label: 'Documents', icon: 'file-text', c: '#3D63DD', ext: ['doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx', 'odp', 'json', 'xml', 'html', 'htm', 'js', 'css', 'py', 'sql', 'log'] },
    pdf: { label: 'PDFs', icon: 'file', c: '#D1453B', ext: ['pdf'] },
    image: { label: 'Images', icon: 'image', c: '#1F9D63', ext: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif', 'heic'] },
    video: { label: 'Videos', icon: 'film', c: '#7A4BD6', ext: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp'] },
    audio: { label: 'Audio', icon: 'music', c: '#D2711C', ext: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'weba', 'amr'] },
    archive: { label: 'Archives', icon: 'archive', c: '#6B7280', ext: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso'] },
    other: { label: 'Other files', icon: 'file', c: '#8B8FA3', ext: [] }
  };
  const extOf = (n) => ((String(n).match(/\.([a-z0-9]+)$/i) || [])[1] || '').toLowerCase();
  function kindOf(name, type) {
    const e = (String(name).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
    for (const [k, v] of Object.entries(KINDS)) if (v.ext.includes(e)) return k;
    type = type || '';
    if (type === 'application/pdf') return 'pdf';
    if (/^image\//.test(type)) return 'image'; if (/^video\//.test(type)) return 'video'; if (/^audio\//.test(type)) return 'audio';
    if (/^text\/|json|xml|officedocument|msword|excel|powerpoint/.test(type)) return 'doc';
    if (/zip|compressed|tar|rar/.test(type)) return 'archive';
    return 'other';
  }
  const size = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : (b || 0) + ' B');
  const when = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  const pref = (k, d) => { try { return localStorage.getItem('vault.' + k) || d; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem('vault.' + k, v); } catch (e) { /* */ } };
  const live = (list) => list.filter((x) => !x.deleted);
  const urls = new Map(); // fileId -> object URL (thumbnails)
  async function urlOf(it) { if (urls.has(it.fileId)) return urls.get(it.fileId); const b = await Cos.files.get(it.fileId); if (!b) return null; const u = URL.createObjectURL(b); urls.set(it.fileId, u); return u; }

  function ensure(db) { if (!db.vault) db.vault = {}; const v = db.vault; v.folders = v.folders || []; v.items = v.items || []; }

  /* ---------- actions ---------- */
  async function upload(files, folder) {
    files = Array.from(files || []); if (!files.length) return;
    const tid = 'vault-up-' + Date.now(); let n = 0;
    for (const f of files) {
      n++; Cos.bg && Cos.bg.set(tid, { icon: 'upload', label: 'Uploading to Files', sub: n + ' of ' + files.length + ' · ' + f.name, pct: Math.round(((n - 1) / files.length) * 100), go: '#/vault' });
      const fileId = 'vault-' + uid('f') + (extOf(f.name) ? '.' + extOf(f.name) : '');
      await Cos.files.put(fileId, f, f.type || 'application/octet-stream');
      V().items.push({ id: uid('vi'), name: f.name, fileId, size: f.size, type: f.type || '', kind: kindOf(f.name, f.type), folder: folder || null, owner: (me() || {}).id, created: Date.now(), updated: Date.now(), starred: false });
    }
    Cos.bg && Cos.bg.done(tid); Cos.save(); Cos.log('vault', 'Uploaded ' + files.length + ' file' + (files.length > 1 ? 's' : ''), files.map((f) => f.name).join(', ').slice(0, 120));
    Cos.toast(files.length + ' file' + (files.length > 1 ? 's' : '') + ' added to Files', 'check-circle');
  }
  async function rename(obj, isFolder) {
    const cur = obj.name; const base = isFolder ? cur : cur.replace(/\.[^.]+$/, ''); const ext = isFolder ? '' : (cur.match(/\.[^.]+$/) || [''])[0];
    const v = await Cos.prompt(isFolder ? 'Rename folder' : 'Rename file', base, isFolder ? 'Folder name' : 'File name' + (ext ? ' (' + ext + ' is kept)' : ''));
    if (!v || v === base) return false; obj.name = v.replace(/[\\/:*?"<>|]+/g, '-') + ext; obj.updated = Date.now(); Cos.save(); return true;
  }
  function folderPath(id) { const out = []; let f = V().folders.find((x) => x.id === id); while (f) { out.unshift(f); f = V().folders.find((x) => x.id === f.parent); } return out; }
  function moveTo(items, ctx) {
    const opts = [{ id: '', name: 'Files (top level)' }].concat(V().folders.filter((f) => !f.deleted).map((f) => ({ id: f.id, name: folderPath(f.id).map((x) => x.name).join(' / ') }))).sort((a, b) => a.name.localeCompare(b.name));
    Cos.modal({ title: 'Move ' + (items.length > 1 ? items.length + ' files' : '“' + items[0].name + '”'), size: 'sm', body: `<label class="field"><span>Move to folder</span><select class="select" id="mvF">${opts.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label>`, ok: 'Move',
      foot: '<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Move</button>',
      onOk: (m) => { const to = $('#mvF', m).value || null; items.forEach((i) => { i.folder = to; i.updated = Date.now(); }); Cos.save(); Cos.toast('Moved'); ctx.refresh(); } });
  }
  async function newFolder(parent, ctx) {
    const n = await Cos.prompt('New folder', '', 'Folder name'); if (!n) return;
    V().folders.push({ id: uid('vf'), name: n.slice(0, 80), parent: parent || null, created: Date.now(), color: ['#5B3FD1', '#3D63DD', '#1F9D63', '#D2711C', '#D1453B', '#0E8AA8'][V().folders.length % 6] }); Cos.save(); ctx.refresh();
  }
  async function download(it) { const b = await Cos.files.get(it.fileId); if (!b) return Cos.toast('File is not on this device', null, 'error'); Cos.download(b, it.name); }

  /* ---------- viewer ---------- */
  async function openViewer(it, list) {
    list = list || [it]; let idx = Math.max(0, list.indexOf(it));
    const ov = document.createElement('div'); ov.className = 'vw'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    document.body.appendChild(ov);
    const close = () => { document.removeEventListener('keydown', key); ov.remove(); };
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight' && list.length > 1 && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) go(1); if (e.key === 'ArrowLeft' && list.length > 1) go(-1); };
    document.addEventListener('keydown', key);
    const go = (d) => { idx = (idx + d + list.length) % list.length; draw(); };
    async function body(x) {
      const b = await Cos.files.get(x.fileId); if (!b) return Cos.empty('alert-triangle', 'File not found', 'It may still be syncing from the server.');
      const u = URL.createObjectURL(b); const e = (x.name.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
      if (x.kind === 'image') return `<img class="vw-img" src="${u}" alt="${esc(x.name)}">`;
      if (x.kind === 'pdf') return `<iframe class="vw-frame" src="${u}#view=FitH" title="${esc(x.name)}"></iframe>`;
      if (x.kind === 'video') return `<video class="vw-video" src="${u}" controls autoplay playsinline></video>`;
      if (x.kind === 'audio') return `<div class="vw-audio"><div class="vw-disc">${icon('music', 44)}</div><b>${esc(x.name)}</b><span class="muted small">${size(x.size)}</span><audio src="${u}" controls autoplay></audio></div>`;
      try {
        if (e === 'docx' && Cos.docxToHtml) return `<div class="vw-page">${await Cos.docxToHtml(await b.arrayBuffer())}</div>`;
        if (e === 'xlsx' && Cos.xlsx) { const sh = await Cos.xlsx.read(await b.arrayBuffer()); return `<div class="vw-sheet">${sh.slice(0, 5).map((s) => sheetTable(s.name, s.cells)).join('')}</div>`; }
        if (e === 'csv') { const rows = Cos.parseCSV(await b.text()).slice(0, 500); return `<div class="vw-sheet"><table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')}</table></div>`; }
        if (e === 'md' && Cos.mdToHtml) return `<div class="vw-page">${Cos.mdToHtml(await b.text())}</div>`;
        if (x.kind === 'doc' && (/^text\/|json|xml|javascript/.test(b.type) || ['txt', 'json', 'xml', 'html', 'htm', 'js', 'css', 'py', 'sql', 'log', 'md'].includes(e))) { const t = await b.text(); return `<pre class="vw-text">${esc(t.slice(0, 400000))}</pre>`; }
      } catch (err) { /* fall through */ }
      return `<div class="vw-none">${icon(KINDS[x.kind].icon, 48)}<b>${esc(x.name)}</b><p class="muted small">No preview for this file type. Download it to open in another app.</p><button class="btn primary" data-vdl>${icon('download', 16)} Download (${size(x.size)})</button></div>`;
    }
    async function draw() {
      const x = list[idx];
      ov.innerHTML = `<div class="vw-top"><span class="vw-ic" style="background:${KINDS[x.kind].c}">${icon(KINDS[x.kind].icon, 16)}</span><div class="vw-name"><b class="ellipsis">${esc(x.name)}</b><span>${KINDS[x.kind].label.replace(/s$/, '')} · ${size(x.size)} · ${when(x.updated || x.created)}</span></div>
        <div class="vw-acts">${list.length > 1 ? `<button class="vw-b" data-v="prev" aria-label="Previous">${icon('chevron-left', 18)}</button><span class="vw-count">${idx + 1} / ${list.length}</span><button class="vw-b" data-v="next" aria-label="Next">${icon('chevron-right', 18)}</button>` : ''}<button class="vw-b" data-v="dl" aria-label="Download" title="Download">${icon('download', 18)}</button><button class="vw-b" data-v="x" aria-label="Close" title="Close (Esc)">${icon('x', 18)}</button></div></div>
        <div class="vw-body"><div class="vw-load">Opening…</div></div>`;
      ov.querySelector('[data-v="x"]').onclick = close; ov.querySelector('[data-v="dl"]').onclick = () => download(x);
      const p = ov.querySelector('[data-v="prev"]'); if (p) { p.onclick = () => go(-1); ov.querySelector('[data-v="next"]').onclick = () => go(1); }
      const html = await body(x); if (list[idx] !== x || !ov.isConnected) return;
      const bd = ov.querySelector('.vw-body'); bd.innerHTML = html; const d = bd.querySelector('[data-vdl]'); if (d) d.onclick = () => download(x);
      x.opened = Date.now(); Cos.save();
    }
    ov.addEventListener('mousedown', (e) => { if (e.target.classList.contains('vw-body')) close(); });
    draw();
  }
  function sheetTable(name, cells) {
    const keys = Object.keys(cells || {}); let maxR = 0, maxC = 0; const col = (s) => s.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    keys.forEach((k) => { const m = k.match(/^([A-Z]+)(\d+)$/); if (m) { maxR = Math.max(maxR, +m[2]); maxC = Math.max(maxC, col(m[1])); } });
    maxR = Math.min(maxR, 300); maxC = Math.min(maxC, 40); const cn = (i) => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
    let h = `<p class="vw-sh">${esc(name)}</p><table><tr><th></th>${Array.from({ length: maxC + 1 }, (_, i) => `<th>${cn(i)}</th>`).join('')}</tr>`;
    for (let r = 1; r <= maxR; r++) h += `<tr><th>${r}</th>${Array.from({ length: maxC + 1 }, (_, c) => { const v = cells[cn(c) + r]; return `<td>${v ? esc(v.v != null ? v.v : '') : ''}</td>`; }).join('')}</tr>`;
    return h + '</table>';
  }

  /* ---------- views ---------- */
  function render(view, ctx) {
    if (view === 'apps') return appsView(ctx);
    const v = V(); const folderId = view === 'all' || view === 'home' ? ctx.params[0] || null : null;
    const mode = pref('mode', 'grid'); const sort = pref('sort', 'new'); const q = (ctx.query.get('q') || '').toLowerCase();
    let items, folders = [], title, sub;
    if (view === 'trash') { items = v.items.filter((x) => x.deleted); folders = v.folders.filter((f) => f.deleted); title = 'Bin'; sub = 'Deleted files stay here until you empty the bin.'; }
    else if (view === 'recent') { items = live(v.items).slice().sort((a, b) => (b.opened || b.updated) - (a.opened || a.updated)).slice(0, 40); title = 'Recent'; sub = 'Files you added or opened lately.'; }
    else if (view === 'starred') { items = live(v.items).filter((x) => x.starred); title = 'Starred'; sub = 'Your important files, one click away.'; }
    else if (KINDS[view]) { items = live(v.items).filter((x) => x.kind === view); title = KINDS[view].label; sub = 'Every ' + KINDS[view].label.toLowerCase() + ' file in your Files, from all folders.'; }
    else { items = live(v.items).filter((x) => (x.folder || null) === folderId); folders = v.folders.filter((f) => !f.deleted && (f.parent || null) === folderId); const fp = folderPath(folderId); title = fp.length ? fp[fp.length - 1].name : 'All files'; sub = fp.length ? '' : 'Upload anything — documents, PDFs, photos, videos, music — and keep it organised in folders.'; }
    if (q) { items = live(v.items).filter((x) => x.name.toLowerCase().includes(q)); folders = v.folders.filter((f) => !f.deleted && f.name.toLowerCase().includes(q)); title = 'Search'; sub = 'Results for “' + q + '”'; }
    const cmp = { new: (a, b) => b.created - a.created, name: (a, b) => a.name.localeCompare(b.name), size: (a, b) => b.size - a.size, type: (a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name) }[sort];
    items = items.slice().sort(cmp); folders = folders.slice().sort((a, b) => a.name.localeCompare(b.name));
    const inFolder = !KINDS[view] && !['trash', 'recent', 'starred'].includes(view) && !q;

    ctx.actions(view === 'trash' ? `<button class="btn danger" id="vEmpty" ${items.length + folders.length ? '' : 'disabled'}>${icon('trash-2')}<span class="lbl">Empty bin</span></button>` : `${inFolder ? `<button class="btn" id="vNf">${icon('folder-plus')}<span class="lbl">New folder</span></button>` : ''}<button class="btn primary" id="vUp">${icon('upload')}<span class="lbl">Upload</span></button>`);
    const crumbs = folderId ? `<nav class="v-crumbs"><a href="#/vault/all">${icon('hard-drive', 14)} Files</a>${folderPath(folderId).map((f) => `${icon('chevron-right', 13)}<a href="#/vault/all/${f.id}">${esc(f.name)}</a>`).join('')}</nav>` : '';
    const tot = live(v.items); const used = tot.reduce((s, x) => s + (x.size || 0), 0);
    const strip = view === 'all' && !folderId && !q && tot.length ? `<div class="v-strip">${Object.entries(KINDS).map(([k, d]) => { const l = tot.filter((x) => x.kind === k); if (!l.length) return ''; return `<a class="v-kind" href="#/vault/${k}"><span class="v-kic" style="background:${d.c}">${icon(d.icon, 16)}</span><div><b>${d.label}</b><span>${l.length} · ${size(l.reduce((s, x) => s + x.size, 0))}</span></div></a>`; }).join('')}<div class="v-used"><span>${tot.length} files · ${size(used)}</span><i>${Object.entries(KINDS).map(([k, d]) => { const s = tot.filter((x) => x.kind === k).reduce((a, x) => a + x.size, 0); return s ? `<em style="width:${(s / used) * 100}%;background:${d.c}"></em>` : ''; }).join('')}</i></div></div>` : '';

    const card = (x) => `<div class="v-card" data-i="${x.id}" tabindex="0"><div class="v-thumb k-${x.kind}" ${x.kind === 'image' ? `data-th="${x.id}"` : ''}><span class="v-big" style="color:${KINDS[x.kind].c}">${icon(KINDS[x.kind].icon, 34)}</span>${x.kind === 'video' ? `<span class="v-play">${icon('play', 16)}</span>` : ''}</div><div class="v-meta"><div class="row" style="gap:6px;min-width:0"><b class="ellipsis grow" title="${esc(x.name)}">${esc(x.name)}</b>${x.starred ? `<span class="v-star">${icon('star', 13)}</span>` : ''}</div><span>${size(x.size)} · ${when(x.created)}</span></div><button class="icon-btn v-more" data-m="${x.id}" aria-label="More actions for ${esc(x.name)}">${icon('more-vertical', 16)}</button></div>`;
    const fcard = (f) => `<a class="v-folder" href="#/vault/all/${f.id}" data-f="${f.id}"><span class="v-fic" style="color:${f.color || 'var(--brand)'}">${icon('folder', 26)}</span><div class="grow" style="min-width:0"><b class="ellipsis">${esc(f.name)}</b><span>${((n) => n + (n === 1 ? " file" : " files"))(live(v.items).filter((x) => x.folder === f.id).length)}</span></div><button class="icon-btn" data-fm="${f.id}" aria-label="Folder actions">${icon('more-vertical', 16)}</button></a>`;
    const row = (x) => `<tr data-i="${x.id}" tabindex="0"><td><div class="row" style="gap:10px;min-width:0"><span class="v-kic sm" style="background:${KINDS[x.kind].c}">${icon(KINDS[x.kind].icon, 14)}</span><b class="ellipsis">${esc(x.name)}</b>${x.starred ? `<span class="v-star">${icon('star', 12)}</span>` : ''}</div></td><td class="hide-m">${KINDS[x.kind].label.replace(/s$/, '')}</td><td class="num">${size(x.size)}</td><td class="hide-m">${when(x.created)}</td><td class="right"><button class="icon-btn" data-m="${x.id}" aria-label="More actions">${icon('more-vertical', 16)}</button></td></tr>`;

    ctx.el.innerHTML = `<div class="page-h"><div>${crumbs}<h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></div>${strip}
      <div class="v-bar"><div class="input-group grow">${icon('search', 16)}<input class="input" id="vQ" placeholder="Search all files" value="${esc(q)}"></div>
        <select class="select" id="vSort" aria-label="Sort">${[['new', 'Newest first'], ['name', 'Name A–Z'], ['size', 'Largest first'], ['type', 'Type']].map(([k, l]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <div class="seg" role="group" aria-label="View"><button data-mode="grid" class="${mode === 'grid' ? 'on' : ''}" aria-label="Grid">${icon('grid', 15)}</button><button data-mode="list" class="${mode === 'list' ? 'on' : ''}" aria-label="List">${icon('list', 15)}</button></div></div>
      <div id="vDrop" class="v-drop">${folders.length ? `<div class="v-label">Folders</div><div class="v-folders">${folders.map(fcard).join('')}</div>` : ''}
        ${items.length ? `${folders.length ? '<div class="v-label">Files</div>' : ''}${mode === 'grid' ? `<div class="v-grid">${items.map(card).join('')}</div>` : `<div class="tbl-wrap"><table><thead><tr><th>Name</th><th class="hide-m">Type</th><th class="right">Size</th><th class="hide-m">Added</th><th></th></tr></thead><tbody>${items.map(row).join('')}</tbody></table></div>`}`
          : !folders.length ? Cos.empty(view === 'trash' ? 'trash-2' : 'upload-cloud', view === 'trash' ? 'The bin is empty' : 'Nothing here yet', view === 'trash' ? 'Deleted files appear here.' : 'Drop files anywhere on this page or press Upload.', view === 'trash' ? '' : `<button class="btn primary mt-8" id="vUp2">${icon('upload')} Upload files</button>`) : ''}
        <div class="v-dropmsg">${icon('upload-cloud', 30)}<b>Drop to upload${folderId ? ' into this folder' : ''}</b></div></div>`;

    const refresh = () => ctx.refresh();
    const byId = (id) => v.items.find((x) => x.id === id);
    const pick = async () => { const fs = await Cos.pickFile('', true); if (fs && fs.length) { await upload(fs, inFolder ? folderId : null); refresh(); } };
    const up = $('#vUp'); if (up) up.onclick = pick; const up2 = $('#vUp2', ctx.el); if (up2) up2.onclick = pick;
    const nf = $('#vNf'); if (nf) nf.onclick = () => newFolder(folderId, ctx);
    const em = $('#vEmpty'); if (em) em.onclick = async () => { if (!(await Cos.confirm('Empty the bin?', 'Files in the bin are deleted for good.', 'Delete forever'))) return; for (const x of v.items.filter((i) => i.deleted)) await Cos.files.del(x.fileId); v.items = v.items.filter((i) => !i.deleted); v.folders = v.folders.filter((f) => !f.deleted); Cos.save(); refresh(); };
    let qt; $('#vQ', ctx.el).oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { const val = e.target.value.trim(); Cos.go('#/vault/' + (view || 'all') + (folderId ? '/' + folderId : '') + (val ? '?q=' + encodeURIComponent(val) : '')); setTimeout(() => { const i = $('#vQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 30); }, 350); };
    $('#vSort', ctx.el).onchange = (e) => { setPref('sort', e.target.value); refresh(); };
    $$('[data-mode]', ctx.el).forEach((b) => b.onclick = () => { setPref('mode', b.dataset.mode); refresh(); });
    const openIt = (id) => { const x = byId(id); if (x) view === 'trash' ? Cos.toast('Restore the file to open it') : openViewer(x, items); };
    $$('[data-i]', ctx.el).forEach((el) => { el.onclick = (e) => { if (e.target.closest('[data-m]')) return; openIt(el.dataset.i); }; el.onkeydown = (e) => { if (e.key === 'Enter') openIt(el.dataset.i); }; el.oncontextmenu = (e) => { e.preventDefault(); itemMenu(e, byId(el.dataset.i)); }; });
    $$('[data-m]', ctx.el).forEach((b) => b.onclick = (e) => { e.stopPropagation(); itemMenu(b, byId(b.dataset.m)); });
    $$('[data-fm]', ctx.el).forEach((b) => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); folderMenu(b, v.folders.find((f) => f.id === b.dataset.fm)); });
    function itemMenu(anchor, x) {
      if (!x) return;
      if (x.deleted) return Cos.menu(anchor, [{ label: 'Restore', icon: 'rotate-ccw', run: () => { x.deleted = false; Cos.save(); refresh(); } }, { label: 'Delete forever', icon: 'trash-2', danger: true, run: async () => { await Cos.files.del(x.fileId); v.items = v.items.filter((i) => i !== x); Cos.save(); refresh(); } }]);
      Cos.menu(anchor, [{ label: 'Open', icon: 'external-link', run: () => openViewer(x, items) }, { label: 'Rename', icon: 'edit-2', run: async () => { if (await rename(x)) refresh(); } }, { label: 'Move to folder', icon: 'folder', run: () => moveTo([x], ctx) }, { label: x.starred ? 'Remove star' : 'Star', icon: 'star', run: () => { x.starred = !x.starred; Cos.save(); refresh(); } }, { label: 'Download', icon: 'download', run: () => download(x) }].concat(Cos.kite && Cos.server ? [{ label: 'Send in Chat', icon: 'send', run: () => Cos.kite.shareFile({ id: x.fileId, name: x.name, size: x.size, type: x.type }) }] : []).concat(['-', { label: 'Move to bin', icon: 'trash-2', danger: true, run: () => { x.deleted = Date.now(); Cos.save(); Cos.toast('Moved to bin'); refresh(); } }]));
    }
    function folderMenu(anchor, f) {
      if (!f) return;
      if (f.deleted) return Cos.menu(anchor, [{ label: 'Restore folder', icon: 'rotate-ccw', run: () => { f.deleted = false; Cos.save(); refresh(); } }]);
      Cos.menu(anchor, [{ label: 'Open', icon: 'folder', run: () => Cos.go('#/vault/all/' + f.id) }, { label: 'Rename', icon: 'edit-2', run: async () => { if (await rename(f, true)) refresh(); } }, { label: 'Upload here', icon: 'upload', run: async () => { const fs = await Cos.pickFile('', true); if (fs && fs.length) { await upload(fs, f.id); refresh(); } } }, '-', { label: 'Delete folder', icon: 'trash-2', danger: true, run: async () => { if (!(await Cos.confirm('Delete “' + f.name + '”?', 'Files inside move up one level. The folder goes to the bin.', 'Delete folder'))) return; v.items.forEach((x) => { if (x.folder === f.id) x.folder = f.parent || null; }); v.folders.forEach((c) => { if (c.parent === f.id) c.parent = f.parent || null; }); f.deleted = Date.now(); Cos.save(); refresh(); } }]);
    }
    /* thumbnails for images (lazy) */
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => ents.forEach(async (en) => { if (!en.isIntersecting) return; io.unobserve(en.target); const x = byId(en.target.dataset.th); const u = x && (await urlOf(x)); if (u && en.target.isConnected) en.target.innerHTML = `<img src="${u}" alt="" loading="lazy">`; }), { rootMargin: '200px' }) : null;
    $$('[data-th]', ctx.el).forEach((t) => io ? io.observe(t) : null);
    /* drag & drop upload */
    const dz = $('#vDrop', ctx.el); let dc = 0;
    if (view !== 'trash') {
      ctx.el.addEventListener('dragenter', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { dc++; dz.classList.add('over'); } });
      ctx.el.addEventListener('dragleave', () => { dc = Math.max(0, dc - 1); if (!dc) dz.classList.remove('over'); });
      ctx.el.addEventListener('dragover', (e) => { if (dz.classList.contains('over')) e.preventDefault(); });
      ctx.el.addEventListener('drop', async (e) => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); dc = 0; dz.classList.remove('over'); const fd = e.target.closest('[data-f]'); await upload(e.dataTransfer.files, fd ? fd.dataset.f : inFolder ? folderId : null); refresh(); });
    }
  }

  /* files created by other apps (delivery photos, attachments, office files) */
  async function appsView(ctx) {
    ctx.el.innerHTML = `<div class="page-h"><div><h1>From other apps</h1><p>Photos, proofs and attachments saved by Delivery, HR, Docs and the rest. Copy any of them into your Files folders.</p></div></div><div id="vA"><p class="muted small">Loading…</p></div>`;
    const inVault = new Set(V().items.map((x) => x.fileId));
    let ids = []; try { ids = (await Cos.files.all()).map(String); } catch (e) { /* */ }
    if (Cos.server) { try { const r = await fetch(Cos.base + '/api/files', { cache: 'no-store' }); if (r.ok) (await r.json()).forEach((f) => ids.push(f.id)); } catch (e) { /* */ } }
    ids = [...new Set(ids)].filter((id) => !inVault.has(id) && !/^llm:|^vault-/.test(id) && /\.[a-z0-9]{2,5}$/i.test(id)).sort().reverse().slice(0, 300);
    const label = (id) => (/^pod-/.test(id) ? 'Delivery photo' : /^att|attach/i.test(id) ? 'Attachment' : 'App file');
    const box = $('#vA', ctx.el); if (!box || !box.isConnected) return;
    box.innerHTML = ids.length ? `<div class="tbl-wrap"><table><thead><tr><th>File</th><th class="hide-m">From</th><th></th></tr></thead><tbody>${ids.map((id) => { const k = kindOf(id); return `<tr><td><div class="row" style="gap:10px;min-width:0"><span class="v-kic sm" style="background:${KINDS[k].c}">${icon(KINDS[k].icon, 14)}</span><span class="ellipsis">${esc(id)}</span></div></td><td class="hide-m small muted">${label(id)}</td><td class="right"><div class="row end" style="gap:6px"><button class="btn sm" data-ao="${esc(id)}">${icon('eye', 13)} Open</button><button class="btn sm primary" data-ac="${esc(id)}">${icon('copy', 13)} Copy to Files</button></div></td></tr>`; }).join('')}</tbody></table></div>` : Cos.empty('inbox', 'No app files yet', 'Delivery photos and attachments from other apps will show here.');
    const tmp = (id) => ({ id: 'tmp', name: id, fileId: id, size: 0, kind: kindOf(id), created: Date.now() });
    $$('[data-ao]', box).forEach((b) => b.onclick = () => openViewer(tmp(b.dataset.ao)));
    $$('[data-ac]', box).forEach((b) => b.onclick = async () => { const blob = await Cos.files.get(b.dataset.ac); if (!blob) return Cos.toast('File not found', null, 'error'); await upload([new File([blob], b.dataset.ac, { type: blob.type })], null); ctx.refresh(); });
  }

  Cos.vaultUpload = upload; Cos.vaultKind = kindOf; Cos.vaultView = openViewer;
  Cos.register('vault', {
    name: 'Files', cat: 'Files & media', icon: 'hard-drive', tagline: 'Every file in one place — folders, quick search and a built-in viewer for PDFs, photos, video and audio.',
    nav: [{ id: 'all', label: 'All files', icon: 'hard-drive' }, { id: 'recent', label: 'Recent', icon: 'clock' }, { id: 'starred', label: 'Starred', icon: 'star' },
      { section: 'By type' }].concat(Object.entries(KINDS).map(([k, d]) => ({ id: k, label: d.label, icon: d.icon }))).concat([{ section: 'More' }, { id: 'apps', label: 'From other apps', icon: 'grid' }, { id: 'trash', label: 'Bin', icon: 'trash-2' }]),
    navAlias: { home: 'all' },
    init: ensure, render,
    stat: (db) => ({ v: String(live((db.vault || {}).items || []).length), l: 'files in Files' }),
    search: (q) => live(V().items).filter((x) => x.name.toLowerCase().includes(q)).slice(0, 8).map((x) => ({ label: x.name, sub: 'Files · ' + size(x.size), icon: KINDS[x.kind].icon, go: '#/vault/all' + (x.folder ? '/' + x.folder : '') + '?q=' + encodeURIComponent(x.name.toLowerCase()) }))
  });
})();
