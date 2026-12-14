/* Assistant Idea Engine — parameter bundle + knowledge base that generates many business / profession ideas in real time.
   Runs fully on the device (no external LLM). Ideas are assembled from industry knowledge x profession lens x goal
   x strategy patterns, then scored for fit against budget, time, risk, team and live workspace signals. */
(function () {
  'use strict';

  /* ---------- industries: offers, customers, pains, channels ---------- */
  const IND = {
    'Power & UPS / Electricals': { o: ['online UPS systems', 'battery banks', 'inverters', 'AMC contracts', 'power audits', 'stabilizers'], c: ['hospitals', 'data centres', 'factories', 'IT offices', 'banks', 'schools'], p: ['unplanned downtime', 'battery failures', 'slow service response', 'high power bills'], ch: ['facility managers', 'electrical consultants', 'OEM partners', 'tenders'] },
    'Solar & Renewable energy': { o: ['rooftop solar', 'solar + battery hybrids', 'net-metering help', 'panel cleaning AMC'], c: ['homeowners', 'housing societies', 'factories', 'farms'], p: ['high EB bills', 'subsidy paperwork', 'trust in vendors', 'upfront cost'], ch: ['society committees', 'EMI partners', 'architects', 'local electricians'] },
    'Retail / Kirana / Supermarket': { o: ['daily essentials', 'home delivery', 'private-label staples', 'combo packs'], c: ['nearby families', 'working professionals', 'hostels', 'small eateries'], p: ['quick-commerce competition', 'credit (khata) delays', 'stock wastage', 'thin margins'], ch: ['WhatsApp groups', 'apartment associations', 'Google Maps', 'pamphlets'] },
    'Restaurant / Cloud kitchen / Café': { o: ['meal combos', 'tiffin subscriptions', 'party catering', 'signature dishes'], c: ['office crowds', 'students', 'families', 'corporate events'], p: ['aggregator commissions', 'food cost swings', 'staff churn', 'slow weekdays'], ch: ['Instagram reels', 'Zomato / Swiggy', 'office HR teams', 'food bloggers'] },
    'Healthcare / Clinic / Diagnostics': { o: ['consultations', 'health check packages', 'home sample collection', 'tele-consults'], c: ['families', 'senior citizens', 'corporate employees', 'insurance patients'], p: ['no-shows', 'long waiting time', 'follow-up drop-off', 'insurance claim delays'], ch: ['corporate tie-ups', 'RWA health camps', 'Google reviews', 'referring doctors'] },
    'Pharmacy / Medical store': { o: ['monthly medicine refills', 'generic alternatives', 'home delivery', 'health devices'], c: ['chronic patients', 'elders', 'clinics', 'new parents'], p: ['online pharmacy discounts', 'expiry losses', 'stock-outs', 'credit to clinics'], ch: ['doctor referrals', 'WhatsApp reminders', 'society groups'] },
    'Education / Coaching / Tuition': { o: ['batch courses', 'test series', 'online classes', 'career counselling'], c: ['school students', 'college students', 'working adults', 'parents'], p: ['seasonal admissions', 'fee collection', 'dropouts mid-course', 'ed-tech competition'], ch: ['school tie-ups', 'YouTube', 'alumni referrals', 'parent WhatsApp groups'] },
    'Manufacturing / MSME factory': { o: ['custom components', 'contract manufacturing', 'spare parts', 'private label'], c: ['OEMs', 'distributors', 'exporters', 'government buyers'], p: ['working capital lock-up', 'raw-material price swings', 'machine downtime', 'rejection rates'], ch: ['IndiaMART', 'trade fairs', 'GeM portal', 'export councils'] },
    'Construction / Real estate': { o: ['turnkey projects', 'renovation', 'plots and flats', 'site supervision'], c: ['home buyers', 'NRIs', 'commercial owners', 'builders'], p: ['project delays', 'cost overruns', 'trust deficit', 'slow site-visit conversion'], ch: ['channel partners', 'property portals', 'bank home-loan desks', 'site events'] },
    'Logistics / Courier / Transport': { o: ['last-mile delivery', 'B2B freight', 'warehousing', 'same-day courier'], c: ['e-commerce sellers', 'factories', 'pharma distributors', 'shops'], p: ['empty return trips', 'fuel cost', 'delivery delays', 'driver attrition'], ch: ['seller communities', 'industrial estates', 'aggregator apps'] },
    'IT services / SaaS / Software': { o: ['custom software', 'SaaS subscriptions', 'cloud migration', 'support retainers'], c: ['SMEs', 'startups', 'enterprises', 'government'], p: ['long sales cycles', 'scope creep', 'churn after year one', 'talent cost'], ch: ['LinkedIn', 'partner marketplaces', 'webinars', 'case studies'] },
    'Digital marketing / Agency': { o: ['social media management', 'performance ads', 'SEO', 'brand design'], c: ['local businesses', 'D2C brands', 'clinics', 'real-estate firms'], p: ['client churn', 'proving ROI', 'late payments', 'freelancer competition'], ch: ['LinkedIn', 'Instagram', 'referrals', 'local business groups'] },
    'Salon / Spa / Beauty': { o: ['hair and skin services', 'bridal packages', 'memberships', 'product retail'], c: ['working women', 'brides', 'men grooming', 'students'], p: ['empty weekday slots', 'stylist turnover', 'discount dependence'], ch: ['Instagram', 'wedding planners', 'Google Maps', 'corporate offices'] },
    'Fitness / Gym / Yoga studio': { o: ['memberships', 'personal training', 'group classes', 'diet plans'], c: ['young professionals', 'women', 'seniors', 'corporates'], p: ['January spike then drop-offs', 'renewals', 'empty afternoon hours'], ch: ['corporate wellness', 'Instagram', 'apartment societies', 'running clubs'] },
    'Automobile service / Dealership': { o: ['periodic service', 'insurance renewal', 'accessories', 'used-car exchange'], c: ['car owners', 'fleet operators', 'two-wheeler riders', 'taxi owners'], p: ['customers moving to local garages', 'insurance lapse', 'parts delay'], ch: ['service reminders', 'fleet tie-ups', 'Google reviews'] },
    'Textile / Apparel / Boutique': { o: ['ready-made garments', 'custom tailoring', 'wholesale fabric', 'uniforms'], c: ['schools', 'corporates', 'retail shoppers', 'resellers'], p: ['dead stock', 'seasonal demand', 'online price comparison'], ch: ['Instagram shop', 'WhatsApp catalogue', 'resellers', 'exhibitions'] },
    'Agriculture / Agri-input / Dairy': { o: ['seeds and fertilizer', 'farm equipment rental', 'milk subscriptions', 'organic produce'], c: ['farmers', 'FPOs', 'households', 'hotels'], p: ['price volatility', 'credit cycles', 'weather risk', 'middlemen margins'], ch: ['FPOs', 'village meetings', 'WhatsApp', 'agri fairs'] },
    'Hotel / Homestay / Hospitality': { o: ['room nights', 'banquets', 'weekend packages', 'corporate stays'], c: ['tourists', 'business travellers', 'wedding families', 'event planners'], p: ['OTA commission', 'off-season vacancy', 'review ratings'], ch: ['OTAs', 'travel agents', 'corporate travel desks', 'Instagram'] },
    'Travel / Tours': { o: ['holiday packages', 'pilgrimage tours', 'visa help', 'corporate offsites'], c: ['families', 'seniors', 'companies', 'students'], p: ['price-comparison buyers', 'seasonality', 'last-minute cancellations'], ch: ['WhatsApp broadcast', 'temple and community groups', 'HR teams'] },
    'CA / Accounting / Tax firm': { o: ['GST filing', 'bookkeeping', 'audit', 'company registration'], c: ['MSMEs', 'startups', 'salaried individuals', 'doctors'], p: ['deadline crunch', 'fee follow-ups', 'low-value repetitive work'], ch: ['bank tie-ups', 'industry associations', 'LinkedIn', 'referrals'] },
    'Legal services': { o: ['contracts', 'property due diligence', 'litigation', 'trademark filing'], c: ['startups', 'property buyers', 'SMEs', 'families'], p: ['client trust', 'slow case timelines', 'fee realisation'], ch: ['CA partners', 'real-estate agents', 'webinars', 'articles'] },
    'Interior design / Furniture': { o: ['modular kitchens', 'full home interiors', 'office fit-outs', 'custom furniture'], c: ['new home owners', 'offices', 'cafés', 'builders'], p: ['design-to-execution delays', 'budget anxiety', 'carpenter quality'], ch: ['builder tie-ups', 'Instagram', 'experience centre', 'architects'] },
    'Events / Weddings': { o: ['wedding planning', 'corporate events', 'decor', 'photography'], c: ['families', 'corporates', 'colleges', 'brands'], p: ['vendor coordination', 'seasonality', 'cash-flow gaps'], ch: ['venues', 'Instagram', 'wedding portals', 'HR teams'] },
    'FMCG distribution / Wholesale': { o: ['distribution for brands', 'route sales', 'cash-and-carry', 'credit lines'], c: ['retailers', 'HoReCa', 'institutions'], p: ['retailer credit', 'expiry returns', 'van utilisation'], ch: ['beat plans', 'brand schemes', 'retailer apps'] },
    'Jewellery': { o: ['gold and diamond jewellery', 'gold savings schemes', 'custom designs', 'old gold exchange'], c: ['brides', 'families', 'young professionals', 'NRIs'], p: ['gold price swings', 'trust and purity', 'chain-store competition'], ch: ['savings schemes', 'Instagram', 'community events'] },
    'E-commerce / D2C brand': { o: ['online store', 'subscriptions', 'marketplace listings', 'gift boxes'], c: ['online shoppers', 'gift buyers', 'repeat customers'], p: ['CAC rising', 'RTO returns', 'COD cash cycle', 'marketplace fees'], ch: ['Instagram', 'influencers', 'Amazon / Flipkart', 'WhatsApp'] },
    'Printing / Packaging': { o: ['business printing', 'custom packaging', 'labels', 'signage'], c: ['D2C brands', 'shops', 'corporates', 'schools'], p: ['low-margin price war', 'rush orders', 'design back-and-forth'], ch: ['D2C communities', 'IndiaMART', 'designers'] },
    'Security / Facility management': { o: ['security guards', 'housekeeping', 'CCTV AMC', 'pest control'], c: ['housing societies', 'offices', 'factories', 'hospitals'], p: ['staff absenteeism', 'thin margins', 'contract renewals'], ch: ['society committees', 'tenders', 'property managers'] },
    'Telecom / Internet / ISP': { o: ['broadband plans', 'leased lines', 'Wi-Fi for buildings', 'CCTV over IP'], c: ['homes', 'offices', 'hostels', 'hotels'], p: ['churn to big telcos', 'outage complaints', 'collection'], ch: ['builders', 'society groups', 'local cable operators'] },
    'NGO / Social enterprise': { o: ['programmes', 'CSR projects', 'volunteering', 'skill training'], c: ['donors', 'CSR teams', 'beneficiaries', 'volunteers'], p: ['funding gaps', 'impact reporting', 'volunteer retention'], ch: ['CSR portals', 'LinkedIn', 'colleges', 'events'] }
  };

  /* ---------- profession lenses ---------- */
  const PROF = {
    'Business owner / Founder': { v: 'Decide and fund', k: ['profit', 'cash flow', 'growth rate'], tw: 'Own the decision, delegate the execution' },
    'Sales manager / Executive': { v: 'Pitch and close', k: ['pipeline value', 'win rate', 'deal cycle'], tw: 'Turn it into a pitch you can use this week' },
    'Marketing / Brand': { v: 'Attract and convert', k: ['leads', 'cost per lead', 'reach'], tw: 'Package it as a campaign with one clear hook' },
    'Accountant / CA / Finance': { v: 'Control and fund', k: ['margin', 'receivable days', 'tax saved'], tw: 'Model the numbers before spending' },
    'Operations / Plant manager': { v: 'Run and improve', k: ['turnaround time', 'cost per unit', 'defects'], tw: 'Pilot it on one line or one route first' },
    'HR / People': { v: 'Hire, retain, grow', k: ['attrition', 'time to hire', 'engagement'], tw: 'Start with the team that feels the pain most' },
    'Engineer / Technician': { v: 'Build and fix', k: ['uptime', 'first-time-fix', 'service calls'], tw: 'Prototype it on one customer site' },
    'Service / Field manager': { v: 'Schedule and deliver', k: ['jobs per day', 'SLA met', 'travel time'], tw: 'Route and batch the work by area' },
    'Consultant / Advisor': { v: 'Diagnose and advise', k: ['billable hours', 'retainers', 'referrals'], tw: 'Turn it into a fixed-price productised offer' },
    'Doctor / Healthcare professional': { v: 'Care and follow up', k: ['repeat visits', 'no-show rate', 'reviews'], tw: 'Keep it simple for patients and staff' },
    'Teacher / Trainer': { v: 'Teach and engage', k: ['enrolments', 'completion', 'results'], tw: 'Run it as a small pilot batch' },
    'Designer / Creative': { v: 'Create and present', k: ['projects won', 'average fee', 'portfolio views'], tw: 'Show it visually with a before / after' },
    'Developer / IT': { v: 'Automate and ship', k: ['hours saved', 'adoption', 'bugs'], tw: 'Ship a minimal version in one sprint' },
    'Freelancer / Solo professional': { v: 'Sell your time smartly', k: ['monthly income', 'repeat clients', 'hourly rate'], tw: 'Do it with zero fixed cost' },
    'Student / Job seeker': { v: 'Learn and prove', k: ['skills', 'projects', 'interviews'], tw: 'Build it as a portfolio project' },
    'Delivery / Logistics lead': { v: 'Move it fast', k: ['deliveries per day', 'on-time %', 'cost per drop'], tw: 'Test it on one route this week' }
  };

  const GOALS = ['Grow revenue', 'Win new customers', 'Retain & upsell', 'Cut costs', 'Improve cash flow', 'Launch a new product / service', 'Automate & go digital', 'Build the team', 'Expand to a new city / market', 'Improve customer experience', 'Raise funds / loans', 'Build the brand'];
  const STAGES = ['Idea stage', 'Just started (0–1 yr)', 'Growing (1–5 yrs)', 'Established (5+ yrs)'];
  const MARKETS = ['Local (my city)', 'State-wide', 'Pan-India', 'Export / global'];
  const CUST = ['B2B (businesses)', 'B2C (consumers)', 'Both', 'Government / institutions'];
  const CHANNELS = ['WhatsApp', 'Instagram', 'LinkedIn', 'Google', 'Field sales', 'Partners', 'Events', 'Marketplaces', 'Email', 'Referrals'];

  /* ---------- strategy patterns ---------- */
  const PAT = [
    { id: 'sub', n: 'Subscription / AMC', g: ['Retain & upsell', 'Improve cash flow', 'Grow revenue'], cost: 1, time: 2, risk: 1, t: (x) => `Turn ${x.o} into a monthly ${x.cs} plan`, d: (x) => `Instead of one-time sales, offer ${x.c} a fixed monthly plan for ${x.o} with priority service. It fixes "${x.p}" and gives predictable cash every month.`, s: (x) => [`Pick the 20 ${x.c} who buy most often`, 'Design 3 tiers: Basic, Plus, Premium', `Price Plus at about 8–10% of yearly spend`, `Pitch through ${x.ch}`, 'Collect via UPI AutoPay / NACH', 'Review renewals every quarter'] },
    { id: 'bundle', n: 'Good-better-best bundle', g: ['Grow revenue', 'Retain & upsell', 'Win new customers'], cost: 0, time: 1, risk: 0, t: (x) => `Good / Better / Best bundles for ${x.o}`, d: (x) => `Show every quotation with three options. Most ${x.c} pick the middle one, which lifts average order value without discounting.`, s: (x) => ['List your top 10 sold items/services', 'Group them into 3 bundles', 'Add one premium extra only in "Best"', 'Update the quotation template in Sales', 'Track which tier wins for 30 days'] },
    { id: 'ref', n: 'Referral engine', g: ['Win new customers', 'Build the brand', 'Grow revenue'], cost: 1, time: 1, risk: 0, t: (x) => `Referral rewards for ${x.c}`, d: (x) => `Happy ${x.c} are the cheapest channel. Reward each referral that converts with a free service, voucher or credit note.`, s: (x) => ['Choose a reward worth 3–5% of order value', 'Create a short WhatsApp message customers can forward', 'Give every customer a referral code', 'Thank referrers publicly (with permission)', 'Measure referrals per month'] },
    { id: 'wa', n: 'WhatsApp commerce', g: ['Win new customers', 'Automate & go digital', 'Improve customer experience'], cost: 0, time: 1, risk: 0, t: (x) => `WhatsApp catalogue + broadcast for ${x.o}`, d: (x) => `Put ${x.o} in a WhatsApp Business catalogue, send a weekly broadcast to opted-in ${x.c}, and take orders and UPI payments in chat.`, s: () => ['Set up WhatsApp Business with catalogue', 'Collect opt-ins at every bill', 'Plan 4 weekly broadcast themes', 'Use quick replies for prices and FAQs', 'Log orders into Billing daily'] },
    { id: 'partner', n: 'Channel partnership', g: ['Win new customers', 'Expand to a new city / market', 'Grow revenue'], cost: 1, time: 2, risk: 1, t: (x) => `Partner with ${x.ch} to reach ${x.c}`, d: (x) => `${x.chC} already talk to ${x.c}. Give them a commission or co-branded offer for every introduction.`, s: (x) => [`Shortlist 10 ${x.ch}`, 'Draft a one-page partner offer (commission %, support)', 'Meet 3 per week', 'Share leads in Sales with a partner tag', 'Pay out monthly on converted deals'] },
    { id: 'auto', n: 'Automation quick win', g: ['Automate & go digital', 'Cut costs', 'Improve customer experience'], cost: 1, time: 1, risk: 0, t: (x) => `Automate the most repeated step in ${x.o}`, d: (x) => `Find the task your team repeats daily (follow-ups, reminders, reports) and automate it. Typical saving: 5–10 hours a week.`, s: () => ['List every task done more than 5 times a week', 'Time each one for 3 days', 'Automate the top one (templates, reminders, forms)', 'Train the team in 15 minutes', 'Re-measure after 2 weeks'] },
    { id: 'data', n: 'One-page KPI dashboard', g: ['Cut costs', 'Improve cash flow', 'Grow revenue'], cost: 0, time: 1, risk: 0, t: (x) => `A weekly ${x.kpi} dashboard`, d: (x) => `What gets measured improves. Track ${x.kpis} every Monday on one page and act on the worst number.`, s: (x) => ['Pick 5 numbers that matter', 'Pull them from Billing / Sales / HR', 'Review every Monday for 15 minutes', 'Assign one owner per number', 'Celebrate the most improved'] },
    { id: 'collect', n: 'Faster collections', g: ['Improve cash flow', 'Cut costs'], cost: 0, time: 1, risk: 0, t: () => 'Collect faster with reminders + early-pay discount', d: () => 'Send reminders 3 days before the due date, offer 1–2% off for payment within 7 days, and add a UPI QR on every invoice.', s: () => ['Add UPI QR to invoice template', 'Set reminder schedule: −3, 0, +7 days', 'Offer 2% early payment discount', 'Call the top 5 overdue accounts personally', 'Review receivable days weekly'] },
    { id: 'loyal', n: 'Loyalty & win-back', g: ['Retain & upsell', 'Improve customer experience'], cost: 1, time: 1, risk: 0, t: (x) => `Win back dormant ${x.c}`, d: (x) => `Customers who have not bought in 6+ months are cheaper to win back than new ones. Send a personal offer on ${x.o}.`, s: () => ['Export customers with no purchase in 6 months', 'Segment by past spend', 'Send a personal message from the owner', 'Offer a time-bound comeback deal', 'Track reactivated customers'] },
    { id: 'content', n: 'Expert content', g: ['Build the brand', 'Win new customers'], cost: 0, time: 2, risk: 0, t: (x) => `Weekly "how to avoid ${x.p}" content`, d: (x) => `Teach ${x.c} how to avoid ${x.p}. Short reels, posts or a webinar build trust before you sell.`, s: (x) => ['List 12 questions customers always ask', 'Record a 60-second answer for each', `Post on ${x.chan} twice a week`, 'Add a "book a free check" call to action', 'Track enquiries from content'] },
    { id: 'product', n: 'New service add-on', g: ['Launch a new product / service', 'Grow revenue', 'Retain & upsell'], cost: 2, time: 2, risk: 1, t: (x) => `Launch an add-on that solves ${x.p}`, d: (x) => `Your customers already face ${x.p}. Package a paid add-on around it and pilot with 5 friendly ${x.c}.`, s: () => ['Interview 5 customers about the pain', 'Sketch the add-on and price it', 'Pilot with 5 customers at intro price', 'Collect feedback and testimonials', 'Roll out to all customers'] },
    { id: 'tender', n: 'Government / institutional buyers', g: ['Win new customers', 'Expand to a new city / market'], cost: 1, time: 3, risk: 1, t: (x) => `Sell ${x.o} through GeM and tenders`, d: () => 'Institutions buy large and pay reliably once approved. Register on GeM and track 2–3 tenders a month.', s: () => ['Register on GeM with GST and Udyam', 'List products with clear specs', 'Track tenders weekly', 'Prepare a document kit (certificates, past orders)', 'Bid on 2 small tenders to build history'] },
    { id: 'expand', n: 'Hub-and-spoke expansion', g: ['Expand to a new city / market', 'Grow revenue'], cost: 3, time: 3, risk: 2, t: (x) => `Open a small spoke in the next city for ${x.o}`, d: () => 'Test a new city with a low-cost spoke (one salesperson + service partner) before a full branch.', s: () => ['Pick the city with most existing enquiries', 'Hire one local sales + one service partner', 'Run from a co-working space for 3 months', 'Set break-even target', 'Decide: scale, hold or exit'] },
    { id: 'team', n: 'Incentives that drive behaviour', g: ['Build the team', 'Grow revenue'], cost: 1, time: 1, risk: 0, t: () => 'Simple team incentive + weekly kudos', d: () => 'Tie a small incentive to one or two numbers people control and recognise wins every Friday. Track it in HR reviews.', s: () => ['Pick 1–2 controllable metrics per role', 'Set a small monthly incentive', 'Share a leaderboard weekly', 'Give public kudos on Fridays', 'Review in monthly 1:1s'] },
    { id: 'cx', n: 'Service-level promise', g: ['Improve customer experience', 'Retain & upsell', 'Build the brand'], cost: 1, time: 1, risk: 1, t: (x) => `A written response-time promise for ${x.c}`, d: (x) => `Promise a response time (e.g. 4 hours) and refund or reward when you miss it. It directly answers "${x.p}".`, s: () => ['Measure current response time', 'Set a promise you can hit 95% of the time', 'Print it on quotations and invoices', 'Track misses in Delivery / Tasks', 'Review monthly'] },
    { id: 'finance', n: 'Smarter funding', g: ['Raise funds / loans', 'Improve cash flow'], cost: 0, time: 2, risk: 1, t: () => 'Use invoice discounting / MSME schemes for working capital', d: () => 'TReDS invoice discounting, CGTMSE-backed loans and bank OD against receivables can free cash without giving equity.', s: () => ['Get Udyam registration', 'Clean up GST returns and books', 'Compare TReDS, OD and term loan cost', 'Prepare a 12-month cash-flow forecast', 'Apply to 2–3 lenders'] },
    { id: 'pop', n: 'Pop-up / camp', g: ['Win new customers', 'Build the brand'], cost: 1, time: 1, risk: 0, t: (x) => `Free camp / demo day for ${x.c}`, d: (x) => `Run a free check-up, demo or workshop where ${x.c} gather. Collect leads on the spot with a QR form.`, s: () => ['Pick a venue where customers gather', 'Offer a free check / demo', 'Use a Planner form QR for sign-ups', 'Follow up within 48 hours', 'Track conversions'] },
    { id: 'market', n: 'Marketplace listing', g: ['Win new customers', 'Automate & go digital', 'Expand to a new city / market'], cost: 1, time: 1, risk: 1, t: (x) => `List ${x.o} on online marketplaces`, d: () => 'Marketplaces bring buyers already searching. Start with your 10 best sellers and compare margins after fees.', s: () => ['Pick 1–2 marketplaces', 'List 10 best sellers with good photos', 'Set prices after fees', 'Respond to enquiries within 1 hour', 'Review profit per channel monthly'] },
    { id: 'wild', n: 'Moonshot', g: ['Launch a new product / service', 'Expand to a new city / market', 'Grow revenue', 'Build the brand'], cost: 3, time: 3, risk: 3, t: (x) => `"${x.o} as a service" with pay-per-use pricing`, d: (x) => `Remove the upfront cost entirely: ${x.c} pay per use / per month, you keep ownership and maintain it. Bold, capital-heavy, but very hard to copy.`, s: () => ['Model unit economics for 36 months', 'Find a financing partner', 'Pilot with 3 anchor customers', 'Add remote monitoring to protect assets', 'Scale if payback < 24 months'] }
  ];

  const pickOf = (arr, seed) => arr[Math.abs(seed) % arr.length];
  const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const BUD = { 'Zero / no budget': 0, 'Under ₹25,000': 1, '₹25k – ₹2 lakh': 2, '₹2 – ₹10 lakh': 3, '₹10 lakh+': 4 };
  const TIME = { 'This week': 1, 'This month': 1, 'This quarter': 2, '6–12 months': 3 };
  const RISK = { 'Play it safe': 0, 'Balanced': 1, 'Bold': 2, 'Moonshot': 3 };

  function generate(P, signals) {
    const ind = IND[P.industry] || IND['Power & UPS / Electricals']; const prof = PROF[P.profession] || PROF['Business owner / Founder'];
    const bud = BUD[P.budget] != null ? BUD[P.budget] : 2, tim = TIME[P.time] != null ? TIME[P.time] : 2, risk = RISK[P.risk] != null ? RISK[P.risk] : 1;
    const goals = P.goals && P.goals.length ? P.goals : ['Grow revenue'];
    const chan = (P.channels && P.channels.length ? P.channels : ['WhatsApp', 'Referrals']).join(' and ');
    const focus = (P.focus || '').trim();
    const out = [];
    PAT.forEach((pt, pi) => {
      const seed = hashS(P.seed + pt.id + P.industry + P.profession);
      const x = { o: pickOf(ind.o, seed), c: pickOf(ind.c, seed >> 3), p: pickOf(ind.p, seed >> 5), ch: pickOf(ind.ch, seed >> 7), kpi: prof.k[0], kpis: prof.k.join(', '), chan, cs: 'care' };
      if (focus) x.o = focus;
      x.chC = x.ch.charAt(0).toUpperCase() + x.ch.slice(1);
      const goalFit = pt.g.filter((g) => goals.includes(g)).length;
      const budFit = pt.cost <= bud ? 1 : Math.max(0, 1 - (pt.cost - bud) * 0.45);
      const timeFit = pt.time <= tim ? 1 : Math.max(0, 1 - (pt.time - tim) * 0.4);
      const riskFit = 1 - Math.abs(pt.risk - risk) * 0.25;
      const teamFit = P.team === 'Just me' && pt.cost >= 3 ? 0.6 : 1;
      let fit = (goalFit ? 0.55 + 0.2 * goalFit : 0.25) * (0.35 + 0.65 * budFit) * (0.4 + 0.6 * timeFit) * riskFit * teamFit;
      const why = []; if (signals) signals.forEach((sg) => { if (sg.p.includes(pt.id)) { fit += 0.12; why.push(sg.t); } });
      fit = Math.min(0.99, fit * (0.92 + ((seed % 100) / 100) * (P.creativity / 100) * 0.4));
      const impact = Math.min(5, 2 + goalFit + (pt.cost >= 2 ? 1 : 0) + (pt.risk >= 2 ? 1 : 0));
      const effort = 1 + pt.cost + (pt.time > 1 ? 1 : 0);
      const cost = [['₹0', '₹0 – ₹5k'], ['₹5k – ₹25k', '₹10k – ₹40k'], ['₹25k – ₹1.5 lakh', '₹50k – ₹2 lakh'], ['₹2 – ₹10 lakh', '₹5 – ₹25 lakh']][pt.cost][seed % 2];
      const weeks = [[1, 2], [2, 4], [6, 10], [12, 24]][pt.time];
      out.push({ id: pt.id + '-' + (seed % 9999), pattern: pt.n, title: pt.t(x), text: pt.d(x), steps: pt.s(x).slice(0, P.depth === 'Detailed' ? 6 : 4), lens: prof.tw, kpis: prof.k, impact, effort, risk: pt.risk, fit: Math.round(fit * 100), cost, weeks: weeks[0] + '–' + weeks[1] + ' weeks', why, industry: P.industry, profession: P.profession, goals: pt.g.filter((g) => goals.includes(g)) });
    });
    out.sort((a, b) => b.fit - a.fit);
    if (P.creativity > 70) { const wild = out.find((o) => o.pattern === 'Moonshot'); if (wild && out.indexOf(wild) > 5) { out.splice(out.indexOf(wild), 1); out.splice(2, 0, wild); } }
    return out.slice(0, P.count || 9);
  }

  /* live workspace signals nudge ideas in real time */
  function signals() {
    const db = Cos.db, t = new Date().toISOString().slice(0, 10), out = [];
    const sales = ((db.ledger || {}).docs || []).filter((d) => d.type === 'sale');
    const overdue = sales.filter((d) => (d.paid || 0) < d.total && d.due && d.due < t);
    if (overdue.length) out.push({ p: ['collect', 'finance', 'sub'], t: overdue.length + ' overdue invoices in Billing' });
    const deals = ((db.orbit || {}).deals || []).filter((d) => d.stage && !d.stage.startsWith('Closed'));
    if (deals.length) out.push({ p: ['bundle', 'ref', 'content'], t: deals.length + ' open deals in Sales' });
    const low = ((db.ledger || {}).items || []).filter((i) => i.type !== 'service' && i.stock <= (i.low || 0));
    if (low.length) out.push({ p: ['data', 'auto'], t: low.length + ' items at reorder level' });
    const r = db.roster || {}; const pend = (r.leaves || []).filter((l) => l.status === 'Pending').length;
    if (pend) out.push({ p: ['team'], t: pend + ' leave requests pending' });
    const dl = ((db.dash || {}).orders || []).filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled').length;
    if (dl) out.push({ p: ['cx', 'auto'], t: dl + ' deliveries in progress' });
    return out;
  }

  Cos.MuseEngine = { IND, PROF, GOALS, STAGES, MARKETS, CUST, CHANNELS, BUD: Object.keys(BUD), TIME: Object.keys(TIME), RISK: Object.keys(RISK), generate, signals };
})();
