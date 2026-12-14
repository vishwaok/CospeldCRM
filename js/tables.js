/* Tables — one behaviour for every list in every app:
   list / grid switch, click a column to sort, quick filter, row count. Phones get cards automatically. */
(function () {
  'use strict';
  const KEY = 'cos.tv';
  const prefs = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  const setPref = (k, v) => { try { const p = prefs(); p[k] = v; localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } };
  const routeKey = () => (location.hash || '').replace(/^#\//, '').split('?')[0].split('/').slice(0, 2).join('/');
  const ic = (n, s) => (window.icon ? window.icon(n, s || 15) : '');
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const num = (s) => { const m = s.replace(/[₹,\s]/g, '').match(/^-?\d+(\.\d+)?/); return m && /^[₹\s-]*[\d,.]+\s*(%|L|K|Cr|km|kg|nos|pcs)?$/i.test(s) ? parseFloat(m[0]) : null; };
  const date = (s) => { const m = s.match(/^(\d{1,2})[ -/]([A-Za-z]{3,9}|\d{1,2})[ -/,]+(\d{2,4})/); if (!m) return null; const t = Date.parse(m[1] + ' ' + m[2] + ' ' + m[3]); return isNaN(t) ? null : t; };
  let busy = false;

  function label(table) {
    const heads = Array.from(table.querySelectorAll('thead th')).map(txt);
    table.querySelectorAll('tbody > tr').forEach((tr) => {
      let titled = false;
      Array.from(tr.children).forEach((td, i) => {
        if (td.colSpan > 1) { td.classList.add('tv-span'); return; }
        const l = heads[i] || '';
        if (l) { if (td.dataset.label !== l) td.dataset.label = l; } else td.removeAttribute('data-label');
        const isTitle = !titled && !!l && !td.querySelector('input[type=checkbox]:only-child');
        if (isTitle) titled = true;
        td.classList.toggle('tv-title', isTitle);
        td.classList.toggle('tv-ck', !l && !!td.querySelector('input[type=checkbox]') && td.children.length === 1);
      });
    });
  }
  function applyMode(wrap, st) {
    const stored = prefs()[st.key];
    const mode = stored || (innerWidth <= 640 ? 'grid' : 'list');
    wrap.classList.toggle('tv-grid', mode === 'grid');
    if (st.bar) st.bar.querySelectorAll('[data-tv]').forEach((b) => b.classList.toggle('on', b.dataset.tv === mode));
  }
  function applyFilter(table, st) {
    const q = (st.q || '').toLowerCase(); let n = 0; const rows = Array.from(table.querySelectorAll('tbody > tr'));
    rows.forEach((tr) => { const real = !tr.querySelector('.tv-span'); const hit = !q || tr.textContent.toLowerCase().includes(q); tr.classList.toggle('tv-hide', real && !hit); if (real && hit) n++; });
    if (st.cnt) st.cnt.textContent = n + (n === 1 ? ' row' : ' rows');
  }
  function applySort(table, st) {
    table.querySelectorAll('thead th').forEach((th, i) => { th.classList.toggle('tv-asc', st.col === i && st.dir === 1); th.classList.toggle('tv-desc', st.col === i && st.dir === -1); });
    if (st.col == null) return;
    const body = table.tBodies[0]; if (!body) return;
    const rows = Array.from(body.children).filter((tr) => !tr.querySelector('.tv-span')); if (rows.length < 2) return;
    const val = (tr) => { const s = txt(tr.children[st.col]); const n = num(s); if (n != null) return [0, n]; const d = date(s); if (d != null) return [0, d]; return [1, s.toLowerCase()]; };
    const keyed = rows.map((tr) => ({ tr, v: val(tr) }));
    keyed.sort((a, b) => (a.v[0] !== b.v[0] ? a.v[0] - b.v[0] : a.v[1] > b.v[1] ? st.dir : a.v[1] < b.v[1] ? -st.dir : 0));
    if (keyed.every((k, i) => k.tr === rows[i])) return;
    keyed.forEach((k) => body.appendChild(k.tr));
  }
  function enhance(wrap) {
    const table = wrap.querySelector(':scope > table'); if (!table || !table.tHead || !table.tBodies[0]) return;
    if (table.classList.contains('lines') || wrap.closest('.modal, .no-tv, .de-prev, .prev-paper')) return;
    let st = wrap._tv;
    if (!st) {
      st = wrap._tv = { key: routeKey(), q: '', col: null, dir: 1 };
      wrap.classList.add('tv');
      table.querySelectorAll('thead th').forEach((th, i) => {
        if (!txt(th) || th.querySelector('input')) return;
        th.classList.add('tv-sort'); th.tabIndex = 0;
        const go = () => { if (st.col === i) { if (st.dir === 1) st.dir = -1; else { st.col = null; st.dir = 1; } } else { st.col = i; st.dir = 1; } busy = true; applySort(table, st); busy = false; };
        th.addEventListener('click', go); th.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      });
    }
    label(table);
    const n = table.querySelectorAll('tbody > tr').length;
    if (!st.bar && n >= 3) {
      const root = wrap.closest('#view') || document; const first = root.querySelector('.tv') === wrap;
      const hasSearch = !!root.querySelector('.toolbar input[type=search], .toolbar .input-group input, input#q');
      const bar = document.createElement('div'); bar.className = 'tv-bar';
      bar.innerHTML = (!hasSearch && first && n >= 8 ? `<label class="tv-q">${ic('search', 14)}<input placeholder="Filter this list" aria-label="Filter this list"></label>` : '') + `<span class="tv-cnt"></span><span class="tv-seg" role="group" aria-label="View"><button type="button" data-tv="list" title="List view" aria-label="List view">${ic('list')}</button><button type="button" data-tv="grid" title="Grid view" aria-label="Grid view">${ic('grid')}</button></span>`;
      wrap.parentNode.insertBefore(bar, wrap);
      st.bar = bar; st.cnt = bar.querySelector('.tv-cnt');
      const inp = bar.querySelector('input'); if (inp) inp.oninput = () => { st.q = inp.value; busy = true; applyFilter(table, st); busy = false; };
      bar.querySelectorAll('[data-tv]').forEach((b) => (b.onclick = () => { setPref(st.key, b.dataset.tv); applyMode(wrap, st); }));
    }
    applyMode(wrap, st); applySort(table, st); applyFilter(table, st);
  }
  function run() {
    busy = true;
    try { document.querySelectorAll('#view .table-wrap, #view .tbl-wrap').forEach(enhance); document.querySelectorAll('#view .tv-bar').forEach((b) => { const w = b.nextElementSibling; if (!w || !w._tv || w._tv.bar !== b) b.remove(); }); } catch (e) { console.error(e); }
    busy = false;
  }
  let raf = 0; const queue = () => { if (busy || raf) return; raf = requestAnimationFrame(() => { raf = 0; run(); }); };
  function start() {
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    addEventListener('resize', queue); run();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  if (window.Cos) Cos.enhanceTables = run;
})();
