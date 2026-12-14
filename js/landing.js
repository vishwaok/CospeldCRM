(function () {
  'use strict';
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const APPS = [
    { id: 'orbit', name: 'Sales', cat: 'Sales & CRM', icon: 'target', text: 'Contacts, deals and the context that keeps every conversation moving — with GST quotations.', feats: ['Leads, contacts, accounts & deals', 'Drag-and-drop pipeline with probabilities', 'Lead conversion & record timelines', 'GST quotations → Billing invoices', 'Campaigns, email templates & reports', 'Excel / CSV import & export'], url: 'orbit/deals', shot: 'orbit' },
    { id: 'ledger', name: 'Billing', cat: 'Finance & GST', icon: 'rupee', text: 'Vyapar-style billing with CGST, SGST and IGST, stock, khata, expenses and return-ready reports.', feats: ['Sale, purchase, estimate, challan, credit & debit notes', 'Auto CGST + SGST or IGST from place of supply', 'A4 modern / classic / thermal print with UPI QR', 'Party khata, payments, cash & bank', 'Stock with low-stock alerts', 'GSTR-1, GSTR-3B, P&L, day book'], url: 'ledger/invoice', shot: 'ledger' },
    { id: 'forma', name: 'Docs', cat: 'Office suite', icon: 'layers', text: 'Write, build, present and calculate — together, with large files in mind.', feats: ['Docs with ribbon, styles, tables, TOC & DOCX export', 'Sheets with 60+ formulas, charts, XLSX import/export', 'Slides with themes, animations & presenter mode', 'PDF reader with highlight, draw, sign & stamp', 'Drag & drop DOCX, XLSX, PPTX, PDF, CSV, MD', 'Templates, folders, sharing & starring'], url: 'forma/sheet', shot: 'forma' },
    { id: 'canvas', name: 'Whiteboard', cat: 'Ideas & diagrams', icon: 'pen-tool', text: 'From first spark to mapped plan, draw the connections that move work forward.', feats: ['Infinite board with stickies, shapes & pen', 'Smart connectors that follow shapes', 'Sections, tables, stamps & comments', 'Templates: flowchart, mind map, retro, SWOT', 'Timer and dot-voting for workshops', 'Export PNG / SVG, minimap navigation'], url: 'canvas/board', shot: 'canvas' },
    { id: 'tempo', name: 'Tasks', cat: 'Projects & tasks', icon: 'kanban', text: 'A calm home for sprints, assignments, notes and the next thing to do.', feats: ['Trello-style boards with drag & drop', 'Cards: labels, members, checklists, files, comments', 'Board, table, calendar & sprint views', 'Burndown charts and story points', 'Notes with slash commands', 'My tasks across every board'], url: 'tempo/board', shot: 'tempo' },
    { id: 'muse', name: 'Assistant', cat: 'AI chat & ideas', icon: 'sparkles', text: 'A real AI chat that writes any content, plus an Idea Studio driven by industry, profession, budget and goals.', feats: ['Claude, ChatGPT, Gemini or offline Ollama', 'Emails, proposals, posts, translations, code', 'Uses your workspace data when you allow it', 'Idea Studio: 30 industries × 16 professions', 'Scored ideas → tasks in one click', 'Key stays on your computer'], url: 'muse', shot: 'muse' },
    { id: 'roster', name: 'HR', cat: 'People & HR', icon: 'users', text: 'Attendance with location, leave, work assignment, reviews, kudos and payroll.', feats: ['Check-in / out with GPS', 'Monthly attendance register & CSV', 'Leave requests, approvals & balances', 'Assign work to many people with industry catalogues', 'Reviews, 360° feedback & kudos', 'Attendance-based payroll'], url: 'roster', shot: 'roster' },
    { id: 'dash', name: 'Delivery', cat: 'Delivery & fleet', icon: 'truck', text: 'Ola / Porter-style delivery: book, offer to the nearest driver, track live on the map.', feats: ['Bike or cargo booking with fare estimate', 'Pin any location on the map', 'Multiple stops per trip', 'Job offers with 60-second accept', 'Live map: free, busy, delivering', 'OTP and cash on delivery'], url: 'dash', shot: 'dash' },
    { id: 'nimbus', name: 'Planner', cat: 'Workspace suite', icon: 'cloud', text: 'Calendar, forms, bookings, lists, approvals and announcements — your Google / Zoho / 365 toolkit.', feats: ['One calendar across every app', 'Forms & surveys with QR links', 'Bookings with staff & reminders', 'Lists and help-desk tickets', 'Approvals with comments', 'Company announcements'], url: 'nimbus', shot: 'nimbus' },
    { id: 'keystone', name: 'Admin', cat: 'Admin & access', icon: 'shield', text: 'One considered view of people, workspaces, product access and billing.', feats: ['Create logins & reset passwords', 'Per-person app access and teams', 'Plans, seats and paid add-ons', 'Live activity monitor', 'Data explorer for every account', 'Security & backup controls'], url: 'keystone', shot: 'keystone' }
  ];
  let shotTheme = 'dark';
  try { shotTheme = localStorage.getItem('lp.shots') || 'dark'; } catch (e) { /* */ }
  const applyShots = () => { $$('img[data-shot]').forEach((im) => { im.src = 'assets/shots/' + im.dataset.shot + '-' + shotTheme + '.jpg'; }); $$('#shotTheme button').forEach((b) => b.classList.toggle('on', b.dataset.th === shotTheme)); };
  document.addEventListener('DOMContentLoaded', () => {
    $$('#shotTheme button').forEach((b) => b.onclick = () => { shotTheme = b.dataset.th; try { localStorage.setItem('lp.shots', shotTheme); } catch (e) { /* */ } applyShots(); });
    setTimeout(applyShots, 0);
    $('#lg').innerHTML = logoMark(30); $('#lg2').innerHTML = logoMark(26); $('#yr').textContent = new Date().getFullYear();
    $$('.ap').forEach((el) => { const a = APPS.find((x) => x.id === el.dataset.app); el.innerHTML = icon(a.icon, 16); });
    $('#appsGrid').innerHTML = APPS.map((a, i) => `<a class="app reveal" href="app.html#/${a.id}" style="--d:${i * 60}ms"><span class="ap big t-${a.id}">${icon(a.icon, 24)}</span><span class="cat">${a.cat}</span><h3>${a.name}</h3><p>${a.text}</p><span class="go">Open ${a.name} ${icon('arrow-right', 15)}</span></a>`).join('');
    // tour
    let cur = 0, timer = null;
    $('#tourTabs').innerHTML = APPS.map((a, i) => `<button data-t="${i}" class="${i ? '' : 'on'}"><span class="ap t-${a.id}">${icon(a.icon, 15)}</span>${a.name}</button>`).join('');
    const show = (i) => {
      cur = i; const a = APPS[i];
      $$('#tourTabs button').forEach((b) => b.classList.toggle('on', +b.dataset.t === i));
      $('#tourCopy').innerHTML = `<span class="cat">${a.cat}</span><h3>${a.name}</h3><p>${a.text}</p><ul class="ticks">${a.feats.map((f, k) => `<li style="--d:${k * 70}ms">${icon('check', 15)} ${f}</li>`).join('')}</ul><a class="lp-btn primary" href="app.html#/${a.id}">Open ${a.name} ${icon('arrow-right', 15)}</a>`;
      $('#tourUrl').textContent = 'localhost:4321/#/' + a.url;
      const m = $('#tourMedia'); m.classList.remove('in'); void m.offsetWidth;
      m.innerHTML = `<img data-shot="${a.shot}" src="assets/shots/${a.shot}-${shotTheme}.jpg" alt="${a.name}">`;
      m.classList.add('in');
      const bar = $('#tourBar'); bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = 'width 9s linear'; bar.style.width = '100%';
      clearTimeout(timer); timer = setTimeout(() => show((cur + 1) % APPS.length), 9000);
    };
    $$('#tourTabs button').forEach((b) => b.onclick = () => show(+b.dataset.t));
    show(0);
    // chat demo
    const convo = [['u', 'Which invoices are overdue?'], ['a', '<b>2 invoices</b> are overdue worth <b>₹1,86,400</b>. Apex Textiles (12 days) and Nimbus IT Park (4 days). Want me to draft WhatsApp reminders?'], ['u', 'Plan my day'], ['a', '<b>Morning:</b> Install 60 kVA UPS at Sunrise Hospital.<br><b>Midday:</b> Call hot lead Deepak at Lotus Pharma.<br><b>Afternoon:</b> Send 2 payment reminders, update tomorrow\'s list.'], ['u', 'GST on ₹50,000 at 18%'], ['a', 'Intra-state: CGST ₹4,500 + SGST ₹4,500. Inter-state: IGST ₹9,000. Total ₹59,000.']];
    const cd = $('#chatDemo'); let k = 0;
    const step = () => { if (k >= convo.length) { setTimeout(() => { cd.innerHTML = ''; k = 0; step(); }, 4000); return; } const [w, t] = convo[k++]; const el = document.createElement('div'); el.className = 'cm ' + w; el.innerHTML = w === 'a' ? `<span class="ap t-muse">${icon('sparkles', 14)}</span><div>${t}</div>` : `<div>${t}</div>`; cd.appendChild(el); while (cd.children.length > 5) cd.firstElementChild.remove(); setTimeout(step, w === 'u' ? 900 : 2200); };
    const io2 = new IntersectionObserver((es) => { if (es[0].isIntersecting) { step(); io2.disconnect(); } }); io2.observe(cd);
    // orbit map
    const om = $('#orbitMap'); om.innerHTML = `<div class="om-core">${logoMark(64)}<b>Cospeld data</b><small>JSON · files · backups</small></div>` + APPS.map((a, i) => { const ang = (i / APPS.length) * Math.PI * 2 - Math.PI / 2; return `<div class="om-node" style="--x:${Math.cos(ang) * 42}%;--y:${Math.sin(ang) * 40}%;--d:${i * 0.15}s"><span class="ap t-${a.id}">${icon(a.icon, 18)}</span><b>${a.name}</b></div>`; }).join('') + `<svg class="om-lines" viewBox="-50 -50 100 100" preserveAspectRatio="none">${APPS.map((a, i) => { const ang = (i / APPS.length) * Math.PI * 2 - Math.PI / 2; return `<line x1="0" y1="0" x2="${Math.cos(ang) * 42}" y2="${Math.sin(ang) * 40}" style="--d:${i * 0.2}s"/>`; }).join('')}</svg>`;
    // reveal on scroll
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$('.reveal').forEach((el) => io.observe(el));
    // nav
    const nav = $('#nav'); addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 20), { passive: true });
    $('#burger').onclick = () => nav.classList.toggle('open'); $$('.lp-links a').forEach((a) => a.onclick = () => nav.classList.remove('open'));
    // parallax hero
    const hs = $('#heroShot'); addEventListener('mousemove', (e) => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const x = (e.clientX / innerWidth - 0.5) * 2, y = (e.clientY / innerHeight - 0.5) * 2; hs.style.setProperty('--rx', (-y * 3) + 'deg'); hs.style.setProperty('--ry', (x * 4) + 'deg'); }, { passive: true });
    hydrateIcons();
  });
})();
