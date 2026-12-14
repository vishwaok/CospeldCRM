/* Assistant — on-device AI companion. Reads your workspace (deals, invoices, tasks, files) and offers ideas,
   plans, budgets and drafts in a chat, plus gentle pop-ups across every app. Runs fully offline. */
(function () {
  'use strict';
  const { $, $$, esc, uid, inr, fmtDate, today, ago } = Cos;
  const M = () => Cos.db.muse;
  const me = () => Cos.user() || { name: 'there' };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---------- workspace snapshot ---------- */
  function snapshot() {
    const db = Cos.db; const o = db.orbit || {}, l = db.ledger || {}, t = db.tempo || {};
    const deals = (o.deals || []), open = deals.filter((d) => !d.stage.startsWith('Closed'));
    const stale = open.filter((d) => d.close && d.close < today());
    const sales = (l.docs || []).filter((d) => d.type === 'sale');
    const overdue = sales.filter((d) => (d.paid || 0) < d.total && d.due && d.due < today());
    const recv = sales.reduce((s, d) => s + Math.max(0, d.total - (d.paid || 0)), 0);
    const low = (l.items || []).filter((i) => i.type !== 'service' && i.stock <= (i.low || 0));
    const exp = (l.expenses || []); const expM = exp.filter((e) => e.date >= new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)).reduce((s, e) => s + e.total, 0);
    const myCards = []; (t.boards || []).forEach((b) => b.cards.forEach((c) => { if ((c.members || []).includes(me().id) && !c.done) myCards.push({ b, c }); }));
    const dueCards = myCards.filter((x) => x.c.due && x.c.due <= today());
    const hotLeads = (o.leads || []).filter((x) => x.rating === 'Hot' && x.status !== 'Converted');
    const acts = (o.activities || []).filter((a) => a.status !== 'Completed' && a.due <= today());
    const files = (db.forma.files || []); const recentFile = files.slice().sort((a, b) => b.updated - a.updated)[0];
    return { open, stale, deals, overdue, recv, low, expM, myCards, dueCards, hotLeads, acts, sales, recentFile, won: deals.filter((d) => d.stage === 'Closed Won'), company: (db.meta.company || {}).name || db.meta.workspace };
  }

  /* ---------- idea library ---------- */
  const LIB = {
    Sales: ['Call every customer who bought 2+ years ago and offer an upgrade check', 'Bundle installation + AMC into one "worry-free" package price', 'Create a referral reward: one free service visit per referral that converts', 'Run a 15-minute weekly pipeline review — only stuck deals', 'Send a case study to prospects in the same industry as your latest win', 'Offer trade-in value for old equipment to unlock replacement sales'],
    Marketing: ['Post one before/after installation photo every week', 'Host a 30-minute webinar for facility managers on power backup planning', 'Create a "power audit" lead magnet — free 10-point checklist PDF', 'Collect 5 Google reviews this month from happy customers', 'Run a festive offer email to dormant customers', 'Partner with an electrical contractor for co-marketing'],
    Finance: ['Send payment reminders 3 days before due date, not after', 'Offer 2% discount for payment within 7 days', 'Review the top 3 expense categories and cut 10% from one', 'Move idle cash above 3 months of expenses into a sweep FD', 'Reconcile GST input credit monthly so nothing lapses', 'Set a monthly cash-flow forecast meeting'],
    Operations: ['Create a standard installation checklist and attach it to every job card', 'Keep 2 weeks of fast-moving stock; set low-stock alerts', 'Batch site visits by area to cut travel time', 'Record a 3-minute video SOP for each recurring task', 'Track first-time-fix rate for service calls'],
    Product: ['Ask 5 customers what they would pay more for', 'Add a remote monitoring add-on with SMS alerts', 'Package "good / better / best" options in every quotation', 'Bundle batteries with a 3-year replacement guarantee'],
    Team: ['Start each week with a 10-minute priorities stand-up', 'Celebrate one win publicly every Friday', 'Pair a senior and junior technician on complex jobs', 'Set one learning goal per person per quarter']
  };
  Cos.MUSE_LIB = LIB;

  /* contextual ideas (for launcher, popups) */
  Cos.museIdeas = function (n) {
    const s = snapshot(); const out = [];
    if (s.overdue.length) out.push({ icon: 'alert-circle', title: s.overdue.length + ' invoice' + (s.overdue.length > 1 ? 's are' : ' is') + ' overdue', text: inr(s.overdue.reduce((a, d) => a + d.total - (d.paid || 0), 0), 0) + ' to collect. Send WhatsApp reminders today.', prompt: 'Which invoices are overdue and how do I collect faster?', go: '#/ledger/sale' });
    if (s.stale.length) out.push({ icon: 'target', title: s.stale.length + ' deal' + (s.stale.length > 1 ? 's' : '') + ' past closing date', text: 'Update the close date or next step on "' + s.stale[0].name + '".', prompt: 'Help me unstick my overdue deals', go: '#/orbit/deals' });
    if (s.low.length) out.push({ icon: 'package', title: 'Low stock: ' + s.low[0].name, text: s.low.length + ' item' + (s.low.length > 1 ? 's' : '') + ' at or below reorder level. Raise a purchase order.', prompt: 'Which items should I reorder?', go: '#/ledger/items' });
    if (s.dueCards.length) out.push({ icon: 'clock', title: s.dueCards.length + ' task' + (s.dueCards.length > 1 ? 's' : '') + ' due', text: '"' + s.dueCards[0].c.title + '" is due. Plan your day with Assistant.', prompt: 'Plan my day', go: '#/tempo/mytasks' });
    if (s.hotLeads.length) out.push({ icon: 'zap', title: 'Hot lead waiting: ' + s.hotLeads[0].company, text: 'Hot leads go cold in 48 hours. Call ' + s.hotLeads[0].first + ' today.', prompt: 'Write a follow-up email for ' + s.hotLeads[0].first + ' at ' + s.hotLeads[0].company, go: '#/orbit/leads' });
    if (s.won.length) out.push({ icon: 'award', title: 'Turn your last win into a case study', text: '"' + s.won[0].name + '" — a short story converts similar prospects.', prompt: 'Write a case study outline for ' + s.won[0].name });
    if (s.expM) out.push({ icon: 'pie-chart', title: 'Spending check', text: inr(s.expM, 0) + ' spent in the last 30 days. Want a budget plan?', prompt: 'Create a monthly budget for my business' });
    const cat = pick(Object.keys(LIB)); out.push({ icon: 'lightbulb', title: cat + ' idea', text: pick(LIB[cat]), prompt: 'Give me more ' + cat.toLowerCase() + ' ideas' });
    return out.slice(0, n || 3);
  };
  Cos.museIdeasFor = function (topic, n) {
    const tl = topic.toLowerCase(); const cat = /sale|revenue|customer|deal/.test(tl) ? 'Sales' : /market|brand|lead|social/.test(tl) ? 'Marketing' : /cost|cash|budget|money|profit/.test(tl) ? 'Finance' : /team|hire|people/.test(tl) ? 'Team' : /product|feature/.test(tl) ? 'Product' : 'Operations';
    const gen = ['Interview 5 customers about ' + topic, 'Quick win: one thing to change about ' + topic + ' this week', 'Measure ' + topic + ' weekly on one dashboard', 'Ask the team for their #1 blocker on ' + topic, 'Look at what competitors do for ' + topic, 'Automate one repetitive step in ' + topic];
    return shuffle(LIB[cat].concat(gen)).slice(0, n || 6);
  };
  Cos.museBreakdown = function (title) {
    const t = title.toLowerCase();
    if (/install|commission/.test(t)) return ['Confirm site readiness & access', 'Dispatch equipment and tools', 'Position and mount units', 'Cabling and earthing', 'Power-on tests and load test', 'Customer handover & training', 'Upload photos and sign-off'];
    if (/survey|visit/.test(t)) return ['Schedule visit with customer', 'Prepare checklist and meter', 'Measure loads and space', 'Photograph site', 'Write survey report', 'Share recommendation'];
    if (/proposal|quote|quotation/.test(t)) return ['Gather requirements', 'Size the solution', 'Price items and services', 'Draft proposal in Docs', 'Internal review', 'Send and follow up in 3 days'];
    if (/order|purchase/.test(t)) return ['Check current stock', 'Get 2–3 supplier quotes', 'Raise purchase order', 'Track delivery', 'Inspect and add to inventory'];
    if (/campaign|webinar|launch|email/.test(t)) return ['Define audience and goal', 'Write message and visuals', 'Set up list / registration', 'Schedule and send', 'Follow up responders', 'Report results'];
    return ['Clarify the outcome and owner', 'List what is needed', 'Do the first concrete step', 'Review progress mid-way', 'Finish and share the result'];
  };
  Cos.museRewrite = function (s) {
    let r = s.trim().replace(/\s+/g, ' ');
    const swaps = [[/\bvery good\b/gi, 'excellent'], [/\bvery bad\b/gi, 'poor'], [/\bget\b/gi, 'receive'], [/\ba lot of\b/gi, 'many'], [/\bin order to\b/gi, 'to'], [/\bdue to the fact that\b/gi, 'because'], [/\bat this point in time\b/gi, 'now'], [/\bkindly\b/gi, 'please'], [/\bdo the needful\b/gi, 'take the necessary action'], [/\bplease revert\b/gi, 'please reply'], [/\bASAP\b/g, 'as soon as possible'], [/\bthing(s)?\b/gi, 'item$1'], [/\bbig\b/gi, 'significant'], [/\bshow\b/gi, 'demonstrate']];
    swaps.forEach(([a, b]) => (r = r.replace(a, b)));
    r = r.split(/(?<=[.!?])\s+/).map((x) => cap(x.trim())).join(' ');
    if (!/[.!?]$/.test(r)) r += '.';
    return r;
  };

  /* ---------- the "model" ---------- */
  const fmtTable = (head, rows) => `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${typeof c === 'number' ? c.toLocaleString('en-IN') : esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
  const ul = (a) => `<ul>${a.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const ol = (a) => `<ol>${a.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  const amountIn = (q) => { const m = q.replace(/,/g, '').match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(lakh|lac|l|k|crore|cr)?\b/i); if (!m) return null; let v = parseFloat(m[1]); const u = (m[2] || '').toLowerCase(); if (u.startsWith('la') || u === 'l') v *= 1e5; else if (u === 'k') v *= 1e3; else if (u.startsWith('cr')) v *= 1e7; return v; };
  function respond(q) {
    const s = snapshot(); const ql = q.toLowerCase().trim(); const first = me().name.split(' ')[0];
    const acts = [];
    // math
    if (/^[\d\s+\-*/().%^]+$/.test(ql) && /\d/.test(ql) && /[+\-*/^%]/.test(ql)) { try { const v = Function('"use strict";return (' + ql.replace(/\^/g, '**').replace(/(\d+(?:\.\d+)?)%/g, '($1/100)') + ')')(); return { html: `<p><b>${esc(q)} = ${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 6 })}</b></p>` }; } catch (e) { /* fallthrough */ } }
    // GST calc
    if (/gst|cgst|sgst|igst/.test(ql)) {
      const amt = amountIn(ql); const rate = (ql.match(/(\d{1,2}(?:\.\d+)?)\s*%/) || [])[1];
      if (amt && rate) { const r = +rate; const tax = amt * r / 100; const incl = /incl|inclusive/.test(ql); const base = incl ? amt / (1 + r / 100) : amt; const t2 = incl ? amt - base : tax; return { html: `<p>Here is the GST split for ${inr(amt)} at ${r}%${incl ? ' (inclusive)' : ''}:</p>${fmtTable(['', 'Intra-state', 'Inter-state'], [['Taxable value', inr(base), inr(base)], ['CGST ' + r / 2 + '%', inr(t2 / 2), '—'], ['SGST ' + r / 2 + '%', inr(t2 / 2), '—'], ['IGST ' + r + '%', '—', inr(t2)], ['Total', inr(base + t2), inr(base + t2)]])}<p>Use <b>CGST + SGST</b> when the buyer is in your state, <b>IGST</b> when they are in another state. Billing picks this automatically from the place of supply.</p>`, acts: [{ label: 'New GST invoice', icon: 'receipt', go: '#/ledger/invoice/new?type=sale' }] }; }
      return { html: `<p>GST in a nutshell:</p>${ul(['<b>Intra-state sale</b> (same state): tax is split equally into <b>CGST</b> and <b>SGST</b>.', '<b>Inter-state sale</b>: the full rate is charged as <b>IGST</b>.', 'Common slabs: 0%, 5%, 12%, 18%, 28%.', 'Input tax credit from purchases is set off against output tax each month (GSTR-3B).', 'B2B invoices are reported invoice-wise in GSTR-1; B2C as state-wise summaries.'])}<p>Try: <i>"GST on ₹50,000 at 18%"</i>.</p>`, acts: [{ label: 'Open GST returns', icon: 'percent', go: '#/ledger/gst' }] };
    }
    // overdue / collections
    if (/overdue|collect|receivable|outstanding|payment due|unpaid/.test(ql)) {
      if (!s.overdue.length) return { html: `<p>Good news, ${first} — no invoices are overdue right now. Total receivable is <b>${inr(s.recv, 0)}</b>.</p>${ul(['Keep sending reminders 3 days <i>before</i> due dates.', 'Offer a small early-payment discount on large invoices.'])}` };
      const rows = s.overdue.slice(0, 8).map((d) => [d.no, d.customer.name, fmtDate(d.due), inr(d.total - (d.paid || 0), 0), Math.floor((Date.now() - new Date(d.due)) / 864e5) + ' days']);
      return { html: `<p>You have <b>${s.overdue.length} overdue invoices</b> worth <b>${inr(s.overdue.reduce((a, d) => a + d.total - (d.paid || 0), 0), 0)}</b>.</p>${fmtTable(['Invoice', 'Customer', 'Due', 'Balance', 'Late by'], rows)}<h4>Collection playbook</h4>${ol(['Send a polite WhatsApp reminder with the invoice and UPI QR today.', 'Call the oldest balance first — ask for a specific payment date.', 'Offer a part-payment plan on anything above ₹1 lakh.', 'Pause new credit for customers more than 45 days late.', 'Log every promise as an activity in Sales so nothing slips.'])}`, acts: [{ label: 'Open sale invoices', icon: 'receipt', go: '#/ledger/sale' }, { label: 'Outstanding report', icon: 'bar-chart-2', go: '#/ledger/reports/outstanding' }] };
    }
    // pipeline / deals
    if (/pipeline|deal|forecast|sales (?:review|summary|status)|unstick|stuck|crm/.test(ql)) {
      const total = s.open.reduce((a, d) => a + d.amount, 0); const st = {}; s.open.forEach((d) => (st[d.stage] = (st[d.stage] || 0) + d.amount));
      return { html: `<p>Your open pipeline is <b>${inr(total, 0)}</b> across <b>${s.open.length} deals</b>. ${s.won.length} won so far.</p>${fmtTable(['Stage', 'Value'], Object.entries(st).map(([k, v]) => [k, inr(v, 0)]))}${s.stale.length ? `<h4>Needs attention</h4>${ul(s.stale.slice(0, 5).map((d) => `<b>${esc(d.name)}</b> — close date ${fmtDate(d.close)} has passed${d.next ? ' · next: ' + esc(d.next) : ''}`))}` : ''}<h4>Ideas to move deals</h4>${ul(shuffle(['Send a one-page ROI comparison against the competitor named on the deal.', 'Offer a site demo or a reference call with a similar customer.', 'Split the order into phases to fit this quarter\'s budget.', 'Ask directly: "What would stop this from closing by month end?"', 'Add a limited-time installation discount that expires on the close date.']).slice(0, 4))}`, acts: [{ label: 'Open deals board', icon: 'kanban', go: '#/orbit/deals' }] };
    }
    // plan my day / tasks
    if (/plan my day|my day|today|tasks|to-?do|agenda/.test(ql)) {
      const items = s.myCards.sort((a, b) => ((a.c.due || '9') > (b.c.due || '9') ? 1 : -1)).slice(0, 6);
      return { html: `<p>Here is a focused plan for today, ${first}:</p><h4>Morning — deep work</h4>${ol(items.slice(0, 2).map((x) => `${esc(x.c.title)} <span style="opacity:.6">(${esc(x.b.name)}${x.c.due ? ', due ' + fmtDate(x.c.due) : ''})</span>`).concat(items.length ? [] : ['Pick the one task that moves revenue most and do it first.']))}<h4>Midday — people</h4>${ol(s.acts.slice(0, 3).map((a) => `${esc(a.kind)}: ${esc(a.subject)}`).concat(s.hotLeads.slice(0, 1).map((l) => `Call hot lead ${esc(l.first)} at ${esc(l.company)}`)).concat(s.acts.length || s.hotLeads.length ? [] : ['Return any pending calls and messages.']))}<h4>Afternoon — admin</h4>${ol(items.slice(2, 5).map((x) => esc(x.c.title)).concat(s.overdue.length ? ['Send reminders for ' + s.overdue.length + ' overdue invoices'] : []).concat(['Update tomorrow\'s list before you leave']))}`, acts: [{ label: 'Open my tasks', icon: 'check-square', go: '#/tempo/mytasks' }] };
    }
    // budget
    if (/budget|spend|expense plan|allocate/.test(ql)) {
      const amt = amountIn(ql) || (s.expM ? Math.round(s.expM * 1.1) : 300000);
      const personal = /personal|salary|household|my income/.test(ql);
      const split = personal ? [['Needs (rent, food, bills)', 50], ['Wants', 30], ['Savings & investments', 20]] : [['Salaries & people', 38], ['Inventory & purchases', 25], ['Rent & utilities', 12], ['Marketing & sales', 10], ['Operations & travel', 7], ['Reserve / emergency', 5], ['Training & tools', 3]];
      return { html: `<p>A ${personal ? 'personal' : 'monthly business'} budget for <b>${inr(amt, 0)}</b>:</p>${fmtTable(['Category', '%', 'Amount'], split.map(([k, p]) => [k, p + '%', inr((amt * p) / 100, 0)]))}${!personal && s.expM ? `<p>For reference, you spent <b>${inr(s.expM, 0)}</b> in the last 30 days in Billing.</p>` : ''}<h4>Tips</h4>${ul(['Review actuals against this every Monday.', 'Any category 15% over plan two months in a row needs a decision.', 'Keep 3 months of fixed costs as a cash reserve.'])}`, acts: [{ label: 'Make it a spreadsheet', icon: 'spreadsheet', run: async () => { const rows = [['Category', '%', 'Budget', 'Actual', 'Difference']].concat(split.map(([k, p], i) => [k, p / 100, (amt * p) / 100, '', `=C${i + 2}-D${i + 2}`])); const f = await Cos.forma.create('sheet', 'Budget ' + new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }), Cos.sheetFrom(rows, { bold: [0] })); Cos.go('#/forma/sheet/' + f.id); } }, { label: 'Expenses', icon: 'credit-card', go: '#/ledger/expenses' }] };
    }
    // stock
    if (/stock|reorder|inventory/.test(ql)) return { html: s.low.length ? `<p>These items are at or below their reorder level:</p>${fmtTable(['Item', 'In stock', 'Reorder at'], s.low.map((i) => [i.name, i.stock + ' ' + i.unit, i.low]))}<p>Suggested: raise a purchase order for 2× the monthly usage.</p>` : '<p>All items are above their reorder level. 👍</p>', acts: [{ label: 'New purchase order', icon: 'clipboard', go: '#/ledger/invoice/new?type=po' }] };
    // email / message drafts
    if (/email|mail|message|whatsapp|follow.?up|draft|letter/.test(ql)) {
      const who = (q.match(/(?:for|to)\s+([A-Z][a-z]+)/) || [])[1] || 'there'; const comp = (q.match(/at\s+([A-Z][\w ]+)/) || [])[1] || 'your team';
      const kind = /thank/.test(ql) ? 'thanks' : /remind|payment/.test(ql) ? 'payment' : /intro|introduc/.test(ql) ? 'intro' : 'follow';
      const body = { follow: `Hi ${who},\n\nThank you for your time earlier. I wanted to follow up on our conversation about ${comp}'s requirements.\n\nBased on what you shared, I can prepare a tailored proposal with two options so you can compare cost and backup time side by side. Would Thursday or Friday suit you for a 15-minute call?\n\nBest regards,\n${me().name}\n${s.company}`, payment: `Dear ${who},\n\nI hope you are well. This is a gentle reminder that invoice payment from ${comp} is now due. For your convenience, you can pay by UPI or bank transfer using the details on the invoice.\n\nIf the payment is already processed, please ignore this note — and thank you!\n\nWarm regards,\n${me().name}\n${s.company}`, intro: `Hi ${who},\n\nI am ${me().name} from ${s.company}. We help businesses like ${comp} keep critical equipment running through power cuts with reliable UPS and battery solutions.\n\nWould you be open to a short call next week to see if we can help?\n\nRegards,\n${me().name}`, thanks: `Dear ${who},\n\nThank you for choosing ${s.company}. It was a pleasure working with ${comp}. If you need anything at all, I am a call away.\n\nWith gratitude,\n${me().name}` }[kind];
      return { html: `<p>Here is a draft you can use:</p><pre style="white-space:pre-wrap;font-family:inherit;background:var(--surface-2);padding:12px;border-radius:8px;border:1px solid var(--line)">${esc(body)}</pre>`, copy: body, acts: [{ label: 'Open in mail app', icon: 'mail', run: () => (location.href = 'mailto:?subject=' + encodeURIComponent(kind === 'payment' ? 'Payment reminder' : 'Following up') + '&body=' + encodeURIComponent(body)) }, { label: 'WhatsApp', icon: 'message-circle', run: () => window.open('https://wa.me/?text=' + encodeURIComponent(body), '_blank') }] };
    }
    // project plan
    if (/project plan|plan for|roadmap|launch plan|how do i (start|launch)|steps to/.test(ql)) {
      const topic = q.replace(/.*?(project plan for|plan for|roadmap for|launch plan for|steps to|how do i start|how do i launch)/i, '').trim() || 'the project';
      const phases = [['Discover', ['Define the goal and success metric for ' + topic, 'List stakeholders and constraints', 'Research 3 comparable examples']], ['Plan', ['Break the work into milestones', 'Estimate effort and budget', 'Assign owners and dates']], ['Build', ['Do the first milestone end-to-end', 'Weekly review of progress and risks', 'Adjust scope if needed']], ['Launch', ['Prepare announcement and training', 'Go live with a small group first', 'Collect feedback in week one']], ['Improve', ['Review results vs. the success metric', 'Document lessons learned', 'Plan the next iteration']]];
      return { html: `<p>A five-phase plan for <b>${esc(topic)}</b>:</p>${phases.map(([p, t], i) => `<h4>${i + 1}. ${p}</h4>${ul(t)}`).join('')}`, acts: [{ label: 'Create Tasks board', icon: 'kanban', run: () => { const lists = phases.map(([p]) => ({ id: uid('li'), name: p })).concat([{ id: uid('li'), name: 'Done' }]); const b = { id: uid('tb'), name: cap(topic).slice(0, 40), bg: 'linear-gradient(135deg,#FFD36E,#F5A524 60%,#B45309)', lists, labels: [], members: [me().id], owner: me().id, created: Date.now(), cards: [] }; phases.forEach(([, ts], i) => ts.forEach((t) => b.cards.push({ id: uid('c'), list: lists[i].id, title: t, labels: [], members: [me().id], checklist: [], comments: [], created: Date.now(), owner: me().id }))); Cos.db.tempo.boards.push(b); Cos.save(); Cos.go('#/tempo/board/' + b.id); } }, { label: 'Map it on Whiteboard', icon: 'pen-tool', go: '#/canvas' }] };
    }
    // SWOT
    if (/swot/.test(ql)) { const topic = q.replace(/.*swot( analysis)?( for| of)?/i, '').trim() || s.company; return { html: `<p>SWOT for <b>${esc(topic)}</b>:</p>${fmtTable(['Strengths', 'Weaknesses'], [['Trusted local service', 'Small team stretched at peaks'], ['Strong repeat customers', 'Limited marketing reach'], ['Fast installation', 'Dependence on few suppliers']])}${fmtTable(['Opportunities', 'Threats'], [['Hospitals & data centres expanding', 'Price competition from large brands'], ['Lithium upgrades & AMC upsell', 'Component price swings'], ['Government infra projects', 'Late payments squeezing cash']])}` }; }
    // names
    if (/name ideas|names for|brand name|tagline/.test(ql)) { const base = (q.match(/for\s+(.+)/i) || [])[1] || 'your product'; const roots = ['Volt', 'Aura', 'Nova', 'Prime', 'Core', 'Pulse', 'Zen', 'Astra', 'Flux', 'Vista']; const suf = ['ify', 'ly', 'io', 'hub', 'nest', 'wave', 'line', 'craft']; return { html: `<p>Name ideas for ${esc(base)}:</p>${ul(shuffle(roots).slice(0, 8).map((r) => `<b>${r}${pick(suf)}</b>`))}<p>Taglines:</p>${ul(['Power that never blinks.', 'Always on. Always yours.', 'Calm power for busy places.'])}` }; }
    // summarise
    if (/summari[sz]e|tl;?dr|summary/.test(ql)) { const text = q.replace(/^.*?(summari[sz]e( this)?( document)?:?)/i, '').trim(); if (text.length > 40) { const sents = text.split(/(?<=[.!?])\s+/); const words = text.toLowerCase().match(/\w{4,}/g) || []; const freq = {}; words.forEach((w) => (freq[w] = (freq[w] || 0) + 1)); const scored = sents.map((x, i) => ({ x, i, s: (x.toLowerCase().match(/\w{4,}/g) || []).reduce((a, w) => a + freq[w], 0) / Math.sqrt(x.length + 1) })); const top = scored.sort((a, b) => b.s - a.s).slice(0, 3).sort((a, b) => a.i - b.i); return { html: `<p><b>Summary</b></p>${ul(top.map((t) => esc(t.x)))}` }; } return { html: '<p>Paste the text after "summarise:" and I will pull out the key points.</p>' }; }
    // rewrite
    if (/rewrite|improve|polish|rephrase/.test(ql)) { const text = q.replace(/^.*?(rewrite|improve|polish|rephrase)( this)?:?/i, '').trim(); if (text) return { html: `<p>${esc(Cos.museRewrite(text))}</p>`, copy: Cos.museRewrite(text) }; }
    // marketing / ideas by category
    const cats = Object.keys(LIB); const hit = cats.find((c) => ql.includes(c.toLowerCase()));
    if (/idea|brainstorm|suggest|grow|increase|improve|how can|what should/.test(ql) || hit) {
      const topic = q.replace(/.*?(ideas? (for|about|on)|brainstorm|suggest(ions)? for|how can i|how do i|what should i do (about|for)?)/i, '').replace(/[?.!]$/, '').trim();
      const list = hit && !topic ? shuffle(LIB[hit]).slice(0, 6) : Cos.museIdeasFor(topic || 'growth', 6);
      return { html: `<p>${pick(['Here are some fresh angles', 'A few ideas to try', 'Some directions worth exploring'])}${topic ? ' for <b>' + esc(topic) + '</b>' : ''}:</p>${ol(list.map(esc))}<p>Want me to turn these into tasks or stickies?</p>`, ideas: list, acts: [{ label: 'Add as tasks', icon: 'kanban', run: () => { const b = Cos.db.tempo.boards[0]; if (!b) return Cos.toast('Create a Tasks board first'); list.forEach((t) => b.cards.push({ id: uid('c'), list: b.lists[0].id, title: t, labels: [], members: [me().id], checklist: [], comments: [], created: Date.now(), owner: me().id })); Cos.save(); Cos.toast(list.length + ' tasks added to ' + b.name, 'kanban'); } }, { label: 'Save as note', icon: 'edit-3', run: () => { Cos.db.tempo.notes.unshift({ id: uid('n'), title: 'Ideas: ' + (topic || hit || 'growth'), icon: '💡', html: '<ol>' + list.map((x) => `<li>${esc(x)}</li>`).join('') + '</ol>', owner: me().id, updated: Date.now() }); Cos.save(); Cos.toast('Saved to Tasks notes', 'edit-3'); } }] };
    }
    // greetings / help
    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/.test(ql)) return { html: `<p>Hi ${first}! 👋 I am Assistant. I can see your workspace, so ask me things like:</p>${ul(['"How is my pipeline?"', '"Which invoices are overdue?"', '"Plan my day"', '"Create a monthly budget for ₹5 lakh"', '"GST on ₹50,000 at 18%"', '"Project plan for opening a new branch"', '"Write a follow-up email to Ravi at Sunrise"'])}` };
    if (/what can you do|help|who are you/.test(ql)) return { html: `<p>I am <b>Assistant</b>, your on-device idea companion. I run entirely on this computer and read your Sales, Billing, Tasks and Docs data to:</p>${ul(['Spot risks — overdue invoices, stuck deals, low stock, due tasks', 'Plan your day and break projects into steps', 'Brainstorm ideas for sales, marketing, finance and operations', 'Draft emails, WhatsApp messages and case studies', 'Build budgets and GST calculations', 'Turn ideas into tasks, notes, stickies or spreadsheets'])}<p>I also pop up gentle suggestions while you work — you can silence them anytime from the bell menu.</p>` };
    // fallback
    const ideas = Cos.museIdeas(3);
    return { html: `<p>Here is how I would think about <b>${esc(q.replace(/[?]$/, ''))}</b>:</p>${ol(['Write down the outcome you want in one sentence.', 'List what is in your control this week.', 'Pick the smallest step that proves progress.', 'Set a date to review and adjust.'])}<p>Meanwhile, from your workspace:</p>${ul(ideas.map((i) => `<b>${esc(i.title)}</b> — ${esc(i.text)}`))}`, acts: ideas.filter((i) => i.go).slice(0, 2).map((i) => ({ label: i.title.slice(0, 32), icon: i.icon, go: i.go })) };
  }
  Cos.museRespond = respond;

  /* ---------- chat rendering ---------- */
  function msgHTML(m) { return `<div class="msg ${m.role === 'user' ? 'user' : 'ai'}">${m.role === 'user' ? Cos.avatar(me().name).replace('avatar', 'avatar who') : `<span class="who" style="background:linear-gradient(135deg,#FFD36E,#F5A524)">${icon('sparkles', 16)}</span>`}<div class="bubble">${m.role === 'user' ? esc(m.text) : m.html}${m.role !== 'user' ? `<div class="acts">${(m.acts || []).map((a, i) => `<button class="btn sm" data-act="${i}">${icon(a.icon || 'arrow-right', 14)} ${esc(a.label)}</button>`).join('')}<button class="btn sm ghost" data-copy>${icon('copy', 14)}</button></div>` : ''}</div></div>`; }
  const actMap = new WeakMap();
  function runChat(container, chat, opts) {
    const msgs = $('.msgs', container), ta = $('textarea', container);
    const draw = () => { msgs.innerHTML = chat.msgs.length ? chat.msgs.map(msgHTML).join('') : (opts.hero || ''); wire(); msgs.scrollTop = msgs.scrollHeight; };
    const wire = () => { $$('.msg.ai', msgs).forEach((el, idx) => { const aiMsgs = chat.msgs.filter((m) => m.role !== 'user'); const m = aiMsgs[idx]; if (!m) return; $$('[data-act]', el).forEach((b) => b.onclick = () => { const a = (actMap.get(m) || m.acts || [])[+b.dataset.act]; if (!a) return; if (a.go) { if (opts.onNav) opts.onNav(); Cos.go(a.go); } else if (a.run) a.run(); }); const cp = $('[data-copy]', el); if (cp) cp.onclick = () => { const d = document.createElement('div'); d.innerHTML = m.html; navigator.clipboard.writeText(m.copy || d.innerText); Cos.toast('Copied'); }; }); $$('[data-prompt]', msgs).forEach((b) => b.onclick = () => send(b.dataset.prompt)); };
    const send = async (text) => {
      text = (text || ta.value).trim(); if (!text) return; ta.value = ''; ta.style.height = '';
      chat.msgs.push({ role: 'user', text, t: Date.now() }); if (!chat.title || chat.title === 'New chat') chat.title = text.slice(0, 48);
      draw(); msgs.insertAdjacentHTML('beforeend', `<div class="msg ai" id="typing"><span class="who" style="background:linear-gradient(135deg,#FFD36E,#F5A524)">${icon('sparkles', 16)}</span><div class="bubble typing"><span></span><span></span><span></span></div></div>`); msgs.scrollTop = msgs.scrollHeight;
      await new Promise((r) => setTimeout(r, 450 + Math.random() * 500));
      const r = respond(text); const m = { role: 'ai', html: r.html, copy: r.copy, t: Date.now(), acts: (r.acts || []).map((a) => ({ label: a.label, icon: a.icon, go: a.go })) }; actMap.set(m, r.acts || []);
      $('#typing', msgs) && $('#typing', msgs).remove();
      // stream reveal
      const tmp = document.createElement('div'); tmp.innerHTML = msgHTML(m); const node = tmp.firstElementChild; msgs.appendChild(node); const bub = $('.bubble', node); const full = bub.innerHTML; const plain = r.html; let i = 0; const acts = $('.acts', bub).outerHTML;
      const step = Math.max(8, Math.round(plain.length / 60));
      await new Promise((res) => { const tick = () => { i = Math.min(plain.length, i + step); let cut = plain.slice(0, i); const lt = cut.lastIndexOf('<'), gt = cut.lastIndexOf('>'); if (lt > gt) cut = cut.slice(0, lt); bub.innerHTML = cut; msgs.scrollTop = msgs.scrollHeight; if (i < plain.length) requestAnimationFrame(tick); else { bub.innerHTML = full; res(); } }; tick(); });
      void acts;
      chat.msgs.push(m); chat.updated = Date.now(); Cos.save(); draw(); if (opts.onChange) opts.onChange();
    };
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(180, ta.scrollHeight) + 'px'; });
    $('[data-send]', container).onclick = () => send();
    const mic = $('[data-mic]', container); if (mic) mic.onclick = () => { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return Cos.toast('Voice input needs Chrome or Edge', null, 'error'); const r = new SR(); r.lang = 'en-IN'; r.onresult = (e) => { ta.value = e.results[0][0].transcript; send(); }; r.start(); Cos.toast('Listening…', 'mic'); };
    draw();
    return { send };
  }
  const composer = (ph) => `<div class="composer"><div class="composer-box"><textarea rows="1" placeholder="${esc(ph || 'Ask Assistant anything — ideas, plans, budgets, drafts…')}"></textarea><button class="icon-btn" data-mic data-tip="Voice">${icon('mic', 18)}</button><button class="btn primary icon" data-send>${icon('send', 17)}</button></div><p class="xs muted center mt-8">Assistant runs on this device and uses your workspace data. Check important numbers before acting.</p></div>`;
  const PROMPTS = [['trending-up', 'How is my pipeline?', 'Sales summary & next moves'], ['alert-circle', 'Which invoices are overdue?', 'Collections playbook'], ['calendar', 'Plan my day', 'From tasks & activities'], ['pie-chart', 'Create a monthly budget for ₹5 lakh', 'Allocation table'], ['percent', 'GST on ₹50,000 at 18%', 'CGST / SGST / IGST split'], ['lightbulb', 'Give me marketing ideas', 'Fresh angles'], ['flag', 'Project plan for opening a new branch', 'Phased plan → Tasks board'], ['mail', 'Write a follow-up email to Ravi at Sunrise Hospital', 'Ready-to-send draft']];
  const hero = () => `<div class="muse-hero"><div style="position:relative;display:grid;place-items:center"><div class="muse-orb"></div><span style="position:absolute;color:#F5A524">${icon('sparkles', 28)}</span></div><h1 style="font-size:30px">How can I help, ${esc(me().name.split(' ')[0])}?</h1><p class="muted">I know your deals, invoices, stock, tasks and files. Ask for ideas, plans, budgets or drafts.</p><div class="prompt-grid">${PROMPTS.map(([i, p, d]) => `<button class="prompt-card" data-prompt="${esc(p)}"><span style="color:#F5A524">${icon(i, 18)}</span><b>${esc(p)}</b><span class="xs">${esc(d)}</span></button>`).join('')}</div></div>`;


  /* ---------- Idea Studio: parameter bundle -> many live ideas (not a chatbot) ---------- */
  const E = () => Cos.MuseEngine;
  function defaults() {
    const m = M(); const co = Cos.db.meta.company || {};
    return Object.assign({ industry: 'Power & UPS / Electricals', profession: 'Business owner / Founder', stage: 'Growing (1–5 yrs)', market: 'Local (my city)', cust: 'B2B (businesses)', team: '2–10', budget: '₹25k – ₹2 lakh', time: 'This quarter', risk: 'Balanced', goals: ['Grow revenue', 'Win new customers'], channels: ['WhatsApp', 'Referrals', 'Field sales'], creativity: 50, count: 9, depth: 'Detailed', focus: '', seed: 1, live: true, company: co.name || '' }, m.params || {});
  }
  const sel = (id, label, list, v) => `<label class="field"><span>${label}</span><select class="select sm" data-p="${id}">${list.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const chipsIn = (id, list, v) => `<div class="chips-in" data-pm="${id}">${list.map((o) => `<label><input type="checkbox" value="${esc(o)}" ${v.includes(o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`;
  function paramsHTML(P, compact) {
    const e = E();
    return `${sel('industry', 'Industry', Object.keys(e.IND), P.industry)}${sel('profession', 'Your profession / role', Object.keys(e.PROF), P.profession)}
      <label class="field"><span>Focus (product, service or problem — optional)</span><input class="input sm" data-p="focus" value="${esc(P.focus)}" placeholder="e.g. lithium battery UPS, weekday footfall"></label>
      <div><div class="label xs mb-8" style="font-weight:600">Goals</div>${chipsIn('goals', e.GOALS, P.goals)}</div>
      ${compact ? '' : `<div class="form-grid">${sel('stage', 'Business stage', e.STAGES, P.stage)}${sel('market', 'Market', e.MARKETS, P.market)}${sel('cust', 'Customers', e.CUST, P.cust)}${sel('team', 'Team size', ['Just me', '2–10', '11–50', '51–200', '200+'], P.team)}</div>`}
      <div class="form-grid">${sel('budget', 'Budget', e.BUD, P.budget)}${sel('time', 'Timeframe', e.TIME, P.time)}${sel('risk', 'Risk appetite', e.RISK, P.risk)}${sel('depth', 'Detail', ['Quick', 'Detailed'], P.depth)}</div>
      ${compact ? '' : `<div><div class="label xs mb-8" style="font-weight:600">Channels you can use</div>${chipsIn('channels', e.CHANNELS, P.channels)}</div>`}
      <label class="field"><span>Creativity · ${P.creativity}%</span><input type="range" min="0" max="100" step="5" data-p="creativity" value="${P.creativity}"></label>
      ${compact ? '' : sel('count', 'Ideas per run', ['6', '9', '12', '18'], String(P.count))}`;
  }
  function readParams(root, P) {
    $$('[data-p]', root).forEach((el) => { const k = el.dataset.p; P[k] = k === 'creativity' || k === 'count' ? +el.value : el.value; });
    $$('[data-pm]', root).forEach((el) => { P[el.dataset.pm] = $$('input:checked', el).map((i) => i.value); });
    return P;
  }
  const lvl = (n, max) => `<div class="bar"><i style="width:${Math.round((n / max) * 100)}%"></i></div>`;
  function ideaHTML(i, saved) {
    return `<article class="idea-card" data-iid="${esc(i.id)}"><div class="row between" style="gap:8px;align-items:flex-start"><span class="badge p">${esc(i.pattern)}</span><span class="badge ${i.fit >= 70 ? 'g' : i.fit >= 45 ? 'y' : 'n'}">${i.fit}% fit</span></div>
      <h3>${esc(i.title)}</h3><p class="small muted" style="margin:0">${esc(i.text)}</p>
      ${i.why && i.why.length ? `<div class="xs" style="color:var(--success)">${icon('activity', 12)} Live signal: ${esc(i.why.join(' · '))}</div>` : ''}
      <ol>${i.steps.map((st) => `<li>${esc(st)}</li>`).join('')}</ol>
      <div class="xs muted"><b>${esc(i.profession.split(' /')[0])} lens:</b> ${esc(i.lens)} · Track ${esc(i.kpis.join(', '))}</div>
      <div class="score"><div>Impact${lvl(i.impact, 5)}</div><div>Effort${lvl(i.effort, 5)}</div><div>Risk${lvl(i.risk + 1, 4)}</div><div>Fit${lvl(i.fit, 100)}</div></div>
      <div class="meta"><span class="badge n">${icon('rupee', 11)} ${esc(i.cost)}</span><span class="badge n">${icon('clock', 11)} ${esc(i.weeks)}</span></div>
      <div class="row wrap" style="gap:6px">${saved ? `<button class="btn sm danger" data-ia="unsave">${icon('trash-2', 13)} Remove</button>` : `<button class="btn sm" data-ia="save">${icon('bookmark', 13)} Save</button>`}<button class="btn sm" data-ia="tempo">${icon('check-square', 13)} Make tasks</button><button class="btn sm" data-ia="assign">${icon('users', 13)} Assign</button><button class="btn sm ghost" data-ia="copy">${icon('copy', 13)}</button></div></article>`;
  }
  function ideaActions(root, list, after) {
    root.onclick = (e) => {
      const b = e.target.closest('[data-ia]'); if (!b) return; const card = b.closest('[data-iid]'); const i = list().find((x) => x.id === card.dataset.iid); if (!i) return; const m = M(); m.saved = m.saved || [];
      const a = b.dataset.ia;
      if (a === 'save') { if (!m.saved.some((x) => x.id === i.id)) m.saved.unshift(Object.assign({ savedAt: Date.now(), owner: me().id }, i)); Cos.save(); Cos.toast('Saved to Assistant · Saved ideas', 'bookmark'); }
      if (a === 'unsave') { m.saved = m.saved.filter((x) => x.id !== i.id); Cos.save(); after && after(); }
      if (a === 'copy') { const txt = i.title + '\n' + i.text + '\n' + i.steps.map((x, k) => k + 1 + '. ' + x).join('\n'); navigator.clipboard && navigator.clipboard.writeText(txt); Cos.toast('Copied'); }
      if (a === 'tempo') { const tb = Cos.db.tempo.boards[0]; if (!tb) return Cos.toast('Create a Tasks board first'); tb.cards.push({ id: uid('c'), list: tb.lists[0].id, title: i.title.slice(0, 120), desc: i.text + '\n\nFrom Assistant Idea Studio', labels: [], created: Date.now(), owner: me().id, members: [me().id], checklist: i.steps.map((st) => ({ id: uid('k'), t: st, done: false })), comments: [] }); Cos.save(); Cos.toast('Added to Tasks with ' + i.steps.length + ' checklist steps', 'check-square'); }
      if (a === 'assign') { if (Cos.rosterAssign) Cos.rosterAssign({ title: i.title, desc: i.text, steps: i.steps, kind: 'Work' }); else Cos.toast('Open HR to assign work'); }
    };
  }
  function studioView(ctx) {
    const P = defaults(); let ideas = []; let liveT = null;
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Idea Studio</h1><p>Set the parameters — Assistant combines ${Object.keys(E().IND).length} industries, ${Object.keys(E().PROF).length} professions and ${E().GOALS.length} goals with your live workspace data to generate ideas instantly.</p></div>
      <div class="row" style="gap:8px"><label class="row small" style="gap:6px"><span class="live-dot" id="ld"></span><input type="checkbox" id="live" ${P.live ? 'checked' : ''}> Live ideas</label><button class="btn" id="remix">${icon('refresh-cw', 15)} Remix</button><button class="btn" id="aigen">${icon('cpu', 15)} AI ideas</button><button class="btn primary" id="gen">${icon('sparkles', 15)} Generate</button></div></div>
      <div class="studio"><aside class="params card" id="pr">${paramsHTML(P)}</aside><section><div class="row between mb-16"><span class="small muted" id="meta"></span><div class="pill-tabs" id="sortT"><button class="on" data-s="fit">Best fit</button><button data-s="impact">Highest impact</button><button data-s="effort">Least effort</button></div></div><div class="ideas-grid" id="ig"></div></section></div>`;
    let sortBy = 'fit';
    const run = (newSeed) => {
      readParams($('#pr', ctx.el), P); if (newSeed) P.seed = Math.floor(Math.random() * 1e6); M().params = Object.assign({}, P); Cos.save();
      ideas = E().generate(P, E().signals());
      if (sortBy === 'impact') ideas.sort((a, b) => b.impact - a.impact); if (sortBy === 'effort') ideas.sort((a, b) => a.effort - b.effort);
      $('#ig', ctx.el).innerHTML = ideas.map((i) => ideaHTML(i)).join('') || Cos.empty('lightbulb', 'Pick at least one goal', '');
      $('#meta', ctx.el).textContent = ideas.length + ' ideas for ' + P.profession.split(' /')[0].toLowerCase() + ' · ' + P.industry + ' · updated ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const lab = $('[data-p="creativity"]', ctx.el); if (lab) lab.previousElementSibling.textContent = 'Creativity · ' + P.creativity + '%';
    };
    const deb = Cos.debounce(() => run(false), 180);
    $('#pr', ctx.el).addEventListener('input', deb); $('#pr', ctx.el).addEventListener('change', deb);
    $('#gen', ctx.el).onclick = () => run(true);
    $('#aigen', ctx.el).onclick = async (e) => { readParams($('#pr', ctx.el), P); const b = e.currentTarget; b.disabled = true; b.innerHTML = 'Thinking…'; try { const extra = await Cos.museAIIdeas(P); ideas = extra.concat(ideas); $('#ig', ctx.el).innerHTML = ideas.map((i) => ideaHTML(i)).join(''); $('#meta', ctx.el).textContent = extra.length + ' AI ideas added for ' + P.industry; } catch (err) { Cos.toast(err.message, null, 'error'); } b.disabled = false; b.innerHTML = `${icon('cpu', 15)} AI ideas`; }; $('#remix', ctx.el).onclick = () => run(true);
    $$('#sortT button', ctx.el).forEach((b) => b.onclick = () => { sortBy = b.dataset.s; $$('#sortT button', ctx.el).forEach((x) => x.classList.toggle('on', x === b)); run(false); });
    const setLive = () => { clearInterval(liveT); P.live = $('#live', ctx.el).checked; $('#ld', ctx.el).style.visibility = P.live ? 'visible' : 'hidden'; if (P.live) liveT = setInterval(() => { if (!document.hidden) run(true); }, 45000); };
    $('#live', ctx.el).onchange = () => { setLive(); run(false); };
    ideaActions($('#ig', ctx.el), () => ideas);
    setLive(); run(false);
    Cos.cleanup = () => clearInterval(liveT);
  }
  function savedView(ctx) {
    const m = M(); const list = () => Cos.visible(m.saved || []);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Saved ideas</h1><p>Ideas you kept from the studio. Turn them into tasks or assign them to your team.</p></div><a class="btn primary" href="#/muse/studio">${icon('sparkles', 15)} Open studio</a></div><div class="ideas-grid" id="ig">${list().map((i) => ideaHTML(i, true)).join('') || Cos.empty('bookmark', 'No saved ideas yet', 'Press Save on any idea in the studio.')}</div>`;
    ideaActions($('#ig', ctx.el), list, () => ctx.refresh());
  }

  /* ---------- app views ---------- */
  function chatView(ctx, id) {
    const m = M(); m.chats = m.chats || [];
    let chat = id ? m.chats.find((c) => c.id === id) : null;
    if (!chat) { chat = { id: uid('ch'), title: 'New chat', msgs: [], owner: me().id, created: Date.now(), updated: Date.now() }; }
    const mine = Cos.visible(m.chats).filter((c) => c.msgs.length).sort((a, b) => b.updated - a.updated);
    ctx.el.innerHTML = `<div class="muse-layout"><aside class="muse-side"><button class="btn primary block" id="nc" style="background:#F5A524;border-color:#F5A524">${icon('plus', 16)} New chat</button><div class="nav-sec">Recent</div>${mine.map((c) => `<div class="chat-i ${c.id === chat.id ? 'on' : ''}" data-c="${c.id}">${icon('message-circle', 15)}<span class="grow ellipsis">${esc(c.title)}</span><button class="icon-btn sm" data-cd="${c.id}">${icon('x', 13)}</button></div>`).join('') || '<p class="xs muted" style="padding:6px 10px">Your chats appear here.</p>'}<div class="nav-sec">Idea library</div>${Object.keys(LIB).map((k) => `<div class="chat-i" data-lib="${k}">${icon('lightbulb', 15)}<span>${k}</span></div>`).join('')}</aside><div class="muse-main"><div class="msgs"></div>${composer()}</div></div>`;
    runChat(ctx.el, chat, { hero: hero(), onChange: () => { if (!m.chats.includes(chat)) { m.chats.unshift(chat); Cos.save(); history.replaceState(null, '', '#/muse/chat/' + chat.id); } } });
    $('#nc', ctx.el).onclick = () => Cos.go('#/muse/chat/new' + Date.now());
    $$('[data-c]', ctx.el).forEach((el) => el.onclick = (e) => { if (e.target.closest('[data-cd]')) return; Cos.go('#/muse/chat/' + el.dataset.c); });
    $$('[data-cd]', ctx.el).forEach((b) => b.onclick = () => { m.chats = m.chats.filter((c) => c.id !== b.dataset.cd); Cos.save(); Cos.go('#/muse'); });
    $$('[data-lib]', ctx.el).forEach((el) => el.onclick = () => { const k = el.dataset.lib; const ta = $('.composer textarea', ctx.el); ta.value = 'Give me ' + k.toLowerCase() + ' ideas'; $('[data-send]', ctx.el).click(); });
    setTimeout(() => $('.composer textarea', ctx.el) && $('.composer textarea', ctx.el).focus(), 50);
  }
  function ideasView(ctx) {
    const ideas = Cos.museIdeas(8);
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Ideas for you</h1><p>Generated from your live workspace. Refresh for new angles.</p></div><button class="btn" id="rf">${icon('refresh-cw')} Refresh</button></div>
      <div class="grid-2 stagger">${ideas.map((i) => `<div class="card"><div class="row" style="gap:12px;align-items:flex-start"><span class="idea-ic" style="width:40px;height:40px">${icon(i.icon, 20)}</span><div class="grow"><b>${esc(i.title)}</b><p class="small muted mt-8">${esc(i.text)}</p><div class="row mt-16"><button class="btn sm" data-ask="${esc(i.prompt)}">${icon('sparkles', 14)} Ask Assistant</button>${i.go ? `<a class="btn sm ghost" href="${i.go}">Open</a>` : ''}</div></div></div></div>`).join('')}</div>
      <h3 class="sec-t">Idea library</h3><div class="grid-3">${Object.entries(LIB).map(([k, list]) => `<div class="card"><div class="card-h"><h3>${k}</h3></div>${ul(list.slice(0, 4).map(esc))}<button class="btn sm ghost" data-ask="Give me ${k.toLowerCase()} ideas">More ${k.toLowerCase()} ideas</button></div>`).join('')}</div>`;
    $('#rf').onclick = () => ctx.refresh();
    $$('[data-ask]', ctx.el).forEach((b) => b.onclick = () => Cos.go('#/muse/studio'));
  }
  function settingsView(ctx) {
    const s = Cos.db.settings;
    ctx.el.innerHTML = `<div class="page-h"><div><h1>Assistant preferences</h1><p>Control how and when Assistant speaks up.</p></div></div><div class="card" style="max-width:720px">
      <div class="set-row"><div class="grow"><b>Idea pop-ups across apps</b><p class="small muted">Gentle cards with ideas based on what is happening in your workspace.</p></div><label class="toggle"><input type="checkbox" id="mp" ${s.musePopups !== false ? 'checked' : ''}><span></span></label></div>
      <div class="set-row"><div class="grow"><b>Silent mode</b><p class="small muted">Collect notifications quietly in the bell. No pop-ups at all.</p></div><label class="toggle"><input type="checkbox" id="ms" ${s.museSilent ? 'checked' : ''}><span></span></label></div>
      <div class="set-row"><div class="grow"><b>Frequency</b><p class="small muted">Minimum time between pop-ups.</p></div><select class="select sm" id="mf" style="width:170px">${[['3', 'Every 3 minutes'], ['10', 'Every 10 minutes'], ['30', 'Every 30 minutes'], ['60', 'Hourly']].map(([v, l]) => `<option value="${v}" ${String(s.museFreq || 10) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="set-row"><div class="grow"><b>Try it now</b><p class="small muted">Show a sample pop-up.</p></div><button class="btn sm" id="mt">${icon('sparkles', 14)} Preview</button></div>
      <div class="set-row"><div class="grow"><b>Clear chat history</b><p class="small muted">${(M().chats || []).length} chats stored on this device.</p></div><button class="btn sm danger" id="mc">Clear</button></div></div>`;
    $('#mp').onchange = (e) => { s.musePopups = e.target.checked; Cos.save(); }; $('#ms').onchange = (e) => { s.museSilent = e.target.checked; Cos.save(); }; $('#mf').onchange = (e) => { s.museFreq = +e.target.value; Cos.save(); };
    $('#mt').onclick = () => showPopup(true);
    $('#mc').onclick = async () => { if (await Cos.confirm('Clear all Assistant chats?', '')) { M().chats = []; Cos.save(); ctx.refresh(); } };
  }

  /* ---------- floating panel (any app) ---------- */
  Cos.openMusePanel = function (focus) {
    let p = $('.muse-drawer'); if (p && !focus) { p.remove(); return; } if (p) p.remove();
    const P = defaults(); if (focus) P.focus = String(focus).replace(/[?]$/, '').slice(0, 80); P.count = 5; P.depth = 'Quick';
    p = document.createElement('div'); p.className = 'muse-drawer';
    p.innerHTML = `<div class="row between" style="padding:12px 14px;border-bottom:1px solid var(--line)"><div class="row" style="gap:10px">${Cos.appTile('muse', 28)}<div><b>Assistant ideas</b><div class="xs muted">Change any parameter — ideas update instantly</div></div></div><div class="row" style="gap:2px"><a class="icon-btn" href="#/muse/studio" data-tip="Open Idea Studio">${icon('maximize-2', 16)}</a><button class="icon-btn" data-close>${icon('x', 18)}</button></div></div>
      <div class="md-b"><details class="card" style="padding:12px"><summary class="small" style="cursor:pointer;font-weight:600">Parameters</summary><div class="col mt-8" style="gap:10px" id="mpp">${paramsHTML(P, true)}</div></details><div id="mpi" class="col" style="gap:10px"></div></div>`;
    document.body.appendChild(p);
    $('[data-close]', p).onclick = () => p.remove(); $('a', p).onclick = () => p.remove();
    let ideas = [];
    const run = () => { readParams($('#mpp', p), P); ideas = E().generate(P, E().signals()); $('#mpi', p).innerHTML = ideas.map((i) => ideaHTML(i)).join(''); };
    const deb = Cos.debounce(run, 160); $('#mpp', p).addEventListener('input', deb); $('#mpp', p).addEventListener('change', deb);
    ideaActions($('#mpi', p), () => ideas); run();
  };

  /* ---------- pop-ups ---------- */
  let lastPop = 0;
  function showPopup(force) {
    const s = Cos.db.settings; if (!Cos.user() || ['driver', 'sales'].includes(Cos.user().role)) return; if (!force && (s.museSilent || s.musePopups === false)) return;
    if (!force && Date.now() - lastPop < Math.max(20, s.museFreq || 20) * 60000) return; const dayKey = 'pops' + today(); if (!force && (M()[dayKey] || 0) >= 4) return; if ($('.muse-pop') || $('.overlay') || $('.present')) return;
    const dismissed = M().dismissed || (M().dismissed = []);
    const idea = Cos.museIdeas(8).find((i) => !dismissed.includes(i.title + today())) ; if (!idea) return; lastPop = Date.now(); Object.keys(M()).forEach((k) => { if (/^pops\d/.test(k) && k !== dayKey) delete M()[k]; }); M()[dayKey] = (M()[dayKey] || 0) + 1; dismissed.push(idea.title + today());
    const el = document.createElement('div'); el.className = 'muse-pop';
    el.innerHTML = `<div class="row" style="gap:12px;align-items:flex-start"><span class="idea-ic" style="width:38px;height:38px">${icon(idea.icon, 19)}</span><div class="grow"><div class="xs" style="color:var(--brand);font-weight:600;letter-spacing:.06em;text-transform:uppercase">Assistant suggests</div><b style="display:block;margin-top:2px">${esc(idea.title)}</b><p class="small muted mt-4">${esc(idea.text)}</p><div class="row wrap mt-8" style="gap:6px"><button class="btn sm primary" data-a="ask" style="background:#F5A524;border-color:#F5A524">${icon('sparkles', 13)} Ask Assistant</button>${idea.go ? '<button class="btn sm" data-a="go">Open</button>' : ''}<button class="btn sm ghost" data-a="later">Later</button><button class="btn sm ghost" data-a="mute" data-tip="Silence pop-ups">${icon('bell-off', 13)}</button></div></div><button class="icon-btn sm" data-a="x">${icon('x', 14)}</button></div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
    el.onclick = (e) => { const a = e.target.closest('[data-a]'); if (!a) return; const k = a.dataset.a; if (k === 'ask') { if (idea.go) Cos.go(idea.go); Cos.openMusePanel(); } if (k === 'go') Cos.go(idea.go); if (k === 'later' || k === 'x') dismissed.push(idea.title + today()); if (k === 'mute') { s.museSilent = true; Cos.toast('Assistant is silent. Turn pop-ups back on from the bell menu.', 'bell-off'); } Cos.save(); close(); };
    let hov = false; el.onmouseenter = () => { hov = true; }; el.onmouseleave = () => { hov = false; }; const auto = () => { if (!el.isConnected) return; if (hov) return setTimeout(auto, 4000); close(); }; setTimeout(auto, 14000);
    Cos.db.notifications.unshift({ id: uid('n'), t: Date.now(), read: false, user: me().id, icon: idea.icon, title: idea.title, body: idea.text, go: idea.go }); Cos.updateBell();
  }
  /* pop-ups only when you are idle-ish: not while typing, not in a dialog, not on Assistant itself, max 4 a day */
  let lastAct = Date.now(); const bootAt = Date.now();
  ['keydown', 'mousedown', 'touchstart', 'wheel'].forEach((ev) => document.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
  const goodMoment = () => { const a = document.activeElement; if (document.hidden) return false; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return false; if (Date.now() - lastAct < 15000 || Date.now() - lastAct > 10 * 60000) return false; if (/^#\/(muse|login|setup|settings)/.test(location.hash)) return false; if ($('.menu') || $('.cmdk') || $('#bgtray')) return false; return Date.now() - bootAt > 3 * 60000; };
  Cos.museScheduler = function () { setInterval(() => { if (goodMoment()) showPopup(); }, 30000); };
  Cos.museOnRoute = function () { /* popups are time-based; route hook reserved */ };

  function render(view, ctx) {
    if (view === 'ideas') return ideasView(ctx);
    if (view === 'prefs') return settingsView(ctx);
    if (view === 'saved') return savedView(ctx);
    if (view === 'chat') return chatView(ctx, ctx.params[0]);
    if (view === 'ai') return Cos.museAI.chatView(ctx, ctx.params[0]);
    if (view === 'aisettings') return Cos.museAI.settingsView(ctx);
    return studioView(ctx);
  }
  Cos.register('muse', {
    name: 'Assistant', cat: 'Idea engine', icon: 'sparkles', tagline: 'Set industry, profession, goals and budget — get many scored business ideas in real time.',
    nav: [{ id: 'ai', label: 'AI Chat', icon: 'message-circle' }, { id: 'studio', label: 'Idea Studio', icon: 'sparkles' }, { id: 'ideas', label: 'From my workspace', icon: 'activity' }, { id: 'saved', label: 'Saved ideas', icon: 'bookmark' }, { id: 'aisettings', label: 'Connect AI', icon: 'cpu' }, { id: 'prefs', label: 'Preferences', icon: 'sliders' }],
    navAlias: {}, init: (db) => { if (!db.muse.chats) db.muse.chats = []; if (!db.muse.saved) db.muse.saved = []; }, render,
    stat: () => ({ v: Cos.museIdeas(8).length, l: 'ideas waiting' })
  });
})();
