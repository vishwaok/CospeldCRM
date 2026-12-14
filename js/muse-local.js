/* Assistant Local — run a GGUF model file directly in the browser (like Jan / LM Studio), fully offline after the first load.
   Uses wllama (llama.cpp compiled to WebAssembly). Models are kept in this browser (IndexedDB) so you pick them once. */
(function () {
  'use strict';
  const { $, $$, esc } = Cos;
  const LS = 'cos.llm.local';
  const HF = (repo, file) => `https://huggingface.co/${repo}/resolve/main/${file}`;
  /* [name, use, size MB, url] — small instruct models that run well in a browser */
  const SUGGEST = [
    ['Qwen 2.5 · 0.5B', 'Fastest · simple chat', 400, HF('bartowski/Qwen2.5-0.5B-Instruct-GGUF', 'Qwen2.5-0.5B-Instruct-Q4_K_M.gguf')],
    ['Qwen 2.5 · 1.5B', 'Good all-rounder · Indian languages', 990, HF('bartowski/Qwen2.5-1.5B-Instruct-GGUF', 'Qwen2.5-1.5B-Instruct-Q4_K_M.gguf')],
    ['Qwen 2.5 · 3B', 'Better writing quality', 1930, HF('bartowski/Qwen2.5-3B-Instruct-GGUF', 'Qwen2.5-3B-Instruct-Q4_K_M.gguf')],
    ['Llama 3.2 · 1B', 'Meta · quick answers', 810, HF('bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q4_K_M.gguf')],
    ['Llama 3.2 · 3B', 'Meta · best quality here', 2020, HF('bartowski/Llama-3.2-3B-Instruct-GGUF', 'Llama-3.2-3B-Instruct-Q4_K_M.gguf')],
    ['Gemma 2 · 2B', 'Google · emails & summaries', 1710, HF('bartowski/gemma-2-2b-it-GGUF', 'gemma-2-2b-it-Q4_K_M.gguf')],
    ['SmolLM2 · 1.7B', 'Hugging Face · light & fast', 1060, HF('bartowski/SmolLM2-1.7B-Instruct-GGUF', 'SmolLM2-1.7B-Instruct-Q4_K_M.gguf')],
    ['DeepSeek R1 Distill · 1.5B', 'Step-by-step thinking', 1120, HF('bartowski/DeepSeek-R1-Distill-Qwen-1.5B-GGUF', 'DeepSeek-R1-Distill-Qwen-1.5B-Q4_K_M.gguf')],
    ['Qwen 2.5 Coder · 1.5B', 'Code, formulas, scripts', 990, HF('bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF', 'Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf')]
  ];
  const SOURCES = ['vendor/wllama/esm/index.js', 'https://cdn.jsdelivr.net/npm/@wllama/wllama@2/esm/index.js'];
  let mod = null, inst = null, loadedKey = null;
  /* A browser (WebAssembly) can hold one model file of at most 2 GB. Bigger models (7B, 14B, 27B…) must run in
     Ollama, Jan or LM Studio on the computer and be connected under Connect AI. */
  const MAX_BYTES = 2147483647;
  const tooBig = (n) => n > MAX_BYTES;
  const BIG_MSG = (n) => 'This model is ' + (n / 1073741824).toFixed(1) + ' GB. A browser can run models up to 2 GB (about 0.5B–3B, Q4_K_M). For bigger models install Jan, LM Studio or Ollama on this PC and choose it under Connect AI.';
  const friendly = (e) => { const m = String((e && e.message) || e || ''); if (/typed array|array buffer|out of memory|memory access|allocation|RangeError/i.test(m)) return new Error('The model is too large for this browser\'s memory. Use a smaller model (under 2 GB) or run it in Jan / LM Studio / Ollama.'); return e instanceof Error ? e : new Error(m); };
  let queue = Promise.resolve();
  /* background downloads survive moving to other screens */
  const jobs = {};
  const emit = () => { try { window.dispatchEvent(new CustomEvent('cos-llm-jobs')); } catch (e) { /* */ } };

  const state = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
  const setState = (s) => { try { localStorage.setItem(LS, JSON.stringify(Object.assign(state(), s))); } catch (e) { /* */ } };
  const list = () => state().models || [];

  async function lib() {
    if (mod) return mod;
    let lastErr;
    for (const src of SOURCES) {
      try { const url = new URL(src, location.href).href; const m = await import(url); const base = url.replace(/index\.js$/, ''); mod = { m, paths: { 'single-thread/wllama.wasm': base + 'single-thread/wllama.wasm', 'multi-thread/wllama.wasm': base + 'multi-thread/wllama.wasm' } }; return mod; } catch (e) { lastErr = e; }
    }
    throw new Error('Could not load the local AI engine. Connect to the internet once, or copy wllama into public/vendor/wllama (see README). ' + (lastErr ? lastErr.message : ''));
  }
  async function engine(key, onProg) {
    if (inst && loadedKey === key) return inst;
    const { m, paths } = await lib();
    if (inst) { try { await inst.exit(); } catch (e) { /* */ } inst = null; }
    const w = new m.Wllama(paths, { suppressNativeLog: true });
    const blob = await Cos.idb.get('files', 'llm:' + key); if (!blob) throw new Error('Model file not found on this device. Add it again in Connect AI.');
    if (tooBig(blob.size)) throw new Error(BIG_MSG(blob.size));
    onProg && onProg('Loading model into memory…');
    try { await w.loadModel([blob], { n_ctx: 4096 }); } catch (e) { try { await w.exit(); } catch (x) { /* */ } throw friendly(e); }
    inst = w; loadedKey = key; return w;
  }

  Cos.localLLM = {
    SUGGEST, list, state,
    active() { const s = state(); return s.use && s.active && list().some((x) => x.key === s.active) ? s.active : null; },
    async addFile(file) {
      if (!/\.gguf$/i.test(file.name)) throw new Error('Pick a .gguf model file (the format Jan, LM Studio and Ollama use).');
      if (tooBig(file.size)) throw new Error(BIG_MSG(file.size));
      const key = file.name.replace(/[^\w.-]+/g, '_'); await Cos.idb.set('files', 'llm:' + key, file);
      const models = list().filter((x) => x.key !== key).concat([{ key, name: file.name, size: file.size, added: Date.now() }]); setState({ models, active: key, use: true }); return key;
    },
    async addUrl(url, name, onProg) {
      const r = await fetch(url); if (!r.ok) throw new Error('Download failed (' + r.status + '). Check the link or pick a file instead.');
      const total = +r.headers.get('content-length') || 0; if (tooBig(total)) { try { r.body.cancel(); } catch (e) { /* */ } throw new Error(BIG_MSG(total)); } const reader = r.body.getReader(); const parts = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (tooBig(got)) { try { reader.cancel(); } catch (e) { /* */ } throw new Error(BIG_MSG(got)); } onProg && onProg(total ? Math.round((got / total) * 100) + '% · ' + (got / 1048576).toFixed(0) + ' MB' : (got / 1048576).toFixed(0) + ' MB'); }
      const file = new File(parts, name || url.split('/').pop().split('?')[0], { type: 'application/octet-stream' });
      return this.addFile(file);
    },
    jobs, MAX_BYTES,
    download(url, name) {
      if (jobs[url]) return jobs[url].p; const nm = name || decodeURIComponent(url.split('/').pop().split('?')[0]);
      const j = jobs[url] = { url, name: nm, pct: 0, text: 'Starting…' }; emit();
      Cos.bg && Cos.bg.set('dl:' + url, { icon: 'download', label: 'Downloading ' + nm, sub: 'Starting…', pct: 0, go: '#/muse/aisettings' });
      let last = 0;
      j.p = this.addUrl(url, nm, (t) => { j.text = t; j.pct = parseInt(t) || 0; if (Date.now() - last > 500) { last = Date.now(); emit(); Cos.bg && Cos.bg.set('dl:' + url, { icon: 'download', label: 'Downloading ' + nm, sub: t, pct: j.pct, go: '#/muse/aisettings' }); } })
        .then((k) => { Cos.toast(nm + ' is ready — AI Chat now uses it', 'check-circle'); return k; })
        .catch((e) => { Cos.toast(e.message, null, 'error'); })
        .finally(() => { delete jobs[url]; Cos.bg && Cos.bg.done('dl:' + url); emit(); });
      return j.p;
    },
    async remove(key) { await Cos.idb.del('files', 'llm:' + key); const s = state(); setState({ models: list().filter((x) => x.key !== key), active: s.active === key ? null : s.active }); if (loadedKey === key) { try { await inst.exit(); } catch (e) { /* */ } inst = null; loadedKey = null; } },
    chat(system, messages, opts) { const run = () => this._chat(system, messages, opts); const p = queue.then(run, run); queue = p.catch(() => {}); return p; },
    async _chat(system, messages, opts) {
      opts = opts || {}; const key = opts.key || this.active(); if (!key) throw new Error('No local model selected');
      const w = await engine(key, opts.onStatus);
      try { return await this._run(w, system, messages, opts); } catch (e) { throw friendly(e); }
    },
    async _run(w, system, messages, opts) {
      const msgs = [{ role: 'system', content: system }].concat(messages.slice(-10));
      const cfg = { nPredict: opts.max || 768, sampling: { temp: 0.7, top_p: 0.9 }, onNewToken: (t, p, text) => opts.onToken && opts.onToken(text) };
      if (typeof w.createChatCompletion === 'function') return w.createChatCompletion(msgs, cfg);
      const prompt = typeof w.formatChat === 'function' ? await w.formatChat(msgs, true) : msgs.map((x) => x.role + ': ' + x.content).join('\n') + '\nassistant:';
      return w.createCompletion(prompt, cfg);
    }
  };

  /* Hugging Face search for any GGUF model */
  async function hfSearch(q) {
    const r = await fetch('https://huggingface.co/api/models?filter=gguf&sort=downloads&limit=12&search=' + encodeURIComponent(q)); if (!r.ok) throw new Error('Search failed');
    return (await r.json()).map((x) => x.id || x.modelId);
  }
  async function hfFiles(repo) {
    const r = await fetch('https://huggingface.co/api/models/' + repo + '/tree/main'); if (!r.ok) throw new Error('Could not list files');
    return (await r.json()).filter((f) => /\.gguf$/i.test(f.path)).map((f) => ({ path: f.path, size: (f.lfs && f.lfs.size) || f.size || 0 })).sort((a, b) => a.size - b.size);
  }

  /* settings card used by Assistant → Connect AI (and AI Chat when nothing is connected) */
  Cos.localLLMCard = function (host) {
    const dl = new Proxy({}, { get: (t, k) => (jobs[k] ? jobs[k].text : undefined), set: () => true, deleteProperty: () => true });
    const draw = () => {
      const s = state(), ms = list(); const have = new Set(ms.map((x) => x.key));
      host.innerHTML = `<div class="card mt-16"><div class="card-h"><h3>${icon('hard-drive', 17)} Models on this device</h3><label class="row small" style="gap:8px">Use for AI Chat <input type="checkbox" id="llU" ${s.use ? 'checked' : ''}></label></div>
        <p class="small muted">Download a model once and it runs inside this browser — offline, private, no API key. You can also pick a <b>.gguf</b> file you already have (Jan, LM Studio, Ollama).</p>
        <div class="col mt-8" style="gap:6px">${ms.map((x) => `<div class="list-i"><input type="radio" name="llA" value="${esc(x.key)}" ${s.active === x.key ? 'checked' : ''} aria-label="Use ${esc(x.name)}"><div class="grow"><b class="small">${esc(x.name)}</b><div class="xs muted">${(x.size / 1048576).toFixed(0)} MB${s.active === x.key ? ' · active' : ''}${tooBig(x.size) ? ' · <span style="color:var(--danger)">too large for the browser — remove it and use Jan / LM Studio / Ollama</span>' : ''}</div></div><button class="btn sm" data-llt="${esc(x.key)}">${icon('zap', 13)} Test</button><button class="btn sm danger" data-lld="${esc(x.key)}" aria-label="Remove">${icon('trash-2', 13)}</button></div>`).join('') || '<p class="small muted">No models yet — download one below.</p>'}</div>
        <div class="row mt-8" style="gap:8px"><button class="btn" id="llF">${icon('folder', 15)} Pick .gguf file</button></div><p class="small mt-8" id="llP"></p></div>
      <div class="card mt-16"><div class="card-h"><h3>${icon('download', 17)} Download models</h3></div>
        <div class="llm-grid">${SUGGEST.map(([n, use, mb, url]) => { const key = url.split('/').pop(); const got = have.has(key); return `<div class="llm-c"><b class="small">${esc(n)}</b><span class="xs muted">${esc(use)}</span><span class="xs">${mb >= 1000 ? (mb / 1024).toFixed(1) + ' GB' : mb + ' MB'}</span>${dl[url] ? `<div class="llm-bar"><i style="width:${parseInt(dl[url]) || 3}%"></i></div><span class="xs muted">${esc(dl[url])}</span>` : got ? `<span class="badge g">${icon('check', 11)} Downloaded</span>` : `<button class="btn sm primary" data-dlu="${esc(url)}">${icon('download', 13)} Download</button>`}</div>`; }).join('')}</div>
        <div class="label mt-16">Find other models on Hugging Face</div><div class="row mt-8" style="gap:6px"><input class="input grow" id="hfq" placeholder="e.g. qwen 1.5b, tamil, mistral, phi"><button class="btn" id="hfs">${icon('search', 14)} Search</button></div><div id="hfr" class="col mt-8" style="gap:6px"></div>
        <div class="row mt-8" style="gap:6px"><input class="input grow" id="llUrl" placeholder="…or paste any direct .gguf link"><button class="btn" id="llD">${icon('download', 15)} Download</button></div>
        <p class="xs muted mt-8">Tip: pick “Q4_K_M” files under ~2.5 GB. Larger models need more RAM and may not load in a browser.</p></div>`;
      const P = $('#llP', host);
      $('#llU', host).onchange = (e) => { setState({ use: e.target.checked }); Cos.toast(e.target.checked ? 'AI Chat will use the local model' : 'AI Chat will use the connected service'); };
      $$('[name="llA"]', host).forEach((r) => r.onchange = () => { setState({ active: r.value, use: true }); draw(); });
      $$('[data-lld]', host).forEach((b) => b.onclick = async () => { if (await Cos.confirm('Remove this model?', 'The file is deleted from this browser only.')) { await Cos.localLLM.remove(b.dataset.lld); draw(); } });
      $$('[data-llt]', host).forEach((b) => b.onclick = async () => { P.textContent = 'Starting engine…'; try { const t = await Cos.localLLM.chat('Be brief.', [{ role: 'user', content: 'Say hello in one short sentence.' }], { key: b.dataset.llt, max: 40, onStatus: (x) => (P.textContent = x), onToken: (x) => (P.textContent = x) }); P.innerHTML = `<span style="color:var(--success)">${icon('check-circle', 13)} ${esc(t.slice(0, 120))}</span>`; } catch (e) { P.innerHTML = `<span style="color:var(--danger)">${esc(e.message)}</span>`; } });
      $('#llF', host).onclick = async () => { const f = await Cos.pickFile('.gguf'); if (!f) return; P.textContent = 'Saving ' + f.name + '…'; try { await Cos.localLLM.addFile(f); Cos.toast('Model added'); draw(); } catch (e) { P.innerHTML = `<span style="color:var(--danger)">${esc(e.message)}</span>`; } };
      const start = (url, name) => { if (jobs[url]) return; Cos.localLLM.download(url, name); draw(); };
      $$('[data-dlu]', host).forEach((b) => b.onclick = () => start(b.dataset.dlu));
      $('#llD', host).onclick = () => { const u = $('#llUrl', host).value.trim(); if (u) start(u); };
      $('#hfs', host).onclick = async () => { const q = $('#hfq', host).value.trim(); if (!q) return; const R = $('#hfr', host); R.innerHTML = '<span class="xs muted">Searching…</span>'; try { const repos = await hfSearch(q); R.innerHTML = repos.map((r) => `<div><button class="btn sm" style="justify-content:flex-start;width:100%" data-repo="${esc(r)}">${icon('box', 13)} ${esc(r)}</button><div class="col" style="gap:4px;margin:4px 0 0 18px" data-files="${esc(r)}"></div></div>`).join('') || '<span class="xs muted">No GGUF models found.</span>';
        $$('[data-repo]', R).forEach((b) => b.onclick = async () => { const box = R.querySelector(`[data-files="${CSS.escape(b.dataset.repo)}"]`); box.innerHTML = '<span class="xs muted">Loading files…</span>'; try { const fs = await hfFiles(b.dataset.repo); box.innerHTML = fs.slice(0, 14).map((f) => `<div class="row small" style="gap:6px"><span class="grow ellipsis mono xs">${esc(f.path)}</span><span class="xs muted">${f.size ? (f.size / 1073741824).toFixed(2) + ' GB' : ''}</span><button class="btn sm" data-get="${esc('https://huggingface.co/' + b.dataset.repo + '/resolve/main/' + f.path)}" ${tooBig(f.size) ? 'disabled title="Over 2 GB — too large to run in a browser. Use Jan, LM Studio or Ollama."' : ''}>${icon('download', 12)}</button>${tooBig(f.size) ? '<span class="xs muted">too large</span>' : ''}</div>`).join('') || '<span class="xs muted">No .gguf files in this repo.</span>'; $$('[data-get]', box).forEach((g) => g.onclick = () => start(g.dataset.get)); } catch (e) { box.innerHTML = `<span class="xs" style="color:var(--danger)">${esc(e.message)}</span>`; } }); } catch (e) { R.innerHTML = `<span class="xs" style="color:var(--danger)">${esc(e.message)} — needs internet.</span>`; } };
      $('#hfq', host).onkeydown = (e) => { if (e.key === 'Enter') $('#hfs', host).click(); };
    };
    const onJobs = () => { if (!host.isConnected) { window.removeEventListener('cos-llm-jobs', onJobs); return; } if (!host.contains(document.activeElement) || document.activeElement === document.body) draw(); };
    window.addEventListener('cos-llm-jobs', onJobs);
    draw();
  };
})();
