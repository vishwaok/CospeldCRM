/* Whiteboard — infinite whiteboard (FigJam / Miro style): stickies, shapes, pen, connectors, sections, tables,
   stamps, comments, templates, timer & voting, minimap, export. */
(function () {
  'use strict';
  const { $, $$, esc, uid, ago, avatar } = Cos;
  const C = () => Cos.db.canvas;
  const STICKY = ['#FFE58F', '#FFC9A8', '#FFB3C7', '#D6C2FF', '#B8E1FF', '#B7F0CF', '#E5E7EB', '#FFFFFF'];
  const COLORS = ['#1E1E1E', '#5B3FD1', '#2F6BFF', '#00A884', '#F5A524', '#F97316', '#E11D48', '#E0329A', '#64748B', '#FFFFFF'];
  const ckey = (id) => 'canvas-' + id;

  /* ---------- templates ---------- */
  const S = (x, y, text, color, w, h) => ({ id: uid('o'), t: 'sticky', x, y, w: w || 180, h: h || 180, text, color: color || STICKY[0] });
  const Sh = (kind, x, y, w, h, text, fill) => ({ id: uid('o'), t: 'shape', kind, x, y, w, h, text: text || '', fill: fill || '#FFFFFF', stroke: '#1E1E1E', size: 16 });
  const Tx = (x, y, text, size, bold) => ({ id: uid('o'), t: 'text', x, y, w: 600, text, size: size || 28, bold: bold !== false, color: '#1E1E1E' });
  const Sec = (x, y, w, h, title, color) => ({ id: uid('o'), t: 'section', x, y, w, h, title, color: color || '#F3E8FF' });
  const Cn = (a, b, label) => ({ id: uid('o'), t: 'conn', from: a.id, to: b.id, color: '#1E1E1E', style: 'elbow', arrow: true, label: label || '' });
  const TPL = {
    blank: { name: 'Blank board', icon: 'square', desc: 'Start from scratch', make: () => [] },
    brainstorm: { name: 'Brainstorm', icon: 'lightbulb', desc: 'Ideas grouped by theme', make: () => { const o = [Tx(0, -120, 'Brainstorm: How might we grow repeat sales?', 34)]; ['Product', 'Service', 'Marketing'].forEach((t, i) => { o.push(Sec(i * 520, 0, 480, 640, t, ['#FEF3C7', '#E0F2FE', '#FCE7F3'][i])); for (let j = 0; j < 4; j++) o.push(S(i * 520 + 40 + (j % 2) * 210, 70 + Math.floor(j / 2) * 220, j === 0 ? 'Idea…' : '', STICKY[(i * 2 + j) % 6])); }); return o; } },
    flow: { name: 'Flowchart', icon: 'git-branch', desc: 'Process with decisions', make: () => { const a = Sh('round', 0, 0, 200, 80, 'Lead received', '#E9D5FF'), b = Sh('rect', 0, 160, 200, 90, 'Qualify needs'), c = Sh('diamond', 0, 330, 200, 140, 'Budget OK?', '#FEF3C7'), d = Sh('rect', 300, 355, 200, 90, 'Send quotation'), e = Sh('rect', -300, 355, 200, 90, 'Nurture'), g = Sh('round', 300, 540, 200, 80, 'Close deal', '#BBF7D0'); return [a, b, c, d, e, g, Cn(a, b), Cn(b, c), Cn(c, d, 'Yes'), Cn(c, e, 'No'), Cn(d, g)]; } },
    retro: { name: 'Retrospective', icon: 'rotate-ccw', desc: 'Went well / improve / actions', make: () => { const o = [Tx(0, -110, 'Sprint retrospective', 36)]; [['Went well', '#DCFCE7', STICKY[5]], ['To improve', '#FEE2E2', STICKY[2]], ['Action items', '#E0E7FF', STICKY[4]]].forEach(([t, bg, sc], i) => { o.push(Sec(i * 460, 0, 420, 700, t, bg)); o.push(S(i * 460 + 30, 70, '', sc)); o.push(S(i * 460 + 220, 70, '', sc)); }); return o; } },
    mindmap: { name: 'Mind map', icon: 'share-2', desc: 'Central idea with branches', make: () => { const c = Sh('ellipse', 0, 0, 240, 120, 'Q4 Plan', '#5B3FD1'); c.color = '#fff'; const out = [c]; ['Sales', 'Marketing', 'Hiring', 'Product', 'Finance', 'Support'].forEach((t, i) => { const a = (i / 6) * Math.PI * 2; const n = Sh('round', Math.cos(a) * 420 + 20, Math.sin(a) * 280 + 20, 200, 80, t, STICKY[i]); out.push(n, Object.assign(Cn(c, n), { style: 'curve', arrow: false })); }); return out; } },
    kanban: { name: 'Kanban', icon: 'kanban', desc: 'To do, doing, done', make: () => { const o = []; ['To do', 'Doing', 'Done'].forEach((t, i) => { o.push(Sec(i * 340, 0, 310, 760, t, '#F1F5F9')); for (let j = 0; j < 3 - i; j++) o.push(S(i * 340 + 25, 70 + j * 200, 'Task', STICKY[i + 3], 260, 170)); }); return o; } },
    swot: { name: 'SWOT analysis', icon: 'grid', desc: 'Strengths, weaknesses, opportunities, threats', make: () => [['Strengths', '#DCFCE7'], ['Weaknesses', '#FEE2E2'], ['Opportunities', '#E0F2FE'], ['Threats', '#FEF3C7']].map(([t, c], i) => Sec((i % 2) * 520, Math.floor(i / 2) * 420, 500, 400, t, c)) },
    journey: { name: 'Customer journey', icon: 'map', desc: 'Stages, actions, feelings', make: () => { const o = []; ['Discover', 'Consider', 'Buy', 'Use', 'Recommend'].forEach((t, i) => { o.push(Sh('round', i * 260, 0, 230, 70, t, '#E9D5FF')); o.push(S(i * 260 + 25, 100, 'Action', STICKY[4], 180, 140)); o.push(S(i * 260 + 25, 270, 'Feeling', STICKY[1], 180, 140)); }); return o; } },
    roadmap: { name: 'Roadmap', icon: 'flag', desc: 'Quarters with milestones', make: () => { const o = []; ['Q1', 'Q2', 'Q3', 'Q4'].forEach((q, i) => { o.push(Sec(i * 380, 0, 360, 520, q, ['#EDE9FE', '#E0F2FE', '#DCFCE7', '#FEF3C7'][i])); o.push(Sh('round', i * 380 + 30, 70, 300, 70, 'Milestone', '#fff')); }); return o; } },
    bmc: { name: 'Business model canvas', icon: 'briefcase', desc: 'Nine building blocks', make: () => { const b = [['Key partners', 0, 0, 2], ['Key activities', 1, 0, 1], ['Key resources', 1, 1, 1], ['Value proposition', 2, 0, 2], ['Customer relationships', 3, 0, 1], ['Channels', 3, 1, 1], ['Customer segments', 4, 0, 2]]; const o = b.map(([t, c, r, h]) => Sec(c * 300, r * 310, 290, h * 300 + (h - 1) * 10, t, '#F8FAFC')); o.push(Sec(0, 620, 745, 260, 'Cost structure', '#FEF2F2'), Sec(755, 620, 745, 260, 'Revenue streams', '#F0FDF4')); return o; } }
  };

  /* ---------- home ---------- */
  function home(ctx) {
    const boards = Cos.visible(C().boards).sort((a, b) => b.updated - a.updated);
    ctx.actions(`<button class="btn" id="imb">${icon('upload')}<span class="lbl">Import</span></button><button class="btn primary" id="nb">${icon('plus')}<span class="lbl">New board</span></button>`);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Whiteboard</h1><p>From first spark to mapped plan — draw the connections that move work forward.</p></div></div>
      <h3 class="sec-t" style="margin-top:0">Start with a template</h3><div class="cv-tpls stagger">${Object.entries(TPL).map(([k, t]) => `<button class="cv-tpl" data-tpl="${k}"><span class="cv-tpl-ic">${icon(t.icon, 22)}</span><b>${esc(t.name)}</b><span class="xs muted">${esc(t.desc)}</span></button>`).join('')}</div>
      <h3 class="sec-t">Boards</h3><div class="cv-boards stagger">${boards.map((b) => `<a class="cv-board" href="#/canvas/b/${b.id}"><div class="cv-prev" style="background:${b.bg || '#F5F5F7'}">${preview(b)}</div><div class="row" style="gap:8px;padding:12px"><div class="grow"><b class="ellipsis" style="display:block">${esc(b.name)}</b><span class="xs muted">${ago(b.updated)} · ${esc(Cos.userName(b.owner))}</span></div><button class="icon-btn" data-bm="${b.id}">${icon('more-vertical', 16)}</button></div></a>`).join('') || Cos.empty('pen-tool', 'No boards yet', 'Pick a template above to begin.')}</div>`;
    $$('[data-tpl]', ctx.el).forEach((b) => b.onclick = () => createBoard(b.dataset.tpl));
    $('#nb').onclick = () => createBoard('blank');
    $('#imb').onclick = async () => { const f = await Cos.pickFile('.json'); if (!f) return; try { const j = JSON.parse(await f.text()); const b = { id: uid('b'), name: j.name || f.name.replace(/\.json$/, ''), owner: Cos.user().id, created: Date.now(), updated: Date.now(), count: (j.objs || []).length }; C().boards.unshift(b); await Cos.files.put(ckey(b.id), JSON.stringify({ objs: j.objs || [], view: j.view })); Cos.save(); Cos.go('#/canvas/b/' + b.id); } catch (e) { Cos.toast('Not a valid board file', null, 'error'); } };
    $$('[data-bm]', ctx.el).forEach((btn) => btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const b = C().boards.find((x) => x.id === btn.dataset.bm); Cos.menu(btn, [{ label: 'Rename', icon: 'edit', run: async () => { const n = await Cos.prompt('Rename board', b.name); if (n) { b.name = n; Cos.save(); ctx.refresh(); } } }, { label: b.shared ? 'Make private' : 'Share with team', icon: 'users', run: () => { b.shared = !b.shared; Cos.save(); ctx.refresh(); } }, { label: 'Duplicate', icon: 'copy', run: async () => { const d = await Cos.files.getJSON(ckey(b.id)); const nb = Object.assign({}, b, { id: uid('b'), name: b.name + ' (copy)', created: Date.now(), updated: Date.now(), owner: Cos.user().id }); C().boards.unshift(nb); await Cos.files.put(ckey(nb.id), JSON.stringify(d || { objs: [] })); Cos.save(); ctx.refresh(); } }, '-', { label: 'Delete', icon: 'trash-2', danger: true, run: async () => { if (await Cos.confirm('Delete board?', b.name)) { C().boards = C().boards.filter((x) => x !== b); Cos.files.del(ckey(b.id)); Cos.log('canvas', 'Deleted board', b.name); Cos.save(); ctx.refresh(); } } }], { right: true }); });
  }
  function preview(b) { const th = b.thumb || []; if (!th.length) return `<span style="color:#9CA3AF">${icon('pen-tool', 30)}</span>`; const xs = th.map((o) => o[0]), ys = th.map((o) => o[1]); const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...th.map((o) => o[0] + o[2])), maxY = Math.max(...th.map((o) => o[1] + o[3])); return `<svg viewBox="${minX - 20} ${minY - 20} ${maxX - minX + 40} ${maxY - minY + 40}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%">${th.map((o) => `<rect x="${o[0]}" y="${o[1]}" width="${o[2]}" height="${o[3]}" rx="6" fill="${o[4]}" stroke="rgba(0,0,0,.12)" stroke-width="2"/>`).join('')}</svg>`; }
  async function createBoard(tpl, name) {
    const t = TPL[tpl] || TPL.blank; const b = { id: uid('b'), name: name || (tpl === 'blank' ? 'Untitled board' : t.name), owner: Cos.user().id, created: Date.now(), updated: Date.now(), shared: false };
    const objs = t.make(); b.thumb = thumbOf(objs); C().boards.unshift(b);
    await Cos.files.put(ckey(b.id), JSON.stringify({ objs, view: null }));
    Cos.log('canvas', 'Created board', b.name); Cos.save(); Cos.go('#/canvas/b/' + b.id);
  }
  const thumbOf = (objs) => objs.filter((o) => o.w && o.t !== 'conn').slice(0, 60).map((o) => [Math.round(o.x), Math.round(o.y), Math.round(o.w), Math.round(o.h || 40), o.t === 'sticky' ? o.color : o.t === 'section' ? o.color : o.t === 'shape' ? o.fill : '#fff']);

  /* ---------- editor ---------- */
  async function editor(ctx, id) {
    const b = C().boards.find((x) => x.id === id); if (!b) { ctx.el.innerHTML = Cos.empty('alert-circle', 'Board not found', ''); return; }
    const data = (await Cos.files.getJSON(ckey(id))) || { objs: [] };
    let objs = data.objs || []; let view = data.view || { x: innerWidth / 2 - 300, y: 160, z: 0.8 };
    let tool = 'select', sel = new Set(), editing = null, stickyColor = STICKY[0], penColor = '#1E1E1E', penW = 3, shapeKind = 'rect';
    const undo = [], redo = []; const me = Cos.user();
    Cos.log('canvas', 'Opened board', b.name);
    ctx.el.innerHTML = `<div class="cv" id="cv" data-tool="select">
      <div class="cv-world" id="world"><svg class="cv-svg" id="svg"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs><g id="paths"></g></svg><div id="objs"></div><div class="cv-sel" id="selbox"></div></div>
      <div class="cv-marquee hide" id="mq"></div>
      <div class="cv-top glass-chrome"><a class="icon-btn" href="#/canvas" data-tip="All boards">${Cos.appTile('canvas', 26)}</a><input class="cv-name" id="bn" value="${esc(b.name)}"><span class="chip fill" id="cvsave">Saved</span><button class="icon-btn" id="cvMenu">${icon('menu', 18)}</button></div>
      <div class="cv-topr glass-chrome"><div class="avatars">${Cos.db.users.slice(0, 4).map((u) => avatar(u.name, 'sm')).join('')}</div><button class="btn sm" id="tmr">${icon('timer', 15)} <span id="tmrL">Timer</span></button><button class="btn sm" id="vote">${icon('vote', 15)} Vote</button><button class="icon-btn" data-muse>${icon('sparkles', 18)}</button><button class="btn sm primary" id="share">${icon('users', 15)} ${b.shared ? 'Shared' : 'Share'}</button></div>
      <div class="cv-ctx glass-chrome hide" id="ctxbar"></div>
      <div class="cv-tools glass-chrome" id="tools">
        ${[['select', 'mouse-pointer', 'Select (V)'], ['hand', 'hand', 'Hand (H)'], ['pen', 'pen', 'Marker (P)'], ['highlight', 'highlighter', 'Highlighter (M)'], ['eraser', 'eraser', 'Eraser (E)'], '|', ['sticky', 'sticky', 'Sticky note (S)'], ['shape', 'square', 'Shape (R)'], ['text', 'type', 'Text (T)'], ['conn', 'spline', 'Connector (L)'], ['section', 'frame', 'Section (F)'], ['table', 'table', 'Table'], '|', ['stamp', 'stamp', 'Stamp'], ['comment', 'message-circle', 'Comment (C)'], ['image', 'image', 'Image'], ['more', 'plus', 'Templates']].map((t) => t === '|' ? '<span class="cv-sep"></span>' : `<button class="cv-tool ${t[0] === 'select' ? 'on' : ''}" data-tool="${t[0]}" data-tip="${t[2]}">${icon(t[1], 20)}</button>`).join('')}
        <div class="cv-sub" id="sub"></div></div>
      <div class="cv-zoom glass-chrome"><button class="icon-btn" id="zo">${icon('minus', 16)}</button><button class="cv-zl" id="zl">80%</button><button class="icon-btn" id="zi">${icon('plus', 16)}</button><button class="icon-btn" id="zf" data-tip="Zoom to fit">${icon('maximize', 16)}</button></div>
      <canvas class="cv-mini glass-chrome" id="mini" width="180" height="120"></canvas>
      <div class="cv-widget glass-chrome hide" id="widget"></div></div>`;
    const cv = $('#cv', ctx.el), world = $('#world', ctx.el), objsL = $('#objs', ctx.el), paths = $('#paths', ctx.el);
    const apply = () => { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; cv.style.backgroundSize = `${24 * view.z}px ${24 * view.z}px`; cv.style.backgroundPosition = `${view.x}px ${view.y}px`; $('#zl', ctx.el).textContent = Math.round(view.z * 100) + '%'; mini(); placeCtx(); };
    const toWorld = (cx, cy) => { const r = cv.getBoundingClientRect(); return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z }; };
    const byId = (i) => objs.find((o) => o.id === i);
    const snap = () => { undo.push(JSON.stringify(objs)); if (undo.length > 80) undo.shift(); redo.length = 0; };
    const restore = (a, bb) => { if (!a.length) return; bb.push(JSON.stringify(objs)); objs = JSON.parse(a.pop()); sel.clear(); changed(); };
    const saveNow = async () => { b.updated = Date.now(); b.thumb = thumbOf(objs); b.count = objs.length; await Cos.files.put(ckey(id), JSON.stringify({ objs, view, vote: voteS })); Cos.save(); const s = $('#cvsave', ctx.el); if (s) s.textContent = 'Saved'; };
    const autosave = Cos.debounce(saveNow, 900);
    const changed = () => { render(); const s = $('#cvsave', ctx.el); if (s) s.textContent = 'Saving…'; autosave(); };

    /* rendering */
    const center = (o) => ({ x: o.x + (o.w || 0) / 2, y: o.y + (o.h || 0) / 2 });
    const anchor = (o, toward) => { const c = center(o); const dx = toward.x - c.x, dy = toward.y - c.y; if (Math.abs(dx) / (o.w || 1) > Math.abs(dy) / (o.h || 1)) return { x: dx > 0 ? o.x + o.w : o.x, y: c.y, side: dx > 0 ? 'r' : 'l' }; return { x: c.x, y: dy > 0 ? o.y + o.h : o.y, side: dy > 0 ? 'b' : 't' }; };
    const connPath = (o) => {
      const A = typeof o.from === 'string' ? byId(o.from) : null, B = typeof o.to === 'string' ? byId(o.to) : null;
      const pa = A ? anchor(A, B ? center(B) : o.to) : o.from, pb = B ? anchor(B, A ? center(A) : o.from) : o.to; if (!pa || !pb) return '';
      if (o.style === 'straight') return `M${pa.x},${pa.y} L${pb.x},${pb.y}`;
      if (o.style === 'curve') { const mx = (pa.x + pb.x) / 2; return `M${pa.x},${pa.y} C${mx},${pa.y} ${mx},${pb.y} ${pb.x},${pb.y}`; }
      if (pa.side === 'l' || pa.side === 'r') { const mx = (pa.x + pb.x) / 2; return `M${pa.x},${pa.y} L${mx},${pa.y} L${mx},${pb.y} L${pb.x},${pb.y}`; }
      const my = (pa.y + pb.y) / 2; return `M${pa.x},${pa.y} L${pa.x},${my} L${pb.x},${my} L${pb.x},${pb.y}`;
    };
    const midOf = (o) => { const A = byId(o.from), B = byId(o.to); const a = A ? center(A) : o.from, c = B ? center(B) : o.to; return a && c ? { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 } : { x: 0, y: 0 }; };
    function render() {
      const order = objs.slice().sort((a, c) => (a.t === 'section' ? -1 : 0) - (c.t === 'section' ? -1 : 0));
      objsL.innerHTML = order.filter((o) => o.t !== 'path' && o.t !== 'conn').map((o) => {
        const base = `data-id="${o.id}" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;${o.h ? `height:${o.h}px;` : ''}${o.rot ? `transform:rotate(${o.rot}deg);` : ''}"`;
        const cls = `co co-${o.t} ${sel.has(o.id) ? 'sel' : ''} ${o.lock ? 'locked' : ''}`;
        const vt = o.votes ? Object.values(o.votes).reduce((s, v) => s + v, 0) : 0; const votes = vt ? `<span class="votes ${o.votes[me.id] ? 'mine' : ''}" title="${o.votes[me.id] ? 'Your votes: ' + o.votes[me.id] : ''}">${vt}</span>` : '';
        const reacts = o.reacts ? `<span class="reacts">${Object.entries(o.reacts).map(([e, n]) => `<i>${e}${n > 1 ? ' ' + n : ''}</i>`).join('')}</span>` : '';
        if (o.t === 'sticky') return `<div class="${cls}" ${base}><div class="co-st" style="background:${o.color}"><div class="co-tx" style="font-size:${o.size || autoSize(o)}px">${esc(o.text || '')}</div><span class="co-auth">${esc(o.author || '')}</span></div>${votes}${reacts}</div>`;
        if (o.t === 'shape') return `<div class="${cls}" ${base}><svg viewBox="0 0 100 100" preserveAspectRatio="none" class="co-svg">${shapePath(o)}</svg><div class="co-tx" style="font-size:${o.size || 16}px;color:${o.color || '#1E1E1E'};${o.bold ? 'font-weight:700;' : ''}">${esc(o.text || '')}</div>${votes}${reacts}</div>`;
        if (o.t === 'text') return `<div class="${cls}" ${base}><div class="co-tx co-free" style="font-size:${o.size}px;color:${o.color};${o.bold ? 'font-weight:700;' : ''}text-align:${o.align || 'left'}">${esc(o.text || '') || '&nbsp;'}</div></div>`;
        if (o.t === 'section') return `<div class="${cls}" ${base}><div class="co-sec" style="background:${o.color}"></div><div class="co-sec-t">${esc(o.title || 'Section')}</div></div>`;
        if (o.t === 'image') return `<div class="${cls}" ${base}><img src="${o.src}" draggable="false"></div>`;
        if (o.t === 'stamp') return `<div class="${cls}" ${base}><div class="co-stamp">${o.emoji}</div></div>`;
        if (o.t === 'comment') return `<div class="${cls}" ${base}><div class="co-cm">${avatar(o.authorName || 'U', 'sm')}</div><div class="co-cm-b"><b class="xs">${esc(o.authorName || '')}</b><div class="small">${esc(o.text)}</div>${(o.replies || []).map((r) => `<div class="xs" style="margin-top:4px"><b>${esc(r.n)}:</b> ${esc(r.t)}</div>`).join('')}</div></div>`;
        if (o.t === 'table') return `<div class="${cls}" ${base}><table class="co-tbl">${o.cells.map((row, ri) => `<tr>${row.map((c, ci) => `<td data-rc="${ri},${ci}" class="${ri === 0 ? 'th' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
        return '';
      }).join('');
      paths.innerHTML = objs.filter((o) => o.t === 'path').map((o) => `<path data-id="${o.id}" d="${o.d}" stroke="${o.color}" stroke-width="${o.w2}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${o.hl ? 'opacity=".35"' : ''} class="${sel.has(o.id) ? 'psel' : ''}"/>`).join('') +
        objs.filter((o) => o.t === 'conn').map((o) => { const d = connPath(o); const m = midOf(o); return `<path data-id="${o.id}" d="${d}" stroke="${o.color}" stroke-width="${sel.has(o.id) ? 3.5 : 2.2}" fill="none" ${o.arrow !== false ? 'marker-end="url(#ah)"' : ''} ${o.dash ? 'stroke-dasharray="8 6"' : ''} class="conn"/><path data-id="${o.id}" d="${d}" stroke="transparent" stroke-width="14" fill="none" class="conn-hit"/>${o.label ? `<foreignObject x="${m.x - 60}" y="${m.y - 14}" width="120" height="28"><div class="conn-lbl">${esc(o.label)}</div></foreignObject>` : ''}`; }).join('');
      drawSel(); mini(); placeCtx();
    }
    const autoSize = (o) => { const n = (o.text || '').length; return n < 20 ? 22 : n < 60 ? 18 : n < 120 ? 15 : 13; };
    const shapePath = (o) => { const st = `fill="${o.fill || 'none'}" stroke="${o.stroke || 'none'}" stroke-width="2" vector-effect="non-scaling-stroke"`; return { rect: `<rect x="1" y="1" width="98" height="98" ${st}/>`, round: `<rect x="1" y="1" width="98" height="98" rx="12" ${st}/>`, ellipse: `<ellipse cx="50" cy="50" rx="49" ry="49" ${st}/>`, diamond: `<polygon points="50,1 99,50 50,99 1,50" ${st}/>`, triangle: `<polygon points="50,2 98,98 2,98" ${st}/>`, hexagon: `<polygon points="25,2 75,2 98,50 75,98 25,98 2,50" ${st}/>`, star: `<polygon points="50,2 62,36 98,37 69,58 79,94 50,73 21,94 31,58 2,37 38,36" ${st}/>`, cylinder: `<path d="M2,12 C2,-2 98,-2 98,12 L98,88 C98,102 2,102 2,88 Z" ${st}/><path d="M2,12 C2,26 98,26 98,12" ${st} fill="none"/>`, parallelogram: `<polygon points="20,2 98,2 80,98 2,98" ${st}/>`, arrow: `<polygon points="2,32 64,32 64,6 98,50 64,94 64,68 2,68" ${st}/>`, speech: `<path d="M4,4 H96 V72 H40 L20,96 L24,72 H4 Z" ${st}/>` }[o.kind] || ''; };
    function bbox(o) { if (o.t === 'path') { const xs = o.pts.map((p) => p[0]), ys = o.pts.map((p) => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; } if (o.t === 'conn') { const m = midOf(o); return { x: m.x - 5, y: m.y - 5, w: 10, h: 10 }; } const el = $(`.co[data-id="${o.id}"]`, objsL); return { x: o.x, y: o.y, w: o.w, h: o.h || (el ? el.offsetHeight : 40) }; }
    function drawSel() {
      const box = $('#selbox', ctx.el); const list = [...sel].map(byId).filter((o) => o && o.t !== 'conn');
      if (!list.length || editing) { box.style.display = 'none'; return; }
      const bs = list.map(bbox); const x = Math.min(...bs.map((q) => q.x)), y = Math.min(...bs.map((q) => q.y)), x2 = Math.max(...bs.map((q) => q.x + q.w)), y2 = Math.max(...bs.map((q) => q.y + q.h));
      Object.assign(box.style, { display: 'block', left: x - 4 + 'px', top: y - 4 + 'px', width: x2 - x + 8 + 'px', height: y2 - y + 8 + 'px', '--iz': 1 / view.z });
      box.innerHTML = list.length === 1 && list[0].t !== 'path' && list[0].t !== 'stamp' && list[0].t !== 'comment' ? `<i class="rh" data-rh="se"></i>${['t', 'r', 'b', 'l'].map((s) => `<i class="cdot cd-${s}" data-cd="${s}"></i>`).join('')}` : '';
    }
    /* contextual toolbar */
    function placeCtx() {
      const bar = $('#ctxbar', ctx.el); const list = [...sel].map(byId).filter(Boolean);
      if (!list.length || editing) { bar.classList.add('hide'); return; }
      const o = list[0]; const t = o.t; const bx = list.filter((q) => q.t !== 'conn').map(bbox); const r = cv.getBoundingClientRect();
      let sx, sy; if (bx.length) { const x = Math.min(...bx.map((q) => q.x)), x2 = Math.max(...bx.map((q) => q.x + q.w)), y = Math.min(...bx.map((q) => q.y)); sx = ((x + x2) / 2) * view.z + view.x; sy = y * view.z + view.y - 60; } else { const m = midOf(o); sx = m.x * view.z + view.x; sy = m.y * view.z + view.y - 60; }
      let html = '';
      if (t === 'sticky') html += STICKY.map((c) => `<button class="cdot-c" data-set="color" data-v="${c}" style="background:${c}"></button>`).join('');
      if (t === 'shape') html += `<button class="ctx-b" data-kind>${icon('square', 16)}</button>` + ['#FFFFFF', '#E9D5FF', '#BFDBFE', '#BBF7D0', '#FEF3C7', '#FECACA', '#1E1E1E', '#5B3FD1'].map((c) => `<button class="cdot-c" data-set="fill" data-v="${c}" style="background:${c}"></button>`).join('');
      if (t === 'text' || t === 'path' || t === 'conn') html += COLORS.slice(0, 8).map((c) => `<button class="cdot-c" data-set="color" data-v="${c}" style="background:${c}"></button>`).join('');
      if (t === 'section') html += ['#F3E8FF', '#E0F2FE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#F1F5F9'].map((c) => `<button class="cdot-c" data-set="color" data-v="${c}" style="background:${c}"></button>`).join('');
      if (['sticky', 'shape', 'text'].includes(t)) html += `<span class="cv-sep"></span><select class="ctx-s" data-set="size">${['', 12, 14, 16, 18, 22, 28, 36, 48, 64, 96].map((s) => `<option value="${s}" ${String(o.size || '') === String(s) ? 'selected' : ''}>${s || 'Auto'}</option>`).join('')}</select><button class="ctx-b ${o.bold ? 'on' : ''}" data-tog="bold">${icon('bold', 15)}</button>`;
      if (t === 'conn') html += `<span class="cv-sep"></span><select class="ctx-s" data-set="style"><option ${o.style === 'elbow' ? 'selected' : ''}>elbow</option><option ${o.style === 'straight' ? 'selected' : ''}>straight</option><option ${o.style === 'curve' ? 'selected' : ''}>curve</option></select><button class="ctx-b ${o.arrow !== false ? 'on' : ''}" data-tog="arrow">${icon('arrow-right', 15)}</button><button class="ctx-b ${o.dash ? 'on' : ''}" data-tog="dash">${icon('more-horizontal', 15)}</button><button class="ctx-b" data-label>${icon('type', 15)}</button>`;
      if (t === 'table') html += `<button class="ctx-b" data-tbl="row">${icon('plus-square', 15)} Row</button><button class="ctx-b" data-tbl="col">${icon('columns', 15)} Col</button>`;
      if (t === 'comment') html += `<button class="ctx-b" data-reply>${icon('corner-down-right', 15)} Reply</button>`;
      html += `<span class="cv-sep"></span><button class="ctx-b" data-react>${icon('smile', 15)}</button><button class="ctx-b ${o.lock ? 'on' : ''}" data-tog="lock">${icon('lock', 15)}</button><button class="ctx-b" data-act="front">${icon('arrow-up', 15)}</button><button class="ctx-b" data-act="dup">${icon('copy', 15)}</button><button class="ctx-b" data-act="del">${icon('trash-2', 15)}</button>`;
      bar.innerHTML = html; bar.classList.remove('hide');
      bar.style.left = Math.max(10, Math.min(r.width - bar.offsetWidth - 10, sx - bar.offsetWidth / 2)) + 'px'; bar.style.top = Math.max(64, sy) + 'px';
    }
    $('#ctxbar', ctx.el).addEventListener('mousedown', (e) => e.stopPropagation());
    $('#ctxbar', ctx.el).addEventListener('click', async (e) => {
      const btn = e.target.closest('button'); if (!btn) return; const list = [...sel].map(byId).filter(Boolean);
      if (btn.dataset.set) { snap(); list.forEach((o) => (o[btn.dataset.set] = btn.dataset.v)); if (btn.dataset.set === 'color' && list[0].t === 'sticky') stickyColor = btn.dataset.v; return changed(); }
      if (btn.dataset.tog) { snap(); const v = !list[0][btn.dataset.tog] || (btn.dataset.tog === 'arrow' && list[0].arrow === false); list.forEach((o) => (o[btn.dataset.tog] = btn.dataset.tog === 'arrow' ? (o.arrow === false) : v)); return changed(); }
      if (btn.dataset.act === 'del') return delSel(); if (btn.dataset.act === 'dup') return dupSel(); if (btn.dataset.act === 'front') { snap(); list.forEach((o) => { objs = objs.filter((x) => x !== o).concat([o]); }); return changed(); }
      if (btn.hasAttribute('data-kind')) return Cos.menu(btn, ['rect', 'round', 'ellipse', 'diamond', 'triangle', 'hexagon', 'star', 'cylinder', 'parallelogram', 'arrow', 'speech'].map((k) => ({ label: k, run: () => { snap(); list.forEach((o) => (o.kind = k)); changed(); } })));
      if (btn.hasAttribute('data-label')) { const t = await Cos.prompt('Connector label', list[0].label || '', 'Label'); if (t != null) { snap(); list[0].label = t; changed(); } return; }
      if (btn.dataset.tbl) { snap(); const o = list[0]; if (btn.dataset.tbl === 'row') { o.cells.push(o.cells[0].map(() => '')); o.h += 40; } else { o.cells.forEach((r2) => r2.push('')); o.w += 120; } return changed(); }
      if (btn.hasAttribute('data-reply')) { const t = await Cos.prompt('Reply', '', 'Reply'); if (t) { snap(); (list[0].replies = list[0].replies || []).push({ n: me.name, t }); changed(); } return; }
      if (btn.hasAttribute('data-react')) return Cos.menu(btn, ['👍', '❤️', '🎉', '🔥', '💡', '✅', '❓', '👀'].map((em) => ({ label: em, run: () => { snap(); list.forEach((o) => { o.reacts = o.reacts || {}; o.reacts[em] = (o.reacts[em] || 0) + 1; }); changed(); } })));
    });
    $('#ctxbar', ctx.el).addEventListener('change', (e) => { const s = e.target.closest('[data-set]'); if (!s) return; snap(); [...sel].map(byId).forEach((o) => (o[s.dataset.set] = s.dataset.set === 'size' ? (s.value ? +s.value : undefined) : s.value)); changed(); });

    /* tools */
    const setTool = (t) => { tool = t; cv.dataset.tool = t; $$('.cv-tool', ctx.el).forEach((b) => b.classList.toggle('on', b.dataset.tool === t)); sub(); };
    function sub() {
      const s = $('#sub', ctx.el); s.innerHTML = '';
      if (tool === 'sticky') s.innerHTML = STICKY.map((c) => `<button class="cdot-c ${c === stickyColor ? 'on' : ''}" data-sc="${c}" style="background:${c}"></button>`).join('');
      else if (tool === 'pen' || tool === 'highlight') s.innerHTML = COLORS.slice(0, 8).map((c) => `<button class="cdot-c ${c === penColor ? 'on' : ''}" data-pc="${c}" style="background:${c}"></button>`).join('') + `<span class="cv-sep"></span>` + [2, 3, 6, 10].map((w) => `<button class="cdot-w ${w === penW ? 'on' : ''}" data-pw="${w}"><i style="width:${w + 2}px;height:${w + 2}px"></i></button>`).join('');
      else if (tool === 'shape') s.innerHTML = ['rect', 'round', 'ellipse', 'diamond', 'triangle', 'hexagon', 'star', 'cylinder', 'parallelogram', 'arrow', 'speech'].map((k) => `<button class="cv-shp ${k === shapeKind ? 'on' : ''}" data-sk="${k}"><svg viewBox="0 0 100 100" width="22" height="22">${shapePath({ kind: k, fill: 'none', stroke: 'currentColor' })}</svg></button>`).join('');
      else if (tool === 'stamp') s.innerHTML = ['👍', '❤️', '🎉', '🔥', '💡', '⭐', '✅', '❌', '❓', '😂', '🚀', '👀'].map((e) => `<button class="cv-em" data-em="${e}">${e}</button>`).join('');
      s.classList.toggle('show', !!s.innerHTML);
    }
    let stampEmoji = '👍';
    $('#tools', ctx.el).addEventListener('click', async (e) => {
      const tb = e.target.closest('[data-tool]'); if (tb) { const t = tb.dataset.tool; if (t === 'image') return addImage(); if (t === 'more') return templatesMenu(tb); if (t === 'table') { snap(); const p = toWorld(cv.clientWidth / 2, cv.clientHeight / 2); const o = { id: uid('o'), t: 'table', x: p.x - 180, y: p.y - 80, w: 360, h: 160, cells: [['Column A', 'Column B', 'Column C'], ['', '', ''], ['', '', ''], ['', '', '']] }; objs.push(o); sel = new Set([o.id]); return changed(); } return setTool(t); }
      if (e.target.dataset.sc) { stickyColor = e.target.dataset.sc; sub(); } if (e.target.dataset.pc) { penColor = e.target.dataset.pc; sub(); } if (e.target.closest('[data-pw]')) { penW = +e.target.closest('[data-pw]').dataset.pw; sub(); } if (e.target.closest('[data-sk]')) { shapeKind = e.target.closest('[data-sk]').dataset.sk; sub(); } if (e.target.dataset.em) { stampEmoji = e.target.dataset.em; $$('.cv-em', ctx.el).forEach((x) => x.classList.toggle('on', x === e.target)); }
    });
    function templatesMenu(anchor) { Cos.menu(anchor, [{ label: 'Insert template', header: true }].concat(Object.entries(TPL).filter(([k]) => k !== 'blank').map(([k, t]) => ({ label: t.name, icon: t.icon, run: () => { snap(); const p = toWorld(cv.clientWidth / 2, cv.clientHeight / 2); const add = t.make(); const minX = Math.min(...add.filter((o) => o.x != null).map((o) => o.x)), minY = Math.min(...add.filter((o) => o.y != null).map((o) => o.y)); add.forEach((o) => { if (o.x != null) { o.x += p.x - minX - 200; o.y += p.y - minY - 150; } }); objs.push(...add); sel = new Set(add.map((o) => o.id)); changed(); } }))).concat(['-', { label: 'Muse: generate ideas as stickies', icon: 'sparkles', run: museStickies }])); }
    async function museStickies() { const topic = await Cos.prompt('Assistant ideas about…', 'Increase sales next quarter', 'Topic'); if (!topic) return; const ideas = Cos.museIdeasFor ? Cos.museIdeasFor(topic, 8) : []; snap(); const p = toWorld(cv.clientWidth / 2, cv.clientHeight / 2); ideas.forEach((t, i) => objs.push(Object.assign(S(p.x - 400 + (i % 4) * 200, p.y - 200 + Math.floor(i / 4) * 200, t, STICKY[i % 6]), { author: 'Assistant' }))); changed(); Cos.toast('Assistant added ' + ideas.length + ' ideas', 'sparkles'); }
    async function addImage(at) { const file = await Cos.pickFile('image/*'); if (!file) return; if (file.size > 3e6) Cos.toast('Large image — it will be stored in the board', 'image'); const src = await Cos.blobToDataURL(file); const im = new Image(); im.onload = () => { snap(); const p = at || toWorld(cv.clientWidth / 2, cv.clientHeight / 2); const w = Math.min(480, im.width); const o = { id: uid('o'), t: 'image', x: p.x - w / 2, y: p.y - (w * im.height / im.width) / 2, w, h: w * im.height / im.width, src }; objs.push(o); sel = new Set([o.id]); setTool('select'); changed(); }; im.src = src; }

    /* pointer handling */
    let act = null; let space = false;
    cv.addEventListener('mousedown', (e) => {
      if (e.target.closest('.cv-top,.cv-topr,.cv-tools,.cv-zoom,.cv-mini,.cv-ctx,.cv-widget')) return;
      if (editing && e.target.closest('[contenteditable="true"]')) return;
      if (editing) endEdit();
      const p = toWorld(e.clientX, e.clientY);
      if (e.button === 1 || tool === 'hand' || space) { act = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; cv.classList.add('panning'); return; }
      const hitEl = e.target.closest('[data-id]'); const hid = hitEl && hitEl.dataset.id; const ho = hid && byId(hid);
      if (voteS && voteS.active) { if (e.button === 2) return; if (ho && ho.t !== 'conn' && ho.t !== 'path' && ho.t !== 'section') castVote(ho, e.shiftKey || e.altKey); else if (!ho) { act = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; cv.classList.add('panning'); } return; }
      if (e.target.dataset.rh) { const o = byId([...sel][0]); snap(); act = { k: 'resize', o, sx: p.x, sy: p.y, w: o.w, h: o.h || bbox(o).h }; return; }
      if (e.target.dataset.cd) { const o = byId([...sel][0]); act = { k: 'conn', from: o, p }; return; }
      if (tool === 'pen' || tool === 'highlight') { snap(); const o = { id: uid('o'), t: 'path', pts: [[p.x, p.y]], color: tool === 'highlight' && penColor === '#1E1E1E' ? '#FDE047' : penColor, w2: tool === 'highlight' ? penW * 6 : penW, hl: tool === 'highlight' }; o.d = `M${p.x},${p.y}`; objs.push(o); act = { k: 'draw', o }; return; }
      if (tool === 'eraser') { act = { k: 'erase' }; eraseAt(p); snap(); return; }
      if (tool === 'sticky') { snap(); const o = S(p.x - 90, p.y - 90, '', stickyColor); o.author = me.name.split(' ')[0]; objs.push(o); sel = new Set([o.id]); setTool('select'); changed(); startEdit(o); return; }
      if (tool === 'text') { snap(); const o = Tx(p.x, p.y - 16, '', 24, false); o.w = 300; objs.push(o); sel = new Set([o.id]); setTool('select'); changed(); startEdit(o); return; }
      if (tool === 'stamp') { snap(); const target = ho && ho.t !== 'section' ? ho : null; if (target) { target.reacts = target.reacts || {}; target.reacts[stampEmoji] = (target.reacts[stampEmoji] || 0) + 1; } else objs.push({ id: uid('o'), t: 'stamp', x: p.x - 24, y: p.y - 24, w: 48, h: 48, emoji: stampEmoji }); changed(); return; }
      if (tool === 'comment') { (async () => { const t = await Cos.prompt('Comment', '', 'Write a comment'); if (t) { snap(); objs.push({ id: uid('o'), t: 'comment', x: p.x, y: p.y, w: 220, text: t, authorName: me.name, at: Date.now(), replies: [] }); setTool('select'); changed(); } })(); return; }
      if (tool === 'shape' || tool === 'section') { snap(); const o = tool === 'shape' ? Sh(shapeKind, p.x, p.y, 1, 1, '', '#FFFFFF') : Sec(p.x, p.y, 1, 1, 'Section', '#F3E8FF'); objs.push(o); act = { k: 'create', o, sx: p.x, sy: p.y }; return; }
      if (tool === 'conn') { act = { k: 'conn', from: ho && ho.t !== 'conn' && ho.t !== 'path' ? ho : { x: p.x, y: p.y }, p }; return; }
      // select / move
      if (ho) {
        if (e.shiftKey) { sel.has(hid) ? sel.delete(hid) : sel.add(hid); } else if (!sel.has(hid)) sel = new Set([hid]);
        // dragging a section moves contained items
        const moving = new Set(sel); [...sel].map(byId).filter((o) => o && o.t === 'section').forEach((s) => objs.forEach((o) => { if (o !== s && o.t !== 'conn' && o.t !== 'path' && o.x >= s.x && o.y >= s.y && o.x + (o.w || 0) <= s.x + s.w && o.y + (o.h || 0) <= s.y + s.h) moving.add(o.id); }));
        const items = [...moving].map(byId).filter((o) => o && !o.lock && o.t !== 'conn');
        act = { k: 'move', sx: p.x, sy: p.y, items: items.map((o) => ({ o, x: o.x, y: o.y, pts: o.pts && o.pts.map((q) => q.slice()) })), moved: false };
        render(); return;
      }
      if (!e.shiftKey) sel.clear();
      act = { k: 'marquee', sx: e.clientX, sy: e.clientY, p }; render();
    });
    const onMove = (e) => {
      if (!act) { hoverConn(e); return; } const p = toWorld(e.clientX, e.clientY);
      if (act.k === 'pan') { view.x = act.vx + e.clientX - act.sx; view.y = act.vy + e.clientY - act.sy; apply(); }
      else if (act.k === 'draw') { const o = act.o; o.pts.push([Math.round(p.x), Math.round(p.y)]); o.d += ` L${Math.round(p.x)},${Math.round(p.y)}`; const el = $(`path[data-id="${o.id}"]`, paths); if (el) el.setAttribute('d', o.d); else render(); }
      else if (act.k === 'erase') eraseAt(p);
      else if (act.k === 'move') { const dx = p.x - act.sx, dy = p.y - act.sy; if (!act.moved && Math.hypot(dx, dy) * view.z > 3) { snap(); act.moved = true; } if (!act.moved) return; act.items.forEach((it) => { if (it.pts) { it.o.pts = it.pts.map((q) => [q[0] + dx, q[1] + dy]); it.o.d = 'M' + it.o.pts.map((q) => q.join(',')).join(' L'); } else { it.o.x = Math.round(it.x + dx); it.o.y = Math.round(it.y + dy); const el = $(`.co[data-id="${it.o.id}"]`, objsL); if (el) { el.style.left = it.o.x + 'px'; el.style.top = it.o.y + 'px'; } } }); paths.innerHTML && renderPathsOnly(); drawSel(); placeCtx(); }
      else if (act.k === 'resize') { const o = act.o; o.w = Math.max(30, Math.round(act.w + p.x - act.sx)); if (o.t !== 'text') o.h = Math.max(20, Math.round(act.h + p.y - act.sy)); if (o.t === 'image' && !e.shiftKey) o.h = Math.round(o.w * (act.h / act.w)); render(); }
      else if (act.k === 'create') { const o = act.o; o.x = Math.min(p.x, act.sx); o.y = Math.min(p.y, act.sy); o.w = Math.abs(p.x - act.sx); o.h = Math.abs(p.y - act.sy); if (e.shiftKey) o.h = o.w; render(); }
      else if (act.k === 'conn') { act.cur = p; const tmp = { id: '_tmp', t: 'conn', from: act.from.id || act.from, to: p, color: '#5B3FD1', style: 'straight', arrow: true }; if (!byId('_tmp')) objs.push(tmp); else Object.assign(byId('_tmp'), tmp); render(); }
      else if (act.k === 'marquee') { const mq = $('#mq', ctx.el); const r = cv.getBoundingClientRect(); const x = Math.min(e.clientX, act.sx) - r.left, y = Math.min(e.clientY, act.sy) - r.top; Object.assign(mq.style, { left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - act.sx) + 'px', height: Math.abs(e.clientY - act.sy) + 'px' }); mq.classList.remove('hide'); const a = act.p, x1 = Math.min(a.x, p.x), y1 = Math.min(a.y, p.y), x2 = Math.max(a.x, p.x), y2 = Math.max(a.y, p.y); sel = new Set(objs.filter((o) => { if (o.t === 'conn') return false; const bb = bbox(o); return bb.x >= x1 && bb.y >= y1 && bb.x + bb.w <= x2 && bb.y + bb.h <= y2; }).map((o) => o.id)); $$('.co', objsL).forEach((el) => el.classList.toggle('sel', sel.has(el.dataset.id))); }
    };
    const renderPathsOnly = () => { const keep = sel; render(); sel = keep; };
    const onUp = (e) => {
      if (!act) return; const a = act; act = null; cv.classList.remove('panning'); $('#mq', ctx.el).classList.add('hide');
      if (a.k === 'pan') return saveViewSoon();
      if (a.k === 'draw') { if (a.o.pts.length < 2) objs = objs.filter((o) => o !== a.o); a.o.pts = simplify(a.o.pts); a.o.d = 'M' + a.o.pts.map((q) => q.join(',')).join(' L'); return changed(); }
      if (a.k === 'erase') return changed();
      if (a.k === 'move') { if (a.moved) changed(); else placeCtx(); return; }
      if (a.k === 'resize') return changed();
      if (a.k === 'create') { const o = a.o; if (o.w < 10 || o.h < 10) { o.w = o.t === 'section' ? 500 : 160; o.h = o.t === 'section' ? 380 : 110; o.x -= o.w / 2; o.y -= o.h / 2; } sel = new Set([o.id]); setTool('select'); changed(); if (o.t === 'shape') startEdit(o); return; }
      if (a.k === 'conn') { objs = objs.filter((o) => o.id !== '_tmp'); const p = toWorld(e.clientX, e.clientY); const target = objs.slice().reverse().find((o) => o.t !== 'conn' && o.t !== 'path' && o !== a.from && p.x >= o.x && p.y >= o.y && p.x <= o.x + o.w && p.y <= o.y + (o.h || 40)); if (Math.hypot(p.x - a.p.x, p.y - a.p.y) < 8 && !target) return render(); snap(); let to = target ? target.id : { x: p.x, y: p.y }; if (!target && a.from.id) { const n = a.from.t === 'sticky' ? S(p.x - 90, p.y - 90, '', a.from.color) : Sh(a.from.kind || 'round', p.x - 80, p.y - 45, 160, 90, '', a.from.fill || '#fff'); objs.push(n); to = n.id; } const c = { id: uid('o'), t: 'conn', from: a.from.id || a.from, to, color: '#1E1E1E', style: 'elbow', arrow: true }; objs.push(c); sel = new Set([typeof to === 'string' ? to : c.id]); setTool('select'); return changed(); }
      if (a.k === 'marquee') return render();
    };
    document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp);
    const hoverConn = (e) => { void e; };
    const simplify = (pts) => pts.filter((p, i) => i === 0 || i === pts.length - 1 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1.5);
    function eraseAt(p) { const r = 10 / view.z; const before = objs.length; objs = objs.filter((o) => !(o.t === 'path' && o.pts.some((q) => Math.hypot(q[0] - p.x, q[1] - p.y) < r + o.w2 / 2))); if (objs.length !== before) render(); }
    const saveViewSoon = Cos.debounce(() => autosave(), 600);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) { const r = cv.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top; const z = Math.max(0.1, Math.min(4, view.z * (1 - e.deltaY * 0.0022))); view.x = mx - (mx - view.x) * (z / view.z); view.y = my - (my - view.y) * (z / view.z); view.z = z; } else { view.x -= e.deltaX; view.y -= e.deltaY; } apply(); saveViewSoon(); }, { passive: false });
    cv.addEventListener('dblclick', (e) => { if (voteS && voteS.active) return; if (e.target.closest('.cv-top,.cv-topr,.cv-tools,.cv-zoom,.cv-mini,.cv-ctx,.cv-widget')) return; const el = e.target.closest('[data-id]'); const p = toWorld(e.clientX, e.clientY); if (!el) { if (e.target === cv || e.target === world || e.target.closest('#objs') === null) { snap(); const o = S(p.x - 90, p.y - 90, '', stickyColor); o.author = me.name.split(' ')[0]; objs.push(o); sel = new Set([o.id]); changed(); startEdit(o); } return; } const o = byId(el.dataset.id); if (!o || o.lock) return; if (o.t === 'table') { const td = e.target.closest('td'); if (td) return editCell(o, td); } if (o.t === 'section') { (async () => { const t = await Cos.prompt('Section title', o.title); if (t != null) { snap(); o.title = t; changed(); } })(); return; } if (o.t === 'conn') { (async () => { const t = await Cos.prompt('Connector label', o.label || ''); if (t != null) { snap(); o.label = t; changed(); } })(); return; } if (['sticky', 'shape', 'text'].includes(o.t)) startEdit(o); });
    function startEdit(o) { editing = o; setTimeout(() => startEdit2(o), 0); }
    function startEdit2(o) { if (editing !== o) return; const el = $(`.co[data-id="${o.id}"] .co-tx`, objsL); if (!el) return; el.contentEditable = 'true'; el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); drawSel(); placeCtx(); el.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); endEdit(); } ev.stopPropagation(); }); el.addEventListener('input', () => { if (o.t === 'text') { o.h = undefined; } }); }
    function endEdit() { if (!editing) return; const o = editing; const el = $(`.co[data-id="${o.id}"] .co-tx`, objsL); if (el) { snap(); o.text = el.innerText.replace(/\n$/, ''); } editing = null; if (o.t === 'text' && !o.text.trim()) objs = objs.filter((x) => x !== o); changed(); }
    function editCell(o, td) { const [ri, ci] = td.dataset.rc.split(',').map(Number); td.contentEditable = 'true'; td.focus(); editing = { id: o.id, t: 'cell' }; td.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter' || ev.key === 'Tab' || ev.key === 'Escape') { ev.preventDefault(); td.blur(); } }; td.onblur = () => { snap(); o.cells[ri][ci] = td.innerText.trim(); editing = null; changed(); }; }
    const delSel = () => { if (!sel.size) return; snap(); const ids = new Set(sel); objs = objs.filter((o) => !ids.has(o.id) && !(o.t === 'conn' && (ids.has(o.from) || ids.has(o.to)))); sel.clear(); changed(); };
    const dupSel = () => { if (!sel.size) return; snap(); const map = {}; const add = [...sel].map(byId).filter((o) => o && o.t !== 'conn').map((o) => { const c = JSON.parse(JSON.stringify(o)); c.id = uid('o'); map[o.id] = c.id; if (c.pts) { c.pts = c.pts.map((q) => [q[0] + 30, q[1] + 30]); c.d = 'M' + c.pts.map((q) => q.join(',')).join(' L'); } else { c.x += 30; c.y += 30; } return c; }); objs.push(...add); sel = new Set(add.map((o) => o.id)); changed(); };
    let clip = null;
    const onKey = (e) => {
      if (!document.body.contains(cv) || $('.overlay')) return; if (editing || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
      if (e.key === ' ') { space = true; cv.classList.add('space'); e.preventDefault(); return; }
      if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? restore(redo, undo) : restore(undo, redo); } else if (ctrl && k === 'y') { e.preventDefault(); restore(redo, undo); }
      else if (ctrl && k === 'd') { e.preventDefault(); dupSel(); } else if (ctrl && k === 'c') { clip = [...sel].map(byId).filter(Boolean).map((o) => JSON.parse(JSON.stringify(o))); } else if (ctrl && k === 'v' && clip) { e.preventDefault(); snap(); const add = clip.filter((o) => o.t !== 'conn').map((o) => { const c = JSON.parse(JSON.stringify(o)); c.id = uid('o'); if (c.pts) { c.pts = c.pts.map((q) => [q[0] + 40, q[1] + 40]); c.d = 'M' + c.pts.map((q) => q.join(',')).join(' L'); } else { c.x += 40; c.y += 40; } return c; }); objs.push(...add); sel = new Set(add.map((o) => o.id)); changed(); }
      else if (ctrl && k === 'a') { e.preventDefault(); sel = new Set(objs.map((o) => o.id)); render(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delSel(); }
      else if (e.key === 'Escape') { sel.clear(); setTool('select'); render(); }
      else if (e.key === 'Enter' && sel.size === 1) { const o = byId([...sel][0]); if (o && ['sticky', 'shape', 'text'].includes(o.t)) { e.preventDefault(); startEdit(o); } }
      else if (e.key.startsWith('Arrow') && sel.size) { e.preventDefault(); snap(); const d = e.shiftKey ? 20 : 2; [...sel].map(byId).forEach((o) => { if (!o || o.lock || o.t === 'conn') return; if (o.pts) { o.pts = o.pts.map((q) => [q[0] + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0), q[1] + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0)]); o.d = 'M' + o.pts.map((q) => q.join(',')).join(' L'); } else { if (e.key === 'ArrowLeft') o.x -= d; if (e.key === 'ArrowRight') o.x += d; if (e.key === 'ArrowUp') o.y -= d; if (e.key === 'ArrowDown') o.y += d; } }); changed(); }
      else if (!ctrl) { const map = { v: 'select', h: 'hand', p: 'pen', m: 'highlight', e: 'eraser', s: 'sticky', r: 'shape', t: 'text', l: 'conn', f: 'section', c: 'comment' }; if (map[k]) setTool(map[k]); if (k === '0' && e.shiftKey) fitAll(); if (k === '=' || k === '+') zoomBy(1.2); if (k === '-') zoomBy(1 / 1.2); }
    };
    const onKeyUp = (e) => { if (e.key === ' ') { space = false; cv.classList.remove('space'); } };
    document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp);
    cv.addEventListener('paste', () => {});
    const onPaste = (e) => { if (!document.body.contains(cv) || editing) return; const items = e.clipboardData && e.clipboardData.items; if (!items) return; for (const it of items) { if (it.type.startsWith('image/')) { e.preventDefault(); Cos.blobToDataURL(it.getAsFile()).then((src) => { const im = new Image(); im.onload = () => { snap(); const p = toWorld(cv.clientWidth / 2, cv.clientHeight / 2); const w = Math.min(480, im.width); objs.push({ id: uid('o'), t: 'image', x: p.x - w / 2, y: p.y - 100, w, h: w * im.height / im.width, src }); changed(); }; im.src = src; }); return; } } const t = e.clipboardData.getData('text/plain'); if (t && !clip) { e.preventDefault(); snap(); const p = toWorld(cv.clientWidth / 2, cv.clientHeight / 2); t.split(/\n+/).filter(Boolean).slice(0, 40).forEach((line, i) => objs.push(S(p.x - 400 + (i % 4) * 200, p.y - 100 + Math.floor(i / 4) * 200, line.trim(), STICKY[i % 6]))); changed(); } };
    document.addEventListener('paste', onPaste);
    cv.addEventListener('dragover', (e) => e.preventDefault());
    cv.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && f.type.startsWith('image/')) { Cos.blobToDataURL(f).then((src) => { const im = new Image(); im.onload = () => { snap(); const p = toWorld(e.clientX, e.clientY); const w = Math.min(480, im.width); objs.push({ id: uid('o'), t: 'image', x: p.x - w / 2, y: p.y - (w * im.height / im.width) / 2, w, h: w * im.height / im.width, src }); changed(); }; im.src = src; }); } });

    /* zoom & minimap */
    const zoomBy = (f) => { const cx = cv.clientWidth / 2, cy = cv.clientHeight / 2; const z = Math.max(0.1, Math.min(4, view.z * f)); view.x = cx - (cx - view.x) * (z / view.z); view.y = cy - (cy - view.y) * (z / view.z); view.z = z; apply(); saveViewSoon(); };
    function bounds() { const bs = objs.filter((o) => o.t !== 'conn').map(bbox); if (!bs.length) return { x: -400, y: -300, w: 800, h: 600 }; const x = Math.min(...bs.map((q) => q.x)), y = Math.min(...bs.map((q) => q.y)); return { x, y, w: Math.max(...bs.map((q) => q.x + q.w)) - x, h: Math.max(...bs.map((q) => q.y + q.h)) - y }; }
    const fitAll = () => { const bb = bounds(); const z = Math.min(2, Math.max(0.1, Math.min((cv.clientWidth - 160) / bb.w, (cv.clientHeight - 200) / bb.h))); view.z = z; view.x = cv.clientWidth / 2 - (bb.x + bb.w / 2) * z; view.y = cv.clientHeight / 2 - (bb.y + bb.h / 2) * z + 20; apply(); saveViewSoon(); };
    $('#zi', ctx.el).onclick = () => zoomBy(1.2); $('#zo', ctx.el).onclick = () => zoomBy(1 / 1.2); $('#zf', ctx.el).onclick = fitAll; $('#zl', ctx.el).onclick = () => { view.z = 1; apply(); };
    function mini() { const c = $('#mini', ctx.el); if (!c) return; const g = c.getContext('2d'); g.clearRect(0, 0, 180, 120); const bb = bounds(); const pad = 200; const vx = -view.x / view.z, vy = -view.y / view.z, vw = cv.clientWidth / view.z, vh = cv.clientHeight / view.z; const X = Math.min(bb.x - pad, vx), Y = Math.min(bb.y - pad, vy), X2 = Math.max(bb.x + bb.w + pad, vx + vw), Y2 = Math.max(bb.y + bb.h + pad, vy + vh); const s = Math.min(180 / (X2 - X), 120 / (Y2 - Y)); c._m = { X, Y, s }; objs.forEach((o) => { if (o.t === 'conn' || o.t === 'path') return; g.fillStyle = o.t === 'sticky' ? o.color : o.t === 'section' ? o.color : o.t === 'shape' ? (o.fill === '#FFFFFF' ? '#CBD5E1' : o.fill) : '#94A3B8'; g.fillRect((o.x - X) * s, (o.y - Y) * s, Math.max(2, o.w * s), Math.max(2, (o.h || 30) * s)); }); g.strokeStyle = '#5B3FD1'; g.lineWidth = 1.5; g.strokeRect((vx - X) * s, (vy - Y) * s, vw * s, vh * s); }
    $('#mini', ctx.el).onmousedown = (e) => { const c = e.currentTarget; const m = c._m; if (!m) return; const go = (ev) => { const r = c.getBoundingClientRect(); const wx = (ev.clientX - r.left) / m.s + m.X, wy = (ev.clientY - r.top) / m.s + m.Y; view.x = cv.clientWidth / 2 - wx * view.z; view.y = cv.clientHeight / 2 - wy * view.z; apply(); }; go(e); const up = () => { document.removeEventListener('mousemove', go); document.removeEventListener('mouseup', up); saveViewSoon(); }; document.addEventListener('mousemove', go); document.addEventListener('mouseup', up); };

    /* top bar */
    $('#bn', ctx.el).onchange = (e) => { b.name = e.target.value.trim() || b.name; Cos.save(); };
    $('#share', ctx.el).onclick = (e) => { b.shared = !b.shared; Cos.save(); e.currentTarget.innerHTML = icon('users', 15) + ' ' + (b.shared ? 'Shared' : 'Share'); Cos.toast(b.shared ? 'Board shared with your workspace' : 'Board is private'); };
    $$('[data-muse]', ctx.el).forEach((x) => x.onclick = () => Cos.openMusePanel && Cos.openMusePanel());
    $('#cvMenu', ctx.el).onclick = (e) => Cos.menu(e.currentTarget, [{ label: 'Back to boards', icon: 'arrow-left', run: () => Cos.go('#/canvas') }, '-', { label: 'Undo', icon: 'rotate-ccw', kbd: 'Ctrl+Z', run: () => restore(undo, redo) }, { label: 'Redo', icon: 'rotate-cw', kbd: 'Ctrl+Y', run: () => restore(redo, undo) }, { label: 'Select all', icon: 'maximize', kbd: 'Ctrl+A', run: () => { sel = new Set(objs.map((o) => o.id)); render(); } }, { label: 'Zoom to fit', icon: 'maximize-2', kbd: 'Shift+0', run: fitAll }, '-', { label: 'Export as SVG', icon: 'image', run: exportSVG }, { label: 'Export as PNG', icon: 'image', run: exportPNG }, { label: 'Export board (.json)', icon: 'code', run: () => Cos.download(new Blob([JSON.stringify({ name: b.name, objs, view })], { type: 'application/json' }), b.name + '.board.json') }, { label: 'Stickies → tasks', icon: 'kanban', run: toTempo }, '-', { label: 'Background: dots', icon: 'grid', run: () => { b.bg = ''; cv.dataset.bg = ''; Cos.save(); } }, { label: 'Background: plain', icon: 'square', run: () => { b.bg = 'plain'; cv.dataset.bg = 'plain'; Cos.save(); } }, { label: 'Keyboard shortcuts', icon: 'command', run: shortcuts }]);
    cv.dataset.bg = b.bg || '';
    function shortcuts() { Cos.modal({ title: 'Keyboard shortcuts', foot: false, body: `<div class="kv">${[['V', 'Select'], ['H / Space', 'Pan'], ['P', 'Marker'], ['M', 'Highlighter'], ['E', 'Eraser'], ['S', 'Sticky note'], ['R', 'Shape'], ['T', 'Text'], ['L', 'Connector'], ['F', 'Section'], ['C', 'Comment'], ['Ctrl+D', 'Duplicate'], ['Ctrl+Z / Y', 'Undo / redo'], ['Ctrl + wheel', 'Zoom'], ['Shift+0', 'Zoom to fit'], ['Double-click', 'New sticky / edit'], ['Enter', 'Edit selected'], ['Delete', 'Remove']].map(([k, d]) => `<div><span><kbd>${k}</kbd></span><div>${d}</div></div>`).join('')}</div>` }); }
    function toTempo() { const st = objs.filter((o) => o.t === 'sticky' && o.text && (sel.size ? sel.has(o.id) : true)); if (!st.length) return Cos.toast('No stickies with text'); const tb = Cos.db.tempo.boards[0]; if (!tb) return Cos.toast('Create a Tasks board first'); st.forEach((o) => tb.cards.push({ id: uid('c'), list: tb.lists[0].id, title: o.text.slice(0, 120), desc: 'From Whiteboard board "' + b.name + '"', labels: [], created: Date.now(), owner: me.id, checklist: [], comments: [] })); Cos.save(); Cos.toast(st.length + ' tasks added to ' + tb.name, 'kanban'); }
    function boardSVG() { const bb = bounds(); const pad = 40; const shapes = objs.map((o) => { if (o.t === 'sticky') return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.color}" rx="4"/><foreignObject x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"><div xmlns="http://www.w3.org/1999/xhtml" style="padding:14px;font:${o.size || autoSize(o)}px Inter,Arial;color:#1E1E1E;white-space:pre-wrap">${esc(o.text || '')}</div></foreignObject>`; if (o.t === 'shape') return `<svg x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" viewBox="0 0 100 100" preserveAspectRatio="none">${shapePath(o)}</svg><foreignObject x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"><div xmlns="http://www.w3.org/1999/xhtml" style="height:100%;display:flex;align-items:center;justify-content:center;text-align:center;font:${o.size || 16}px Inter,Arial;color:${o.color || '#1E1E1E'}">${esc(o.text || '')}</div></foreignObject>`; if (o.t === 'text') return `<text x="${o.x}" y="${o.y + o.size}" font-family="Inter,Arial" font-size="${o.size}" font-weight="${o.bold ? 700 : 400}" fill="${o.color}">${esc(o.text)}</text>`; if (o.t === 'section') return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.color}" rx="10"/><text x="${o.x + 14}" y="${o.y + 28}" font-family="Inter,Arial" font-size="18" font-weight="700" fill="#334155">${esc(o.title)}</text>`; if (o.t === 'path') return `<path d="${o.d}" stroke="${o.color}" stroke-width="${o.w2}" fill="none" stroke-linecap="round" ${o.hl ? 'opacity=".35"' : ''}/>`; if (o.t === 'conn') return `<path d="${connPath(o)}" stroke="${o.color}" stroke-width="2.2" fill="none" ${o.arrow !== false ? 'marker-end="url(#ah)"' : ''}/>`; if (o.t === 'image') return `<image href="${o.src}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"/>`; if (o.t === 'stamp') return `<text x="${o.x}" y="${o.y + 40}" font-size="40">${o.emoji}</text>`; return ''; }).join(''); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bb.x - pad} ${bb.y - pad} ${bb.w + pad * 2} ${bb.h + pad * 2}" width="${bb.w + pad * 2}" height="${bb.h + pad * 2}"><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#1E1E1E"/></marker></defs><rect x="${bb.x - pad}" y="${bb.y - pad}" width="${bb.w + pad * 2}" height="${bb.h + pad * 2}" fill="#F5F5F7"/>${shapes}</svg>`; }
    function exportSVG() { Cos.download(new Blob([boardSVG()], { type: 'image/svg+xml' }), b.name + '.svg'); }
    function exportPNG() { const svg = boardSVG(); const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); const sc = Math.min(2, 8000 / Math.max(img.width, img.height)); c.width = img.width * sc; c.height = img.height * sc; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob((bl) => bl ? Cos.download(bl, b.name + '.png') : exportSVG()); }; img.onerror = exportSVG; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

    /* timer & voting widgets */
    let timer = null;
    $('#tmr', ctx.el).onclick = () => { const w = $('#widget', ctx.el); if (!w.classList.contains('hide') && w.dataset.kind === 'timer') return w.classList.add('hide'); w.dataset.kind = 'timer'; w.classList.remove('hide'); let left = timer ? timer.left : 180, running = !!(timer && timer.int); const draw = () => { w.innerHTML = `<div class="row between"><b>Timer</b><button class="icon-btn sm" data-wx>${icon('x', 14)}</button></div><div class="tm-big">${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}</div><div class="row" style="gap:6px;justify-content:center"><button class="btn sm" data-tm="-60">−1 min</button><button class="btn sm" data-tm="60">+1 min</button><button class="btn sm primary" data-tm="go">${icon(running ? 'pause' : 'play', 14)}</button><button class="btn sm" data-tm="reset">${icon('rotate-ccw', 14)}</button></div>`; $('#tmrL', ctx.el).textContent = running ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Timer'; }; timer = timer || {}; draw();
      w.onclick = (e) => { const t = e.target.closest('[data-tm]'); if (e.target.closest('[data-wx]')) return w.classList.add('hide'); if (!t) return; const v = t.dataset.tm; if (v === 'go') { running = !running; if (running) { timer.int = setInterval(() => { left = Math.max(0, left - 1); timer.left = left; if (!left) { clearInterval(timer.int); timer.int = null; running = false; beep(); Cos.notify({ title: 'Time is up on ' + b.name, icon: 'timer', app: 'canvas' }); } if (!w.classList.contains('hide') && w.dataset.kind === 'timer') draw(); else $('#tmrL', ctx.el).textContent = running ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Timer'; }, 1000); } else { clearInterval(timer.int); timer.int = null; } } else if (v === 'reset') { left = 180; } else left = Math.max(0, left + +v); timer.left = left; draw(); }; };
    const beep = () => { try { const a = new (window.AudioContext || window.webkitAudioContext)(); [0, 0.25, 0.5].forEach((t) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(0.2, a.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + t + 0.2); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.22); }); } catch (e) { /* */ } };
    const usedBy = (uidv) => objs.reduce((n, o) => n + ((o.votes && o.votes[uidv]) || 0), 0);
    const leftVotes = () => (voteS ? Math.max(0, voteS.limit - usedBy(me.id)) : 0);
    function voteDraw() {
      const w = $('#widget', ctx.el); if (w.dataset.kind !== 'vote' || w.classList.contains('hide')) return;
      const tally = objs.filter((o) => o.votes && Object.values(o.votes).some((v) => v > 0)).map((o) => ({ o, n: Object.values(o.votes).reduce((s, v) => s + v, 0) })).sort((a, c) => c.n - a.n);
      const voters = new Set(); objs.forEach((o) => o.votes && Object.entries(o.votes).forEach(([k, v]) => v > 0 && voters.add(k)));
      const on = voteS && voteS.active;
      w.innerHTML = `<div class="row between"><b>${on ? 'Voting is live' : 'Dot voting'}</b><button class="icon-btn sm" data-wx>${icon('x', 14)}</button></div>
        ${on ? `<p class="small mt-8">Click any sticky, shape, text or image to vote. <b>Shift + click</b> removes a vote.</p>
          <div class="row between mt-8"><span class="small">Your votes left</span><span class="chip brand"><b>${leftVotes()}</b> / ${voteS.limit}</span></div>
          <p class="xs muted mt-4">${voters.size} ${voters.size === 1 ? 'person has' : 'people have'} voted${voteS.topic ? ' · ' + esc(voteS.topic) : ''}</p>
          <div class="row mt-8" style="gap:6px"><button class="btn sm" data-v="mine">Reset my votes</button><button class="btn sm danger grow" data-v="end">End voting</button></div>`
        : `<p class="small muted mt-8">Everyone with this board gets the same number of votes. Votes are saved with the board.</p>
          <label class="field mt-8"><span class="xs">Question (optional)</span><input class="input sm" id="vq" placeholder="Which idea should we do first?" value="${esc((voteS && voteS.topic) || '')}"></label>
          <div class="row mt-8"><select class="select sm" id="vn">${[1, 3, 5, 10].map((n) => `<option ${n === ((voteS && voteS.limit) || 3) ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="xs muted">votes each</span><button class="btn sm primary grow" data-v="start">Start vote</button></div>`}
        ${tally.length ? `<div class="mt-16 col" style="gap:6px"><div class="xs muted">Results</div>${tally.slice(0, 8).map((t, i) => `<button class="row small" data-goto="${t.o.id}" style="background:none;border:0;padding:4px 0;color:inherit;cursor:pointer;text-align:left"><b>${i + 1}.</b><span class="grow ellipsis">${esc(t.o.text || t.o.kind || t.o.t)}</span><span class="chip ${i === 0 ? 'brand' : ''}">${t.n}</span></button>`).join('')}${on ? '' : `<div class="row" style="gap:6px"><button class="btn sm" data-v="tempo">${icon('check-square', 14)} Winners → Tasks</button><button class="btn sm ghost" data-v="clear">Clear votes</button></div>`}</div>` : ''}`;
    }
    $('#vote', ctx.el).onclick = () => {
      const w = $('#widget', ctx.el); if (!w.classList.contains('hide') && w.dataset.kind === 'vote') return w.classList.add('hide');
      w.dataset.kind = 'vote'; w.classList.remove('hide'); voteDraw();
      w.onclick = (e) => {
        if (w.dataset.kind !== 'vote') return;
        if (e.target.closest('[data-wx]')) return w.classList.add('hide');
        const g = e.target.closest('[data-goto]'); if (g) { sel = new Set([g.dataset.goto]); render(); return; }
        const v = e.target.closest('[data-v]'); if (!v) return; const k = v.dataset.v;
        if (k === 'start') { voteS = { active: true, limit: +$('#vn', w).value, topic: $('#vq', w).value.trim(), started: Date.now(), by: me.id }; sel.clear(); setTool('select'); }
        if (k === 'end') { voteS.active = false; voteS.ended = Date.now(); Cos.toast('Voting ended — results are in the panel', 'vote'); }
        if (k === 'mine') { snap(); objs.forEach((o) => { if (o.votes) delete o.votes[me.id]; }); }
        if (k === 'clear') { snap(); objs.forEach((o) => delete o.votes); voteS = null; }
        if (k === 'tempo') { const top = objs.filter((o) => o.votes).map((o) => ({ o, n: Object.values(o.votes).reduce((s2, x) => s2 + x, 0) })).filter((x) => x.n > 0).sort((a, c) => c.n - a.n).slice(0, 3); sel = new Set(top.map((x) => x.o.id)); toTempo(); }
        cv.classList.toggle('voting', !!(voteS && voteS.active)); changed(); voteDraw();
      };
    };
    function castVote(o, remove) {
      o.votes = o.votes || {};
      if (remove) { if (!o.votes[me.id]) return Cos.toast('You have no vote on this item'); o.votes[me.id]--; if (!o.votes[me.id]) delete o.votes[me.id]; }
      else { if (leftVotes() <= 0) return Cos.toast('No votes left — Shift + click an item to take one back'); o.votes[me.id] = (o.votes[me.id] || 0) + 1; }
      changed(); voteDraw();
    }
    let voteS = data.vote || null; if (voteS && voteS.active) cv.classList.add('voting');

    cv.addEventListener('scroll', () => { cv.scrollLeft = 0; cv.scrollTop = 0; });
    const ro = new ResizeObserver(() => { mini(); }); ro.observe(cv);
    const prevClean = Cos.cleanup; Cos.cleanup = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); document.removeEventListener('paste', onPaste); ro.disconnect(); if (timer && timer.int) clearInterval(timer.int); saveNow(); prevClean && prevClean(); };
    apply(); render(); if (!data.view) setTimeout(fitAll, 30);
  }

  function render(view, ctx) {
    if (view === 'b' && ctx.params[0]) return editor(ctx, ctx.params[0]);
    if (view === 'new') return createBoard('blank');
    return home(ctx);
  }
  Cos.register('canvas', {
    name: 'Whiteboard', cat: 'Ideas & diagrams', icon: 'pen-tool', tagline: 'From first spark to mapped plan — stickies, flowcharts, mind maps and live voting.',
    nav: [{ id: 'home', label: 'Boards', icon: 'grid' }],
    full: (view, parts) => view === 'b' && !!parts[1],
    init: (db) => { if (!db.canvas.boards) db.canvas.boards = []; },
    seed: async (db, u) => { for (const [tpl, name] of [['mindmap', 'Q4 Sales Plan'], ['flow', 'Lead to close process'], ['retro', 'October retrospective']]) { const t = TPL[tpl]; const objs = t.make(); const b = { id: uid('b'), name, owner: u.id, created: Date.now(), updated: Date.now(), shared: true, thumb: thumbOf(objs) }; db.canvas.boards.push(b); await Cos.files.put(ckey(b.id), JSON.stringify({ objs, view: null })); } },
    render, stat: (db) => ({ v: Cos.visible(db.canvas.boards || []).length, l: 'boards' }),
    search: (q) => Cos.visible(C().boards).filter((b) => b.name.toLowerCase().includes(q)).map((b) => ({ label: b.name, sub: 'Board · ' + ago(b.updated), icon: 'pen-tool', go: '#/canvas/b/' + b.id }))
  });
})();
