/* Docs Docs — word processor with ribbon (Home, Insert, Layout, References, Review, View). */
(function () {
  'use strict';
  const { $, $$, esc } = Cos;
  const R = () => Cos.rb;
  const FONTS = ['Calibri', 'Arial', 'Inter', 'Georgia', 'Times New Roman', 'Garamond', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New', 'Segoe UI', 'Cambria'];
  const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 72];
  const PAGES = { A4: [794, 1123], Letter: [816, 1056], Legal: [816, 1344], A5: [559, 794] };

  Cos.formaDoc = async function (ctx, f) {
    const data = (await Cos.forma.load(f)) || { html: '<p><br></p>', page: { size: 'A4', orient: 'portrait', margin: 72 } };
    data.page = Object.assign({ size: 'A4', orient: 'portrait', margin: 72, columns: 1, lineH: 1.5 }, data.page || {});
    let zoom = 1, dirty = false;
    const r = R();
    const tabs = {
      Home: r.group('Undo', r.btn('undo', 'rotate-ccw', 'Undo') + r.btn('redo', 'rotate-cw', 'Redo')) +
        r.group('Clipboard', r.big('paste', 'clipboard', 'Paste') + `<div class="rcol">${r.btn('cut', 'scissors', 'Cut')}${r.btn('copy', 'copy', 'Copy')}${r.btn('fmtpaint', 'paint', 'Clear formatting')}</div>`) +
        r.group('Font', `<div class="rcol"><div class="row" style="gap:4px">${r.sel('fontName', FONTS, 'Calibri', 130)}${r.sel('fontSize', SIZES, 11, 62)}<button class="rb" data-cmd="grow" data-tip="Grow font">A+</button><button class="rb" data-cmd="shrink" data-tip="Shrink font">A−</button></div><div class="row" style="gap:2px">${r.btn('bold', 'bold', 'Bold (Ctrl+B)')}${r.btn('italic', 'italic', 'Italic (Ctrl+I)')}${r.btn('underline', 'underline', 'Underline (Ctrl+U)')}${r.btn('strikeThrough', 'strikethrough', 'Strikethrough')}${r.btn('superscript', 'superscript', 'Superscript')}${r.btn('subscript', 'subscript', 'Subscript')}${r.color('foreColor', 'type', 'Font colour', '#E11D48')}${r.color('hiliteColor', 'highlighter', 'Highlight', '#FFF176')}${r.btn('removeFormat', 'x-circle', 'Clear format')}</div></div>`) +
        r.group('Paragraph', `<div class="rcol"><div class="row" style="gap:2px">${r.btn('insertUnorderedList', 'list', 'Bullets')}${r.btn('insertOrderedList', 'list-ordered', 'Numbering')}${r.btn('checklist', 'check-square', 'Checklist')}${r.btn('outdent', 'outdent', 'Decrease indent')}${r.btn('indent', 'indent', 'Increase indent')}${r.sel('lineH', [{ v: 1, l: '1.0' }, { v: 1.15, l: '1.15' }, { v: 1.5, l: '1.5' }, { v: 2, l: '2.0' }, { v: 2.5, l: '2.5' }], data.page.lineH, 62)}</div><div class="row" style="gap:2px">${r.btn('justifyLeft', 'align-left', 'Align left')}${r.btn('justifyCenter', 'align-center', 'Centre')}${r.btn('justifyRight', 'align-right', 'Align right')}${r.btn('justifyFull', 'align-justify', 'Justify')}${r.color('parafill', 'droplet', 'Shading', '#E0F2FE')}</div></div>`) +
        r.group('Styles', `<div class="styles-gal">${[['p', 'Normal'], ['nospace', 'No spacing'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['h4', 'Heading 4'], ['title', 'Title'], ['blockquote', 'Quote'], ['pre', 'Code']].map(([t, l]) => `<button class="sty sty-${t}" data-cmd="style" data-v="${t}">${l}</button>`).join('')}</div>`) +
        r.group('Editing', `<div class="rcol">${r.btn('find', 'search', 'Find & replace (Ctrl+F)')}${r.btn('selectAll', 'maximize', 'Select all')}</div>`),
      Insert: r.group('Pages', r.big('pagebreak', 'file-plus', 'Page break') + r.big('cover', 'book-open', 'Cover page')) +
        r.group('Tables', `<button class="rb big" data-cmd="table">${icon('table', 22)}<span>Table</span></button>`) +
        r.group('Illustrations', r.big('image', 'image', 'Picture') + r.big('shape', 'square', 'Shape') + r.big('chart', 'bar-chart-2', 'Chart') + r.big('icon', 'smile', 'Icon')) +
        r.group('Links', r.big('link', 'link', 'Link') + r.big('bookmark', 'bookmark', 'Bookmark')) +
        r.group('Text', `<div class="rcol">${r.btn('hr', 'minus', 'Horizontal line')}${r.btn('date', 'calendar', 'Date & time')}${r.btn('symbol', 'hash', 'Symbol')}</div>` + r.big('textbox', 'type', 'Text box') + r.big('callout', 'message-square', 'Callout')) +
        r.group('Header & footer', r.big('header', 'layout', 'Header') + r.big('pageno', 'hash', 'Page no.')),
      Layout: r.group('Page setup', `<div class="rcol"><label class="rlbl">Size ${r.sel('pageSize', Object.keys(PAGES), data.page.size, 90)}</label><label class="rlbl">Orientation ${r.sel('orient', [{ v: 'portrait', l: 'Portrait' }, { v: 'landscape', l: 'Landscape' }], data.page.orient, 110)}</label></div><div class="rcol"><label class="rlbl">Margins ${r.sel('margin', [{ v: 48, l: 'Narrow' }, { v: 72, l: 'Normal' }, { v: 96, l: 'Moderate' }, { v: 120, l: 'Wide' }], data.page.margin, 100)}</label><label class="rlbl">Columns ${r.sel('columns', [1, 2, 3], data.page.columns, 60)}</label></div>`) +
        r.group('Page background', `<div class="rcol">${r.color('pagecolor', 'droplet', 'Page colour', data.page.bg || '#ffffff')}${r.btn('watermark', 'type', 'Watermark')}${r.btn('border', 'square', 'Page border')}</div>`) +
        r.group('Arrange', `<div class="rcol">${r.btn('imgLeft', 'align-left', 'Picture left')}${r.btn('imgCenter', 'align-center', 'Picture centre')}${r.btn('imgRight', 'align-right', 'Picture right')}</div>`),
      References: r.group('Table of contents', r.big('toc', 'list', 'Insert TOC') + r.big('tocUpd', 'refresh-cw', 'Update TOC')) + r.group('Footnotes', r.big('footnote', 'corner-down-right', 'Footnote')) + r.group('Citations', r.big('cite', 'book', 'Citation') + r.big('biblio', 'book-open', 'Bibliography')) + r.group('Captions', r.big('caption', 'tag', 'Caption')),
      Review: r.group('Proofing', r.big('spell', 'check-circle', 'Spelling') + r.big('wordcount', 'hash', 'Word count')) + r.group('Speech', r.big('read', 'volume-2', 'Read aloud') + r.big('dictate', 'mic', 'Dictate')) + r.group('Comments', r.big('comment', 'message-circle', 'New comment') + r.big('comments', 'message-square', 'Show comments')) + r.group('Assistant', r.big('museSum', 'sparkles', 'Summarise') + r.big('museImprove', 'feather', 'Improve')),
      View: r.group('Views', r.big('vPrint', 'file-text', 'Print layout') + r.big('vWeb', 'globe', 'Web layout') + r.big('vFocus', 'maximize-2', 'Focus')) + r.group('Show', `<div class="rcol"><label class="rlbl"><input type="checkbox" data-cmd="ruler" checked> Ruler</label><label class="rlbl"><input type="checkbox" data-cmd="nav"> Navigation pane</label></div>`) + r.group('Zoom', `<div class="rcol">${r.btn('zin', 'zoom-in', 'Zoom in')}${r.btn('zout', 'zoom-out', 'Zoom out')}</div>` + r.big('z100', 'search', '100%') + r.big('zwidth', 'maximize', 'Page width'))
    };
    const ui = Cos.formaChrome(ctx, f, { tabs, save: (m) => save(m), cleanup: () => { clearInterval(auto); window.speechSynthesis && speechSynthesis.cancel(); },
      fileMenu: [{ label: 'Download Word (.docx)', icon: 'file-text', run: () => { save(); Cos.formaExport(f, 'docx'); } }, { label: 'Download PDF (print)', icon: 'printer', run: printDoc }, { label: 'Download HTML', icon: 'globe', run: () => { save(); Cos.formaExport(f, 'html'); } }, { label: 'Download Markdown', icon: 'hash', run: () => { save(); Cos.formaExport(f, 'md'); } }, { label: 'Download plain text', icon: 'file', run: () => { save(); Cos.formaExport(f, 'txt'); } }, { label: 'Import Word / text into this document', icon: 'upload', run: importInto }, { label: 'Print', icon: 'printer', run: printDoc }] });
    ui.body.innerHTML = `<div class="doc-wrap"><aside class="doc-nav hide" id="dnav"><b class="small">Navigation</b><div id="dnavL" class="mt-8"></div></aside><div class="doc-scroll" id="dscroll"><div class="ruler" id="ruler"></div><div class="doc-zoom" id="dzoom"><div class="page" id="page" contenteditable="true" spellcheck="true"></div></div></div></div>`;
    const page = $('#page', ui.body), scroll = $('#dscroll', ui.body);
    page.innerHTML = data.html || '<p><br></p>';
    try { document.execCommand('styleWithCSS', false, true); document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* */ }
    const applyPage = () => {
      let [w, h] = PAGES[data.page.size] || PAGES.A4; if (data.page.orient === 'landscape') [w, h] = [h, w];
      Object.assign(page.style, { width: w + 'px', minHeight: h + 'px', padding: data.page.margin + 'px', columnCount: data.page.columns > 1 ? data.page.columns : '', columnGap: '32px', lineHeight: data.page.lineH, background: data.page.bg || '#fff', backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${h - 1}px, rgba(0,0,0,.06) ${h - 1}px, rgba(0,0,0,.06) ${h}px)`, border: data.page.border ? '2px solid ' + data.page.border : '' });
      page.dataset.wm = data.page.watermark || '';
      $('#dzoom', ui.body).style.transform = `scale(${zoom})`; $('#dzoom', ui.body).style.width = w * zoom + 'px';
      $('#ruler', ui.body).style.width = w * zoom + 'px'; $('#ruler', ui.body).innerHTML = Array.from({ length: Math.floor(w / 37.8) + 1 }).map((_, i) => `<i style="left:${i * 37.8 * zoom}px">${i || ''}</i>`).join('') + `<b style="left:${data.page.margin * zoom}px"></b><b style="right:${data.page.margin * zoom}px"></b>`;
      status();
    };
    const status = () => {
      const txt = page.innerText || ''; const words = (txt.trim().match(/\S+/g) || []).length; const [, h] = PAGES[data.page.size] || PAGES.A4; const pages = Math.max(1, Math.ceil(page.scrollHeight / (data.page.orient === 'landscape' ? PAGES[data.page.size][0] : h)));
      ui.status.innerHTML = `<span>Page ${pages > 1 ? '1 of ' + pages : '1 of 1'}</span><span>${words.toLocaleString()} words</span><span>${txt.length.toLocaleString()} characters</span><span class="grow"></span><span>English (India)</span><button class="icon-btn sm" data-z="-">${icon('minus', 14)}</button><input type="range" min="40" max="200" value="${Math.round(zoom * 100)}" id="zr" style="width:110px"><button class="icon-btn sm" data-z="+">${icon('plus', 14)}</button><span style="width:44px">${Math.round(zoom * 100)}%</span>`;
      $('#zr', ui.status).oninput = (e) => { zoom = e.target.value / 100; applyPage(); };
      $$('[data-z]', ui.status).forEach((b) => b.onclick = () => { zoom = Math.max(0.4, Math.min(2, zoom + (b.dataset.z === '+' ? 0.1 : -0.1))); applyPage(); });
      if (!$('#dnav', ui.body).classList.contains('hide')) navPane();
    };
    const navPane = () => { const hs = $$('h1,h2,h3', page); $('#dnavL', ui.body).innerHTML = hs.map((h, i) => `<a class="nav-h nh-${h.tagName}" data-h="${i}">${esc(h.textContent || '(empty heading)')}</a>`).join('') || '<p class="xs muted">Add headings to see the outline.</p>'; $$('[data-h]', ui.body).forEach((a) => a.onclick = () => hs[+a.dataset.h].scrollIntoView({ behavior: 'smooth', block: 'center' })); };
    applyPage();
    async function save(manual) { data.html = page.innerHTML; await Cos.forma.saveContent(f, data); dirty = false; ui.setSaved('Saved ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })); if (manual) Cos.toast('Document saved'); }
    const markDirty = Cos.debounce(() => save(), 1200);
    page.addEventListener('input', () => { dirty = true; ui.setSaved('Saving…'); markDirty(); status(); });
    const auto = setInterval(() => { if (dirty) save(); }, 15000);
    function printDoc() { save(); let [w] = PAGES[data.page.size] || PAGES.A4; Cos.printHTML(`<div style="width:${w}px;padding:${data.page.margin}px;box-sizing:border-box;line-height:${data.page.lineH};column-count:${data.page.columns};font-family:Calibri,Arial">${page.innerHTML}</div>`, f.name, '@page{size:' + data.page.size + ' ' + data.page.orient + ';margin:0} .page-break{page-break-after:always} img{max-width:100%} table{border-collapse:collapse} h1,h2,h3{color:#1F3864}'); }
    async function importInto() { const file = await Cos.pickFile('.docx,.txt,.md,.html'); if (!file) return; const ext = file.name.split('.').pop().toLowerCase(); let h = ''; if (ext === 'docx') h = await Cos.docxToHtml(await file.arrayBuffer()); else if (ext === 'md') h = Cos.mdToHtml(await file.text()); else if (ext === 'html') h = new DOMParser().parseFromString(await file.text(), 'text/html').body.innerHTML; else h = (await file.text()).split('\n').map((l) => `<p>${esc(l) || '<br>'}</p>`).join(''); page.focus(); document.execCommand('insertHTML', false, h); }

    /* selection helpers */
    let savedRange = null;
    document.addEventListener('selectionchange', selWatch);
    function selWatch() { const s = getSelection(); if (s.rangeCount && page.contains(s.anchorNode)) { savedRange = s.getRangeAt(0).cloneRange(); syncRibbon(); } }
    const prevClean = Cos.cleanup; Cos.cleanup = () => { document.removeEventListener('selectionchange', selWatch); prevClean && prevClean(); };
    const restore = () => { page.focus(); if (savedRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); } };
    const exec = (c, v) => { restore(); document.execCommand(c, false, v); page.dispatchEvent(new Event('input')); };
    const insert = (html) => exec('insertHTML', html);
    const curBlock = () => { const s = getSelection(); let n = s.anchorNode; while (n && n !== page && !(n.nodeType === 1 && /^(P|H\d|LI|BLOCKQUOTE|PRE|DIV)$/.test(n.tagName))) n = n.parentNode; return n !== page ? n : null; };
    function syncRibbon() {
      $$('[data-cmd]', ui.ribbon).forEach((b) => { const c = b.dataset.cmd; if (['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList', 'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'superscript', 'subscript'].includes(c)) { try { b.classList.toggle('on', document.queryCommandState(c)); } catch (e) { /* */ } } });
      const fn = $('[data-cmd="fontName"]', ui.ribbon); if (fn) { const v = (document.queryCommandValue('fontName') || '').replace(/['"]/g, '').split(',')[0]; if (FONTS.includes(v)) fn.value = v; }
      const fsz = $('[data-cmd="fontSize"]', ui.ribbon); if (fsz) { const s = getSelection(); const el = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement); if (el && page.contains(el)) { const px = parseFloat(getComputedStyle(el).fontSize); const pt = Math.round(px * 0.75 * 2) / 2; if (SIZES.includes(pt)) fsz.value = pt; } }
    }
    const setFontSizePt = (pt) => { restore(); document.execCommand('fontSize', false, 7); $$('font[size="7"], span[style*="xxx-large"]', page).forEach((el) => { el.removeAttribute('size'); el.style.fontSize = pt + 'pt'; }); page.dispatchEvent(new Event('input')); };

    /* ribbon commands */
    ui.ribbon.addEventListener('mousedown', (e) => { if (e.target.closest('button.rb, .sty')) e.preventDefault(); });
    const handle = async (cmd, val, el) => {
      switch (cmd) {
        case 'undo': case 'redo': case 'bold': case 'italic': case 'underline': case 'strikeThrough': case 'superscript': case 'subscript': case 'insertUnorderedList': case 'insertOrderedList': case 'indent': case 'outdent': case 'justifyLeft': case 'justifyCenter': case 'justifyRight': case 'justifyFull': case 'removeFormat': case 'selectAll': case 'cut': case 'copy': return exec(cmd);
        case 'paste': try { const t = await navigator.clipboard.readText(); insert(esc(t).replace(/\n/g, '<br>')); } catch (e) { Cos.toast('Use Ctrl+V to paste', 'clipboard'); } return;
        case 'fmtpaint': return exec('removeFormat');
        case 'fontName': return exec('fontName', val);
        case 'fontSize': return setFontSizePt(val);
        case 'grow': case 'shrink': { const s = $('[data-cmd="fontSize"]', ui.ribbon); const i = SIZES.indexOf(+s.value); const n = SIZES[Math.max(0, Math.min(SIZES.length - 1, i + (cmd === 'grow' ? 1 : -1)))]; s.value = n; return setFontSizePt(n); }
        case 'foreColor': return exec('foreColor', val);
        case 'hiliteColor': return exec('hiliteColor', val);
        case 'parafill': { restore(); const b = curBlock(); if (b) { b.style.background = val; b.style.padding = '6px 10px'; page.dispatchEvent(new Event('input')); } return; }
        case 'lineH': data.page.lineH = +val; applyPage(); return save();
        case 'checklist': return insert('<ul class="todo"><li>To do</li></ul>');
        case 'style': { restore(); const map = { p: 'P', h1: 'H1', h2: 'H2', h3: 'H3', h4: 'H4', blockquote: 'BLOCKQUOTE', pre: 'PRE', title: 'H1', nospace: 'P' }; document.execCommand('formatBlock', false, map[val]); const b = curBlock(); if (b) { b.className = val === 'title' ? 'doc-title' : val === 'nospace' ? 'nospace' : ''; } page.dispatchEvent(new Event('input')); return; }
        case 'find': return findReplace();
        case 'pagebreak': return insert('<div class="page-break" contenteditable="false"></div><p><br></p>');
        case 'cover': page.insertAdjacentHTML('afterbegin', `<div class="cover-page" style="min-height:900px;display:flex;flex-direction:column;justify-content:center;background:linear-gradient(135deg,#5B3FD1,#2F6BFF);color:#fff;padding:60px;margin:-${data.page.margin}px -${data.page.margin}px 0"><p style="letter-spacing:.2em;font-size:12pt">${esc((Cos.db.meta.company || {}).name || 'COMPANY')}</p><h1 style="font-size:44pt;color:#fff;margin:10px 0">Document title</h1><p style="font-size:16pt">Subtitle goes here</p><p style="margin-top:60px">${Cos.fmtDate(Date.now())}</p></div><div class="page-break" contenteditable="false"></div>`); page.dispatchEvent(new Event('input')); return;
        case 'table': return tablePicker(el);
        case 'image': { const file = await Cos.pickFile('image/*'); if (!file) return; const url = await Cos.blobToDataURL(file); return insert(`<img src="${url}" style="max-width:100%;width:420px" class="doc-img">`); }
        case 'shape': return Cos.menu(el, ['rect', 'ellipse', 'triangle', 'arrow', 'star'].map((s) => ({ label: s[0].toUpperCase() + s.slice(1), icon: s === 'ellipse' ? 'circle' : s === 'triangle' ? 'triangle' : s === 'star' ? 'star' : s === 'arrow' ? 'arrow-right' : 'square', run: () => insert(shapeSVG(s)) })));
        case 'chart': return chartDialog();
        case 'icon': return Cos.menu(el, ['check-circle', 'star', 'heart', 'phone', 'mail', 'map-pin', 'zap', 'award', 'shield', 'flag', 'clock', 'target'].map((n) => ({ label: n, icon: n, run: () => insert(`<span style="color:#5B3FD1;display:inline-block;vertical-align:middle">${icon(n, 22)}</span>&nbsp;`) })));
        case 'link': { const u = await Cos.prompt('Insert link', 'https://', 'URL'); if (u) exec('createLink', u); return; }
        case 'bookmark': { const n = await Cos.prompt('Bookmark name', 'section-1', 'Name'); if (n) insert(`<a id="${esc(n)}" class="bm"></a>`); return; }
        case 'hr': return insert('<hr>');
        case 'date': return insert(new Date().toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' }));
        case 'symbol': return Cos.menu(el, ['₹', '©', '®', '™', '°', '±', '×', '÷', '≈', '≠', '≤', '≥', '→', '←', '✓', '✗', '•', '§', '¶', 'α', 'β', 'π', 'Ω', '∑', '√', '∞'].map((s) => ({ label: s, run: () => insert(s) })));
        case 'textbox': return insert('<div style="border:1px solid #CBD5E1;padding:12px 16px;border-radius:6px;margin:8px 0;background:#F8FAFC">Text box</div><p><br></p>');
        case 'callout': return insert('<div style="border-left:4px solid #5B3FD1;background:#F5F3FF;padding:12px 16px;border-radius:4px;margin:10px 0"><b>Note:</b> Callout text</div><p><br></p>');
        case 'header': { const t = await Cos.prompt('Header text', (Cos.db.meta.company || {}).name || '', 'Header'); if (t != null) { let h = $('.doc-header', page); if (!h) { page.insertAdjacentHTML('afterbegin', '<div class="doc-header"></div>'); h = $('.doc-header', page); } h.textContent = t; page.dispatchEvent(new Event('input')); } return; }
        case 'pageno': return insert('<span class="pgno">Page 1</span>');
        case 'pageSize': data.page.size = val; applyPage(); return save();
        case 'orient': data.page.orient = val; applyPage(); return save();
        case 'margin': data.page.margin = +val; applyPage(); return save();
        case 'columns': data.page.columns = +val; applyPage(); return save();
        case 'pagecolor': data.page.bg = val; applyPage(); return save();
        case 'watermark': { const t = await Cos.prompt('Watermark text (empty to remove)', data.page.watermark || 'CONFIDENTIAL', 'Text'); if (t != null) { data.page.watermark = t; applyPage(); save(); } return; }
        case 'border': data.page.border = data.page.border ? '' : '#5B3FD1'; applyPage(); return save();
        case 'imgLeft': case 'imgCenter': case 'imgRight': { const img = selImg; if (!img) return Cos.toast('Click a picture first', 'image'); img.style.float = cmd === 'imgLeft' ? 'left' : cmd === 'imgRight' ? 'right' : 'none'; img.style.display = cmd === 'imgCenter' ? 'block' : ''; img.style.margin = cmd === 'imgCenter' ? '8px auto' : '6px 12px'; page.dispatchEvent(new Event('input')); return; }
        case 'toc': case 'tocUpd': return toc(cmd === 'toc');
        case 'footnote': { const n = $$('.fn-ref', page).length + 1; insert(`<sup class="fn-ref">${n}</sup>`); let fns = $('.footnotes', page); if (!fns) { page.insertAdjacentHTML('beforeend', '<div class="footnotes"><hr></div>'); fns = $('.footnotes', page); } fns.insertAdjacentHTML('beforeend', `<p class="small">${n}. Footnote text</p>`); return; }
        case 'cite': { const s = await Cos.prompt('Citation', 'Author, Title (Year)', 'Source'); if (s) insert(` <span class="cite">(${esc(s)})</span>`); return; }
        case 'biblio': { const cs = $$('.cite', page).map((c) => c.textContent.replace(/[()]/g, '')); insert(`<h2>Bibliography</h2><ol>${[...new Set(cs)].map((c) => `<li>${esc(c)}</li>`).join('') || '<li>No citations yet</li>'}</ol>`); return; }
        case 'caption': { const t = await Cos.prompt('Caption', 'Figure ' + ($$('.caption', page).length + 1) + ': ', 'Caption'); if (t) insert(`<p class="caption">${esc(t)}</p>`); return; }
        case 'spell': page.spellcheck = !page.spellcheck; page.blur(); page.focus(); return Cos.toast('Spell check ' + (page.spellcheck ? 'on' : 'off'));
        case 'wordcount': { const t = page.innerText; return Cos.modal({ title: 'Word count', size: 'sm', foot: false, body: `<div class="kv one"><div><span>Pages</span><div>${Math.max(1, Math.ceil(page.scrollHeight / 1123))}</div></div><div><span>Words</span><div>${(t.trim().match(/\S+/g) || []).length}</div></div><div><span>Characters (with spaces)</span><div>${t.length}</div></div><div><span>Characters (no spaces)</span><div>${t.replace(/\s/g, '').length}</div></div><div><span>Paragraphs</span><div>${$$('p', page).length}</div></div><div><span>Reading time</span><div>${Math.max(1, Math.round((t.match(/\S+/g) || []).length / 220))} min</div></div></div>` }); }
        case 'read': { if (!window.speechSynthesis) return Cos.toast('Read aloud is not supported in this browser', null, 'error'); if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; } const s = getSelection().toString() || page.innerText; const u = new SpeechSynthesisUtterance(s.slice(0, 30000)); u.lang = 'en-IN'; speechSynthesis.speak(u); return Cos.toast('Reading aloud — click again to stop', 'volume-2'); }
        case 'dictate': { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return Cos.toast('Dictation needs Chrome or Edge', null, 'error'); const rec = new SR(); rec.lang = 'en-IN'; rec.interimResults = false; rec.onresult = (e) => insert(esc(e.results[0][0].transcript) + ' '); rec.start(); return Cos.toast('Listening… speak now', 'mic'); }
        case 'comment': { const s = getSelection().toString(); if (!s) return Cos.toast('Select some text to comment on', 'message-circle'); const t = await Cos.prompt('Comment', '', 'Comment'); if (t) exec('insertHTML', `<span class="cmt" data-c="${esc(t)}" title="${esc((Cos.user() || {}).name + ': ' + t)}">${esc(s)}</span>`); return; }
        case 'comments': { const cs = $$('.cmt', page); return Cos.modal({ title: 'Comments (' + cs.length + ')', foot: false, body: cs.map((c) => `<div class="rel-row"><span class="act-ic">${icon('message-circle', 15)}</span><div class="grow"><b class="small">"${esc(c.textContent)}"</b><div class="xs muted">${esc(c.title)}</div></div></div>`).join('') || '<p class="muted">No comments yet.</p>' }); }
        case 'museSum': { const t = page.innerText; const sents = t.split(/(?<=[.!?])\s+/).filter((s) => s.split(' ').length > 5); const top = sents.slice(0, 4); return Cos.openMusePanel && Cos.openMusePanel('Summarise this document: ' + top.join(' ').slice(0, 600)); }
        case 'museImprove': { const s = getSelection().toString(); if (!s) return Cos.toast('Select text for Assistant to improve', 'sparkles'); const better = Cos.museRewrite ? Cos.museRewrite(s) : s; return Cos.modal({ title: 'Assistant suggestion', body: `<p class="xs muted">Original</p><p class="mt-8" style="opacity:.7">${esc(s)}</p><p class="xs muted mt-16">Improved</p><p class="mt-8"><b>${esc(better)}</b></p>`, ok: 'Replace', onOk: () => insert(esc(better)) }); }
        case 'vPrint': page.classList.remove('web'); ui.body.classList.remove('focus'); return;
        case 'vWeb': page.classList.add('web'); return;
        case 'vFocus': ui.body.closest('.fx').classList.toggle('focus-mode'); return Cos.toast('Focus mode — press Esc to exit', 'maximize-2');
        case 'ruler': $('#ruler', ui.body).classList.toggle('hide', !el.checked); return;
        case 'nav': $('#dnav', ui.body).classList.toggle('hide', !el.checked); navPane(); return;
        case 'zin': zoom = Math.min(2, zoom + 0.1); return applyPage();
        case 'zout': zoom = Math.max(0.4, zoom - 0.1); return applyPage();
        case 'z100': zoom = 1; return applyPage();
        case 'zwidth': zoom = Math.min(2, (scroll.clientWidth - 60) / (PAGES[data.page.size] || PAGES.A4)[data.page.orient === 'landscape' ? 1 : 0]); return applyPage();
      }
    };
    ui.ribbon.addEventListener('click', (e) => { const b = e.target.closest('button[data-cmd]'); if (b) handle(b.dataset.cmd, b.dataset.v, b); });
    ui.ribbon.addEventListener('change', (e) => { const el = e.target.closest('[data-cmd]'); if (el) handle(el.dataset.cmd, el.type === 'checkbox' ? el.checked : el.value, el); });
    ui.ribbon.addEventListener('input', (e) => { if (e.target.type === 'color') { const i = e.target.parentElement.querySelector('i'); if (i) i.style.background = e.target.value; } });
    $$('.fx-q [data-cmd]', ctx.el).forEach((b) => b.onclick = () => exec(b.dataset.cmd));
    page.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { e.preventDefault(); exec(e.shiftKey ? 'outdent' : 'indent'); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); findReplace(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); handle('link'); }
      if (e.key === 'Escape') ui.body.closest('.fx').classList.remove('focus-mode');
    });
    page.addEventListener('paste', (e) => { const items = e.clipboardData && e.clipboardData.items; if (!items) return; for (const it of items) if (it.type.startsWith('image/')) { e.preventDefault(); Cos.blobToDataURL(it.getAsFile()).then((u) => insert(`<img src="${u}" style="max-width:100%">`)); return; } });
    page.addEventListener('drop', (e) => { const file = e.dataTransfer.files[0]; if (file && file.type.startsWith('image/')) { e.preventDefault(); Cos.blobToDataURL(file).then((u) => insert(`<img src="${u}" style="max-width:100%">`)); } });
    page.addEventListener('click', (e) => { const li = e.target.closest('ul.todo li'); if (li && e.offsetX < 22) { li.classList.toggle('done'); page.dispatchEvent(new Event('input')); } });
    /* image resize */
    let selImg = null;
    page.addEventListener('click', (e) => { $$('img.sel', page).forEach((i) => i.classList.remove('sel')); if (e.target.tagName === 'IMG') { selImg = e.target; selImg.classList.add('sel'); showImgBar(selImg); } else { selImg = null; hideImgBar(); } });
    const bar = document.createElement('div'); bar.className = 'img-bar hide'; bar.innerHTML = `<button data-w="25">25%</button><button data-w="50">50%</button><button data-w="75">75%</button><button data-w="100">100%</button><button data-a="left">${icon('align-left', 14)}</button><button data-a="center">${icon('align-center', 14)}</button><button data-a="right">${icon('align-right', 14)}</button><button data-a="del">${icon('trash-2', 14)}</button>`; ui.body.appendChild(bar);
    function showImgBar(img) { const r = img.getBoundingClientRect(), b = ui.body.getBoundingClientRect(); bar.style.left = (r.left - b.left) + 'px'; bar.style.top = (r.top - b.top - 40 + ui.body.scrollTop) + 'px'; bar.classList.remove('hide'); }
    function hideImgBar() { bar.classList.add('hide'); }
    bar.onclick = (e) => { const b = e.target.closest('button'); if (!b || !selImg) return; if (b.dataset.w) selImg.style.width = b.dataset.w + '%'; if (b.dataset.a === 'del') { selImg.remove(); hideImgBar(); } else if (b.dataset.a) handle(b.dataset.a === 'left' ? 'imgLeft' : b.dataset.a === 'right' ? 'imgRight' : 'imgCenter'); page.dispatchEvent(new Event('input')); if (selImg && selImg.isConnected) showImgBar(selImg); };
    scroll.addEventListener('scroll', hideImgBar);

    function tablePicker(anchor) {
      const m = Cos.menu(anchor, [{ label: 'Insert table', header: true }]);
      m.insertAdjacentHTML('beforeend', `<div class="tgrid">${Array.from({ length: 64 }).map((_, i) => `<i data-r="${Math.floor(i / 8) + 1}" data-c="${(i % 8) + 1}"></i>`).join('')}</div><div class="xs muted center" id="tgl">Pick size</div><hr><button data-custom>${icon('table', 16)}<span>Custom size…</span></button>`);
      $$('.tgrid i', m).forEach((c) => { c.onmouseenter = () => { $$('.tgrid i', m).forEach((x) => x.classList.toggle('on', +x.dataset.r <= +c.dataset.r && +x.dataset.c <= +c.dataset.c)); $('#tgl', m).textContent = c.dataset.r + ' × ' + c.dataset.c; }; c.onclick = () => { m.remove(); insertTable(+c.dataset.r, +c.dataset.c); }; });
      $('[data-custom]', m).onclick = async () => { m.remove(); const v = await Cos.prompt('Table size (rows × columns)', '5x4', 'e.g. 5x4'); if (v) { const [a, b] = v.toLowerCase().split('x').map(Number); if (a && b) insertTable(a, b); } };
    }
    function insertTable(rows, cols) { insert(`<table class="doc-table" style="width:100%;border-collapse:collapse"><tbody>${Array.from({ length: rows }).map((_, r) => `<tr>${Array.from({ length: cols }).map(() => r === 0 ? '<th style="border:1px solid #CBD5E1;padding:6px 8px;background:#F1F5F9;text-align:left">Header</th>' : '<td style="border:1px solid #CBD5E1;padding:6px 8px">&nbsp;</td>').join('')}</tr>`).join('')}</tbody></table><p><br></p>`); }
    page.addEventListener('contextmenu', (e) => {
      const td = e.target.closest('td,th'); if (!td) return; e.preventDefault(); const tr = td.parentElement; const tbl = td.closest('table'); const ci = Array.from(tr.children).indexOf(td);
      Cos.menu(e, [{ label: 'Insert row above', icon: 'arrow-up', run: () => { tr.insertAdjacentHTML('beforebegin', tr.outerHTML.replace(/>[^<]*<\/t[dh]>/g, '>&nbsp;</td>').replace(/<th/g, '<td').replace(/<\/th>/g, '</td>')); } }, { label: 'Insert row below', icon: 'arrow-down', run: () => { tr.insertAdjacentHTML('afterend', '<tr>' + Array.from(tr.children).map(() => '<td style="border:1px solid #CBD5E1;padding:6px 8px">&nbsp;</td>').join('') + '</tr>'); } }, { label: 'Insert column right', icon: 'arrow-right', run: () => $$('tr', tbl).forEach((r) => { const c = r.children[ci]; if (c) c.insertAdjacentHTML('afterend', '<td style="border:1px solid #CBD5E1;padding:6px 8px">&nbsp;</td>'); }) }, '-', { label: 'Delete row', icon: 'trash-2', run: () => tr.remove() }, { label: 'Delete column', icon: 'trash-2', run: () => $$('tr', tbl).forEach((r) => r.children[ci] && r.children[ci].remove()) }, { label: 'Cell colour…', icon: 'droplet', run: async () => { const c = await Cos.prompt('Cell background colour', '#FEF3C7', 'CSS colour'); if (c) td.style.background = c; } }, { label: 'Delete table', icon: 'x', danger: true, run: () => tbl.remove() }]);
      setTimeout(() => page.dispatchEvent(new Event('input')), 50);
    });
    function shapeSVG(s) { const c = '#5B3FD1'; const inner = { rect: `<rect x="4" y="4" width="152" height="92" rx="8" fill="${c}"/>`, ellipse: `<ellipse cx="80" cy="50" rx="76" ry="46" fill="${c}"/>`, triangle: `<polygon points="80,4 156,96 4,96" fill="${c}"/>`, arrow: `<polygon points="4,35 110,35 110,8 156,50 110,92 110,65 4,65" fill="${c}"/>`, star: `<polygon points="80,4 98,38 140,42 108,68 118,96 80,80 42,96 52,68 20,42 62,38" fill="${c}"/>` }[s]; return `<span class="doc-shape" style="display:inline-block"><svg width="160" height="100" viewBox="0 0 160 100">${inner}</svg></span>&nbsp;`; }
    function chartDialog() {
      Cos.modal({ title: 'Insert chart', size: 'wide', body: `<div class="form-grid"><label class="field"><span>Chart type</span><select class="select" id="ct"><option value="bars">Column</option><option value="line">Line</option><option value="donut">Doughnut</option></select></label><label class="field"><span>Title</span><input class="input" id="cti" value="Sales by quarter"></label><label class="field wide"><span>Data — one "Label, Value" per line</span><textarea class="textarea" id="cd" style="min-height:140px">Q1, 420000\nQ2, 515000\nQ3, 610000\nQ4, 580000</textarea></label></div><div class="card mt-16" id="cp"></div>`, ok: 'Insert',
        onOpen: (m) => { const pv = () => { const rows = $('#cd', m).value.split('\n').map((l) => l.split(',')).filter((x) => x[0] && x[1]).map((x, i) => ({ l: x[0].trim(), v: Number(x[1]) || 0, c: Cos.palette[i % 10] })); const t = $('#ct', m).value; $('#cp', m).innerHTML = `<b>${esc($('#cti', m).value)}</b>` + (t === 'donut' ? Cos.chart.donut(rows) : t === 'line' ? Cos.chart.line([{ v: rows.map((r) => r.v), c: '#5B3FD1' }], rows.map((r) => r.l)) : Cos.chart.bars(rows)); }; $$('#ct,#cd,#cti', m).forEach((x) => x.oninput = pv); pv(); },
        onOk: (m) => { const html = $('#cp', m).innerHTML.replace(/var\(--brand\)/g, '#5B3FD1').replace(/var\(--line\)/g, '#E5E7EB').replace(/var\(--muted\)/g, '#6B7280').replace(/var\(--text\)/g, '#111827').replace(/var\(--surface\)/g, '#fff'); insert(`<div class="doc-chart" contenteditable="false" style="border:1px solid #E5E7EB;border-radius:8px;padding:12px;margin:10px 0">${html}</div><p><br></p>`); } });
    }
    function toc(insertNew) {
      const hs = $$('h1,h2,h3', page).filter((h) => !h.closest('.toc') && !h.classList.contains('doc-title'));
      hs.forEach((h, i) => { if (!h.id) h.id = 'h-' + i + '-' + Math.random().toString(36).slice(2, 6); });
      const html = `<div class="toc" contenteditable="false"><p style="font-size:16pt;font-weight:700;color:#1F3864">Contents</p>${hs.map((h) => `<p class="toc-${h.tagName.toLowerCase()}"><a href="#${h.id}">${esc(h.textContent)}</a></p>`).join('') || '<p>No headings found — use Heading styles.</p>'}</div>`;
      const ex = $('.toc', page); if (ex) ex.outerHTML = html; else if (insertNew) insert(html + '<p><br></p>'); else Cos.toast('Insert a table of contents first');
      page.dispatchEvent(new Event('input'));
    }
    function findReplace() {
      Cos.modal({ title: 'Find & replace', size: 'sm', body: `<div class="col" style="gap:12px"><label class="field"><span>Find</span><input class="input" id="fw"></label><label class="field"><span>Replace with</span><input class="input" id="rw"></label><label class="row small"><input type="checkbox" id="mc"> Match case</label><p class="xs muted" id="fcnt"></p></div>`, foot: `<button class="btn" id="fnext">Find next</button><button class="btn" id="rone">Replace</button><button class="btn primary" id="rall">Replace all</button>`,
        onOpen: (m) => {
          const q = () => $('#fw', m).value; const flags = () => ($('#mc', m).checked ? 'g' : 'gi');
          const count = () => { const s = q(); $('#fcnt', m).textContent = s ? ((page.innerText.match(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags())) || []).length + ' matches') : ''; };
          $('#fw', m).oninput = count;
          $('#fnext', m).onclick = () => { if (!window.find(q(), $('#mc', m).checked, false, true)) Cos.toast('No more matches'); };
          $('#rone', m).onclick = () => { const s = getSelection(); if (s.toString() && s.toString().toLowerCase() === q().toLowerCase() && page.contains(s.anchorNode)) document.execCommand('insertText', false, $('#rw', m).value); window.find(q(), $('#mc', m).checked, false, true); count(); };
          $('#rall', m).onclick = () => { const s = q(); if (!s) return; const re = new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags()); let n = 0; const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT); const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode); nodes.forEach((t) => { const nv = t.textContent.replace(re, () => { n++; return $('#rw', m).value; }); if (nv !== t.textContent) t.textContent = nv; }); page.dispatchEvent(new Event('input')); Cos.toast('Replaced ' + n + ' occurrences'); count(); };
        } });
    }
    hydrateIcons(ui.ribbon);
    setTimeout(() => page.focus(), 100);
  };
})();
