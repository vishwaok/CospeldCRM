/* Docs Slides — presentation editor with themes, layouts, transitions, animations and presenter mode. */
(function () {
  'use strict';
  const { $, $$, esc, uid } = Cos;
  const W = 960, H = 540;
  const THEMES = {
    light: { name: 'Clean', bg: '#FFFFFF', title: '#0F172A', text: '#334155', accent: '#5B3FD1' },
    cospeld: { name: 'Cospeld', bg: 'linear-gradient(135deg,#C170FF 0%,#5B3FD1 55%,#4C1D95 100%)', title: '#FFFFFF', text: '#EDE9FE', accent: '#FFD36E' },
    midnight: { name: 'Midnight', bg: '#0B1020', title: '#F8FAFC', text: '#CBD5E1', accent: '#00C2A8' },
    ocean: { name: 'Ocean', bg: 'linear-gradient(135deg,#0EA5E9,#1E3A8A)', title: '#FFFFFF', text: '#E0F2FE', accent: '#FDE68A' },
    sunrise: { name: 'Sunrise', bg: 'linear-gradient(135deg,#FFB067,#F97316 50%,#BE185D)', title: '#FFFFFF', text: '#FFF7ED', accent: '#1E1B4B' },
    mint: { name: 'Mint', bg: '#ECFDF5', title: '#064E3B', text: '#065F46', accent: '#10B981' },
    paper: { name: 'Paper', bg: '#FAF7F0', title: '#3F2D20', text: '#5B4636', accent: '#B45309' },
    mono: { name: 'Mono', bg: '#111111', title: '#FFFFFF', text: '#A3A3A3', accent: '#FFFFFF' }
  };
  Cos.SLIDE_THEMES = THEMES;
  const SHAPES = { rect: 'Rectangle', round: 'Rounded', ellipse: 'Ellipse', triangle: 'Triangle', diamond: 'Diamond', arrow: 'Arrow', star: 'Star', hexagon: 'Hexagon', line: 'Line' };
  const shapeSVG = (s, fill, stroke, sw) => { const st = `fill="${fill || 'none'}" stroke="${stroke || 'none'}" stroke-width="${stroke ? sw || 2 : 0}" vector-effect="non-scaling-stroke"`; return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%">${{ rect: `<rect x="0" y="0" width="100" height="100" ${st}/>`, round: `<rect x="1" y="1" width="98" height="98" rx="14" ${st}/>`, ellipse: `<ellipse cx="50" cy="50" rx="49" ry="49" ${st}/>`, triangle: `<polygon points="50,1 99,99 1,99" ${st}/>`, diamond: `<polygon points="50,1 99,50 50,99 1,50" ${st}/>`, arrow: `<polygon points="0,32 64,32 64,6 100,50 64,94 64,68 0,68" ${st}/>`, star: `<polygon points="50,2 62,36 98,37 69,58 79,94 50,73 21,94 31,58 2,37 38,36" ${st}/>`, hexagon: `<polygon points="25,2 75,2 99,50 75,98 25,98 1,50" ${st}/>`, line: `<line x1="0" y1="50" x2="100" y2="50" stroke="${stroke || fill || '#111'}" stroke-width="${sw || 3}" vector-effect="non-scaling-stroke"/>` }[s] || ''}</svg>`; };

  const T = (x, y, w, h, html, style) => ({ id: uid('e'), type: 'text', x, y, w, h, html, style: Object.assign({ fontSize: 22, color: '', font: 'Inter' }, style || {}) });
  const layouts = {
    title: (th) => [T(80, 170, 800, 110, '<div>Presentation title</div>', { fontSize: 54, bold: true, color: th.title, align: 'center' }), T(160, 300, 640, 60, '<div>Subtitle or presenter name</div>', { fontSize: 24, color: th.text, align: 'center' })],
    content: (th) => [T(60, 40, 840, 80, '<div>Slide title</div>', { fontSize: 38, bold: true, color: th.title }), T(60, 140, 840, 340, '<ul><li>First key point</li><li>Second key point</li><li>Third key point</li></ul>', { fontSize: 24, color: th.text })],
    two: (th) => [T(60, 40, 840, 80, '<div>Comparison</div>', { fontSize: 38, bold: true, color: th.title }), T(60, 140, 400, 340, '<div><b>Option A</b></div><ul><li>Point</li><li>Point</li></ul>', { fontSize: 22, color: th.text }), T(500, 140, 400, 340, '<div><b>Option B</b></div><ul><li>Point</li><li>Point</li></ul>', { fontSize: 22, color: th.text })],
    section: (th) => [{ id: uid('e'), type: 'shape', shape: 'rect', x: 0, y: 230, w: 12, h: 80, style: { fill: th.accent } }, T(60, 210, 800, 120, '<div>Section heading</div>', { fontSize: 48, bold: true, color: th.title })],
    image: (th) => [T(60, 40, 840, 70, '<div>Picture with caption</div>', { fontSize: 34, bold: true, color: th.title }), { id: uid('e'), type: 'shape', shape: 'round', x: 60, y: 130, w: 520, h: 360, style: { fill: th.accent + '33' } }, T(610, 150, 290, 320, '<div>Describe the picture here.</div>', { fontSize: 20, color: th.text })],
    blank: () => []
  };
  const newSlide = (theme, layout) => { const th = THEMES[theme] || THEMES.light; return { id: uid('s'), bg: '', layout, els: (layouts[layout] || layouts.content)(th), notes: '', transition: 'fade' }; };
  Cos.slidesBlank = () => ({ theme: 'light', slides: [newSlide('light', 'title')] });
  Cos.slidesTemplate = (name) => {
    const theme = name === 'pitch' ? 'cospeld' : 'light'; const th = THEMES[theme];
    const s = (title, bullets, extra) => ({ id: uid('s'), bg: '', els: [T(60, 40, 840, 80, `<div>${title}</div>`, { fontSize: 38, bold: true, color: th.title }), T(60, 140, 840, 340, `<ul>${bullets.map((b) => `<li>${b}</li>`).join('')}</ul>`, { fontSize: 24, color: th.text })].concat(extra || []), notes: '', transition: 'slide' });
    if (name === 'pitch') return { theme, slides: [{ id: uid('s'), bg: '', els: [T(80, 160, 800, 120, '<div>Q4 Sales Review</div>', { fontSize: 60, bold: true, color: th.title, align: 'center' }), T(160, 300, 640, 50, `<div>${esc((Cos.db.meta.company || {}).name || 'Cospeld')} · ${new Date().getFullYear()}</div>`, { fontSize: 24, color: th.text, align: 'center' })], notes: 'Welcome everyone.', transition: 'zoom' }, s('Where we are', ['Pipeline up 38% quarter on quarter', 'Healthcare is our fastest-growing vertical', 'Average deal size ₹18.5 lakh'], [{ id: uid('e'), type: 'shape', shape: 'round', x: 640, y: 300, w: 260, h: 170, style: { fill: 'rgba(255,255,255,.14)' } }, T(660, 320, 220, 130, '<div style="font-size:48px"><b>+38%</b></div><div>pipeline growth</div>', { fontSize: 18, color: th.title })]), s('Wins this quarter', ['Coastal Bank AMC renewal', 'Sunrise Hospital lithium upgrade', 'Three new channel partners']), s('Next quarter plan', ['Close Planner data-centre deal', 'Launch hospital webinar series', 'Hire two field engineers']), { id: uid('s'), bg: '', els: [T(80, 200, 800, 120, '<div>Thank you</div>', { fontSize: 60, bold: true, color: th.title, align: 'center' })], notes: '', transition: 'fade' }] };
    return { theme, slides: [newSlide(theme, 'title'), s('Status: on track', ['Milestone 1 complete', 'Milestone 2 in progress — 70%', 'Risks: vendor lead time']), s('Next steps', ['Finalise design', 'Start installation', 'Customer training'])] };
  };

  const elHTML = (e, th, interactive) => {
    const st = e.style || {};
    const common = `left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;${e.rot ? `transform:rotate(${e.rot}deg);` : ''}${st.opacity != null && st.opacity !== 1 ? `opacity:${st.opacity};` : ''}${st.shadow ? 'filter:drop-shadow(0 10px 18px rgba(0,0,0,.25));' : ''}`;
    if (e.type === 'image') return `<div class="se se-img" data-id="${e.id}" style="${common}"><img src="${e.src}" draggable="false" style="width:100%;height:100%;object-fit:${st.fit || 'cover'};border-radius:${st.radius || 0}px"></div>`;
    if (e.type === 'shape') return `<div class="se se-shape" data-id="${e.id}" style="${common}">${shapeSVG(e.shape, st.fill, st.stroke, st.strokeW)}${e.html ? `<div class="se-txt" style="color:${st.color || '#fff'};font-size:${st.fontSize || 20}px;text-align:center">${e.html}</div>` : ''}</div>`;
    return `<div class="se se-text" data-id="${e.id}" style="${common}${st.fill ? `background:${st.fill};` : ''}${st.stroke ? `border:${st.strokeW || 2}px solid ${st.stroke};` : ''}border-radius:${st.radius || 0}px;"><div class="se-txt" ${interactive ? 'spellcheck="false"' : ''} style="font-family:${st.font || 'Inter'},system-ui,sans-serif;font-size:${st.fontSize || 22}px;color:${st.color || th.text};${st.bold ? 'font-weight:700;' : ''}${st.italic ? 'font-style:italic;' : ''}${st.underline ? 'text-decoration:underline;' : ''}text-align:${st.align || 'left'};justify-content:${{ top: 'flex-start', middle: 'center', bottom: 'flex-end' }[st.valign || 'top']};line-height:${st.lh || 1.25}">${e.html}</div></div>`;
  };
  const slideHTML = (s, deck, interactive) => { const th = THEMES[deck.theme] || THEMES.light; return `<div class="slide" style="background:${s.bg || th.bg}">${s.els.map((e) => elHTML(e, th, interactive)).join('')}</div>`; };
  Cos.slideHTML = slideHTML;

  Cos.formaSlides = async function (ctx, f) {
    const deck = (await Cos.forma.load(f)) || Cos.slidesBlank();
    if (!deck.slides || !deck.slides.length) deck.slides = [newSlide(deck.theme || 'light', 'title')];
    let cur = 0, selId = null, scale = 1, editingText = null; const undo = [], redo = [];
    const r = Cos.rb;
    const tabs = {
      Home: r.group('Slides', `<button class="rb big" data-cmd="newslide">${icon('plus-square', 22)}<span>New slide</span></button><div class="rcol">${r.btn('dupslide', 'copy', 'Duplicate slide')}${r.btn('delslide', 'trash-2', 'Delete slide')}${r.btn('layout', 'layout', 'Layout')}</div>`) +
        r.group('Insert', r.big('text', 'type', 'Text box') + `<button class="rb big" data-cmd="shapes">${icon('square', 22)}<span>Shapes</span></button>` + r.big('image', 'image', 'Picture')) +
        r.group('Font', `<div class="rcol"><div class="row" style="gap:4px">${r.sel('font', ['Inter', 'Arial', 'Georgia', 'Trebuchet MS', 'Verdana', 'Courier New', 'Segoe UI', 'Garamond'], 'Inter', 110)}${r.sel('fs', [12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 54, 60, 72, 96], 22, 60)}</div><div class="row" style="gap:2px">${r.btn('bold', 'bold', 'Bold')}${r.btn('italic', 'italic', 'Italic')}${r.btn('underline', 'underline', 'Underline')}${r.color('color', 'type', 'Text colour', '#0F172A')}${r.btn('bullets', 'list', 'Bullets')}</div></div>`) +
        r.group('Paragraph', `<div class="rcol"><div class="row" style="gap:2px">${r.btn('al-left', 'align-left', 'Left')}${r.btn('al-center', 'align-center', 'Centre')}${r.btn('al-right', 'align-right', 'Right')}</div><div class="row" style="gap:2px">${r.btn('va-top', 'arrow-up', 'Top')}${r.btn('va-middle', 'minus', 'Middle')}${r.btn('va-bottom', 'arrow-down', 'Bottom')}</div></div>`) +
        r.group('Drawing', `<div class="rcol">${r.color('fill', 'droplet', 'Shape fill', '#5B3FD1')}${r.color('stroke', 'square', 'Outline', '#0F172A')}${r.btn('shadow', 'layers', 'Shadow')}</div><div class="rcol">${r.btn('front', 'arrow-up', 'Bring to front')}${r.btn('back', 'arrow-down', 'Send to back')}${r.btn('dupel', 'copy', 'Duplicate')}</div>`) +
        r.group('Arrange', `<div class="rcol"><div class="row" style="gap:2px">${r.btn('a-left', 'align-left', 'Align left')}${r.btn('a-center', 'align-center', 'Align centre')}${r.btn('a-right', 'align-right', 'Align right')}</div><div class="row" style="gap:2px">${r.btn('a-top', 'arrow-up', 'Align top')}${r.btn('a-middle', 'minus', 'Align middle')}${r.btn('a-bottom', 'arrow-down', 'Align bottom')}</div></div>`),
      Insert: r.group('Slides', r.big('newslide', 'plus-square', 'New slide')) + r.group('Elements', r.big('text', 'type', 'Text box') + r.big('shapes', 'square', 'Shapes') + r.big('image', 'image', 'Picture') + r.big('table', 'table', 'Table') + r.big('chart', 'bar-chart-2', 'Chart') + r.big('icon', 'smile', 'Icon')) + r.group('Text', r.big('wordart', 'feather', 'Word art') + r.big('date', 'calendar', 'Date') + r.big('slideno', 'hash', 'Slide no.')),
      Design: r.group('Themes', `<div class="theme-gal">${Object.entries(THEMES).map(([k, t]) => `<button class="thm ${deck.theme === k ? 'on' : ''}" data-cmd="theme" data-v="${k}" style="background:${t.bg}" data-tip="${t.name}"><b style="color:${t.title}">Aa</b><i style="background:${t.accent}"></i></button>`).join('')}</div>`) + r.group('Background', `<div class="rcol">${r.color('slidebg', 'droplet', 'Slide background', '#FFFFFF')}${r.btn('bgimg', 'image', 'Background picture')}${r.btn('bgreset', 'rotate-ccw', 'Reset background')}</div>`),
      Transitions: r.group('Transition to this slide', ['none', 'fade', 'slide', 'zoom', 'flip', 'push'].map((t) => `<button class="rb big" data-cmd="trans" data-v="${t}">${icon({ none: 'slash', fade: 'eye', slide: 'arrow-left', zoom: 'zoom-in', flip: 'refresh-cw', push: 'chevrons' }[t] || 'arrow-left', 22)}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join('')) + r.group('Timing', r.big('transall', 'copy', 'Apply to all')),
      Animations: r.group('Entrance (selected element)', ['none', 'fade', 'fly', 'zoom', 'rise', 'bounce'].map((t) => `<button class="rb big" data-cmd="anim" data-v="${t}">${icon({ none: 'slash', fade: 'eye', fly: 'arrow-right', zoom: 'maximize-2', rise: 'arrow-up', bounce: 'activity' }[t], 22)}<span>${t[0].toUpperCase() + t.slice(1)}</span></button>`).join('')) + r.group('Preview', r.big('preview', 'play', 'Preview')),
      'Slide Show': r.group('Start', r.big('play0', 'play', 'From beginning') + r.big('playc', 'monitor', 'From current')) + r.group('Export', r.big('pptx', 'download', 'PowerPoint') + r.big('pdf', 'printer', 'PDF') + r.big('pngs', 'image', 'Slide image')),
      View: r.group('Show', `<div class="rcol"><label class="rlbl"><input type="checkbox" data-cmd="notes" checked> Speaker notes</label><label class="rlbl"><input type="checkbox" data-cmd="gridv"> Grid</label></div>`) + r.group('Zoom', r.big('fit', 'maximize', 'Fit'))
    };
    const ui = Cos.formaChrome(ctx, f, { tabs, save: (m) => save(m), present: () => present(0), fileMenu: [{ label: 'Download PowerPoint (.pptx)', icon: 'presentation', run: () => handle('pptx') }, { label: 'Download PDF (print)', icon: 'printer', run: () => handle('pdf') }, { label: 'Import PowerPoint slides', icon: 'upload', run: importPptx }] });
    ui.body.innerHTML = `<div class="sl"><aside class="sl-thumbs" id="th"></aside><div class="sl-main"><div class="sl-stage-wrap" id="sw"><div class="sl-stage" id="stage"></div></div><div class="sl-notes" id="nw"><textarea id="notes" placeholder="Click to add speaker notes"></textarea></div></div><aside class="sl-props" id="pp"></aside></div>`;
    const stageEl = $('#stage', ui.body), sw = $('#sw', ui.body);
    const th = () => THEMES[deck.theme] || THEMES.light;
    const slide = () => deck.slides[cur];
    const elById = (id) => slide().els.find((e) => e.id === id);
    const snap = () => { undo.push(JSON.stringify(deck)); if (undo.length > 50) undo.shift(); redo.length = 0; };
    const restore = (a, b) => { if (!a.length) return; b.push(JSON.stringify(deck)); const d = JSON.parse(a.pop()); Object.assign(deck, d); cur = Math.min(cur, deck.slides.length - 1); selId = null; changed(); };
    const changed = () => { drawThumbs(); drawStage(); drawProps(); ui.setSaved('Saving…'); autosave(); };
    const autosave = Cos.debounce(() => save(), 1200);
    async function save(manual) { await Cos.forma.saveContent(f, deck); ui.setSaved('Saved ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })); if (manual) Cos.toast('Presentation saved'); }
    const fit = () => { const pad = 40; scale = Math.min((sw.clientWidth - pad) / W, (sw.clientHeight - pad) / H); stageEl.style.transform = `scale(${scale})`; stageEl.style.width = W + 'px'; stageEl.style.height = H + 'px'; };
    function drawThumbs() { $('#th', ui.body).innerHTML = deck.slides.map((s, i) => `<div class="tb ${i === cur ? 'on' : ''}" data-i="${i}" draggable="true"><span class="tb-n">${i + 1}</span><div class="tb-v"><div class="tb-s">${slideHTML(s, deck)}</div></div></div>`).join('') + `<button class="tb-add" id="tbAdd">${icon('plus', 16)} New slide</button>`;
      $$('.tb', ui.body).forEach((t) => { t.onclick = () => { commitText(); cur = +t.dataset.i; selId = null; drawThumbs(); drawStage(); drawProps(); }; t.oncontextmenu = (e) => { e.preventDefault(); cur = +t.dataset.i; Cos.menu(e, [{ label: 'New slide', icon: 'plus-square', run: () => handle('newslide') }, { label: 'Duplicate', icon: 'copy', run: () => handle('dupslide') }, { label: 'Move up', icon: 'arrow-up', run: () => moveSlide(-1) }, { label: 'Move down', icon: 'arrow-down', run: () => moveSlide(1) }, '-', { label: 'Delete', icon: 'trash-2', danger: true, run: () => handle('delslide') }]); };
        t.ondragstart = (e) => e.dataTransfer.setData('text/slide', t.dataset.i); t.ondragover = (e) => e.preventDefault(); t.ondrop = (e) => { e.preventDefault(); const from = +e.dataTransfer.getData('text/slide'), to = +t.dataset.i; if (isNaN(from) || from === to) return; snap(); const [s] = deck.slides.splice(from, 1); deck.slides.splice(to, 0, s); cur = to; changed(); }; });
      $('#tbAdd', ui.body).onclick = () => handle('newslide');
    }
    const moveSlide = (d) => { const to = cur + d; if (to < 0 || to >= deck.slides.length) return; snap(); const [s] = deck.slides.splice(cur, 1); deck.slides.splice(to, 0, s); cur = to; changed(); };
    function drawStage() {
      stageEl.innerHTML = slideHTML(slide(), deck, true) + '<div class="sel-layer" id="sl"></div>';
      $('#notes', ui.body).value = slide().notes || '';
      drawSel(); fit();
      ui.status.innerHTML = `<span>Slide ${cur + 1} of ${deck.slides.length}</span><span>${esc(th().name)} theme</span><span class="grow"></span><span>${Math.round(scale * 100)}%</span>`;
    }
    function drawSel() {
      const L = $('#sl', ui.body); if (!L) return; const e = selId && elById(selId);
      $$('.se', stageEl).forEach((x) => x.classList.toggle('picked', x.dataset.id === selId));
      if (!e || editingText) { L.innerHTML = ''; return; }
      L.innerHTML = `<div class="sel-box" style="left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;${e.rot ? `transform:rotate(${e.rot}deg)` : ''}">${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => `<i class="h h-${h}" data-h="${h}" style="--s:${1 / scale}"></i>`).join('')}<i class="h h-rot" data-h="rot" style="--s:${1 / scale}"></i></div>`;
    }
    const st = (e) => (e.style = e.style || {});
    function drawProps() {
      const e = selId && elById(selId); const P = $('#pp', ui.body);
      if (!e) { P.innerHTML = `<h4>Slide</h4><div class="col mt-16" style="gap:12px"><label class="field"><span>Layout</span><select class="select sm" id="pl">${Object.keys(layouts).map((l) => `<option ${slide().layout === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="field"><span>Background</span><div class="row"><input type="color" id="pbg" value="${/^#/.test(slide().bg) ? slide().bg : '#ffffff'}"><button class="btn sm" id="pbgr">Theme default</button></div></label><label class="field"><span>Transition</span><select class="select sm" id="ptr">${['none', 'fade', 'slide', 'zoom', 'flip', 'push'].map((t) => `<option ${slide().transition === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label><p class="xs muted">${slide().els.length} elements · click an element to edit it. Double-click text to type.</p></div>`;
        $('#pl', P).onchange = (ev) => { snap(); slide().layout = ev.target.value; slide().els = layouts[ev.target.value](th()); changed(); }; $('#pbg', P).oninput = (ev) => { slide().bg = ev.target.value; changed(); }; $('#pbgr', P).onclick = () => { slide().bg = ''; changed(); }; $('#ptr', P).onchange = (ev) => { slide().transition = ev.target.value; changed(); }; return; }
      const s = st(e);
      P.innerHTML = `<h4>${e.type === 'text' ? 'Text box' : e.type === 'image' ? 'Picture' : SHAPES[e.shape] || 'Shape'}</h4><div class="form-grid mt-16" style="grid-template-columns:1fr 1fr;gap:10px">${['x', 'y', 'w', 'h'].map((k) => `<label class="field"><span>${{ x: 'X', y: 'Y', w: 'Width', h: 'Height' }[k]}</span><input class="input sm" type="number" data-p="${k}" value="${Math.round(e[k])}"></label>`).join('')}<label class="field"><span>Rotation°</span><input class="input sm" type="number" data-p="rot" value="${e.rot || 0}"></label><label class="field"><span>Opacity</span><input class="input sm" type="number" step="0.1" min="0" max="1" data-s="opacity" value="${s.opacity != null ? s.opacity : 1}"></label>
        ${e.type !== 'image' ? `<label class="field"><span>Fill</span><input type="color" data-s="fill" value="${/^#/.test(s.fill || '') ? s.fill : '#ffffff'}"></label><label class="field"><span>Outline</span><input type="color" data-s="stroke" value="${s.stroke || '#000000'}"></label><label class="field"><span>Outline width</span><input class="input sm" type="number" data-s="strokeW" value="${s.strokeW || (s.stroke ? 2 : 0)}"></label><label class="field"><span>Corner radius</span><input class="input sm" type="number" data-s="radius" value="${s.radius || 0}"></label>` : `<label class="field"><span>Corner radius</span><input class="input sm" type="number" data-s="radius" value="${s.radius || 0}"></label><label class="field"><span>Fit</span><select class="select sm" data-s="fit"><option ${s.fit !== 'contain' ? 'selected' : ''}>cover</option><option ${s.fit === 'contain' ? 'selected' : ''}>contain</option></select></label>`}
        ${e.type === 'text' || e.type === 'shape' ? `<label class="field"><span>Text colour</span><input type="color" data-s="color" value="${s.color || '#111827'}"></label><label class="field"><span>Font size</span><input class="input sm" type="number" data-s="fontSize" value="${s.fontSize || 22}"></label>` : ''}
        <label class="field"><span>Animation</span><select class="select sm" data-p="anim">${['none', 'fade', 'fly', 'zoom', 'rise', 'bounce'].map((a) => `<option ${e.anim === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label><label class="field row" style="display:flex;align-self:end"><input type="checkbox" data-s="shadow" ${s.shadow ? 'checked' : ''}><span style="color:var(--text);font-size:13px">Shadow</span></label></div>
        <div class="row wrap mt-16" style="gap:6px"><button class="btn sm" data-a="front">${icon('arrow-up', 14)} Front</button><button class="btn sm" data-a="back">${icon('arrow-down', 14)} Back</button><button class="btn sm" data-a="dup">${icon('copy', 14)} Duplicate</button><button class="btn sm danger" data-a="del">${icon('trash-2', 14)} Delete</button></div>`;
      $$('[data-p]', P).forEach((i) => i.onchange = () => { snap(); e[i.dataset.p] = i.dataset.p === 'anim' ? i.value : Number(i.value); changed(); });
      $$('[data-s]', P).forEach((i) => i.oninput = () => { s[i.dataset.s] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Number(i.value) : i.value; drawStage(); drawThumbs(); autosave(); });
      $$('[data-a]', P).forEach((b) => b.onclick = () => handle({ front: 'front', back: 'back', dup: 'dupel', del: 'delel' }[b.dataset.a]));
    }
    /* stage interactions */
    const pt = (ev) => { const rc = stageEl.getBoundingClientRect(); return { x: (ev.clientX - rc.left) / scale, y: (ev.clientY - rc.top) / scale }; };
    stageEl.addEventListener('mousedown', (ev) => {
      if (editingText && ev.target.closest('.se-txt[contenteditable]')) return;
      const h = ev.target.dataset.h; const seEl = ev.target.closest('.se');
      if (!h) { commitText(); selId = seEl ? seEl.dataset.id : null; drawSel(); drawProps(); }
      const e = selId && elById(selId); if (!e) return; ev.preventDefault();
      const p0 = pt(ev); const o = { x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot || 0 }; let moved = false;
      const mv = (m) => {
        const p = pt(m); const dx = p.x - p0.x, dy = p.y - p0.y; if (!moved && Math.abs(dx) + Math.abs(dy) < 2) return; if (!moved) { snap(); moved = true; }
        if (!h) { e.x = o.x + dx; e.y = o.y + dy; const cx = e.x + e.w / 2, cy = e.y + e.h / 2; if (Math.abs(cx - W / 2) < 6) e.x = W / 2 - e.w / 2; if (Math.abs(cy - H / 2) < 6) e.y = H / 2 - e.h / 2; stageEl.classList.toggle('guide-v', Math.abs(e.x + e.w / 2 - W / 2) < 0.5); stageEl.classList.toggle('guide-h', Math.abs(e.y + e.h / 2 - H / 2) < 0.5); }
        else if (h === 'rot') { const c = { x: o.x + o.w / 2, y: o.y + o.h / 2 }; let a = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90; if (m.shiftKey) a = Math.round(a / 15) * 15; e.rot = Math.round(a); }
        else { if (h.includes('e')) e.w = Math.max(10, o.w + dx); if (h.includes('s')) e.h = Math.max(10, o.h + dy); if (h.includes('w')) { e.w = Math.max(10, o.w - dx); e.x = o.x + o.w - e.w; } if (h.includes('n')) { e.h = Math.max(10, o.h - dy); e.y = o.y + o.h - e.h; } if (m.shiftKey && e.type === 'image') e.h = e.w * (o.h / o.w); }
        const node = $(`.se[data-id="${e.id}"]`, stageEl); if (node) Object.assign(node.style, { left: e.x + 'px', top: e.y + 'px', width: e.w + 'px', height: e.h + 'px', transform: e.rot ? `rotate(${e.rot}deg)` : '' }); drawSel();
      };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); stageEl.classList.remove('guide-v', 'guide-h'); if (moved) { e.x = Math.round(e.x); e.y = Math.round(e.y); e.w = Math.round(e.w); e.h = Math.round(e.h); changed(); } };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    stageEl.addEventListener('dblclick', (ev) => { const seEl = ev.target.closest('.se'); if (!seEl) return; const e = elById(seEl.dataset.id); if (e.type === 'image') return; if (e.type === 'shape' && !e.html) e.html = '<div>Text</div>'; drawStage(); const t = $(`.se[data-id="${e.id}"] .se-txt`, stageEl); if (!t) return; editingText = e.id; t.contentEditable = 'true'; t.focus(); document.execCommand('selectAll'); drawSel(); });
    function commitText() { if (!editingText) return; const e = elById(editingText); const t = $(`.se[data-id="${editingText}"] .se-txt`, stageEl); if (e && t) { snap(); e.html = t.innerHTML; } editingText = null; changed(); }
    const onKey = (ev) => {
      if (!document.body.contains(stageEl) || $('.overlay') || $('.present')) return;
      if (editingText) { if (ev.key === 'Escape') commitText(); return; }
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable) return;
      const e = selId && elById(selId); const ctrl = ev.ctrlKey || ev.metaKey;
      if (ctrl && ev.key.toLowerCase() === 'z') { ev.preventDefault(); restore(undo, redo); } else if (ctrl && ev.key.toLowerCase() === 'y') { ev.preventDefault(); restore(redo, undo); }
      else if (e && (ev.key === 'Delete' || ev.key === 'Backspace')) { ev.preventDefault(); handle('delel'); } else if (e && ctrl && ev.key.toLowerCase() === 'd') { ev.preventDefault(); handle('dupel'); }
      else if (e && ctrl && ev.key.toLowerCase() === 'c') { clipEl = JSON.parse(JSON.stringify(e)); } else if (ctrl && ev.key.toLowerCase() === 'v' && clipEl) { ev.preventDefault(); snap(); const c = JSON.parse(JSON.stringify(clipEl)); c.id = uid('e'); c.x += 20; c.y += 20; slide().els.push(c); selId = c.id; changed(); }
      else if (e && ev.key.startsWith('Arrow')) { ev.preventDefault(); const d = ev.shiftKey ? 10 : 1; snap(); if (ev.key === 'ArrowLeft') e.x -= d; if (ev.key === 'ArrowRight') e.x += d; if (ev.key === 'ArrowUp') e.y -= d; if (ev.key === 'ArrowDown') e.y += d; changed(); }
      else if (!e && (ev.key === 'ArrowDown' || ev.key === 'PageDown') && cur < deck.slides.length - 1) { cur++; changed(); } else if (!e && (ev.key === 'ArrowUp' || ev.key === 'PageUp') && cur > 0) { cur--; changed(); }
      else if (ev.key === 'F5') { ev.preventDefault(); present(ev.shiftKey ? cur : 0); }
    };
    let clipEl = null;
    document.addEventListener('keydown', onKey);
    const ro = new ResizeObserver(() => { fit(); }); ro.observe(sw);
    const prevClean = Cos.cleanup; Cos.cleanup = () => { document.removeEventListener('keydown', onKey); ro.disconnect(); prevClean && prevClean(); };
    $('#notes', ui.body).oninput = (e) => { slide().notes = e.target.value; autosave(); };
    /* text formatting on selected text box */
    const fmtText = (fn) => { const e = selId && elById(selId); if (!e) return Cos.toast('Select a text box first', 'type'); if (editingText) { fn(null, true); return; } snap(); fn(e, false); changed(); };
    ui.ribbon.addEventListener('mousedown', (e) => { if (e.target.closest('button.rb, .thm')) e.preventDefault(); });
    async function handle(cmd, val, btn) {
      const e = selId && elById(selId);
      switch (cmd) {
        case 'undo': return restore(undo, redo); case 'redo': return restore(redo, undo);
        case 'newslide': return Cos.menu(btn || $('#tbAdd', ui.body), Object.keys(layouts).map((l) => ({ label: { title: 'Title slide', content: 'Title and content', two: 'Two content', section: 'Section header', image: 'Picture with caption', blank: 'Blank' }[l], icon: 'layout', run: () => { snap(); deck.slides.splice(cur + 1, 0, newSlide(deck.theme, l)); cur++; selId = null; changed(); } })));
        case 'layout': return Cos.menu(btn, Object.keys(layouts).map((l) => ({ label: l, icon: 'layout', run: () => { snap(); slide().layout = l; slide().els = layouts[l](th()); changed(); } })));
        case 'dupslide': snap(); { const c = JSON.parse(JSON.stringify(slide())); c.id = uid('s'); c.els.forEach((x) => (x.id = uid('e'))); deck.slides.splice(cur + 1, 0, c); cur++; } return changed();
        case 'delslide': if (deck.slides.length < 2) return Cos.toast('A presentation needs at least one slide'); snap(); deck.slides.splice(cur, 1); cur = Math.max(0, cur - 1); selId = null; return changed();
        case 'text': snap(); { const t = T(280, 230, 400, 80, '<div>Click to add text</div>', { fontSize: 28, color: th().title }); slide().els.push(t); selId = t.id; } return changed();
        case 'shapes': return Cos.menu(btn, Object.entries(SHAPES).map(([k, l]) => ({ label: l, icon: { rect: 'square', round: 'square', ellipse: 'circle', triangle: 'triangle', diamond: 'diamond', arrow: 'arrow-right', star: 'star', hexagon: 'hexagon', line: 'minus' }[k], run: () => { snap(); const s = { id: uid('e'), type: 'shape', shape: k, x: 380, y: 200, w: k === 'line' ? 240 : 200, h: k === 'line' ? 20 : 140, style: { fill: k === 'line' ? '' : th().accent, stroke: k === 'line' ? th().title : '' } }; slide().els.push(s); selId = s.id; changed(); } })));
        case 'image': { const file = await Cos.pickFile('image/*'); if (!file) return; const url = await Cos.blobToDataURL(file); const img = new Image(); img.onload = () => { snap(); const ratio = img.height / img.width; const w = Math.min(520, img.width); const el = { id: uid('e'), type: 'image', x: (W - w) / 2, y: Math.max(20, (H - w * ratio) / 2), w, h: w * ratio, src: url, style: {} }; slide().els.push(el); selId = el.id; changed(); }; img.src = url; return; }
        case 'table': { snap(); const t = T(80, 140, 800, 300, `<table style="width:100%;border-collapse:collapse;font-size:18px">${Array.from({ length: 4 }).map((_, i) => `<tr>${Array.from({ length: 4 }).map(() => `<td style="border:1px solid #CBD5E1;padding:8px;${i === 0 ? 'background:#5B3FD1;color:#fff;font-weight:700' : ''}">${i === 0 ? 'Header' : 'Cell'}</td>`).join('')}</tr>`).join('')}</table>`, { fontSize: 18, color: '#111827' }); slide().els.push(t); selId = t.id; return changed(); }
        case 'chart': { snap(); const data = [{ l: 'Q1', v: 42 }, { l: 'Q2', v: 58 }, { l: 'Q3', v: 71 }, { l: 'Q4', v: 66 }]; const svg = Cos.chart.bars(data, { color: th().accent }).replace(/var\(--line\)/g, 'rgba(128,128,128,.25)').replace(/var\(--muted\)/g, th().text); const t = T(180, 130, 600, 300, svg, {}); slide().els.push(t); selId = t.id; return changed(); }
        case 'icon': return Cos.menu(btn, ['star', 'heart', 'zap', 'award', 'target', 'trending-up', 'users', 'shield', 'check-circle', 'globe', 'cpu', 'lightbulb'].map((n) => ({ label: n, icon: n, run: () => { snap(); const t = T(430, 220, 100, 100, `<div style="color:${th().accent}">${icon(n, 90)}</div>`, { align: 'center' }); slide().els.push(t); selId = t.id; changed(); } })));
        case 'wordart': snap(); { const t = T(130, 200, 700, 120, `<div style="background:linear-gradient(90deg,#C170FF,#00CBF9);-webkit-background-clip:text;background-clip:text;color:transparent">Word art</div>`, { fontSize: 80, bold: true, align: 'center' }); slide().els.push(t); selId = t.id; } return changed();
        case 'date': snap(); slide().els.push(T(700, 490, 220, 30, `<div>${Cos.fmtDate(Date.now())}</div>`, { fontSize: 14, color: th().text, align: 'right' })); return changed();
        case 'slideno': snap(); slide().els.push(T(860, 490, 70, 30, `<div>${cur + 1}</div>`, { fontSize: 14, color: th().text, align: 'right' })); return changed();
        case 'bold': case 'italic': case 'underline': return fmtText((el, live) => { if (live) document.execCommand(cmd); else st(el)[cmd] = !st(el)[cmd]; });
        case 'font': return fmtText((el, live) => { if (live) document.execCommand('fontName', false, val); else st(el).font = val; });
        case 'fs': return fmtText((el, live) => { if (live) { document.execCommand('fontSize', false, 7); $$('font[size="7"]', stageEl).forEach((x) => { x.removeAttribute('size'); x.style.fontSize = val + 'px'; }); } else st(el).fontSize = +val; });
        case 'color': return fmtText((el, live) => { if (live) document.execCommand('foreColor', false, val); else st(el).color = val; });
        case 'bullets': return fmtText((el, live) => { if (live) document.execCommand('insertUnorderedList'); else { const d = document.createElement('div'); d.innerHTML = el.html; el.html = d.querySelector('ul') ? Array.from(d.querySelectorAll('li')).map((li) => `<div>${li.innerHTML}</div>`).join('') : `<ul>${Array.from(d.children.length ? d.children : [d]).map((x) => `<li>${x.innerHTML}</li>`).join('')}</ul>`; } });
        case 'al-left': case 'al-center': case 'al-right': return fmtText((el, live) => { if (live) document.execCommand('justify' + { left: 'Left', center: 'Center', right: 'Right' }[cmd.slice(3)]); else st(el).align = cmd.slice(3); });
        case 'va-top': case 'va-middle': case 'va-bottom': return fmtText((el) => { if (el) st(el).valign = cmd.slice(3); });
        case 'fill': if (!e) return; snap(); st(e).fill = val; return changed(); case 'stroke': if (!e) return; snap(); st(e).stroke = val; if (!st(e).strokeW) st(e).strokeW = 2; return changed(); case 'shadow': if (!e) return; snap(); st(e).shadow = !st(e).shadow; return changed();
        case 'front': if (!e) return; snap(); slide().els = slide().els.filter((x) => x !== e).concat([e]); return changed(); case 'back': if (!e) return; snap(); slide().els = [e].concat(slide().els.filter((x) => x !== e)); return changed();
        case 'dupel': if (!e) return; snap(); { const c = JSON.parse(JSON.stringify(e)); c.id = uid('e'); c.x += 20; c.y += 20; slide().els.push(c); selId = c.id; } return changed();
        case 'delel': if (!e) return; snap(); slide().els = slide().els.filter((x) => x !== e); selId = null; return changed();
        case 'a-left': case 'a-center': case 'a-right': case 'a-top': case 'a-middle': case 'a-bottom': if (!e) return; snap(); ({ 'a-left': () => (e.x = 0), 'a-center': () => (e.x = (W - e.w) / 2), 'a-right': () => (e.x = W - e.w), 'a-top': () => (e.y = 0), 'a-middle': () => (e.y = (H - e.h) / 2), 'a-bottom': () => (e.y = H - e.h) })[cmd](); return changed();
        case 'theme': snap(); { const old = th(); deck.theme = val; const nt = th(); deck.slides.forEach((s) => s.els.forEach((x) => { const xs = x.style || {}; if (xs.color === old.title) xs.color = nt.title; else if (xs.color === old.text) xs.color = nt.text; if (xs.fill === old.accent) xs.fill = nt.accent; })); } $$('.thm', ui.ribbon).forEach((b) => b.classList.toggle('on', b.dataset.v === val)); return changed();
        case 'slidebg': slide().bg = val; return changed(); case 'bgreset': slide().bg = ''; return changed();
        case 'bgimg': { const file = await Cos.pickFile('image/*'); if (!file) return; const u = await Cos.blobToDataURL(file); slide().bg = `url(${u}) center/cover`; return changed(); }
        case 'trans': slide().transition = val; Cos.toast('Transition: ' + val); return changed(); case 'transall': deck.slides.forEach((s) => (s.transition = slide().transition)); Cos.toast('Applied to all slides'); return changed();
        case 'anim': if (!e) return Cos.toast('Select an element first'); e.anim = val; changed(); return previewAnim(e);
        case 'preview': slide().els.forEach(previewAnim); return;
        case 'play0': return present(0); case 'playc': return present(cur);
        case 'pptx': await save(); return Cos.download(await Cos.pptxWrite(deck), f.name + '.pptx');
        case 'pdf': return printDeck();
        case 'pngs': return exportPNG();
        case 'notes': $('#nw', ui.body).classList.toggle('hide', !val); return fit();
        case 'gridv': stageEl.classList.toggle('show-grid', !!val); return;
        case 'fit': return fit();
      }
    }
    function previewAnim(e) { const n = $(`.se[data-id="${e.id}"]`, stageEl); if (!n || !e.anim || e.anim === 'none') return; n.classList.remove('anim-' + e.anim); void n.offsetWidth; n.classList.add('anim-' + e.anim); }
    ui.ribbon.addEventListener('click', (e) => { const b = e.target.closest('[data-cmd]'); if (b && b.tagName !== 'SELECT' && b.tagName !== 'INPUT') handle(b.dataset.cmd, b.dataset.v, b); });
    ui.ribbon.addEventListener('change', (e) => { const el = e.target.closest('[data-cmd]'); if (el && (el.tagName === 'SELECT' || el.tagName === 'INPUT')) handle(el.dataset.cmd, el.type === 'checkbox' ? el.checked : el.value, el); });
    $$('.fx-q [data-cmd]', ctx.el).forEach((b) => b.onclick = () => handle(b.dataset.cmd));
    async function importPptx() { const file = await Cos.pickFile('.pptx'); if (!file) return; const d = await Cos.pptxRead(await file.arrayBuffer()); snap(); deck.slides.push(...d.slides); Cos.toast(d.slides.length + ' slides imported'); changed(); }
    function printDeck() { Cos.printHTML(deck.slides.map((s) => `<div class="pg">${slideHTML(s, deck)}</div>`).join(''), f.name, `@page{size:960px 540px;margin:0}.pg{width:960px;height:540px;page-break-after:always;position:relative;overflow:hidden}.slide{position:absolute;inset:0;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}.se{position:absolute}.se-txt{width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;padding:6px 10px;box-sizing:border-box}.se-shape .se-txt{position:absolute;inset:0;align-items:center;justify-content:center}ul{margin:0;padding-left:1.2em}`); }
    function exportPNG() { const s = slide(); const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}"><foreignObject width="${W}" height="${H}" transform="scale(2)"><div xmlns="http://www.w3.org/1999/xhtml"><style>.slide{position:absolute;inset:0;width:${W}px;height:${H}px;overflow:hidden;font-family:Inter,Segoe UI,sans-serif}.se{position:absolute}.se-txt{width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;padding:6px 10px;box-sizing:border-box}.se-shape .se-txt{position:absolute;inset:0;align-items:center;justify-content:center}ul{margin:0;padding-left:1.2em}</style>${slideHTML(s, deck)}</div></foreignObject></svg>`; const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; c.getContext('2d').drawImage(img, 0, 0); c.toBlob((b) => b ? Cos.download(b, f.name + ' - slide ' + (cur + 1) + '.png') : Cos.toast('Image export blocked by an embedded picture — use PDF instead', null, 'error')); }; img.onerror = () => Cos.toast('Could not render this slide as an image', null, 'error'); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
    /* presenter */
    function present(start) {
      commitText(); let i = start; const ov = document.createElement('div'); ov.className = 'present'; ov.innerHTML = `<div class="pr-stage" id="prs"></div><div class="pr-bar"><span id="prn"></span><button class="icon-btn" data-pv="-1">${icon('chevron-left', 20)}</button><button class="icon-btn" data-pv="1">${icon('chevron-right', 20)}</button><button class="icon-btn" data-pv="notes">${icon('message-square', 18)}</button><button class="icon-btn" data-pv="x">${icon('x', 20)}</button></div><div class="pr-notes hide" id="prno"></div>`;
      document.body.appendChild(ov); if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
      const show = (dir) => { const s = deck.slides[i]; const sc = Math.min(innerWidth / W, innerHeight / H); const stage = $('#prs', ov); stage.innerHTML = `<div class="pr-slide tr-${s.transition || 'fade'} ${dir < 0 ? 'rev' : ''}" style="transform:scale(${sc})">${slideHTML(s, deck)}</div>`; let k = 0; s.els.forEach((e) => { if (e.anim && e.anim !== 'none') { const n = $(`.se[data-id="${e.id}"]`, stage); if (n) { n.style.animationDelay = 0.25 + k++ * 0.18 + 's'; n.classList.add('anim-' + e.anim); } } }); $('#prn', ov).textContent = `${i + 1} / ${deck.slides.length}`; $('#prno', ov).textContent = s.notes || 'No notes for this slide.'; };
      const go = (d) => { const n = i + d; if (n < 0) return; if (n >= deck.slides.length) return close(); i = n; show(d); };
      const close = () => { document.removeEventListener('keydown', key); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); };
      const key = (e) => { if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); } else if (e.key === 'Escape') close(); else if (e.key === 'Home') { i = 0; show(1); } else if (e.key === 'End') { i = deck.slides.length - 1; show(1); } };
      document.addEventListener('keydown', key); ov.addEventListener('click', (e) => { const b = e.target.closest('[data-pv]'); if (b) { if (b.dataset.pv === 'x') close(); else if (b.dataset.pv === 'notes') $('#prno', ov).classList.toggle('hide'); else go(+b.dataset.pv); } else if (!e.target.closest('.pr-bar,.pr-notes')) go(1); });
      window.addEventListener('resize', () => ov.isConnected && show(0), { once: false });
      show(1);
    }
    drawThumbs(); drawStage(); drawProps(); setTimeout(fit, 50);
  };
})();
