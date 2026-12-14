/* Spotlight — one search for everything in Cospeld, plus AI answers and web results.
   Ctrl+K anywhere: people, deals, invoices, files, mail, chats, tickets and actions; "Ask AI" explains any topic
   using web sources; "Web" shows Google (with an API key) or Wikipedia / DuckDuckGo results. */
(function () {
  'use strict';
  const { $, $$, esc } = Cos;
  const me = () => Cos.user() || {};
  const RKEY = 'cos.search.recent';
  const recent = () => { try { return JSON.parse(localStorage.getItem(RKEY) || '[]'); } catch (e) { return []; } };
  const remember = (q) => { q = String(q || '').trim(); if (q.length < 2) return; try { localStorage.setItem(RKEY, JSON.stringify([q].concat(recent().filter((x) => x.toLowerCase() !== q.toLowerCase())).slice(0, 8))); } catch (e) { /* */ } };
  const pref = (k, d) => { try { const v = localStorage.getItem('cos.search.' + k); return v == null ? d : v; } catch (e) { return d; } };
  const setPref = (k, v) => { try { localStorage.setItem('cos.search.' + k, v); } catch (e) { /* */ } };

  /* safe markdown for AI text: escapes everything, then adds a few formats; only http(s) links */
  Cos.safeMd = function (md, sources) {
    const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\[(\d{1,2})\]/g, (m, n) => { const s = sources && sources[+n - 1]; return s ? `<a class="sp-cite" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">${n}</a>` : m; });
    let html = '', list = null; const close = () => { if (list) { html += `</${list}>`; list = null; } };
    String(md || '').split(/\r?\n/).forEach((l) => {
      let m;
      if ((m = l.match(/^\s*#{1,4}\s+(.*)/))) { close(); html += `<h4>${inline(m[1])}</h4>`; }
      else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; }
      else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; }
      else if (!l.trim()) close();
      else { close(); html += `<p>${inline(l)}</p>`; }
    });
    close(); return html;
  };

  /* ---------------- workspace search ---------------- */
  function actions() {
    const A = (label, sub, ic, run, kw) => ({ label, sub, icon: ic, run, kw: kw || '', group: 'Actions' });
    const go = (h) => () => Cos.go(h);
    return [
      A('New GST invoice', 'Sales · billing', 'receipt', go('#/ledger/invoice/new'), 'bill sale'), A('New quotation', 'Sales', 'file-text', go('#/orbit/quote/new'), 'quote estimate'),
      A('Compose email', 'Mail', 'mail', () => Cos.composeMail && Cos.composeMail(), 'mail send write'), A('New chat message', 'Chat', 'message-circle', go('#/kite/chats'), 'chat message whatsapp'),
      A('New document', 'Docs', 'file-plus', () => Cos.formaNew && Cos.formaNew('doc'), 'word letter'), A('New spreadsheet', 'Docs', 'grid', () => Cos.formaNew && Cos.formaNew('sheet'), 'excel'), A('New presentation', 'Docs', 'monitor', () => Cos.formaNew && Cos.formaNew('slides'), 'ppt deck'),
      A('Upload files', 'Files', 'upload', go('#/vault/all'), 'file drive'), A('New support ticket', 'Helpdesk', 'life-buoy', go('#/atlas/relay?v=list'), 'helpdesk complaint'), A('New task', 'Apps · Projects', 'check-square', go('#/atlas/cadence'), 'todo project'),
      A('Book a delivery', 'Delivery', 'truck', go('#/dash/orders'), 'order dispatch'), A('Open billing counter', 'POS', 'shopping-bag', () => Cos.openCounter && Cos.openCounter({}), 'pos retail'), A('Ask Assistant', 'Assistant', 'sparkles', go('#/muse/ai'), 'ai chat gpt'),
      A('Settings', 'Workspace', 'settings', go('#/settings'), 'preferences'), A('Toggle dark mode', 'Appearance', 'moon', () => { const s = Cos.db.settings; s.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; Cos.applyTheme(); Cos.save(); }, 'theme night'),
      A('Connect a mailbox', 'Mail', 'at-sign', go('#/postbox/accounts'), 'gmail zoho outlook'), A('Search & web settings', 'Settings', 'globe', go('#/settings/search'), 'google api')
    ].filter((a) => !/Sales/.test(a.sub) || Cos.canUse('orbit') || Cos.canUse('ledger'));
  }
  function appsList() { return (Cos.SUITES || []).map((st) => ({ label: 'Cospeld ' + st.name, sub: st.tag, icon: st.icon, go: '#/s/' + st.id, group: 'Apps', kw: st.groups.map((g) => g[0]).join(' ') + ' product suite' })).concat((Cos.visibleApps ? Cos.visibleApps() : Cos.ORDER).map((id) => ({ label: Cos.apps[id].name, sub: Cos.apps[id].cat, icon: Cos.apps[id].icon, go: '#/' + id, group: 'Apps', kw: (Cos.apps[id].tagline || '') })).concat((Cos.atlasMods || []).map((m) => ({ label: m.name, sub: m.what, icon: m.icon, go: m.id === 'huddle' ? '#/kite/chats' : '#/atlas/' + m.id, group: 'Apps', kw: m.tag })))); }
  function workspace(q, per) {
    q = q.toLowerCase().trim(); per = per || 6; const out = [];
    const words = q.split(/\s+/).filter(Boolean); const match = (s) => { s = String(s || '').toLowerCase(); return words.every((w) => s.includes(w)); };
    actions().filter((a) => match(a.label + ' ' + a.sub + ' ' + a.kw)).slice(0, 5).forEach((a) => out.push(a));
    appsList().filter((a) => match(a.label + ' ' + a.sub + ' ' + a.kw)).slice(0, 5).forEach((a) => out.push(a));
    for (const id of Cos.ORDER) { const a = Cos.apps[id]; if (!a || !a.search || !Cos.canUse(id) || (id === 'postbox' && Cos.server)) continue; try { a.search(q).slice(0, per).forEach((r) => out.push(Object.assign({ group: a.name, app: id }, r))); } catch (e) { /* */ } }
    if (Cos.kite && Cos.kite.msgs) { const hits = []; Object.keys(Cos.kite.msgs).forEach((c) => Cos.kite.msgs[c].forEach((m) => { if (!m.deleted && m.text && match(m.text)) hits.push(m); })); hits.sort((a, b) => b.t - a.t).slice(0, per).forEach((m) => out.push({ label: m.text.slice(0, 90), sub: Cos.userName(m.from) + ' · ' + Cos.kite.name(Cos.kite.convs[m.conv]), icon: 'message-circle', go: '#/kite/chats/' + m.conv, group: 'Chats', app: 'kite' })); }
    if (Cos.db.settings) [['Appearance & theme', 'general'], ['Profile & password', 'profile'], ['Notifications', 'notify'], ['Backup & data', 'data'], ['Search & web', 'search'], ['Mail accounts', 'mail']].forEach(([l, k]) => { if (match(l + ' settings')) out.push({ label: l, sub: 'Settings', icon: 'settings', go: '#/settings/' + k, group: 'Settings' }); });
    return out;
  }
  async function mailHits(q) { if (!Cos.server || !Cos.apps.postbox) return []; try { const r = await fetch(Cos.base + '/api/mail/list?u=' + encodeURIComponent(me().id) + '&q=' + encodeURIComponent(q) + '&limit=8', { cache: 'no-store' }); const j = await r.json(); return (j.items || []).map((m) => ({ label: m.subject || '(no subject)', sub: (m.from && (m.from.name || m.from.email)) + ' · ' + new Date(m.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), icon: 'mail', go: '#/postbox/' + (m.folder === 'drafts' ? 'drafts' : m.folder || 'inbox') + '/' + m.id, group: 'Mail', app: 'postbox' })); } catch (e) { return []; } }

  /* ---------------- Spotlight palette (Ctrl+K) ---------------- */
  Cos.openSpotlight = function () {
    if ($('.sp-ov')) return;
    const ov = document.createElement('div'); ov.className = 'overlay sp-ov';
    ov.innerHTML = `<div class="sp" role="dialog" aria-label="Search"><div class="sp-in">${icon('search', 20)}<input id="spQ" placeholder="Search people, invoices, files, mail, chats — or ask anything" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div><div class="sp-list" id="spL" role="listbox"></div>
      <div class="sp-f"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Tab</kbd> all results</span><span><kbd>Ctrl</kbd>+<kbd>Enter</kbd> ask AI</span></div></div>`;
    document.body.appendChild(ov);
    const inp = $('#spQ', ov), L = $('#spL', ov); let items = [], sel = 0, extra = [], tk = 0;
    const close = () => { ov.remove(); document.removeEventListener('keydown', esc2, true); };
    const esc2 = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }; document.addEventListener('keydown', esc2, true);
    const page = (t) => { const q = inp.value.trim(); remember(q); close(); Cos.go('#/search?q=' + encodeURIComponent(q) + (t ? '&t=' + t : '')); };
    function draw() {
      const q = inp.value.trim();
      if (!q) {
        const r = recent();
        items = r.map((x) => ({ label: x, sub: 'Recent search', icon: 'clock', fill: x, group: 'Recent' })).concat(actions().slice(0, 8));
      } else {
        items = [{ label: 'Ask AI: “' + q + '”', sub: 'Explained with web sources', icon: 'sparkles', run: () => page('ai'), group: 'Answer', hot: 1 }, { label: 'Search the web for “' + q + '”', sub: 'Google / Wikipedia', icon: 'globe', run: () => page('web'), group: 'Answer' }]
          .concat(workspace(q, 5)).concat(extra).concat([{ label: 'See all results for “' + q + '”', sub: 'Tab', icon: 'search', run: () => page(''), group: 'More' }]);
      }
      sel = Math.min(sel, Math.max(0, items.length - 1)); let g = '';
      L.innerHTML = items.map((it, i) => { const head = it.group !== g ? `<div class="sp-g">${esc(it.group)}</div>` : ''; g = it.group; return head + `<button class="sp-i ${i === sel ? 'on' : ''} ${it.hot ? 'hot' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}"><span class="sp-ic">${icon(it.icon || 'arrow-right', 17)}</span><span class="grow ellipsis">${hl(it.label, q)}</span><span class="sp-sub ellipsis">${esc(it.sub || '')}</span></button>`; }).join('') || `<div class="sp-empty">${icon('search', 22)}<span>No matches in your workspace.</span></div>`;
      const on = $('.sp-i.on', L); if (on) on.scrollIntoView({ block: 'nearest' });
    }
    const hl = (t, q) => { const s = esc(t); if (!q) return s; const w = q.split(/\s+/).filter((x) => x.length > 1).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return w.length ? s.replace(new RegExp('(' + w.join('|') + ')', 'gi'), '<mark>$1</mark>') : s; };
    const run = (it) => { if (!it) return; if (it.fill) { inp.value = it.fill; extra = []; draw(); fetchExtra(); return; } remember(inp.value); if (it.run) { if (!/^(Ask AI|Search the web|See all)/.test(it.label)) close(); it.run(); } else if (it.go) { close(); Cos.go(it.go); } };
    let dt; const fetchExtra = () => { clearTimeout(dt); const q = inp.value.trim(); const my = ++tk; if (q.length < 2) return; dt = setTimeout(async () => { const m = await mailHits(q); if (my !== tk || !ov.isConnected) return; extra = m.slice(0, 5); draw(); }, 250); };
    inp.oninput = () => { sel = 0; extra = []; draw(); fetchExtra(); };
    inp.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (inp.value.trim()) page('ai'); }
      else if (e.key === 'Enter') { e.preventDefault(); run(items[sel]); }
      else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); page(''); }
    };
    L.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) run(items[+b.dataset.i]); };
    ov.onmousedown = (e) => { if (e.target === ov) close(); };
    draw(); inp.focus();
  };

  /* ---------------- search results page ---------------- */
  const aiCache = {};
  async function aiReady() { if (Cos.localLLM && Cos.localLLM.active()) return true; try { const c = await Cos.ai.config(); return !!c.provider; } catch (e) { return false; } }
  async function web(q) { const k = 'w:' + q.toLowerCase(); if (aiCache[k]) return aiCache[k]; const r = await fetch(Cos.base + '/api/search/web?lang=' + pref('lang', 'en') + '&q=' + encodeURIComponent(q), { cache: 'no-store' }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Web search failed'); aiCache[k] = j; return j; }
  function sourcesOf(w) { const s = []; if (w && w.summary && w.summary.url) s.push({ title: w.summary.title + ' — ' + w.summary.source, url: w.summary.url, snippet: w.summary.extract }); (w && w.results || []).forEach((r) => { if (!s.some((x) => x.url === r.url)) s.push({ title: r.title, url: r.url, snippet: r.snippet }); }); return s.slice(0, 8); }
  async function explain(q, w, box) {
    const k = 'a:' + q.toLowerCase(); const src = sourcesOf(w);
    const paint = (t) => { box.innerHTML = `<div class="sp-ans">${Cos.safeMd(t, src)}</div>${src.length ? `<div class="sp-srcs"><span class="xs muted">Sources</span>${src.map((s, i) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"><b>${i + 1}</b><span class="ellipsis">${esc(s.title)}</span></a>`).join('')}</div>` : ''}<p class="xs muted mt-8">${icon('info', 12)} AI can make mistakes — check important facts with the sources.</p>`; };
    if (aiCache[k]) return paint(aiCache[k]);
    if (!(await aiReady())) { box.innerHTML = `<div class="sp-noai">${icon('sparkles', 20)}<div><b>Connect AI to get explained answers</b><p class="small muted">Use a free model on this device or connect Claude, ChatGPT, Gemini, Groq or Ollama.</p><a class="btn sm primary mt-8" href="#/muse/aisettings">Connect AI</a></div></div>`; return; }
    box.innerHTML = `<div class="sp-think"><span class="sp-dots"><i></i><i></i><i></i></span> Reading ${src.length ? src.length + ' sources' : 'the question'} and writing an explanation…</div><div class="sp-skel"></div><div class="sp-skel s2"></div><div class="sp-skel s3"></div>`;
    const ctx = src.map((s, i) => `[${i + 1}] ${s.title}\n${s.url}\n${String(s.snippet || '').slice(0, 900)}`).join('\n\n');
    const prompt = `Topic or question: "${q}"\n\n${ctx ? 'Web sources:\n' + ctx + '\n\n' : ''}Explain this for a busy business person in India, in simple, clear English. Use exactly this structure:\n## Quick answer\n(2–3 sentences)\n## Explanation\n(short paragraphs; define any jargon)\n## Key points\n(4–6 bullets)\n## Why it matters for a business\n(1–3 bullets, skip if not relevant)\nCite web sources inline as [1], [2] where you used them. If the sources do not cover something, use general knowledge and say so. Do not invent numbers.`;
    try { const t = await Cos.ai.chat([{ role: 'user', content: prompt }], { system: 'You are Spotlight, a careful research assistant inside the Cospeld workspace. You explain topics accurately and concisely, cite the numbered sources you are given, and never fabricate facts or links.', max: 1400, remote: false }); aiCache[k] = t; if (box.isConnected) paint(t); }
    catch (e) { box.innerHTML = `<div class="sp-noai">${icon('alert-triangle', 20)}<div><b>Could not get an AI answer</b><p class="small muted">${esc(e.message)}</p></div></div>`; }
  }
  function webHTML(w, full) {
    if (!w) return '';
    const kp = w.summary ? `<div class="sp-kp">${w.summary.image ? `<img src="${esc(w.summary.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<div><b>${esc(w.summary.title)}</b><p>${esc(w.summary.extract)}</p><a href="${esc(w.summary.url)}" target="_blank" rel="noopener noreferrer" class="small">${esc(w.summary.source)} ${icon('external-link', 12)}</a></div></div>` : '';
    const res = (w.results || []).slice(0, full ? 20 : 5).map((r) => `<a class="sp-wr" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><span class="sp-site">${esc(r.site || (r.url.split('/')[2] || ''))}</span><b>${esc(r.title)}</b><p>${esc(r.snippet || '')}</p></a>`).join('');
    const rel = full && (w.related || []).length ? `<div class="sp-sec">Related</div>${w.related.map((r) => `<a class="sp-wr" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(r.title)}</b><p>${esc(r.snippet)}</p></a>`).join('')}` : '';
    const note = !w.google ? `<p class="xs muted mt-8">${icon('info', 12)} Showing Wikipedia and DuckDuckGo results. <a href="#/settings/search">Add a Google search key</a> for Google results, or <a href="${esc(w.searchUrl)}" target="_blank" rel="noopener noreferrer">open this search in Google</a>.</p>` : `<p class="xs muted mt-8"><a href="${esc(w.searchUrl)}" target="_blank" rel="noopener noreferrer">More results on Google ${icon('external-link', 11)}</a></p>`;
    return kp + (res || (kp ? '' : `<p class="small muted">No web results${(w.errors || []).length ? ' — ' + esc(w.errors[0]) : ''}.</p>`)) + rel + note;
  }
  Cos.renderSearchPage = function (root, query) {
    const q = (query.get('q') || '').trim(); const t = query.get('t') || 'all'; const app = query.get('app') || '';
    const ch = Cos.shellChrome ? Cos.shellChrome() : null;
    root.innerHTML = `<div class="launcher sp-page"><header class="l-top glass-chrome"><div class="row" style="gap:10px"><a class="icon-btn" href="#/home" aria-label="Back">${icon('arrow-left')}</a>${window.logoMark ? logoMark(28) : ''}<b class="brand-name">Search</b></div><div class="row" style="gap:6px">${ch ? ch.topIcons() : ''}</div></header>
      <main class="sp-main"><form class="sp-box" id="spF"><span>${icon('search', 20)}</span><input id="spP" value="${esc(q)}" placeholder="Search your workspace or ask anything" autocomplete="off"><button class="btn primary" type="submit">${icon('search', 16)}<span class="hide-m">Search</span></button></form>
        <nav class="at-tabs sp-tabs">${[['all', 'All', 'layers'], ['work', 'Workspace', 'briefcase'], ['ai', 'AI answer', 'sparkles'], ['web', 'Web', 'globe']].map(([k, l, i]) => `<a href="#/search?q=${encodeURIComponent(q)}&t=${k}" class="${k === t ? 'on' : ''}">${icon(i, 15)} ${l}</a>`).join('')}</nav>
        <div id="spBody"></div></main></div>`;
    if (ch) ch.wireChrome(root);
    $('#spF').onsubmit = (e) => { e.preventDefault(); const v = $('#spP').value.trim(); if (!v) return; remember(v); Cos.go('#/search?q=' + encodeURIComponent(v) + '&t=' + t); };
    const body = $('#spBody');
    if (!q) { const r = recent(); body.innerHTML = `<div class="sp-start">${r.length ? `<div class="sp-sec">Recent searches</div><div class="sp-chips">${r.map((x) => `<a href="#/search?q=${encodeURIComponent(x)}">${icon('clock', 13)} ${esc(x)}</a>`).join('')}</div>` : ''}<div class="sp-sec">Try</div><div class="sp-chips">${['overdue invoices', 'Sunrise Hospital', 'What is GST input tax credit?', 'online vs offline UPS', 'quote.pdf'].map((x) => `<a href="#/search?q=${encodeURIComponent(x)}">${icon('search', 13)} ${esc(x)}</a>`).join('')}</div></div>`; setTimeout(() => $('#spP').focus(), 30); return; }
    remember(q);
    const wsAll = workspace(q, t === 'work' ? 50 : 6).filter((x) => x.group !== 'Actions' || t !== 'web');
    const groups = (list) => { const g = {}; list.forEach((x) => { (g[x.group] = g[x.group] || []).push(x); }); return g; };
    const wsHTML = (list, limit) => { const g = groups(list); const keys = Object.keys(g); if (!keys.length) return `<p class="small muted">Nothing in your workspace matches “${esc(q)}”.</p>`; return keys.map((k) => `<div class="sp-wg"><div class="sp-sec">${esc(k)} <span class="muted">${g[k].length}</span></div>${g[k].slice(0, limit || 99).map((x, i) => `<button class="sp-wi" data-k="${esc(k)}" data-n="${i}"><span class="sp-ic">${icon(x.icon || 'arrow-right', 16)}</span><span class="grow" style="min-width:0"><b class="ellipsis">${esc(x.label)}</b><small class="ellipsis">${esc(x.sub || '')}</small></span>${icon('chevron-right', 15)}</button>`).join('')}</div>`).join(''); };
    const wire = (box, list) => { const g = groups(list); $$('[data-k]', box).forEach((b) => b.onclick = () => { const it = g[b.dataset.k][+b.dataset.n]; if (it.run) it.run(); else if (it.go) Cos.go(it.go); }); };
    if (t === 'work') {
      const apps = [...new Set(wsAll.map((x) => x.group))];
      body.innerHTML = `<div class="sp-chips mb-8">${['All'].concat(apps).map((a) => `<a href="#/search?q=${encodeURIComponent(q)}&t=work${a === 'All' ? '' : '&app=' + encodeURIComponent(a)}" class="${(a === 'All' && !app) || a === app ? 'on' : ''}">${esc(a)}</a>`).join('')}</div><div id="spW">${wsHTML(wsAll.filter((x) => !app || x.group === app))}</div>`;
      wire(body, wsAll.filter((x) => !app || x.group === app));
      mailHits(q).then((m) => { if (!m.length || !body.isConnected || (app && app !== 'Mail')) return; const all = wsAll.concat(m).filter((x) => !app || x.group === app); $('#spW', body).innerHTML = wsHTML(all); wire(body, all); });
      return;
    }
    if (t === 'web') {
      body.innerHTML = `<div class="sp-grid one"><section class="card sp-card"><div id="spWeb"><div class="sp-skel"></div><div class="sp-skel s2"></div><div class="sp-skel s3"></div></div></section></div>`;
      web(q).then((w) => { const b = $('#spWeb'); if (b) b.innerHTML = webHTML(w, true); }).catch((e) => { const b = $('#spWeb'); if (b) b.innerHTML = `<p class="small" style="color:var(--danger)">${esc(e.message)}</p>`; });
      return;
    }
    if (t === 'ai') {
      body.innerHTML = `<div class="sp-grid"><section class="card sp-card sp-aicard"><div class="sp-h">${icon('sparkles', 16)} AI answer</div><div id="spAI"></div></section><aside class="card sp-card"><div class="sp-h">${icon('globe', 16)} From the web</div><div id="spWeb"><div class="sp-skel"></div><div class="sp-skel s2"></div></div></aside></div>`;
      web(q).catch(() => null).then((w) => { const b = $('#spWeb'); if (b) b.innerHTML = w ? webHTML(w, false) : '<p class="small muted">Web search is unavailable right now.</p>'; const a = $('#spAI'); if (a) explain(q, w, a); });
      return;
    }
    // All
    const auto = pref('autoai', '1') === '1';
    body.innerHTML = `<div class="sp-grid"><div class="sp-col"><section class="card sp-card sp-aicard"><div class="sp-h">${icon('sparkles', 16)} AI answer</div><div id="spAI">${auto ? '' : `<button class="btn" id="spGo">${icon('sparkles', 15)} Explain “${esc(q)}” with AI</button>`}</div></section>
        <section class="card sp-card"><div class="sp-h">${icon('globe', 16)} Web</div><div id="spWeb"><div class="sp-skel"></div><div class="sp-skel s2"></div><div class="sp-skel s3"></div></div><a class="btn sm ghost mt-8" href="#/search?q=${encodeURIComponent(q)}&t=web">All web results ${icon('arrow-right', 13)}</a></section></div>
      <aside class="card sp-card"><div class="sp-h">${icon('briefcase', 16)} In your workspace</div><div id="spW">${wsHTML(wsAll, 4)}</div>${wsAll.length ? `<a class="btn sm ghost mt-8" href="#/search?q=${encodeURIComponent(q)}&t=work">All workspace results ${icon('arrow-right', 13)}</a>` : ''}</aside></div>`;
    wire(body, wsAll);
    mailHits(q).then((m) => { if (!m.length || !body.isConnected) return; const all = wsAll.concat(m); $('#spW', body).innerHTML = wsHTML(all, 4); wire(body, all); });
    const wp = web(q).catch(() => null);
    wp.then((w) => { const b = $('#spWeb'); if (b) b.innerHTML = w ? webHTML(w, false) : '<p class="small muted">Web search is unavailable right now (no internet on the server?).</p>'; });
    const go = () => { const a = $('#spAI'); if (a) wp.then((w) => explain(q, w, a)); };
    if (auto) go(); else $('#spGo').onclick = go;
  };

  /* ---------------- settings: Settings → Search & web ---------------- */
  Cos.searchSettings = async function (b) {
    b.innerHTML = '<h2>Search & web</h2><p class="muted">Loading…</p>';
    let c = { google: false, cx: '', canEdit: true }; try { if (Cos.server) c = await (await fetch(Cos.base + '/api/search/config', { cache: 'no-store' })).json(); } catch (e) { /* */ }
    b.innerHTML = `<h2>Search & web</h2><p class="muted">Ctrl+K searches everything in Cospeld. The search page can also explain any topic with AI and show web results.</p>
      <div class="card mt-16"><div class="set-row"><div class="grow"><b>Explain with AI automatically</b><p class="small muted">On the results page, write an AI answer straight away (uses your connected AI).</p></div><label class="toggle"><input type="checkbox" id="ssAuto" ${pref('autoai', '1') === '1' ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="grow"><b>Wikipedia language</b><p class="small muted">Used when Google is not connected.</p></div><select class="select" id="ssLang" style="width:auto">${[['en', 'English'], ['hi', 'हिन्दी'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'], ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['mr', 'मराठी'], ['bn', 'বাংলা']].map(([k, l]) => `<option value="${k}" ${pref('lang', 'en') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <h3 class="mt-24">Google results ${c.google ? '<span class="badge g">Connected</span>' : '<span class="badge n">Not connected</span>'}</h3>
      <div class="card mt-8"><ol class="small" style="margin:0 0 12px;padding-left:18px;line-height:1.8"><li>Open <a href="https://programmablesearchengine.google.com/" target="_blank" rel="noopener">programmablesearchengine.google.com</a>, create a search engine and copy its <b>Search engine ID</b>.</li><li>In <a href="https://console.cloud.google.com/apis/library/customsearch.googleapis.com" target="_blank" rel="noopener">Google Cloud Console</a>, enable the <b>Custom Search API</b> and create an <b>API key</b>.</li><li>Paste both below. Google gives a limited number of free searches per day; without a key Cospeld uses Wikipedia and DuckDuckGo.</li></ol>
        <div class="form-grid"><label class="field"><span>Search engine ID (cx)</span><input class="input" id="ssCx" value="${esc(c.cx || '')}"></label><label class="field"><span>API key</span><input class="input" id="ssKey" type="password" placeholder="${c.google ? '•••• saved' : 'AIza…'}"></label></div>
        <div class="row end mt-16" style="gap:8px">${c.google ? '<button class="btn danger" id="ssClr">Disconnect</button>' : ''}<button class="btn primary" id="ssSave" ${c.canEdit && Cos.server ? '' : 'disabled'}>Save</button></div>${!c.canEdit ? '<p class="xs muted mt-8">Search settings are locked on this server — change them on the server computer.</p>' : ''}</div>`;
    $('#ssAuto', b).onchange = (e) => setPref('autoai', e.target.checked ? '1' : '0');
    $('#ssLang', b).onchange = (e) => setPref('lang', e.target.value);
    const save = async (body) => { const r = await fetch(Cos.base + '/api/search/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not save'); Cos.toast(j.google ? 'Google search connected' : 'Saved'); Cos.searchSettings(b); };
    $('#ssSave', b).onclick = () => save({ cx: $('#ssCx', b).value, key: $('#ssKey', b).value }).catch((e) => Cos.toast(e.message, null, 'error'));
    const cl = $('#ssClr', b); if (cl) cl.onclick = () => save({ clear: true }).catch((e) => Cos.toast(e.message, null, 'error'));
  };
})();
