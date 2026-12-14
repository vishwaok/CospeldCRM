/* Assistant — real LLM chat (Claude, ChatGPT, Gemini, Groq, OpenRouter or offline Ollama) through the local server.
   Writes any content: emails, proposals, posts, policies, translations, code, plans — with optional workspace context. */
(function () {
  'use strict';
  const { $, $$, esc, uid } = Cos;
  const M = () => Cos.db.muse;
  const me = () => Cos.user() || { name: 'there', id: '' };

  /* tiny markdown -> HTML */
  function md(src) {
    const blocks = []; let t = String(src || '').replace(/```(\w*)\n?([\s\S]*?)```/g, (m, l, c) => { blocks.push(`<pre class="ai-code"><code>${esc(c.replace(/\n$/, ''))}</code></pre>`); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    t = esc(t);
    const inline = (x) => x.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    const lines = t.split('\n'); let out = '', list = null, tbl = [];
    const flushL = () => { if (list) { out += `</${list}>`; list = null; } };
    const flushT = () => { if (!tbl.length) return; const rows = tbl.filter((r) => !/^\|?\s*:?-{2,}/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()))); out += `<div class="tbl-wrap mt-8"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; tbl = []; };
    for (const ln of lines) {
      if (/^\s*\|.*\|\s*$/.test(ln)) { flushL(); tbl.push(ln.trim()); continue; } flushT();
      let m;
      if ((m = ln.match(/^(#{1,4})\s+(.*)/))) { flushL(); out += `<h${m[1].length + 2}>${inline(m[2])}</h${m[1].length + 2}>`; }
      else if ((m = ln.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { flushL(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; }
      else if ((m = ln.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { flushL(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; }
      else if (!ln.trim()) { flushL(); }
      else { flushL(); out += `<p>${inline(ln)}</p>`; }
    }
    flushL(); flushT();
    return out.replace(/\u0000(\d+)\u0000/g, (m, i) => blocks[+i]).replace(/<p>(<pre[\s\S]*?<\/pre>)<\/p>/g, '$1');
  }
  Cos.md = md;

  function context() {
    const db = Cos.db, co = db.meta.company || {}; const l = db.ledger || {}, o = db.orbit || {};
    const sales = (l.docs || []).filter((d) => d.type === 'sale'); const t = new Date().toISOString().slice(0, 10);
    const due = sales.filter((d) => (d.paid || 0) < d.total);
    return `Business: ${co.name || db.meta.workspace} (${co.state || 'India'}${co.gstin ? ', GSTIN ' + co.gstin : ''}). Today: ${t}. User: ${me().name} (${me().role || ''}).
Sales invoices: ${sales.length}, total ₹${Math.round(sales.reduce((s, d) => s + d.total, 0))}; unpaid ${due.length} worth ₹${Math.round(due.reduce((s, d) => s + d.total - (d.paid || 0), 0))}.
Top items: ${(l.items || []).slice(0, 12).map((i) => `${i.name} ₹${i.price} (stock ${i.stock})`).join('; ')}.
Open deals: ${(o.deals || []).filter((d) => !String(d.stage).startsWith('Closed')).slice(0, 10).map((d) => `${d.name} ₹${d.value || 0} [${d.stage}]`).join('; ')}.
Team: ${db.users.filter((u) => u.active !== false).map((u) => u.name + ' (' + (u.title || u.role) + ')').join(', ')}.
Open work orders: ${((db.roster || {}).work || []).filter((w) => w.status !== 'Done').length}; active deliveries: ${((db.dash || {}).orders || []).filter((x) => !['Delivered', 'Cancelled', 'Failed'].includes(x.status)).length}.`;
  }
  const SYS = (ctxOn) => `You are Assistant, the AI assistant inside Cospeld, a business workspace used in India. Answer anything the user asks — write emails, letters, proposals, quotations text, marketing copy, social posts, policies, SOPs, job descriptions, contracts drafts, translations (Tamil, Hindi and other Indian languages), summaries, plans, budgets, code and explanations. Use clear Markdown (headings, lists, tables). Use ₹ and Indian number formats. Be accurate; say when you are unsure. For legal, tax or medical topics add a short note to verify with a professional.${ctxOn ? '\n\nLive workspace data (use it when relevant):\n' + context() : ''}`;

  Cos.ai = {
    cfg: null,
    async config() { if (!Cos.server) return { provider: '', canEdit: false, offline: true }; try { this.cfg = await (await fetch(Cos.base + '/api/ai/config', { cache: 'no-store' })).json(); } catch (e) { this.cfg = { provider: '' }; } return this.cfg; },
    async chat(messages, opts) { opts = opts || {}; if (Cos.localLLM && Cos.localLLM.active() && !opts.remote) return Cos.localLLM.chat(opts.system || SYS(opts.ctx), messages, { max: Math.min(opts.max || 1024, 1500), onToken: opts.onToken, onStatus: opts.onStatus }); if (!Cos.server) throw new Error('Start Cospeld with the server (start-windows.bat) to use AI.'); const r = await fetch(Cos.base + '/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: opts.system || SYS(opts.ctx), messages, max: opts.max || 3000 }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'AI error'); return j.text; }
  };

  const TEMPLATES = [['mail', 'Email', 'Write a polite follow-up email to a customer about '], ['file-text', 'Proposal', 'Write a professional business proposal for '], ['share-2', 'Social post', 'Write 3 Instagram and LinkedIn posts with hashtags about '], ['book', 'Policy / SOP', 'Write a clear SOP for '], ['users', 'Job description', 'Write a job description for the role of '], ['globe', 'Translate', 'Translate into Tamil and Hindi:\n'], ['pie-chart', 'Budget / plan', 'Create a month-wise plan with a budget table for '], ['code', 'Code / formula', 'Write an Excel formula or code that ']];

  /* answers keep generating when you move to another screen; the open chat view picks them up live */
  const JOBS = {}; let VIEW = null;
  async function chatView(ctx, id) {
    const cfg = await Cos.ai.config(); const loc = Cos.localLLM && Cos.localLLM.active(); if (loc) { cfg.provider = 'local model'; cfg.model = loc; } const m = M(); m.ai = m.ai || [];
    let chat = id ? m.ai.find((c) => c.id === id) : null;
    if (!chat) chat = { id: uid('ai'), title: 'New chat', msgs: [], owner: me().id, ctx: true, created: Date.now(), updated: Date.now() };
    const mine = m.ai.filter((c) => c.owner === me().id && c.msgs.length).sort((a, b) => b.updated - a.updated);
    ctx.el.classList.add('flush');
    ctx.el.innerHTML = `<div class="ai-layout"><aside class="ai-side"><button class="btn primary block" id="anew">${icon('plus', 15)} New chat</button><div class="nav-sec">Recent</div>${mine.map((c) => `<div class="chat-i ${c.id === chat.id ? 'on' : ''}" data-c="${c.id}">${icon('message-circle', 14)}<span class="grow ellipsis">${esc(c.title)}</span><button class="icon-btn sm" data-cd="${c.id}" aria-label="Delete">${icon('x', 12)}</button></div>`).join('') || '<p class="xs muted" style="padding:8px">Your chats appear here.</p>'}</aside>
      <section class="ai-main"><div class="ai-msgs" id="amsgs"></div>
        <div class="ai-comp">${!cfg.provider ? `<div class="card mb-8" style="border-color:var(--warning);padding:12px"><b class="small">AI is not connected yet.</b> <span class="small muted">Download a free model to run on this device, or connect Claude, ChatGPT, Gemini, Jan or Ollama.</span> <a class="btn sm primary" href="#/muse/aisettings">Get a model</a></div>` : ''}
          <div class="row wrap mb-8" style="gap:6px">${TEMPLATES.map(([i, l, p], k) => `<button class="btn sm" data-tp="${k}">${icon(i, 13)} ${l}</button>`).join('')}</div>
          <div class="ai-box"><textarea id="ata" rows="2" placeholder="Ask anything or write any content… (Enter to send, Shift+Enter for new line)"></textarea>
          <div class="row between"><div class="row" style="gap:10px"><label class="row xs" style="gap:6px"><input type="checkbox" id="actx" ${chat.ctx ? 'checked' : ''}> Use my workspace data</label><button class="btn sm ghost" id="afile">${icon('paperclip', 13)} Attach text file</button><button class="btn sm ghost" id="amic">${icon('mic', 13)}</button></div><button class="btn primary" id="asend">${icon('send', 15)} Send</button></div></div>
          <p class="xs muted center mt-4">${cfg.provider ? 'Using ' + esc(cfg.provider) + ' · ' + esc(cfg.model) + '. ' : ''}AI can make mistakes — check important facts and numbers.</p></div></section></div>`;
    const box = $('#amsgs', ctx.el), ta = $('#ata', ctx.el); let attach = '';
    const draw = () => {
      box.innerHTML = chat.msgs.length ? chat.msgs.map((x, i) => x.role === 'user' ? `<div class="ai-msg u"><div class="ai-b">${esc(x.content).replace(/\n/g, '<br>')}</div></div>` : `<div class="ai-msg a"><span class="app-tile t-muse" style="width:28px;height:28px">${icon('sparkles', 14)}</span><div class="ai-b">${md(x.content)}<div class="row wrap mt-8" style="gap:6px"><button class="btn sm ghost" data-cp="${i}">${icon('copy', 12)} Copy</button><button class="btn sm ghost" data-dl="${i}">${icon('download', 12)} Download</button>${Cos.rosterAssign ? `<button class="btn sm ghost" data-as="${i}">${icon('users', 12)} Assign as task</button>` : ''}</div></div></div>`).join('')
        : `<div class="center" style="padding:48px 16px"><span class="app-tile t-muse" style="width:56px;height:56px">${icon('sparkles', 26)}</span><h2 class="mt-16">What should we write or solve, ${esc(me().name.split(' ')[0])}?</h2><p class="muted">Emails, proposals, posts, translations, SOPs, plans, code — anything. Pick a template below or just type.</p></div>`;
      const job = JOBS[chat.id];
      if (job) box.insertAdjacentHTML('beforeend', `<div class="ai-msg a" id="atyp"><span class="app-tile t-muse" style="width:28px;height:28px">${icon('sparkles', 14)}</span><div class="ai-b ${job.text ? '' : 'muted small'}">${job.text ? md(job.text) : esc(job.status || 'Thinking…')}</div></div>`);
      const sb = $('#asend', ctx.el); if (sb) sb.disabled = !!job;
      box.scrollTop = box.scrollHeight;
      $$('[data-cp]', box).forEach((b) => b.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(chat.msgs[+b.dataset.cp].content); Cos.toast('Copied'); });
      $$('[data-dl]', box).forEach((b) => b.onclick = () => Cos.download(new Blob([chat.msgs[+b.dataset.dl].content], { type: 'text/markdown' }), (chat.title || 'muse').replace(/[^\w ]+/g, '').slice(0, 40) + '.md'));
      $$('[data-as]', box).forEach((b) => b.onclick = () => { const c = chat.msgs[+b.dataset.as].content; Cos.rosterAssign({ title: chat.title.slice(0, 80), desc: c.slice(0, 2000), steps: (c.match(/^\s*(?:\d+[.)]|[-*])\s+(.+)$/gm) || []).slice(0, 12).map((x) => x.replace(/^\s*(?:\d+[.)]|[-*])\s+/, '').replace(/\*\*/g, '')), kind: 'Work' }); });
    };
    const send = async () => {
      let text = ta.value.trim(); if (!text || JOBS[chat.id]) return; if (attach) { text += '\n\n--- Attached file ---\n' + attach; attach = ''; $('#afile', ctx.el).innerHTML = `${icon('paperclip', 13)} Attach text file`; }
      ta.value = ''; chat.ctx = $('#actx', ctx.el).checked; chat.msgs.push({ role: 'user', content: text }); if (chat.title === 'New chat') chat.title = text.slice(0, 50);
      if (!m.ai.includes(chat)) { m.ai.unshift(chat); history.replaceState(null, '', '#/muse/ai/' + chat.id); }
      const cid = chat.id; const job = JOBS[cid] = { text: '', status: 'Thinking…' }; draw();
      const short = (chat.title || 'chat').slice(0, 40);
      Cos.bg && Cos.bg.set('ai:' + cid, { icon: 'sparkles', label: 'Assistant is writing', sub: short, go: '#/muse/ai/' + cid });
      const live = () => (VIEW && VIEW.id === cid && VIEW.box.isConnected ? VIEW : null);
      const paint = () => { const v = live(); if (!v) return; const l = $('#atyp .ai-b', v.box); if (!l) return v.draw(); if (job.text) { l.classList.remove('muted', 'small'); l.innerHTML = md(job.text); } else l.textContent = job.status; v.box.scrollTop = v.box.scrollHeight; };
      let out = null, err = null;
      try { out = await Cos.ai.chat(chat.msgs.slice(-20), { ctx: chat.ctx, onStatus: (x) => { job.status = x; paint(); }, onToken: (x) => { job.text = x; paint(); } }); }
      catch (e) { err = e; }
      const c = (M().ai || []).find((x) => x.id === cid) || chat;
      c.msgs.push({ role: 'assistant', content: err ? '**Could not get an answer:** ' + err.message : (out || job.text || '(no answer)') });
      c.updated = Date.now(); delete JOBS[cid]; Cos.bg && Cos.bg.done('ai:' + cid); Cos.save();
      const v = live(); if (v) { v.chat = c; v.draw(); } else Cos.notify({ icon: 'sparkles', title: err ? 'Assistant could not answer' : 'Assistant answered: ' + short, body: err ? err.message : 'Open the chat to read it.', go: '#/muse/ai/' + cid, app: 'muse' });
    };
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
    $('#asend', ctx.el).onclick = send;
    $$('[data-tp]', ctx.el).forEach((b) => b.onclick = () => { ta.value = TEMPLATES[+b.dataset.tp][2]; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); });
    $('#anew', ctx.el).onclick = () => Cos.go('#/muse/ai/new' + Date.now());
    $$('[data-c]', ctx.el).forEach((el) => el.onclick = (e) => { if (!e.target.closest('[data-cd]')) Cos.go('#/muse/ai/' + el.dataset.c); });
    $$('[data-cd]', ctx.el).forEach((b) => b.onclick = () => { m.ai = m.ai.filter((c) => c.id !== b.dataset.cd); Cos.save(); Cos.go('#/muse/ai'); });
    $('#afile', ctx.el).onclick = async () => { const f = await Cos.pickFile('.txt,.csv,.md,.json,.html,.xml'); if (!f) return; attach = (await f.text()).slice(0, 50000); $('#afile', ctx.el).innerHTML = `${icon('paperclip', 13)} ${esc(f.name)}`; };
    $('#amic', ctx.el).onclick = () => { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return Cos.toast('Voice input needs Chrome or Edge', null, 'error'); const r = new SR(); r.lang = 'en-IN'; r.onresult = (e) => { ta.value += (ta.value ? ' ' : '') + e.results[0][0].transcript; }; r.start(); Cos.toast('Listening…', 'mic'); };
    VIEW = { id: chat.id, box, get chat() { return chat; }, set chat(v) { chat = v; }, draw: () => draw() };
    Cos.cleanup = () => { ctx.el.classList.remove('flush'); VIEW = null; };
    draw(); setTimeout(() => ta.focus(), 50);
  }

  async function settingsView(ctx) {
    const c = await Cos.ai.config();
    const P = [['anthropic', 'Claude (Anthropic)', 'console.anthropic.com → API keys'], ['openai', 'ChatGPT (OpenAI)', 'platform.openai.com → API keys'], ['gemini', 'Gemini (Google)', 'aistudio.google.com → Get API key'], ['groq', 'Groq (fast, free tier)', 'console.groq.com → API keys'], ['openrouter', 'OpenRouter (many models)', 'openrouter.ai → Keys'], ['ollama', 'Ollama — free, offline on this PC', 'Install from ollama.com, then run: ollama pull llama3.1'], ['jan', 'Jan — local server on this PC', 'In Jan: Settings → Local API Server → Start (port 1337). Pick a model below.'], ['lmstudio', 'LM Studio — local server', 'In LM Studio: Developer → Start server (port 1234).'], ['custom', 'Other OpenAI-compatible server', 'Base URL ending in /v1']];
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Connect AI</h1><p>Assistant uses the AI model you choose. The key is stored only on this computer (in the hidden data folder) and never sent to phones or other browsers.</p></div></div>
      ${!c.canEdit ? `<div class="card">${c.offline ? 'Start Cospeld with start-windows.bat to use AI.' : 'AI settings can only be changed on the main computer running Cospeld.'}</div>` : `<div class="card" style="max-width:720px"><div class="col" style="gap:14px">
        <label class="field"><span>Provider</span><select class="select" id="pv">${P.map(([k, l]) => `<option value="${k}" ${c.provider === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><p class="xs muted" id="ph"></p>
        <label class="field"><span>Model</span><div class="row" style="gap:6px"><input class="input grow" id="pm" list="pml" value="${esc(c.model || '')}"><datalist id="pml"></datalist><button class="btn" id="plm" type="button">${icon('refresh-cw', 14)} List models</button></div></label>
        <label class="field" id="pkw"><span>API key</span><input class="input" type="password" id="pk" placeholder="${c.hasKey ? '•••• saved — leave blank to keep' : 'Paste your key'}"></label>
        <label class="field" id="puw"><span>Server URL</span><input class="input" id="pu" value="${esc(c.url || '')}" placeholder="http://127.0.0.1:11434"></label>
        <div class="row" style="gap:8px"><button class="btn primary" id="ps">Save</button><button class="btn" id="pt">${icon('zap', 14)} Save & test</button><span class="small" id="pr"></span></div></div></div>`}`;
    const lh = document.createElement('div'); ctx.el.appendChild(lh); if (Cos.localLLMCard) Cos.localLLMCard(lh);
    if (!c.canEdit) return;
    const sync = () => { const k = $('#pv').value; const d = (c.defaults || {})[k] || ''; $('#ph').textContent = (P.find((x) => x[0] === k) || [])[2] || ''; if (!$('#pm').value || Object.values(c.defaults || {}).includes($('#pm').value)) $('#pm').value = d; $('#pkw').style.display = k === 'ollama' ? 'none' : ''; $('#puw').style.display = ['ollama', 'custom', 'jan', 'lmstudio'].includes(k) ? '' : 'none'; $('#pkw').style.display = ['ollama', 'jan', 'lmstudio'].includes(k) ? 'none' : ''; };
    $('#pv').onchange = sync; sync();
    $('#plm').onclick = async () => { try { await save(); const j = await (await fetch(Cos.base + '/api/ai/models')).json(); if (j.error) throw new Error(j.error); $('#pml').innerHTML = j.models.map((x) => `<option value="${esc(x)}">`).join(''); if (j.models[0] && !$('#pm').value) $('#pm').value = j.models[0]; Cos.toast(j.models.length + ' models found'); } catch (e) { Cos.toast(e.message, null, 'error'); } };
    const save = async () => { const body = { provider: $('#pv').value, model: $('#pm').value.trim(), url: $('#pu').value.trim() }; const k = $('#pk').value.trim(); body.key = k ? k : '••••'; const r = await fetch(Cos.base + '/api/ai/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error((await r.json()).error); };
    $('#ps').onclick = async () => { try { await save(); Cos.toast('AI connection saved'); } catch (e) { Cos.toast(e.message, null, 'error'); } };
    $('#pt').onclick = async () => { $('#pr').textContent = 'Testing…'; try { await save(); const t = await Cos.ai.chat([{ role: 'user', content: 'Reply with: Assistant is connected.' }], { system: 'Be brief.', max: 30 }); $('#pr').innerHTML = `<span style="color:var(--success)">${icon('check-circle', 13)} ${esc(t.slice(0, 80))}</span>`; } catch (e) { $('#pr').innerHTML = `<span style="color:var(--danger)">${esc(e.message)}</span>`; } };
  }

  /* AI-powered ideas from the Idea Studio parameter bundle */
  Cos.museAIIdeas = async function (P) {
    const prompt = `Generate ${P.count || 6} distinct, practical, high-impact ideas.
Industry: ${P.industry}. My role: ${P.profession}. Stage: ${P.stage}. Market: ${P.market}. Customers: ${P.cust}. Team size: ${P.team}. Budget: ${P.budget}. Timeframe: ${P.time}. Risk appetite: ${P.risk}. Goals: ${(P.goals || []).join(', ')}. Channels: ${(P.channels || []).join(', ')}. Creativity: ${P.creativity}%.${P.focus ? ' Focus: ' + P.focus + '.' : ''}
Return ONLY JSON: an array of objects with keys "title", "pattern" (2-3 words), "text" (2 sentences), "steps" (array of ${P.depth === 'Detailed' ? 6 : 4} short steps), "cost" (₹ range), "weeks" (e.g. "2–4 weeks"), "impact" (1-5), "effort" (1-5), "risk" (0-3), "fit" (0-100), "kpis" (array of 3).`;
    const out = await Cos.ai.chat([{ role: 'user', content: prompt }], { ctx: true, max: 4000 });
    const j = JSON.parse((out.match(/\[[\s\S]*\]/) || ['[]'])[0]);
    return j.map((x, i) => ({ id: 'ai-' + Date.now().toString(36) + i, pattern: x.pattern || 'AI idea', title: x.title, text: x.text, steps: x.steps || [], cost: x.cost || '—', weeks: x.weeks || '—', impact: Math.max(1, Math.min(5, +x.impact || 3)), effort: Math.max(1, Math.min(5, +x.effort || 3)), risk: Math.max(0, Math.min(3, +x.risk || 1)), fit: Math.max(0, Math.min(99, +x.fit || 70)), kpis: x.kpis || [], lens: 'Generated by AI for your parameters', profession: P.profession, industry: P.industry, why: ['AI'], goals: P.goals }));
  };

  Cos.museAI = { chatView, settingsView };
})();
