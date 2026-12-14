/* Mail — Cospeld mail. Team mail works out of the box (name@team.local); connect Gmail, Zoho, Outlook,
   Yahoo or any company mailbox (IMAP + SMTP) to send and receive real email. Rich text, attachments from the
   computer or Files, drafts, threads, stars, archive, AI writing and summaries, and "turn into ticket". */
(function () {
  'use strict';
  const { $, $$, esc, uid, avatar, ago } = Cos;
  const me = () => Cos.user() || {};
  const API = (p) => Cos.base + '/api/mail/' + p;
  const getJ = async (p) => { const r = await fetch(API(p), { cache: 'no-store' }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Mail server unavailable'); return j; };
  const postJ = async (p, b) => { const r = await fetch(API(p), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ u: me().id }, b)) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Mail server unavailable'); return j; };
  const size = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : (b || 0) + ' B');
  const when = (t) => { const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); if (d.getFullYear() === n.getFullYear()) return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }); };
  const full = (t) => new Date(t).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const nameOf = (a) => (a ? a.name || a.email.split('@')[0] : '');
  const FOLDERS = [['inbox', 'Inbox', 'inbox'], ['starred', 'Starred', 'star'], ['sent', 'Sent', 'send'], ['drafts', 'Drafts', 'file-text'], ['archive', 'Archive', 'archive'], ['spam', 'Spam', 'alert-octagon'], ['trash', 'Bin', 'trash-2']];
  const PRESETS = {
    gmail: { label: 'Gmail / Google Workspace', imapHost: 'imap.gmail.com', imapPort: 993, imapSecurity: 'ssl', smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpSecurity: 'ssl', help: 'Turn on 2-Step Verification, then create an <b>App password</b> at myaccount.google.com → Security → App passwords, and paste it below (not your normal password).' },
    zohoin: { label: 'Zoho Mail (India — zoho.in)', imapHost: 'imap.zoho.in', imapPort: 993, imapSecurity: 'ssl', smtpHost: 'smtp.zoho.in', smtpPort: 465, smtpSecurity: 'ssl', help: 'In Zoho Mail → Settings → Mail accounts → IMAP access, enable IMAP. With 2-factor on, create an application-specific password.' },
    zoho: { label: 'Zoho Mail (Global — zoho.com)', imapHost: 'imap.zoho.com', imapPort: 993, imapSecurity: 'ssl', smtpHost: 'smtp.zoho.com', smtpPort: 465, smtpSecurity: 'ssl', help: 'Enable IMAP access in Zoho Mail settings; use an application-specific password if 2-factor is on.' },
    outlook: { label: 'Outlook / Microsoft 365', imapHost: 'outlook.office365.com', imapPort: 993, imapSecurity: 'ssl', smtpHost: 'smtp.office365.com', smtpPort: 587, smtpSecurity: 'starttls', help: 'Your Microsoft 365 admin must allow IMAP and “Authenticated SMTP” for this mailbox. Some organisations block password sign-in.' },
    yahoo: { label: 'Yahoo Mail', imapHost: 'imap.mail.yahoo.com', imapPort: 993, imapSecurity: 'ssl', smtpHost: 'smtp.mail.yahoo.com', smtpPort: 465, smtpSecurity: 'ssl', help: 'Create an app password in Yahoo Account Security.' },
    hostinger: { label: 'Hostinger business email', imapHost: 'imap.hostinger.com', imapPort: 993, imapSecurity: 'ssl', smtpHost: 'smtp.hostinger.com', smtpPort: 465, smtpSecurity: 'ssl', help: 'Use the email password set in hPanel.' },
    custom: { label: 'Other (company / cPanel / GoDaddy)', imapHost: '', imapPort: 993, imapSecurity: 'ssl', smtpHost: '', smtpPort: 465, smtpSecurity: 'ssl', help: 'Ask your email provider for IMAP and SMTP server names. Usually mail.yourdomain.com.' }
  };

  /* ---------------- shared state ---------------- */
  const P = Cos.postbox = { accounts: [], internal: '', counts: { inbox: 0 }, cache: {}, newest: null, loaded: false };
  P.loadAccounts = async () => { const j = await getJ('accounts?u=' + encodeURIComponent(me().id)); P.accounts = j.accounts || []; P.internal = j.internal || ''; P.loaded = true; return P.accounts; };
  P.list = async (folder, q, acct) => { const j = await getJ('list?u=' + encodeURIComponent(me().id) + '&folder=' + encodeURIComponent(folder || 'inbox') + (q ? '&q=' + encodeURIComponent(q) : '') + (acct ? '&acct=' + encodeURIComponent(acct) : '')); P.counts = j.counts || P.counts; if (!q) P.cache[folder] = j.items; badge(); return j; };
  function badge() { const n = P.counts.inbox || 0; $$('.rail-i[href="#/postbox"]').forEach((el) => { if (n) el.setAttribute('data-count', n > 99 ? '99+' : n); else el.removeAttribute('data-count'); }); const b = $('[data-badge="postbox:inbox"]'); if (b) { b.textContent = n || ''; b.style.display = n ? '' : 'none'; } }
  async function poll(first) {
    if (!Cos.server || !Cos.user || !Cos.user() || ['driver', 'sales'].includes(me().role)) return;
    try { const j = await P.list('inbox'); const top = (j.items || []).find((m) => !m.read); if (!first && top && top.id !== P.newest && !(location.hash.startsWith('#/postbox'))) { Cos.toast('New mail from ' + nameOf(top.from) + ': ' + top.subject, 'mail'); } P.newest = top ? top.id : P.newest; } catch (e) { /* offline */ }
  }
  setTimeout(() => poll(true), 2500); setInterval(() => poll(false), 60000);

  /* ---------------- address book ---------------- */
  function contacts() {
    const out = []; const seen = new Set(); const add = (name, email, kind) => { email = String(email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+$/.test(email) || seen.has(email)) return; seen.add(email); out.push({ name: name || '', email, kind }); };
    (Cos.db.users || []).filter((u) => u.active !== false && u.id !== me().id).forEach((u) => add(u.name, u.email && /@/.test(u.email) ? u.email : (u.username || u.id).toLowerCase() + '@team.local', 'Team'));
    ((Cos.db.orbit || {}).contacts || []).forEach((c) => add((c.first || '') + ' ' + (c.last || ''), c.email, 'Contact'));
    ((Cos.db.orbit || {}).leads || []).forEach((c) => add((c.first || '') + ' ' + (c.last || ''), c.email, 'Lead'));
    ((Cos.db.ledger || {}).parties || []).forEach((c) => add(c.name, c.email, 'Party'));
    Object.values(P.cache).flat().forEach((m) => { if (m && m.from) add(m.from.name, m.from.email, 'Recent'); });
    return out;
  }

  /* ---------------- compose ---------------- */
  const md2html = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').split(/\n{2,}/).map((p) => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('');
  function compose(o) {
    o = o || {}; $$('.pm-compose').forEach((x) => x.remove());
    const st = { to: (o.to || []).slice(), cc: (o.cc || []).slice(), bcc: [], atts: (o.atts || []).slice(), draftId: o.draftId || null, dirty: false, min: false };
    const accs = P.accounts; const defAcct = o.acct || (accs[0] ? accs[0].id : 'internal');
    const sig = (id) => { const a = accs.find((x) => x.id === id); return a && a.signature ? '<p><br></p><p>--<br>' + esc(a.signature).replace(/\n/g, '<br>') + '</p>' : ''; };
    const el = document.createElement('div'); el.className = 'pm-compose'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'New message');
    el.innerHTML = `<header class="pm-ch"><b>${esc(o.title || 'New message')}</b><div class="row" style="gap:2px"><button class="pm-ib" data-c="min" aria-label="Minimise">${icon('minus', 16)}</button><button class="pm-ib" data-c="max" aria-label="Full screen">${icon('maximize-2', 15)}</button><button class="pm-ib" data-c="x" aria-label="Close">${icon('x', 16)}</button></div></header>
      <div class="pm-cb"><label class="pm-f"><span>From</span><select class="pm-sel" id="pmFrom">${accs.map((a) => `<option value="${a.id}" ${a.id === defAcct ? 'selected' : ''}>${esc(a.name || '')} &lt;${esc(a.email)}&gt;</option>`).join('')}<option value="internal" ${defAcct === 'internal' ? 'selected' : ''}>${esc(me().name)} &lt;${esc(P.internal)}&gt; — team only</option></select></label>
        ${['to', 'cc', 'bcc'].map((k) => `<div class="pm-f ${k !== 'to' && !st[k].length ? 'hid' : ''}" data-row="${k}"><span>${k === 'to' ? 'To' : k === 'cc' ? 'Cc' : 'Bcc'}</span><div class="pm-chips" data-chips="${k}"><input class="pm-ci" data-in="${k}" autocomplete="off" placeholder="${k === 'to' ? 'Name or email' : ''}"></div>${k === 'to' ? '<button class="pm-link" data-show="cc">Cc</button><button class="pm-link" data-show="bcc">Bcc</button>' : ''}</div>`).join('')}
        <label class="pm-f"><span class="sr-only">Subject</span><input class="pm-subj" id="pmSubj" placeholder="Subject" value="${esc(o.subject || '')}"></label>
        <div class="pm-tools" role="toolbar" aria-label="Formatting">${[['bold', 'bold', 'Bold'], ['italic', 'italic', 'Italic'], ['underline', 'underline', 'Underline'], ['insertUnorderedList', 'list', 'Bullets'], ['insertOrderedList', 'hash', 'Numbered list'], ['createLink', 'link', 'Link'], ['removeFormat', 'x-square', 'Clear formatting']].map(([c, i, l]) => `<button class="pm-ib" data-cmd="${c}" title="${l}" aria-label="${l}">${icon(i, 15)}</button>`).join('')}<span class="grow"></span><button class="pm-ai" id="pmAI">${icon('sparkles', 14)} Write with AI</button></div>
        <div class="pm-editor" id="pmEd" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Message">${o.html || '<p><br></p>'}${o.quote ? '' : sig(defAcct)}${o.quote || ''}</div>
        <div class="pm-atts" id="pmAtts"></div></div>
      <footer class="pm-cf"><button class="btn primary" id="pmSend">${icon('send', 15)} Send</button><button class="pm-ib" id="pmAtt" title="Attach files" aria-label="Attach files">${icon('paperclip', 18)}</button>${Cos.db.vault && (Cos.db.vault.items || []).length ? `<button class="pm-ib" id="pmVault" title="Attach from Files" aria-label="Attach from Files">${icon('hard-drive', 18)}</button>` : ''}<span class="grow xs muted" id="pmState"></span><button class="pm-ib" id="pmDel" title="Discard draft" aria-label="Discard draft">${icon('trash-2', 17)}</button></footer>`;
    document.body.appendChild(el);
    const ed = $('#pmEd', el);
    const drawChips = (k) => { const box = $(`[data-chips="${k}"]`, el); $$('.pm-chip', box).forEach((c) => c.remove()); const inp = $(`[data-in="${k}"]`, box); st[k].forEach((r, i) => { const c = document.createElement('span'); c.className = 'pm-chip' + (/@team\.local$/.test(r.email) ? ' team' : ''); c.title = r.email; c.innerHTML = `${esc(r.name || r.email)}<button aria-label="Remove ${esc(r.email)}">${icon('x', 11)}</button>`; c.querySelector('button').onclick = () => { st[k].splice(i, 1); drawChips(k); dirty(); }; box.insertBefore(c, inp); }); };
    const drawAtts = () => { $('#pmAtts', el).innerHTML = st.atts.map((a, i) => `<span class="pm-att">${a.pending ? icon('loader', 13) : icon('paperclip', 13)}<span class="ellipsis">${esc(a.name)}</span><small>${a.pending ? 'uploading…' : size(a.size)}</small><button data-ra="${i}" aria-label="Remove">${icon('x', 12)}</button></span>`).join(''); $$('[data-ra]', el).forEach((b) => b.onclick = () => { st.atts.splice(+b.dataset.ra, 1); drawAtts(); dirty(); }); };
    ['to', 'cc', 'bcc'].forEach(drawChips); drawAtts();
    const addAddr = (k, txt) => { String(txt).split(/[,;\s]+/).forEach((t) => { t = t.trim(); if (!t) return; const c = contacts().find((x) => x.email === t.toLowerCase()); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$|@team\.local$/.test(t)) { if (!st[k].some((x) => x.email === t.toLowerCase())) st[k].push(c || { name: '', email: t.toLowerCase() }); } else Cos.toast('“' + t + '” is not an email address', null, 'error'); }); drawChips(k); dirty(); };
    let sug = null; const closeSug = () => { if (sug) sug.remove(); sug = null; };
    $$('[data-in]', el).forEach((inp) => {
      const k = inp.dataset.in;
      inp.oninput = () => { closeSug(); const q = inp.value.trim().toLowerCase(); if (q.length < 1) return; const list = contacts().filter((c) => (c.name + ' ' + c.email).toLowerCase().includes(q) && !st[k].some((x) => x.email === c.email)).slice(0, 7); if (!list.length) return; sug = document.createElement('div'); sug.className = 'pm-sug'; sug.innerHTML = list.map((c, i) => `<button data-s="${i}" class="${i === 0 ? 'on' : ''}">${avatar(c.name || c.email, 'sm')}<span><b>${esc(c.name || c.email)}</b><small>${esc(c.email)} · ${c.kind}</small></span></button>`).join(''); const r = inp.getBoundingClientRect(); sug.style.left = Math.min(r.left, innerWidth - 330) + 'px'; sug.style.top = r.bottom + 4 + 'px'; document.body.appendChild(sug); sug.onmousedown = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; e.preventDefault(); st[k].push(list[+b.dataset.s]); inp.value = ''; drawChips(k); closeSug(); dirty(); inp.focus(); }; sug._list = list; };
      inp.onkeydown = (e) => { if (sug && ['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); const bs = $$('button', sug); let i = bs.findIndex((b) => b.classList.contains('on')); bs[i].classList.remove('on'); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs[i].classList.add('on'); return; } if (['Enter', 'Tab', ',', ';'].includes(e.key) && (inp.value.trim() || sug)) { if (sug) { const b = $('button.on', sug); if (b) { e.preventDefault(); st[k].push(sug._list[+b.dataset.s]); inp.value = ''; drawChips(k); closeSug(); dirty(); return; } } if (inp.value.trim()) { e.preventDefault(); addAddr(k, inp.value); inp.value = ''; closeSug(); } } else if (e.key === 'Backspace' && !inp.value && st[k].length) { st[k].pop(); drawChips(k); dirty(); } else if (e.key === 'Escape') closeSug(); };
      inp.onblur = () => setTimeout(() => { if (inp.value.trim()) { addAddr(k, inp.value); inp.value = ''; } closeSug(); }, 150);
      inp.onpaste = (e) => { const t = (e.clipboardData || {}).getData && e.clipboardData.getData('text'); if (t && /[,;\s]/.test(t.trim())) { e.preventDefault(); addAddr(k, t); } };
    });
    $$('[data-show]', el).forEach((b) => b.onclick = () => { $(`[data-row="${b.dataset.show}"]`, el).classList.remove('hid'); b.remove(); $(`[data-in="${b.dataset.show}"]`, el).focus(); });
    $$('[data-cmd]', el).forEach((b) => b.onmousedown = (e) => { e.preventDefault(); const c = b.dataset.cmd; if (c === 'createLink') { const u = prompt('Link address (https://…)'); if (u && /^(https?:|mailto:)/i.test(u)) document.execCommand('createLink', false, u); } else document.execCommand(c); ed.focus(); dirty(); });
    ed.oninput = () => dirty();
    ed.onpaste = (e) => { const fs = Array.from((e.clipboardData || {}).files || []); if (fs.length) { e.preventDefault(); uploadFiles(fs); } };
    let saveT = null; const state = (t) => { const s = $('#pmState', el); if (s) s.textContent = t; };
    function dirty() { st.dirty = true; clearTimeout(saveT); saveT = setTimeout(saveDraft, 2500); }
    async function saveDraft() { if (!st.dirty || !el.isConnected) return; try { const r = await postJ('draft', { id: st.draftId, acct: $('#pmFrom', el).value, to: st.to, cc: st.cc, bcc: st.bcc, subject: $('#pmSubj', el).value, html: ed.innerHTML, atts: st.atts.filter((a) => !a.pending), inReplyTo: o.replyTo || '' }); st.draftId = r.id; st.dirty = false; state('Draft saved'); } catch (e) { state('Draft not saved'); } }
    $('#pmSubj', el).oninput = dirty;
    async function uploadFiles(files) { for (const f of Array.from(files || [])) { if (f.size > 25 * 1048576) { Cos.toast(f.name + ' is over 25 MB — send it through Files or Chat instead', null, 'error'); continue; } const a = { name: f.name, size: f.size, type: f.type, pending: true }; st.atts.push(a); drawAtts(); const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [, 'bin'])[1].toLowerCase(); a.id = 'mailup-' + uid('f') + '.' + ext; await Cos.files.put(a.id, f, f.type || 'application/octet-stream'); a.pending = false; drawAtts(); dirty(); } }
    $('#pmAtt', el).onclick = async () => uploadFiles(await Cos.pickFile('', true));
    const pv = $('#pmVault', el); if (pv) pv.onclick = () => { const items = (Cos.db.vault.items || []).filter((x) => !x.deleted).sort((a, b) => b.created - a.created).slice(0, 200); Cos.modal({ title: 'Attach from Files', body: `<div class="kt-pick">${items.map((x) => `<label class="kt-pi"><span class="grow"><b class="ellipsis">${esc(x.name)}</b><small>${size(x.size)}</small></span><input type="checkbox" class="ck-box" value="${x.id}"></label>`).join('')}</div>`, foot: '<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Attach</button>', onOk: (m) => { $$('input:checked', m).forEach((i) => { const x = items.find((v) => v.id === i.value); st.atts.push({ id: x.fileId, name: x.name, size: x.size, type: x.type }); }); drawAtts(); dirty(); } }); };
    $('#pmFrom', el).onchange = () => dirty();
    $('#pmAI', el).onclick = async () => {
      const brief = await Cos.prompt('Write with AI', '', 'What should the email say? (e.g. “polite reminder that invoice 112 is due Friday”)'); if (!brief) return;
      const b = $('#pmAI', el); b.disabled = true; b.innerHTML = icon('loader', 14) + ' Writing…';
      try { const t = await Cos.ai.chat([{ role: 'user', content: 'Write a clear, professional email body (no subject line, no placeholders like [Name] unless unknown). Keep it short and friendly. Brief: ' + brief + (o.quoteText ? '\n\nThis is a reply to:\n' + o.quoteText.slice(0, 3000) : '') + (st.to[0] ? '\nRecipient: ' + (st.to[0].name || st.to[0].email) : '') + '\nSender: ' + me().name }], { max: 900 }); const sub = t.match(/^subject:\s*(.+)$/im); if (sub && !$('#pmSubj', el).value) $('#pmSubj', el).value = sub[1].trim(); ed.innerHTML = md2html(t.replace(/^subject:.*$/im, '').trim()) + sig($('#pmFrom', el).value) + (o.quote || ''); dirty(); }
      catch (e) { Cos.toast(e.message, null, 'error'); }
      b.disabled = false; b.innerHTML = icon('sparkles', 14) + ' Write with AI';
    };
    const close = async (keep) => { closeSug(); clearTimeout(saveT); if (keep && st.dirty) await saveDraft(); el.remove(); document.removeEventListener('keydown', key); if (P.view) P.view.refresh(); };
    $('[data-c="x"]', el).onclick = () => close(true);
    $('[data-c="min"]', el).onclick = () => el.classList.toggle('min');
    $('[data-c="max"]', el).onclick = () => el.classList.toggle('max');
    $('.pm-ch', el).ondblclick = () => el.classList.toggle('min');
    $('#pmDel', el).onclick = async () => { if (st.draftId) await postJ('draft', { id: st.draftId, discard: true }).catch(() => {}); st.dirty = false; close(false); };
    $('#pmSend', el).onclick = async () => {
      $$('[data-in]', el).forEach((i) => { if (i.value.trim()) { addAddr(i.dataset.in, i.value); i.value = ''; } });
      if (!st.to.length && !st.cc.length && !st.bcc.length) return Cos.toast('Add a recipient', null, 'error');
      if (st.atts.some((a) => a.pending)) return Cos.toast('Wait for attachments to finish uploading', null, 'error');
      const subj = $('#pmSubj', el).value.trim(); if (!subj && !(await Cos.confirm('Send without a subject?', '', 'Send', false))) return;
      const b = $('#pmSend', el); b.disabled = true; b.innerHTML = icon('loader', 15) + ' Sending…';
      try { const r = await postJ('send', { acct: $('#pmFrom', el).value, to: st.to, cc: st.cc, bcc: st.bcc, subject: subj, html: ed.innerHTML, atts: st.atts, replyTo: o.replyTo || '', draftId: st.draftId }); st.dirty = false; Cos.toast('Sent' + (r.external ? '' : ' to your team'), 'send'); Cos.log('postbox', 'Sent mail', subj); close(false); }
      catch (e) { b.disabled = false; b.innerHTML = icon('send', 15) + ' Send'; Cos.toast(e.message, null, 'error'); }
    };
    const key = (e) => { if (!el.isConnected) return; if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && el.contains(document.activeElement)) { e.preventDefault(); $('#pmSend', el).click(); } };
    document.addEventListener('keydown', key);
    setTimeout(() => { (st.to.length ? (o.subject ? ed : $('#pmSubj', el)) : $('[data-in="to"]', el)).focus(); if (st.to.length && o.subject) { const r = document.createRange(); r.setStart(ed, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } }, 60);
    return el;
  }
  Cos.composeMail = (o) => { if (!P.loaded && Cos.server) P.loadAccounts().then(() => compose(o)).catch(() => compose(o)); else compose(o); };

  /* ---------------- main view ---------------- */
  function mailView(ctx, folder) {
    if (!Cos.server) { ctx.el.innerHTML = Cos.empty('wifi-off', 'Mail needs the Cospeld server', 'Open Cospeld with start-windows.bat (or your hosted link) to send and receive mail.'); return; }
    const S = { folder, q: ctx.query.get('q') || '', open: ctx.params[0] || null, sel: new Set(), items: [] };
    ctx.el.classList.add('flush', 'pm-host'); ctx.crumb(FOLDERS.find((f) => f[0] === folder)[1]);
    ctx.actions(`<button class="btn" id="pmSync" title="Check for new mail">${icon('refresh-cw')}<span class="lbl">Refresh</span></button><button class="btn primary" id="pmNew">${icon('edit-2')}<span class="lbl">Compose</span></button>`);
    ctx.el.innerHTML = `<div class="pm ${S.open ? 'reading' : ''}" id="pm"><section class="pm-list"><div class="pm-lh"><div class="input-group grow">${icon('search', 16)}<input class="input" id="pmQ" placeholder="Search mail" value="${esc(S.q)}"></div></div><div class="pm-bulk" id="pmBulk" hidden></div><div class="pm-rows" id="pmRows"><div class="pm-skel"></div><div class="pm-skel"></div><div class="pm-skel"></div></div></section><section class="pm-read" id="pmRead"></section></div>`;
    const el = $('#pm', ctx.el), rows = $('#pmRows', el), read = $('#pmRead', el);
    P.view = { refresh: () => { if (el.isConnected) load(); } };
    Cos.cleanup = () => { ctx.el.classList.remove('flush', 'pm-host'); P.view = null; };
    async function load() {
      try { if (!P.loaded) await P.loadAccounts(); const j = await P.list(folder, S.q); S.items = j.items || []; drawRows(); if (S.open && !$('.pm-msg', read)) openMsg(S.open, true); else if (!S.open) drawEmpty(); }
      catch (e) { rows.innerHTML = `<div class="kt-empty">${icon('alert-triangle', 26)}<b>Could not load mail</b><p class="small muted">${esc(e.message)}</p></div>`; }
    }
    function drawRows() {
      if (!S.items.length) { rows.innerHTML = `<div class="kt-empty">${icon(S.q ? 'search' : FOLDERS.find((f) => f[0] === folder)[2], 28)}<b>${S.q ? 'No mail matches “' + esc(S.q) + '”' : folder === 'inbox' ? 'Inbox zero' : 'Nothing here'}</b><p class="small muted">${folder === 'inbox' && !S.q ? (P.accounts.length ? 'New mail arrives automatically every few minutes.' : 'Team mail works already. Connect Gmail, Zoho or your company mailbox to get outside email here.') : ''}</p>${folder === 'inbox' && !P.accounts.length && !S.q ? `<a class="btn primary" href="#/postbox/accounts">${icon('plus', 15)} Connect a mailbox</a>` : ''}</div>`; return; }
      rows.innerHTML = S.items.map((m) => { const who = folder === 'sent' || folder === 'drafts' ? (m.to || []).map(nameOf).join(', ') || '(no recipient)' : nameOf(m.from); return `<div class="pm-row ${m.read ? '' : 'unread'} ${m.id === S.open ? 'on' : ''}" data-id="${m.id}" tabindex="0" role="button">
        <label class="pm-ck" aria-label="Select"><input type="checkbox" class="ck-box" data-sel="${m.id}" ${S.sel.has(m.id) ? 'checked' : ''}></label>${avatar(who || '?', '')}
        <div class="pm-rb"><div class="pm-r1"><b class="ellipsis">${folder === 'drafts' ? '<span class="pm-draft">Draft</span> ' : ''}${esc(who)}</b><small>${when(m.date)}</small></div><div class="pm-r2"><span class="ellipsis"><b>${esc(m.subject || '(no subject)')}</b> — ${esc(m.snippet || '')}</span><span class="pm-flags">${m.att ? icon('paperclip', 13) : ''}${m.internal ? '<span class="pm-team">Team</span>' : ''}<button class="pm-star ${m.starred ? 'on' : ''}" data-star="${m.id}" aria-label="${m.starred ? 'Unstar' : 'Star'}">${icon('star', 15)}</button></span></div></div></div>`; }).join('');
      $$('.pm-row', rows).forEach((r) => { r.onclick = (e) => { if (e.target.closest('.pm-ck, [data-star]')) return; const m = S.items.find((x) => x.id === r.dataset.id); if (folder === 'drafts' && m) return openDraft(m.id); openMsg(r.dataset.id); }; r.onkeydown = (e) => { if (e.key === 'Enter') r.click(); }; });
      $$('[data-sel]', rows).forEach((c) => c.onchange = () => { c.checked ? S.sel.add(c.dataset.sel) : S.sel.delete(c.dataset.sel); bulk(); });
      $$('[data-star]', rows).forEach((b) => b.onclick = async (e) => { e.stopPropagation(); const m = S.items.find((x) => x.id === b.dataset.star); m.starred = !m.starred; b.classList.toggle('on', m.starred); await postJ('act', { ids: [m.id], act: m.starred ? 'star' : 'unstar' }); });
      bulk();
    }
    function bulk() {
      const b = $('#pmBulk', el); b.hidden = !S.sel.size; if (!S.sel.size) return;
      b.innerHTML = `<b>${S.sel.size} selected</b><span class="grow"></span>${folder !== 'archive' ? `<button class="btn sm" data-b="archive">${icon('archive', 14)} Archive</button>` : ''}<button class="btn sm" data-b="read">${icon('mail', 14)} Mark read</button><button class="btn sm danger" data-b="trash">${icon('trash-2', 14)} ${folder === 'trash' ? 'Delete forever' : 'Delete'}</button><button class="btn sm ghost" data-b="clear" aria-label="Clear selection">${icon('x', 14)}</button>`;
      $$('[data-b]', b).forEach((x) => x.onclick = async () => { const ids = [...S.sel]; const k = x.dataset.b; if (k === 'clear') { S.sel.clear(); drawRows(); return; } if (k === 'trash' && folder === 'trash' && !(await Cos.confirm('Delete ' + ids.length + ' messages forever?', 'This cannot be undone.', 'Delete forever'))) return; await postJ('act', { ids, act: k === 'read' ? 'read' : k === 'trash' && folder === 'trash' ? 'forever' : 'move', folder: k }); S.sel.clear(); if (ids.includes(S.open)) closeMsg(); load(); });
    }
    function drawEmpty() { read.innerHTML = `<div class="kt-hello"><span class="kt-logo pm-logo">${icon('mail', 34)}</span><h2>Mail</h2><p class="muted">${P.accounts.length ? P.accounts.map((a) => esc(a.email)).join(' · ') + ' · ' : ''}Team address <b>${esc(P.internal)}</b></p><button class="btn primary" id="pmC2">${icon('edit-2', 15)} Compose</button></div>`; $('#pmC2', read).onclick = () => compose(); }
    function closeMsg() { S.open = null; el.classList.remove('reading'); history.replaceState(null, '', '#/postbox/' + folder); $$('.pm-row.on', rows).forEach((r) => r.classList.remove('on')); drawEmpty(); }
    async function openDraft(idd) { const j = await getJ('get?u=' + encodeURIComponent(me().id) + '&id=' + idd); const m = j.msg; compose({ draftId: m.id, acct: m.acct, to: m.to, cc: m.cc, subject: m.subject, html: m.html, atts: m.atts, title: 'Draft' }); }
    async function openMsg(idd, quiet) {
      S.open = idd; el.classList.add('reading'); history.replaceState(null, '', '#/postbox/' + folder + '/' + idd);
      $$('.pm-row', rows).forEach((r) => r.classList.toggle('on', r.dataset.id === idd));
      if (!quiet) read.innerHTML = '<div class="pm-loading">' + icon('loader', 20) + '</div>';
      let j; try { j = await getJ('get?u=' + encodeURIComponent(me().id) + '&id=' + idd); } catch (e) { read.innerHTML = `<div class="kt-empty">${icon('alert-triangle', 26)}<b>${esc(e.message)}</b></div>`; return; }
      const m = j.msg; const row = S.items.find((x) => x.id === idd); if (row && !row.read) { row.read = true; const r = $(`.pm-row[data-id="${idd}"]`, rows); if (r) r.classList.remove('unread'); P.counts.inbox = Math.max(0, (P.counts.inbox || 0) - (m.folder === 'inbox' ? 1 : 0)); badge(); }
      const th = j.thread; const relay = Cos.atlasCreate;
      read.innerHTML = `<header class="pm-rh"><button class="pm-ib pm-back" id="pmBack" aria-label="Back">${icon('arrow-left', 19)}</button><div class="pm-acts">${m.folder === 'trash' || m.folder === 'archive' || m.folder === 'spam' ? `<button class="pm-ib" data-a="inbox" title="Move to inbox">${icon('inbox', 18)}</button>` : `<button class="pm-ib" data-a="archive" title="Archive">${icon('archive', 18)}</button>`}<button class="pm-ib" data-a="${m.folder === 'trash' ? 'forever' : 'trash'}" title="${m.folder === 'trash' ? 'Delete forever' : 'Delete'}">${icon('trash-2', 18)}</button><button class="pm-ib" data-a="unread" title="Mark unread">${icon('mail', 18)}</button><button class="pm-ib" data-a="more" title="More">${icon('more-vertical', 18)}</button></div></header>
        <div class="pm-scroll"><h1 class="pm-subject">${esc(m.subject || '(no subject)')}${m.internal ? '<span class="pm-team">Team</span>' : ''}</h1>
        <div class="pm-ai-sum" id="pmSum" hidden></div>
        ${th.map((x, i) => msgCard(x, i === th.length - 1 || x.id === m.id)).join('')}
        <div class="pm-reply-bar"><button class="btn" data-r="reply">${icon('corner-up-left', 15)} Reply</button>${((m.to || []).length + (m.cc || []).length) > 1 ? `<button class="btn" data-r="all">${icon('corner-up-left', 15)} Reply all</button>` : ''}<button class="btn" data-r="fwd">${icon('share', 15)} Forward</button><button class="btn ghost" data-r="ai">${icon('sparkles', 15)} AI reply</button></div></div>`;
      $('#pmBack', read).onclick = closeMsg;
      $$('.pm-card.collapsed', read).forEach((c) => c.onclick = () => { c.classList.remove('collapsed'); fillFrame(c); });
      $$('.pm-card:not(.collapsed)', read).forEach(fillFrame);
      $$('[data-att]', read).forEach((b) => b.onclick = () => { const [mid, i] = b.dataset.att.split(':'); const x = th.find((t) => t.id === mid); const a = x.atts[+i]; if (Cos.vaultView) Cos.vaultView({ name: a.name, fileId: a.id, size: a.size, kind: Cos.vaultKind ? Cos.vaultKind(a.name, a.type) : 'other', created: x.date }); });
      $$('[data-savev]', read).forEach((b) => b.onclick = async () => { const x = th.find((t) => t.id === b.dataset.savev); for (const a of x.atts) { const blob = await Cos.files.get(a.id); if (blob && Cos.vaultUpload) await Cos.vaultUpload([new File([blob], a.name, { type: a.type || blob.type })], null); } });
      const latest = th[th.length - 1];
      $$('[data-r]', read).forEach((b) => b.onclick = () => reply(b.dataset.r === 'all' ? 'all' : b.dataset.r === 'fwd' ? 'fwd' : 'reply', latest, b.dataset.r === 'ai'));
      $$('[data-a]', read).forEach((b) => b.onclick = async (e) => {
        const k = b.dataset.a;
        if (k === 'more') return Cos.menu(e.currentTarget, [{ label: m.starred ? 'Remove star' : 'Star', icon: 'star', run: async () => { await postJ('act', { ids: [m.id], act: m.starred ? 'unstar' : 'star' }); load(); openMsg(m.id); } }, { label: 'Summarise with AI', icon: 'sparkles', run: () => summarise(th) }].concat(relay ? [{ label: 'Turn into helpdesk ticket', icon: 'life-buoy', run: () => { const r = relay('relay', { subject: m.subject, customer: nameOf(m.from), details: (m.text || '').slice(0, 4000), channel: 'Email' }); if (r) Cos.toast('Ticket ' + r.no + ' created in Helpdesk'); } }, { label: 'Turn into task', icon: 'check-square', run: () => { const r = relay('cadence', { title: m.subject, notes: (m.text || '').slice(0, 4000) }); if (r) Cos.toast('Task ' + r.no + ' created in Projects'); } }] : []).concat([{ label: 'Move to spam', icon: 'alert-octagon', run: async () => { await postJ('act', { ids: [m.id], act: 'move', folder: 'spam' }); closeMsg(); load(); } }, { label: 'Print', icon: 'printer', run: () => Cos.printHTML(`<div style="padding:14mm"><h2>${esc(m.subject)}</h2><p style="color:#666">${esc(nameOf(m.from))} &lt;${esc(m.from.email)}&gt; · ${full(m.date)}</p><hr>${m.html || esc(m.text).replace(/\n/g, '<br>')}</div>`, m.subject) }]));
        if (k === 'forever' && !(await Cos.confirm('Delete forever?', 'This cannot be undone.', 'Delete forever'))) return;
        await postJ('act', { ids: [m.id], act: k === 'unread' ? 'unread' : k === 'forever' ? 'forever' : 'move', folder: k });
        Cos.toast(k === 'archive' ? 'Archived' : k === 'trash' ? 'Moved to bin' : k === 'unread' ? 'Marked unread' : k === 'inbox' ? 'Moved to inbox' : 'Deleted'); closeMsg(); load();
      });
    }
    function msgCard(x, open) {
      const to = (x.to || []).map(nameOf).concat((x.cc || []).map((c) => 'cc ' + nameOf(c))).join(', ');
      return `<article class="pm-card ${open ? '' : 'collapsed'}" data-mid="${x.id}"><div class="pm-from">${avatar(nameOf(x.from) || '?', '')}<div class="grow" style="min-width:0"><div class="row between" style="gap:8px"><b class="ellipsis">${esc(nameOf(x.from))} <small class="muted">&lt;${esc(x.from.email)}&gt;</small></b><small class="muted" style="white-space:nowrap">${open ? full(x.date) : when(x.date)}</small></div><small class="muted ellipsis">${open ? 'to ' + esc(to || 'me') : esc(x.snippet || '')}</small></div></div>
        <div class="pm-body"><iframe class="pm-frame" title="Message" sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin" data-html="${esc(x.html || '')}" data-text="${esc(x.html ? '' : x.text || '')}"></iframe>
        ${(x.atts || []).length ? `<div class="pm-attl">${x.atts.map((a, i) => `<button class="pm-attc" data-att="${x.id}:${i}"><span class="kt-dic">${icon(/pdf/i.test(a.type + a.name) ? 'file' : /^image/.test(a.type) ? 'image' : 'paperclip', 18)}</span><span class="grow" style="min-width:0"><b class="ellipsis">${esc(a.name)}</b><small>${size(a.size)}</small></span></button>`).join('')}${Cos.vaultUpload ? `<button class="btn sm ghost" data-savev="${x.id}">${icon('hard-drive', 13)} Save all to Files</button>` : ''}</div>` : ''}</div></article>`;
    }
    function fillFrame(card) {
      const f = $('.pm-frame', card); if (!f || f.dataset.done) return; f.dataset.done = 1;
      const html = f.dataset.html ? f.dataset.html : '<pre style="white-space:pre-wrap;font:14px/1.6 Inter,Segoe UI,sans-serif;margin:0">' + esc(f.dataset.text) + '</pre>';
      const dark = document.documentElement.dataset.theme === 'dark';
      f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>html,body{margin:0;padding:0;font:14.5px/1.6 Inter,'Segoe UI',system-ui,sans-serif;color:${dark ? '#E7E4EF' : '#24212F'};background:transparent;word-wrap:break-word;overflow-wrap:anywhere}img{max-width:100%;height:auto}a{color:${dark ? '#B9A2F6' : '#5B3FD1'}}table{max-width:100%}blockquote{margin:0 0 0 8px;padding-left:12px;border-left:3px solid #ccc;color:#666}</style></head><body>${html}</body></html>`;
      const fit = () => { try { const h = f.contentDocument.documentElement.scrollHeight; f.style.height = Math.min(Math.max(h + 8, 60), 20000) + 'px'; } catch (e) { f.style.height = '480px'; } };
      f.onload = () => { fit(); setTimeout(fit, 400); try { $$('img', f.contentDocument).forEach((i) => i.addEventListener('load', fit)); } catch (e) { /* */ } };
    }
    async function summarise(th) {
      const box = $('#pmSum', read); box.hidden = false; box.innerHTML = icon('sparkles', 15) + ' <span class="muted">Summarising…</span>';
      try { const t = await Cos.ai.chat([{ role: 'user', content: 'Summarise this email thread in 3 short bullet points, then list any action items with dates. Thread:\n\n' + th.map((x) => 'From ' + nameOf(x.from) + ' on ' + full(x.date) + ':\n' + (x.text || '').slice(0, 6000)).join('\n\n---\n\n') }], { max: 600 }); box.innerHTML = `<div class="row between"><b>${icon('sparkles', 14)} AI summary</b><button class="pm-ib" onclick="this.closest('.pm-ai-sum').hidden=true" aria-label="Close">${icon('x', 14)}</button></div><div class="pm-sumt">${Cos.safeMd ? Cos.safeMd(t) : esc(t).replace(/\n/g, '<br>')}</div>`; }
      catch (e) { box.innerHTML = `<span style="color:var(--danger)">${esc(e.message)}</span>`; }
    }
    function reply(kind, x, ai) {
      const mine = (P.accounts.map((a) => a.email).concat([P.internal])).map((e) => String(e).toLowerCase());
      const acct = x.acct && x.acct !== 'internal' ? x.acct : x.internal ? 'internal' : (P.accounts[0] || {}).id;
      let to = [], cc = [];
      if (kind !== 'fwd') { to = mine.includes(x.from.email) ? (x.to || []).slice() : [x.from]; if (kind === 'all') cc = (x.to || []).concat(x.cc || []).filter((r) => !mine.includes(r.email) && r.email !== x.from.email); }
      const subj = (kind === 'fwd' ? 'Fwd: ' : 'Re: ') + String(x.subject || '').replace(/^\s*((re|fwd?|fw)\s*:\s*)+/i, '');
      const head = kind === 'fwd' ? `<p>---------- Forwarded message ----------<br>From: ${esc(nameOf(x.from))} &lt;${esc(x.from.email)}&gt;<br>Date: ${full(x.date)}<br>Subject: ${esc(x.subject)}<br>To: ${esc((x.to || []).map((r) => r.email).join(', '))}</p>` : `<p>On ${full(x.date)}, ${esc(nameOf(x.from))} &lt;${esc(x.from.email)}&gt; wrote:</p>`;
      const quote = '<p><br></p>' + head + '<blockquote style="margin:0 0 0 8px;padding-left:12px;border-left:3px solid #ccc">' + (x.html || esc(x.text || '').replace(/\n/g, '<br>')) + '</blockquote>';
      const c = compose({ title: kind === 'fwd' ? 'Forward' : 'Reply', acct, to, cc, subject: subj, quote, quoteText: x.text, replyTo: x.id, atts: kind === 'fwd' ? (x.atts || []) : [] });
      if (ai) setTimeout(() => $('#pmAI', c) && $('#pmAI', c).click(), 120);
    }
    let qt; $('#pmQ', el).oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value.trim(); S.sel.clear(); load(); }, 350); };
    $('#pmNew').onclick = () => compose();
    $('#pmSync').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { const r = await postJ('sync', {}); if (r.errors && r.errors.length) Cos.toast(r.errors[0], null, 'error'); else Cos.toast(r.added ? r.added + ' new message' + (r.added > 1 ? 's' : '') : 'You’re up to date', 'mail'); } catch (x) { Cos.toast(x.message, null, 'error'); } b.disabled = false; load(); };
    load();
  }

  /* ---------------- accounts ---------------- */
  async function accountsView(ctx) {
    ctx.crumb('Accounts'); ctx.actions(''); ctx.el.innerHTML = '<p class="muted">Loading…</p>';
    if (!Cos.server) { ctx.el.innerHTML = Cos.empty('wifi-off', 'Mail needs the Cospeld server', 'Start Cospeld with start-windows.bat to connect mailboxes.'); return; }
    try { await P.loadAccounts(); } catch (e) { ctx.el.innerHTML = Cos.empty('alert-triangle', 'Could not load accounts', e.message); return; }
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Mail accounts</h1><p>Your team address <b>${esc(P.internal)}</b> works without any setup — colleagues can mail you inside Cospeld. Connect a real mailbox to send and receive outside email.</p></div><button class="btn primary" id="pmAdd">${icon('plus')} Connect mailbox</button></div>
      ${P.accounts.length ? `<div class="pm-accs">${P.accounts.map((a) => `<div class="card pm-acc"><div class="row" style="gap:12px">${avatar(a.name || a.email, 'lg')}<div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(a.name || a.email)}</b><span class="small muted ellipsis" style="display:block">${esc(a.email)}</span><span class="xs ${a.error ? '' : 'muted'}" style="${a.error ? 'color:var(--danger)' : ''}">${a.error ? icon('alert-triangle', 12) + ' ' + esc(a.error) : a.lastSync ? icon('check-circle', 12) + ' Synced ' + ago(a.lastSync) : 'Waiting for first sync'}</span></div></div><div class="row mt-16" style="gap:8px"><button class="btn sm" data-ed="${a.id}">${icon('edit-2', 13)} Edit</button><button class="btn sm danger" data-rm="${a.id}">${icon('trash-2', 13)} Remove</button></div></div>`).join('')}</div>` : Cos.empty('mail', 'No mailbox connected yet', 'Connect Gmail, Zoho, Outlook or your company email to read and send outside mail from Mail.')}`;
    $('#pmAdd', ctx.el).onclick = () => accountForm(null, ctx);
    $$('[data-ed]', ctx.el).forEach((b) => b.onclick = () => accountForm(P.accounts.find((a) => a.id === b.dataset.ed), ctx));
    $$('[data-rm]', ctx.el).forEach((b) => b.onclick = async () => { if (!(await Cos.confirm('Remove this mailbox?', 'Its downloaded mail is removed from Mail. Nothing is deleted on the mail server.', 'Remove'))) return; await postJ('accounts', { remove: b.dataset.rm }); ctx.refresh(); });
  }
  function accountForm(a, ctx) {
    a = a || {}; const pre = a.provider || 'gmail';
    Cos.modal({ title: a.id ? 'Edit mailbox' : 'Connect a mailbox', size: 'wide', body: `<div class="form-grid"><label class="field wide"><span>Provider</span><select class="select" id="apP">${Object.entries(PRESETS).map(([k, v]) => `<option value="${k}" ${k === pre ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
        <p class="small wide pm-help" id="apH"></p>
        <label class="field"><span>Your name</span><input class="input" id="apN" value="${esc(a.name || me().name)}"></label><label class="field"><span>Email address</span><input class="input" id="apE" type="email" value="${esc(a.email || '')}" placeholder="you@company.com"></label>
        <label class="field wide"><span>${a.hasPass ? 'Password (leave empty to keep the saved one)' : 'App password'}</span><input class="input" id="apW" type="password" autocomplete="new-password" placeholder="${a.hasPass ? '••••••••' : ''}"></label>
        <details class="wide" id="apAdv" ${pre === 'custom' ? 'open' : ''}><summary class="small" style="cursor:pointer;font-weight:600">Server settings</summary><div class="form-grid mt-8">
          <label class="field"><span>Incoming IMAP server</span><input class="input" id="apIH" value="${esc(a.imapHost || '')}"></label><label class="field"><span>IMAP port · security</span><div class="row" style="gap:6px"><input class="input" id="apIP" type="number" style="width:96px" value="${esc(a.imapPort || '')}"><select class="select" id="apIS">${['ssl', 'starttls', 'none'].map((x) => `<option ${x === (a.imapSecurity || 'ssl') ? 'selected' : ''}>${x}</option>`).join('')}</select></div></label>
          <label class="field"><span>Outgoing SMTP server</span><input class="input" id="apSH" value="${esc(a.smtpHost || '')}"></label><label class="field"><span>SMTP port · security</span><div class="row" style="gap:6px"><input class="input" id="apSP" type="number" style="width:96px" value="${esc(a.smtpPort || '')}"><select class="select" id="apSS">${['ssl', 'starttls', 'none'].map((x) => `<option ${x === (a.smtpSecurity || 'ssl') ? 'selected' : ''}>${x}</option>`).join('')}</select></div></label>
          <label class="field wide"><span>Username (usually your full email)</span><input class="input" id="apU" value="${esc(a.user || '')}"></label></div></details>
        <label class="field wide"><span>Signature</span><textarea class="textarea" id="apSig" rows="3" placeholder="Regards,\nYour name · Company · Phone">${esc(a.signature || '')}</textarea></label></div>`,
      foot: '<button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Test & save</button>',
      onOpen: (m) => { const fill = (keep) => { const p = PRESETS[$('#apP', m).value]; $('#apH', m).innerHTML = icon('info', 13) + ' ' + p.help; if (!keep) { $('#apIH', m).value = p.imapHost; $('#apIP', m).value = p.imapPort; $('#apIS', m).value = p.imapSecurity; $('#apSH', m).value = p.smtpHost; $('#apSP', m).value = p.smtpPort; $('#apSS', m).value = p.smtpSecurity; } $('#apAdv', m).open = $('#apP', m).value === 'custom'; }; $('#apP', m).onchange = () => fill(false); fill(!!a.id); },
      onOk: async (m) => {
        const email = $('#apE', m).value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address');
        if (!a.hasPass && !$('#apW', m).value) throw new Error('Enter the app password');
        const ok = $('[data-ok]', m.closest('.overlay')); ok.disabled = true; ok.textContent = 'Checking…';
        try { await postJ('accounts', { id: a.id, test: true, provider: $('#apP', m).value, name: $('#apN', m).value.trim(), email, pass: $('#apW', m).value, imapHost: $('#apIH', m).value.trim(), imapPort: $('#apIP', m).value, imapSecurity: $('#apIS', m).value, smtpHost: $('#apSH', m).value.trim(), smtpPort: $('#apSP', m).value, smtpSecurity: $('#apSS', m).value, user: $('#apU', m).value.trim() || email, signature: $('#apSig', m).value }); }
        catch (e) { ok.disabled = false; ok.textContent = 'Test & save'; throw e; }
        Cos.toast('Mailbox connected — downloading recent mail', 'check-circle'); P.loaded = false; ctx.refresh();
      } });
  }

  /* ---------------- registration ---------------- */
  Cos.register('postbox', {
    name: 'Mail', cat: 'Mail', icon: 'mail', tagline: 'Team mail plus Gmail, Zoho or company email in one inbox — with AI writing and summaries.',
    nav: FOLDERS.map(([id, label, ic]) => ({ id, label, icon: ic, badge: id === 'inbox' })).concat([{ section: 'Settings' }, { id: 'accounts', label: 'Accounts', icon: 'at-sign' }]),
    init: () => {}, render: (view, ctx) => { if (view === 'accounts') return accountsView(ctx); const f = FOLDERS.find((x) => x[0] === view) ? view : 'inbox'; mailView(ctx, f); },
    badges: () => [['inbox', P.counts.inbox || 0]],
    stat: () => ({ v: String(P.counts.inbox || 0), l: 'unread mail' }),
    search: (q) => Object.values(P.cache).flat().filter((m) => m && ((m.subject || '') + ' ' + nameOf(m.from) + ' ' + (m.snippet || '')).toLowerCase().includes(q)).slice(0, 6).map((m) => ({ label: m.subject || '(no subject)', sub: 'Mail · ' + nameOf(m.from), icon: 'mail', go: '#/postbox/' + (m.folder || 'inbox') + '/' + m.id }))
  });
})();
