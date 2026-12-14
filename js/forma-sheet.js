/* Docs Sheets — virtualised spreadsheet with a formula engine (handles very large sheets). */
(function () {
  'use strict';
  const { $, $$, esc } = Cos;
  const CN = (n) => Cos.colName(n), CI = (s) => Cos.colIndex(s);
  const key = (r, c) => CN(c) + (r + 1);
  const parseKey = (k) => { const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(k.toUpperCase()); return m ? { r: +m[2] - 1, c: CI(m[1]) } : null; };

  /* ================= formula engine ================= */
  const ERR = (e) => ({ err: e });
  const isErr = (v) => v && typeof v === 'object' && v.err;
  function tokenize(s) {
    const t = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === '"') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '"' && s[j + 1] === '"') { v += '"'; j += 2; } else if (s[j] === '"') break; else v += s[j++]; } t.push({ t: 'str', v }); i = j + 1; continue; }
      let m = /^(\d+\.?\d*(e[+-]?\d+)?|\.\d+)/i.exec(s.slice(i)); if (m) { t.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      m = /^((?:[A-Za-z_][\w ]*|'[^']+')!)?\$?[A-Za-z]{1,3}\$?\d+(:\$?[A-Za-z]{1,3}\$?\d+)?/.exec(s.slice(i));
      if (m && !/^[A-Za-z_][\w.]*\(/.test(s.slice(i))) { t.push({ t: 'ref', v: m[0].replace(/\$/g, '') }); i += m[0].length; continue; }
      m = /^[A-Za-z_][\w.]*/.exec(s.slice(i)); if (m) { const w = m[0].toUpperCase(); i += m[0].length; if (s[i] === '(') t.push({ t: 'fn', v: w }); else if (w === 'TRUE' || w === 'FALSE') t.push({ t: 'bool', v: w === 'TRUE' }); else t.push({ t: 'name', v: w }); continue; }
      m = /^(<=|>=|<>|[-+*/^&=<>%(),;:])/.exec(s.slice(i)); if (m) { t.push({ t: 'op', v: m[0] === ';' ? ',' : m[0] }); i += m[0].length; continue; }
      throw new Error('Bad character ' + c);
    }
    return t;
  }
  function parse(src) {
    const tk = tokenize(src); let p = 0;
    const peek = () => tk[p], eat = (v) => { const x = tk[p]; if (v && (!x || x.v !== v)) throw new Error('Expected ' + v); p++; return x; };
    const bin = (next, ops) => () => { let l = next(); while (peek() && peek().t === 'op' && ops.includes(peek().v)) { const o = eat().v; l = { k: 'bin', o, l, r: next() }; } return l; };
    const primary = () => {
      const x = peek(); if (!x) throw new Error('Unexpected end');
      if (x.t === 'num' || x.t === 'str' || x.t === 'bool') { p++; return { k: 'lit', v: x.v }; }
      if (x.t === 'ref') { p++; return { k: 'ref', v: x.v }; }
      if (x.t === 'fn') { p++; eat('('); const args = []; if (!(peek() && peek().v === ')')) { args.push(expr()); while (peek() && peek().v === ',') { p++; args.push(expr()); } } eat(')'); return { k: 'fn', n: x.v, args }; }
      if (x.t === 'name') { p++; return { k: 'name', v: x.v }; }
      if (x.v === '(') { p++; const e = expr(); eat(')'); return e; }
      if (x.v === '-' || x.v === '+') { p++; return { k: 'neg', s: x.v, e: unary() }; }
      throw new Error('Unexpected ' + x.v);
    };
    const postfix = () => { let e = primary(); while (peek() && peek().v === '%') { p++; e = { k: 'pct', e }; } return e; };
    const unary = () => { const x = peek(); if (x && x.t === 'op' && (x.v === '-' || x.v === '+')) { p++; return { k: 'neg', s: x.v, e: unary() }; } return postfix(); };
    const power = bin(unary, ['^']); const mul = bin(power, ['*', '/']); const add = bin(mul, ['+', '-']); const cat = bin(add, ['&']); const cmp = bin(cat, ['=', '<>', '<', '>', '<=', '>=']);
    const expr = cmp; const ast = expr(); if (p < tk.length) throw new Error('Unexpected ' + tk[p].v); return ast;
  }
  const astCache = new Map();
  const flat = (a) => (Array.isArray(a) ? a.flat(Infinity) : [a]);
  const nums = (args) => flat(args).filter((v) => typeof v === 'number');
  const toNum = (v) => { if (isErr(v)) throw v; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; if (v === '' || v == null) return 0; const n = Number(v); if (isNaN(n)) throw ERR('#VALUE!'); return n; };
  const toStr = (v) => (v == null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v));
  const crit = (c) => { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)); const op = m[1] || '=', val = m[2]; const nv = Number(val); const isN = val !== '' && !isNaN(nv); const wild = /[*?]/.test(val) ? new RegExp('^' + val.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : null; return (x) => { if (isN && typeof x === 'number') return { '=': x === nv, '<>': x !== nv, '<': x < nv, '>': x > nv, '<=': x <= nv, '>=': x >= nv }[op]; const xs = toStr(x).toLowerCase(), vs = val.toLowerCase(); if (op === '=') return wild ? wild.test(toStr(x)) : xs === vs; if (op === '<>') return xs !== vs; return false; }; };
  const FN = {
    SUM: (a) => nums(a).reduce((s, x) => s + x, 0), AVERAGE: (a) => { const n = nums(a); if (!n.length) throw ERR('#DIV/0!'); return n.reduce((s, x) => s + x, 0) / n.length; },
    MIN: (a) => { const n = nums(a); return n.length ? Math.min(...n) : 0; }, MAX: (a) => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
    COUNT: (a) => nums(a).length, COUNTA: (a) => flat(a).filter((v) => v !== '' && v != null).length, COUNTBLANK: (a) => flat(a).filter((v) => v === '' || v == null).length,
    PRODUCT: (a) => nums(a).reduce((s, x) => s * x, 1), MEDIAN: (a) => { const n = nums(a).sort((x, y) => x - y); const m = Math.floor(n.length / 2); return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
    STDEV: (a) => { const n = nums(a); const m = n.reduce((s, x) => s + x, 0) / n.length; return Math.sqrt(n.reduce((s, x) => s + (x - m) ** 2, 0) / (n.length - 1)); },
    ROUND: (a) => { const f = 10 ** toNum(a[1] || 0); return Math.round(toNum(a[0]) * f) / f; }, ROUNDUP: (a) => { const f = 10 ** toNum(a[1] || 0); return Math.ceil(toNum(a[0]) * f) / f; }, ROUNDDOWN: (a) => { const f = 10 ** toNum(a[1] || 0); return Math.floor(toNum(a[0]) * f) / f; },
    INT: (a) => Math.floor(toNum(a[0])), ABS: (a) => Math.abs(toNum(a[0])), MOD: (a) => toNum(a[0]) % toNum(a[1]), POWER: (a) => toNum(a[0]) ** toNum(a[1]), SQRT: (a) => Math.sqrt(toNum(a[0])), PI: () => Math.PI, RAND: () => Math.random(), RANDBETWEEN: (a) => Math.floor(Math.random() * (toNum(a[1]) - toNum(a[0]) + 1)) + toNum(a[0]), CEILING: (a) => Math.ceil(toNum(a[0]) / (toNum(a[1]) || 1)) * (toNum(a[1]) || 1), FLOOR: (a) => Math.floor(toNum(a[0]) / (toNum(a[1]) || 1)) * (toNum(a[1]) || 1),
    IF: (a) => (truthy(a[0]) ? (a[1] === undefined ? true : a[1]) : (a[2] === undefined ? false : a[2])), IFERROR: (a) => (isErr(a[0]) ? a[1] : a[0]), AND: (a) => flat(a).every(truthy), OR: (a) => flat(a).some(truthy), NOT: (a) => !truthy(a[0]), ISBLANK: (a) => a[0] === '' || a[0] == null, ISNUMBER: (a) => typeof a[0] === 'number', ISERROR: (a) => !!isErr(a[0]),
    CONCAT: (a) => flat(a).map(toStr).join(''), CONCATENATE: (a) => flat(a).map(toStr).join(''), TEXTJOIN: (a) => flat(a.slice(2)).filter((v) => !a[1] || v !== '').map(toStr).join(toStr(a[0])),
    LEN: (a) => toStr(a[0]).length, UPPER: (a) => toStr(a[0]).toUpperCase(), LOWER: (a) => toStr(a[0]).toLowerCase(), PROPER: (a) => toStr(a[0]).replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()), TRIM: (a) => toStr(a[0]).trim().replace(/\s+/g, ' '),
    LEFT: (a) => toStr(a[0]).slice(0, a[1] === undefined ? 1 : toNum(a[1])), RIGHT: (a) => { const s = toStr(a[0]); const n = a[1] === undefined ? 1 : toNum(a[1]); return n ? s.slice(-n) : ''; }, MID: (a) => toStr(a[0]).substr(toNum(a[1]) - 1, toNum(a[2])),
    FIND: (a) => { const i = toStr(a[1]).indexOf(toStr(a[0])); if (i < 0) throw ERR('#VALUE!'); return i + 1; }, SUBSTITUTE: (a) => toStr(a[0]).split(toStr(a[1])).join(toStr(a[2])), REPT: (a) => toStr(a[0]).repeat(toNum(a[1])), TEXT: (a) => fmtNum(toNum(a[0]), toStr(a[1]).includes('%') ? 'pct' : toStr(a[1]).includes('.00') ? 'num2' : 'int'), VALUE: (a) => toNum(a[0]),
    TODAY: () => new Date().toISOString().slice(0, 10), NOW: () => new Date().toLocaleString('en-IN'), YEAR: (a) => new Date(a[0]).getFullYear(), MONTH: (a) => new Date(a[0]).getMonth() + 1, DAY: (a) => new Date(a[0]).getDate(), DATEDIF: (a) => Math.floor((new Date(a[1]) - new Date(a[0])) / 864e5), DAYS: (a) => Math.floor((new Date(a[0]) - new Date(a[1])) / 864e5),
    SUMIF: (a) => { const r = flat(a[0]), s = a[2] ? flat(a[2]) : r, f = crit(a[1]); return r.reduce((t, x, i) => t + (f(x) && typeof s[i] === 'number' ? s[i] : 0), 0); },
    COUNTIF: (a) => { const f = crit(a[1]); return flat(a[0]).filter(f).length; }, AVERAGEIF: (a) => { const r = flat(a[0]), s = a[2] ? flat(a[2]) : r, f = crit(a[1]); const v = r.map((x, i) => (f(x) ? s[i] : null)).filter((x) => typeof x === 'number'); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : 0; },
    SUMIFS: (a) => { const s = flat(a[0]); const fs = []; for (let i = 1; i < a.length; i += 2) fs.push([flat(a[i]), crit(a[i + 1])]); return s.reduce((t, x, i) => t + (fs.every(([r, f]) => f(r[i])) && typeof x === 'number' ? x : 0), 0); },
    COUNTIFS: (a) => { const fs = []; for (let i = 0; i < a.length; i += 2) fs.push([flat(a[i]), crit(a[i + 1])]); return fs[0][0].filter((_, i) => fs.every(([r, f]) => f(r[i]))).length; },
    VLOOKUP: (a) => { const tbl = a[1]; const col = toNum(a[2]) - 1; const exact = a[3] === false || a[3] === 0; if (!Array.isArray(tbl)) throw ERR('#REF!'); for (const row of tbl) { if (exact ? toStr(row[0]).toLowerCase() === toStr(a[0]).toLowerCase() : toStr(row[0]).toLowerCase() === toStr(a[0]).toLowerCase() || row[0] === a[0]) return row[col]; } if (!exact) { let best = null; for (const row of tbl) if (typeof row[0] === 'number' && row[0] <= a[0]) best = row; if (best) return best[col]; } throw ERR('#N/A'); },
    HLOOKUP: (a) => { const tbl = a[1]; const r = toNum(a[2]) - 1; const i = tbl[0].findIndex((x) => toStr(x).toLowerCase() === toStr(a[0]).toLowerCase()); if (i < 0) throw ERR('#N/A'); return tbl[r][i]; },
    INDEX: (a) => { const t = a[0]; const r = toNum(a[1] || 1) - 1, c = toNum(a[2] || 1) - 1; return Array.isArray(t) ? (Array.isArray(t[0]) ? (t[r] || [])[c] : t[r]) : t; },
    MATCH: (a) => { const i = flat(a[1]).findIndex((x) => toStr(x).toLowerCase() === toStr(a[0]).toLowerCase()); if (i < 0) throw ERR('#N/A'); return i + 1; },
    PMT: (a) => { const r = toNum(a[0]), n = toNum(a[1]), pv = toNum(a[2]); return r ? -(pv * r * (1 + r) ** n) / ((1 + r) ** n - 1) : -pv / n; }, FV: (a) => { const r = toNum(a[0]), n = toNum(a[1]), pmt = toNum(a[2]), pv = toNum(a[3] || 0); return r ? -(pv * (1 + r) ** n + pmt * ((1 + r) ** n - 1) / r) : -(pv + pmt * n); },
    NPV: (a) => { const r = toNum(a[0]); return nums(a.slice(1)).reduce((s, x, i) => s + x / (1 + r) ** (i + 1), 0); },
    GST: (a) => toNum(a[0]) * toNum(a[1]) / 100, CGST: (a) => toNum(a[0]) * toNum(a[1]) / 200, SGST: (a) => toNum(a[0]) * toNum(a[1]) / 200
  };
  Cos.SHEET_FUNCS = Object.keys(FN).sort();
  const truthy = (v) => (isErr(v) ? false : typeof v === 'string' ? v !== '' && v.toUpperCase() !== 'FALSE' : !!v);

  /* evaluation context per book */
  function makeEngine(book) {
    const cache = new Map(); const stack = new Set();
    const sheetBy = (name) => (name ? book.sheets.find((s) => s.name.toLowerCase() === name.toLowerCase()) : null);
    function cellVal(sh, k) {
      const c = sh.cells[k]; if (!c) return '';
      if (!c.f) return c.v == null ? '' : c.v;
      const ck = sh.name + '!' + k; if (cache.has(ck)) return cache.get(ck);
      if (stack.has(ck)) return ERR('#CYCLE!');
      stack.add(ck); let v;
      try { let ast = astCache.get(c.f); if (!ast) { ast = parse(c.f.replace(/^=/, '')); astCache.set(c.f, ast); } v = ev(ast, sh); if (Array.isArray(v)) v = flat(v)[0]; if (typeof v === 'number' && !isFinite(v)) v = ERR('#DIV/0!'); } catch (e) { v = isErr(e) ? e : ERR(e.message && e.message.startsWith('Unknown') ? '#NAME?' : '#ERROR!'); }
      stack.delete(ck); cache.set(ck, v); return v;
    }
    function refVal(ref, sh) {
      let target = sh, r = ref; const bang = ref.lastIndexOf('!'); if (bang > 0) { target = sheetBy(ref.slice(0, bang).replace(/^'|'$/g, '')); r = ref.slice(bang + 1); if (!target) throw ERR('#REF!'); }
      if (r.includes(':')) { const [a, b] = r.split(':').map(parseKey); const out = []; for (let i = Math.min(a.r, b.r); i <= Math.max(a.r, b.r); i++) { const row = []; for (let j = Math.min(a.c, b.c); j <= Math.max(a.c, b.c); j++) row.push(cellVal(target, key(i, j))); out.push(row); } return out; }
      return cellVal(target, r.toUpperCase());
    }
    function ev(n, sh) {
      switch (n.k) {
        case 'lit': return n.v;
        case 'ref': return refVal(n.v, sh);
        case 'name': throw ERR('#NAME?');
        case 'neg': { const v = toNum(ev(n.e, sh)); return n.s === '-' ? -v : v; }
        case 'pct': return toNum(ev(n.e, sh)) / 100;
        case 'fn': { const f = FN[n.n]; if (!f) throw new Error('Unknown'); if (n.n === 'IFERROR') { let v; try { v = ev(n.args[0], sh); if (isErr(v)) throw v; } catch (e) { return ev(n.args[1], sh); } return v; } if (n.n === 'IF') { return truthy(ev(n.args[0], sh)) ? (n.args[1] ? ev(n.args[1], sh) : true) : (n.args[2] ? ev(n.args[2], sh) : false); } const args = n.args.map((a) => ev(a, sh)); for (const a of args) if (isErr(a) && n.n !== 'ISERROR') throw a; return f(args); }
        case 'bin': { const l = ev(n.l, sh), r = ev(n.r, sh); if (isErr(l)) throw l; if (isErr(r)) throw r; const L = Array.isArray(l) ? flat(l)[0] : l, Rr = Array.isArray(r) ? flat(r)[0] : r;
          switch (n.o) { case '+': return toNum(L) + toNum(Rr); case '-': return toNum(L) - toNum(Rr); case '*': return toNum(L) * toNum(Rr); case '/': { const d = toNum(Rr); if (d === 0) throw ERR('#DIV/0!'); return toNum(L) / d; } case '^': return toNum(L) ** toNum(Rr); case '&': return toStr(L) + toStr(Rr);
            case '=': return toStr(L).toLowerCase() === toStr(Rr).toLowerCase(); case '<>': return toStr(L).toLowerCase() !== toStr(Rr).toLowerCase(); case '<': return (typeof L === 'number' ? L : toStr(L)) < (typeof Rr === 'number' ? Rr : toStr(Rr)); case '>': return (typeof L === 'number' ? L : toStr(L)) > (typeof Rr === 'number' ? Rr : toStr(Rr)); case '<=': return L <= Rr; case '>=': return L >= Rr; } }
      }
      throw ERR('#ERROR!');
    }
    return { val: cellVal, clear: () => cache.clear() };
  }
  Cos.sheetValue = (sh, k) => { const v = makeEngine({ sheets: [sh] }).val(sh, k); return isErr(v) ? v.err : v; };
  function fmtNum(v, f) {
    if (typeof v !== 'number') return v;
    switch (f) { case 'num2': return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); case 'int': return Math.round(v).toLocaleString('en-IN'); case 'inr': return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); case 'usd': return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); case 'pct': return (v * 100).toFixed(2) + '%'; case 'date': { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? v : d.toLocaleDateString('en-IN'); } case 'sci': return v.toExponential(2); default: return Math.abs(v) < 1e15 ? String(Math.round(v * 1e10) / 1e10) : v.toExponential(4); }
  }
  Cos.sheetToRows = (sh, computed) => { const eng = makeEngine({ sheets: [sh] }); let mr = 0, mc = 0; for (const k of Object.keys(sh.cells)) { const p = parseKey(k); if (p) { mr = Math.max(mr, p.r); mc = Math.max(mc, p.c); } } const rows = []; for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) { const k = key(r, c); const v = computed ? eng.val(sh, k) : (sh.cells[k] || {}).v; row.push(isErr(v) ? v.err : v == null ? '' : v); } rows.push(row); } return { rows }; };

  /* ================= editor ================= */
  Cos.formaSheet = async function (ctx, f) {
    const book = (await Cos.forma.load(f)) || { sheets: [{ name: 'Sheet1', cells: {} }] };
    book.sheets.forEach((s) => { s.cells = s.cells || {}; s.colW = s.colW || {}; s.rowH = s.rowH || {}; s.hidden = s.hidden || {}; s.charts = s.charts || []; });
    let si = 0, sh = book.sheets[0]; let eng = makeEngine(book);
    const DW = 100, DH = 26, HW = 50, HH = 26; let zoom = 1, grid = true;
    let sel = { r: 0, c: 0, r2: 0, c2: 0 }; let editing = null; const undo = [], redo = [];
    const r = Cos.rb;
    const tabs = {
      Home: r.group('Undo', r.btn('undo', 'rotate-ccw', 'Undo') + r.btn('redo', 'rotate-cw', 'Redo')) + r.group('Clipboard', r.big('paste', 'clipboard', 'Paste') + `<div class="rcol">${r.btn('cut', 'scissors', 'Cut')}${r.btn('copy', 'copy', 'Copy')}</div>`) +
        r.group('Font', `<div class="rcol"><div class="row" style="gap:4px">${r.sel('font', ['Calibri', 'Arial', 'Inter', 'Georgia', 'Courier New', 'Verdana'], 'Calibri', 110)}${r.sel('fs', [9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36], 13, 58)}</div><div class="row" style="gap:2px">${r.btn('b', 'bold', 'Bold')}${r.btn('i', 'italic', 'Italic')}${r.btn('u', 'underline', 'Underline')}${r.btn('s', 'strikethrough', 'Strikethrough')}${r.color('color', 'type', 'Text colour', '#E11D48')}${r.color('bg', 'droplet', 'Fill colour', '#FEF08A')}${r.btn('border', 'square', 'All borders')}</div></div>`) +
        r.group('Alignment', `<div class="rcol"><div class="row" style="gap:2px">${r.btn('al-left', 'align-left', 'Left')}${r.btn('al-center', 'align-center', 'Centre')}${r.btn('al-right', 'align-right', 'Right')}</div><div class="row" style="gap:2px">${r.btn('wrap', 'wrap', 'Wrap text')}${r.btn('merge', 'merge', 'Merge & centre')}</div></div>`) +
        r.group('Number', `<div class="rcol">${r.sel('fmt', [{ v: 'general', l: 'General' }, { v: 'num2', l: 'Number' }, { v: 'int', l: 'Integer' }, { v: 'inr', l: 'Currency ₹' }, { v: 'usd', l: 'Currency $' }, { v: 'pct', l: 'Percentage' }, { v: 'date', l: 'Date' }, { v: 'sci', l: 'Scientific' }, { v: 'text', l: 'Text' }], 'general', 120)}<div class="row" style="gap:2px">${r.btn('fmt-inr', 'rupee', 'Currency')}${r.btn('fmt-pct', 'percent', 'Percent')}${r.btn('fmt-num2', 'hash', 'Comma style')}</div></div>`) +
        r.group('Cells', `<div class="rcol">${r.btn('ins-row', 'plus-square', 'Insert row above')}${r.btn('ins-col', 'columns', 'Insert column left')}</div><div class="rcol">${r.btn('del-row', 'minus', 'Delete row')}${r.btn('del-col', 'x-circle', 'Delete column')}</div>`) +
        r.group('Editing', r.big('autosum', 'sigma', 'AutoSum') + `<div class="rcol">${r.btn('sort-az', 'arrow-down', 'Sort A→Z')}${r.btn('sort-za', 'arrow-up', 'Sort Z→A')}${r.btn('clear', 'x', 'Clear')}</div>` + r.big('find', 'search', 'Find')),
      Insert: r.group('Charts', r.big('chart-bars', 'bar-chart-2', 'Column') + r.big('chart-line', 'trending-up', 'Line') + r.big('chart-donut', 'pie-chart', 'Doughnut')) + r.group('Functions', r.big('fx', 'function', 'Function')) + r.group('Links', r.big('link', 'link', 'Hyperlink')) + r.group('Comments', r.big('note', 'message-square', 'Note')) + r.group('Sheet', r.big('addsheet', 'plus-square', 'New sheet')),
      Formulas: r.group('Function library', ['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN', 'IF', 'VLOOKUP', 'SUMIF', 'COUNTIF', 'ROUND', 'CONCAT', 'TODAY', 'PMT', 'GST'].map((n) => `<button class="rb txt" data-cmd="insfn" data-v="${n}">${n}</button>`).join('')) + r.group('More', r.big('fx', 'function', 'All functions')),
      Data: r.group('Sort & filter', r.big('sort-az', 'arrow-down', 'Sort A→Z') + r.big('sort-za', 'arrow-up', 'Sort Z→A') + r.big('filter', 'filter', 'Filter') + r.big('unfilter', 'eye', 'Show all')) + r.group('Data tools', r.big('dedupe', 'copy', 'Remove duplicates') + r.big('split', 'columns', 'Text to columns')) + r.group('Import / export', r.big('impcsv', 'upload', 'Import CSV') + r.big('expcsv', 'download', 'Export CSV') + r.big('expx', 'download', 'Export XLSX')),
      View: r.group('Show', `<div class="rcol"><label class="rlbl"><input type="checkbox" data-cmd="grid" checked> Gridlines</label><label class="rlbl"><input type="checkbox" data-cmd="freeze" ${sh.freeze ? 'checked' : ''}> Freeze top row</label></div>`) + r.group('Zoom', r.big('zin', 'zoom-in', 'Zoom in') + r.big('zout', 'zoom-out', 'Zoom out') + r.big('z100', 'search', '100%'))
    };
    const ui = Cos.formaChrome(ctx, f, { tabs, save: (m) => save(m), fileMenu: [{ label: 'Download Excel (.xlsx)', icon: 'spreadsheet', run: () => { save(); Cos.formaExport(f, 'xlsx'); } }, { label: 'Download CSV (this sheet)', icon: 'file-text', run: () => exportCSV() }, { label: 'Print / PDF', icon: 'printer', run: printSheet }, { label: 'Import CSV into this sheet', icon: 'upload', run: () => handle('impcsv') }] });
    ui.body.innerHTML = `<div class="sg"><div class="sg-fbar"><input class="sg-name" id="nb" value="A1"><span class="sg-fx">${icon('function', 16)}</span><input class="sg-formula" id="fb" placeholder="Enter a value or formula, e.g. =SUM(A1:A10)"></div>
      <div class="sg-wrap" id="sgw"><div class="sg-corner" id="corner"></div><div class="sg-ch" id="ch"><div id="chi"></div></div><div class="sg-rh" id="rh"><div id="rhi"></div></div><div class="sg-scroll" id="sc" tabindex="0"><div class="sg-sizer" id="sz"><div id="cells"></div><div class="sg-sel" id="selbox"></div><div class="sg-act" id="act"><i class="sg-fill"></i></div><div id="charts"></div></div></div><textarea class="sg-edit hide" id="ed"></textarea></div>
      <div class="sg-tabs" id="tabsb"></div></div>`;
    const sc = $('#sc', ui.body), cellsL = $('#cells', ui.body), ed = $('#ed', ui.body), fb = $('#fb', ui.body), nb = $('#nb', ui.body);
    let rows, cols, colX, rowY;
    const dims = () => { let mr = 0, mc = 0; for (const k in sh.cells) { const p = parseKey(k); if (p) { if (p.r > mr) mr = p.r; if (p.c > mc) mc = p.c; } } rows = Math.max(200, mr + 60); cols = Math.max(26, mc + 8); colX = [0]; for (let c = 0; c < cols; c++) colX.push(colX[c] + (sh.colW[c] || DW) * zoom); rowY = [0]; for (let rr = 0; rr < rows; rr++) rowY.push(rowY[rr] + (sh.hidden[rr] ? 0 : (sh.rowH[rr] || DH) * zoom)); $('#sz', ui.body).style.width = colX[cols] + 'px'; $('#sz', ui.body).style.height = rowY[rows] + 'px'; };
    const bs = (arr, v) => { let lo = 0, hi = arr.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m] <= v) lo = m; else hi = m - 1; } return lo; };
    const display = (k) => { const c = sh.cells[k]; if (!c) return ''; let v = c.f ? eng.val(sh, k) : c.v; if (isErr(v)) return v.err; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; const fm = c.s && c.s.fmt; if (fm === 'text') return String(v); return typeof v === 'number' ? fmtNum(v, fm) : v == null ? '' : String(v); };
    let raf = 0; const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    function paint() {
      const st = sc.scrollTop, sl = sc.scrollLeft, H = sc.clientHeight, W = sc.clientWidth;
      const r0 = Math.max(0, bs(rowY, st) - 1), r1 = Math.min(rows - 1, bs(rowY, st + H) + 1), c0 = Math.max(0, bs(colX, sl) - 1), c1 = Math.min(cols - 1, bs(colX, sl + W) + 1);
      const fz = sh.freeze ? [0] : [];
      let html = '';
      const cellHTML = (rr, c, frozen) => { if (sh.hidden[rr]) return ''; const k = key(rr, c); const cell = sh.cells[k]; const s = (cell && cell.s) || {}; const txt = display(k); const isNum = cell && !s.align && typeof (cell.f ? eng.val(sh, k) : cell.v) === 'number';
        if (s.mergedInto) return ''; const w = s.merge ? colX[Math.min(cols, c + s.merge[1])] - colX[c] : colX[c + 1] - colX[c]; const h = s.merge ? rowY[Math.min(rows, rr + s.merge[0])] - rowY[rr] : rowY[rr + 1] - rowY[rr];
        const css = `left:${colX[c]}px;top:${frozen ? st : rowY[rr]}px;width:${w}px;height:${h}px;${s.b ? 'font-weight:700;' : ''}${s.i ? 'font-style:italic;' : ''}${s.u || s.s ? `text-decoration:${s.u ? 'underline ' : ''}${s.s ? 'line-through' : ''};` : ''}${s.color ? `color:${s.color};` : ''}${s.bg ? `background:${s.bg};` : ''}${s.fs ? `font-size:${s.fs * zoom}px;` : zoom !== 1 ? `font-size:${13 * zoom}px;` : ''}${s.font ? `font-family:${s.font};` : ''}${s.align || isNum ? `justify-content:${{ left: 'flex-start', center: 'center', right: 'flex-end' }[s.align || 'right']};text-align:${s.align || 'right'};` : ''}${s.wrap ? 'white-space:normal;align-items:flex-start;line-height:1.3;' : ''}${s.border ? 'border:1px solid #64748B;' : ''}`;
        return `<div class="sc${frozen ? ' frz' : ''}${cell && cell.note ? ' has-note' : ''}${txt && txt[0] === '#' && cell && cell.f ? ' err' : ''}" style="${css}" ${cell && cell.note ? `title="${esc(cell.note)}"` : ''}>${cell && cell.link ? `<a href="${esc(cell.link)}" target="_blank">${esc(txt)}</a>` : esc(txt)}</div>`; };
      for (let rr = r0; rr <= r1; rr++) { if (fz.includes(rr) && st > 0) continue; for (let c = c0; c <= c1; c++) html += cellHTML(rr, c, false); }
      if (fz.length && st > 0) for (let c = c0; c <= c1; c++) html += cellHTML(0, c, true);
      cellsL.innerHTML = html; cellsL.classList.toggle('nogrid', !grid);
      $('#chi', ui.body).innerHTML = Array.from({ length: c1 - c0 + 1 }, (_, i) => { const c = c0 + i; return `<div class="hc ${c >= Math.min(sel.c, sel.c2) && c <= Math.max(sel.c, sel.c2) ? 'on' : ''}" data-col="${c}" style="left:${colX[c]}px;width:${colX[c + 1] - colX[c]}px">${CN(c)}<i class="rz" data-rzc="${c}"></i></div>`; }).join('');
      $('#rhi', ui.body).innerHTML = Array.from({ length: r1 - r0 + 1 }, (_, i) => { const rr = r0 + i; if (sh.hidden[rr]) return ''; return `<div class="hr ${rr >= Math.min(sel.r, sel.r2) && rr <= Math.max(sel.r, sel.r2) ? 'on' : ''}" data-row="${rr}" style="top:${rowY[rr]}px;height:${rowY[rr + 1] - rowY[rr]}px">${rr + 1}<i class="rz" data-rzr="${rr}"></i></div>`; }).join('');
      $('#chi', ui.body).style.transform = `translateX(${-sl}px)`; $('#rhi', ui.body).style.transform = `translateY(${-st}px)`;
      drawSel(); drawCharts();
    }
    function drawSel() {
      const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2);
      Object.assign($('#selbox', ui.body).style, { left: colX[c] + 'px', top: rowY[a] + 'px', width: colX[d + 1] - colX[c] + 'px', height: rowY[b + 1] - rowY[a] + 'px', display: a === b && c === d ? 'none' : 'block' });
      const cs = (sh.cells[key(sel.r, sel.c)] || {}).s || {}; const w = cs.merge ? colX[sel.c + cs.merge[1]] - colX[sel.c] : colX[sel.c + 1] - colX[sel.c]; const h = cs.merge ? rowY[sel.r + cs.merge[0]] - rowY[sel.r] : rowY[sel.r + 1] - rowY[sel.r];
      Object.assign($('#act', ui.body).style, { left: colX[sel.c] + 'px', top: rowY[sel.r] + 'px', width: w + 'px', height: h + 'px' });
      nb.value = a === b && c === d ? key(sel.r, sel.c) : key(a, c) + ':' + key(b, d);
      if (document.activeElement !== fb) { const cell = sh.cells[key(sel.r, sel.c)]; fb.value = cell ? (cell.f || (cell.v == null ? '' : cell.v)) : ''; }
      // status
      const vals = []; if ((b - a + 1) * (d - c + 1) < 50000) for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = key(i, j); const cell = sh.cells[k]; if (!cell) continue; const v = cell.f ? eng.val(sh, k) : cell.v; if (typeof v === 'number') vals.push(v); }
      const cnt = (b - a + 1) * (d - c + 1);
      ui.status.innerHTML = `<span>${esc(sh.name)}</span>${cnt > 1 && vals.length ? `<span>Sum: <b>${fmtNum(vals.reduce((x, y) => x + y, 0), 'num2')}</b></span><span>Average: <b>${fmtNum(vals.reduce((x, y) => x + y, 0) / vals.length, 'num2')}</b></span><span>Count: <b>${vals.length}</b></span><span>Min: <b>${fmtNum(Math.min(...vals), 'num2')}</b></span><span>Max: <b>${fmtNum(Math.max(...vals), 'num2')}</b></span>` : ''}<span class="grow"></span><span>${Object.keys(sh.cells).length.toLocaleString()} cells</span><button class="icon-btn sm" data-z="-">${icon('minus', 14)}</button><span>${Math.round(zoom * 100)}%</span><button class="icon-btn sm" data-z="+">${icon('plus', 14)}</button>`;
      $$('[data-z]', ui.status).forEach((x) => x.onclick = () => { zoom = Math.max(0.5, Math.min(2, zoom + (x.dataset.z === '+' ? 0.1 : -0.1))); dims(); draw(); });
      syncRibbon(cs);
    }
    function syncRibbon(cs) { ['b', 'i', 'u', 's', 'wrap'].forEach((k) => { const b = $(`[data-cmd="${k}"]`, ui.ribbon); if (b) b.classList.toggle('on', !!cs[k]); }); ['left', 'center', 'right'].forEach((a) => { const b = $(`[data-cmd="al-${a}"]`, ui.ribbon); if (b) b.classList.toggle('on', cs.align === a); }); const fm = $('[data-cmd="fmt"]', ui.ribbon); if (fm) fm.value = cs.fmt || 'general'; const fs = $('[data-cmd="fs"]', ui.ribbon); if (fs) fs.value = cs.fs || 13; }
    const tabsBar = () => { $('#tabsb', ui.body).innerHTML = `<button class="icon-btn sm" id="addS" data-tip="Add sheet">${icon('plus', 16)}</button>` + book.sheets.map((s, i) => `<button class="st ${i === si ? 'on' : ''}" data-s="${i}">${esc(s.name)}</button>`).join(''); $$('[data-s]', ui.body).forEach((b) => { b.onclick = () => switchSheet(+b.dataset.s); b.ondblclick = () => renameSheet(+b.dataset.s); b.oncontextmenu = (e) => { e.preventDefault(); Cos.menu(e, [{ label: 'Rename', icon: 'edit', run: () => renameSheet(+b.dataset.s) }, { label: 'Duplicate', icon: 'copy', run: () => { const c = JSON.parse(JSON.stringify(book.sheets[+b.dataset.s])); c.name += ' (2)'; book.sheets.splice(+b.dataset.s + 1, 0, c); tabsBar(); changed(); } }, { label: 'Delete', icon: 'trash-2', danger: true, run: async () => { if (book.sheets.length < 2) return Cos.toast('A workbook needs at least one sheet'); if (await Cos.confirm('Delete sheet?', book.sheets[+b.dataset.s].name)) { book.sheets.splice(+b.dataset.s, 1); switchSheet(0); changed(); } } }]); }; }); $('#addS', ui.body).onclick = () => handle('addsheet'); };
    const switchSheet = (i) => { commitEdit(); si = i; sh = book.sheets[i]; sh.cells = sh.cells || {}; sh.colW = sh.colW || {}; sh.rowH = sh.rowH || {}; sh.hidden = sh.hidden || {}; sh.charts = sh.charts || []; sel = { r: 0, c: 0, r2: 0, c2: 0 }; sc.scrollTop = sc.scrollLeft = 0; dims(); tabsBar(); draw(); };
    const renameSheet = async (i) => { const n = await Cos.prompt('Rename sheet', book.sheets[i].name); if (n) { book.sheets[i].name = n.slice(0, 31); tabsBar(); changed(); } };

    /* mutations */
    const snapshot = () => { undo.push(JSON.stringify({ si, cells: sh.cells, colW: sh.colW, rowH: sh.rowH, hidden: sh.hidden })); if (undo.length > 40) undo.shift(); redo.length = 0; };
    const restoreSnap = (from, to) => { if (!from.length) return; to.push(JSON.stringify({ si, cells: sh.cells, colW: sh.colW, rowH: sh.rowH, hidden: sh.hidden })); const s = JSON.parse(from.pop()); if (s.si !== si) switchSheet(s.si); Object.assign(sh, { cells: s.cells, colW: s.colW, rowH: s.rowH, hidden: s.hidden }); changed(true); };
    const changed = (resize) => { eng = makeEngine(book); if (resize) dims(); draw(); ui.setSaved('Saving…'); autosave(); };
    const autosave = Cos.debounce(() => save(), 1500);
    async function save(manual) { await Cos.forma.saveContent(f, book); ui.setSaved('Saved ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })); if (manual) Cos.toast('Workbook saved'); }
    const setCell = (k, raw) => {
      const old = sh.cells[k] || {}; const s = old.s;
      if (raw === '' || raw == null) { if (s || old.note) sh.cells[k] = { s, note: old.note }; else delete sh.cells[k]; return; }
      raw = String(raw);
      if (raw.startsWith('=') && raw.length > 1) sh.cells[k] = { f: raw.replace(/^=\s*/, '=').replace(/=([a-z])/i, (m) => m.toUpperCase()), s, note: old.note };
      else { let v = raw; const t = raw.replace(/,/g, '').replace(/^₹/, ''); if (s && s.fmt === 'text') v = raw; else if (/^-?\d+(\.\d+)?%$/.test(t)) v = parseFloat(t) / 100; else if (t !== '' && !isNaN(t) && /^-?[\d.]+(e[+-]?\d+)?$/i.test(t)) v = Number(t); else if (/^(true|false)$/i.test(raw)) v = raw.toUpperCase() === 'TRUE'; sh.cells[k] = { v, s, note: old.note }; }
      if (sh.cells[k].f) sh.cells[k].f = '=' + sh.cells[k].f.slice(1).replace(/\b([a-z]{1,3}\d+)\b/gi, (m) => m.toUpperCase()).replace(/\b([a-z]+)\(/gi, (m) => m.toUpperCase());
    };
    const eachSel = (fn) => { const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) fn(key(i, j), i, j); };
    const styleSel = (patch, toggle) => { snapshot(); const first = (sh.cells[key(sel.r, sel.c)] || {}).s || {}; eachSel((k) => { const c = sh.cells[k] || (sh.cells[k] = {}); c.s = Object.assign({}, c.s || {}); for (const [p, v] of Object.entries(patch)) c.s[p] = toggle ? (first[p] ? 0 : 1) : v; }); changed(); };

    /* editing */
    const startEdit = (initial) => {
      const cell = sh.cells[key(sel.r, sel.c)]; editing = { r: sel.r, c: sel.c };
      const rc = sc.getBoundingClientRect(), wr = $('#sgw', ui.body).getBoundingClientRect();
      Object.assign(ed.style, { left: (rc.left - wr.left + colX[sel.c] - sc.scrollLeft) + 'px', top: (rc.top - wr.top + rowY[sel.r] - sc.scrollTop) + 'px', minWidth: (colX[sel.c + 1] - colX[sel.c]) + 'px', height: (rowY[sel.r + 1] - rowY[sel.r]) + 'px', fontSize: 13 * zoom + 'px' });
      ed.value = initial != null ? initial : cell ? (cell.f || (cell.v == null ? '' : cell.v)) : ''; ed.classList.remove('hide'); ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); fb.value = ed.value;
    };
    const commitEdit = (move) => { if (!editing) return; snapshot(); setCell(key(editing.r, editing.c), ed.value); editing = null; ed.classList.add('hide'); changed(true); if (move) moveSel(move[0], move[1]); sc.focus({ preventScroll: true }); };
    const cancelEdit = () => { editing = null; ed.classList.add('hide'); sc.focus({ preventScroll: true }); drawSel(); };
    const moveSel = (dr, dc, extend) => { const nr = Math.max(0, Math.min(rows - 1, (extend ? sel.r2 : sel.r) + dr)), nc = Math.max(0, Math.min(cols - 1, (extend ? sel.c2 : sel.c) + dc)); if (extend) { sel.r2 = nr; sel.c2 = nc; } else sel = { r: nr, c: nc, r2: nr, c2: nc }; let rr = extend ? sel.r2 : sel.r; while (sh.hidden[rr] && rr < rows - 1) { rr++; if (!extend) sel.r = sel.r2 = rr; } ensureVisible(extend ? sel.r2 : sel.r, extend ? sel.c2 : sel.c); draw(); };
    const ensureVisible = (rr, c) => { const top = rowY[rr], bot = rowY[rr + 1], l = colX[c], rt = colX[c + 1]; if (top < sc.scrollTop + (sh.freeze ? DH : 0)) sc.scrollTop = top - (sh.freeze ? DH : 0); else if (bot > sc.scrollTop + sc.clientHeight) sc.scrollTop = bot - sc.clientHeight; if (l < sc.scrollLeft) sc.scrollLeft = l; else if (rt > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = rt - sc.clientWidth; };
    ed.addEventListener('input', () => { fb.value = ed.value; });
    ed.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.altKey) { e.preventDefault(); commitEdit(e.shiftKey ? [-1, 0] : [1, 0]); } else if (e.key === 'Tab') { e.preventDefault(); commitEdit(e.shiftKey ? [0, -1] : [0, 1]); } else if (e.key === 'Escape') cancelEdit(); else if (e.key === 'Enter' && e.altKey) { e.preventDefault(); const p = ed.selectionStart; ed.value = ed.value.slice(0, p) + '\n' + ed.value.slice(p); } });
    fb.addEventListener('focus', () => { if (!editing) { editing = { r: sel.r, c: sel.c, bar: true }; } });
    fb.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ed.value = fb.value; commitEdit([1, 0]); } if (e.key === 'Escape') { editing = null; fb.blur(); drawSel(); } });
    fb.addEventListener('input', () => { ed.value = fb.value; });
    nb.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const v = nb.value.toUpperCase().split(':'); const a = parseKey(v[0]), b = parseKey(v[1] || v[0]); if (a && b) { sel = { r: a.r, c: a.c, r2: b.r, c2: b.c }; ensureVisible(a.r, a.c); draw(); sc.focus(); } } });
    sc.addEventListener('keydown', (e) => {
      if (editing) return; const k = e.key; const ctrl = e.ctrlKey || e.metaKey;
      if (k === 'ArrowDown') { e.preventDefault(); moveSel(ctrl ? rows : 1, 0, e.shiftKey); } else if (k === 'ArrowUp') { e.preventDefault(); moveSel(ctrl ? -rows : -1, 0, e.shiftKey); } else if (k === 'ArrowRight') { e.preventDefault(); moveSel(0, ctrl ? cols : 1, e.shiftKey); } else if (k === 'ArrowLeft') { e.preventDefault(); moveSel(0, ctrl ? -cols : -1, e.shiftKey); }
      else if (k === 'Enter') { e.preventDefault(); moveSel(e.shiftKey ? -1 : 1, 0); } else if (k === 'Tab') { e.preventDefault(); moveSel(0, e.shiftKey ? -1 : 1); } else if (k === 'F2') { e.preventDefault(); startEdit(); }
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); snapshot(); eachSel((kk) => setCell(kk, '')); changed(); }
      else if (k === 'PageDown') { e.preventDefault(); moveSel(Math.floor(sc.clientHeight / DH), 0); } else if (k === 'PageUp') { e.preventDefault(); moveSel(-Math.floor(sc.clientHeight / DH), 0); } else if (k === 'Home') { e.preventDefault(); sel = { r: ctrl ? 0 : sel.r, c: 0, r2: ctrl ? 0 : sel.r, c2: 0 }; ensureVisible(sel.r, 0); draw(); }
      else if (ctrl && k.toLowerCase() === 'z') { e.preventDefault(); restoreSnap(undo, redo); } else if (ctrl && k.toLowerCase() === 'y') { e.preventDefault(); restoreSnap(redo, undo); }
      else if (ctrl && k.toLowerCase() === 'b') { e.preventDefault(); styleSel({ b: 1 }, true); } else if (ctrl && k.toLowerCase() === 'i') { e.preventDefault(); styleSel({ i: 1 }, true); } else if (ctrl && k.toLowerCase() === 'u') { e.preventDefault(); styleSel({ u: 1 }, true); }
      else if (ctrl && k.toLowerCase() === 'a') { e.preventDefault(); sel = { r: 0, c: 0, r2: rows - 1, c2: cols - 1 }; draw(); } else if (ctrl && k.toLowerCase() === 'f') { e.preventDefault(); handle('find'); }
      else if (!ctrl && !e.altKey && k.length === 1) { e.preventDefault(); startEdit(k); }
    });
    /* mouse selection */
    const hit = (e) => { const rc = sc.getBoundingClientRect(); const x = e.clientX - rc.left + sc.scrollLeft, y = e.clientY - rc.top + sc.scrollTop; return { r: Math.min(rows - 1, bs(rowY, y)), c: Math.min(cols - 1, bs(colX, x)) }; };
    let dragging = false, filling = false;
    sc.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('.sg-chart')) return;
      if (e.target.classList.contains('sg-fill')) { filling = true; e.preventDefault(); return; }
      if (editing && ed.value.startsWith('=')) { const h = hit(e); const ins = key(h.r, h.c); const p = ed.selectionStart; ed.value = ed.value.slice(0, p) + ins + ed.value.slice(p); fb.value = ed.value; e.preventDefault(); ed.focus(); return; }
      const wasEditing = !!editing; commitEdit(); const h = hit(e); const again = !wasEditing && !e.shiftKey && sel.r === h.r && sel.c === h.c && sel.r2 === h.r && sel.c2 === h.c; if (e.shiftKey) { sel.r2 = h.r; sel.c2 = h.c; } else sel = { r: h.r, c: h.c, r2: h.r, c2: h.c }; dragging = true; draw(); sc.focus({ preventScroll: true }); if (again || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) || matchMedia('(pointer: coarse)').matches) { dragging = false; setTimeout(() => startEdit(), 0); }
    });
    const onMove = (e) => { if (!dragging && !filling) return; const h = hit(e); if (filling) { sel.r2 = Math.max(sel.r2, h.r); sel.c2 = Math.max(sel.c2, h.c); } else { sel.r2 = h.r; sel.c2 = h.c; } drawSel(); paint(); };
    const onUp = () => { if (filling) fillDown(); dragging = false; filling = false; };
    document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp);
    const prevClean = Cos.cleanup; Cos.cleanup = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); prevClean && prevClean(); };
    sc.addEventListener('dblclick', (e) => { if (e.target.closest('.sg-chart')) return; startEdit(); });
    sc.addEventListener('scroll', () => { if (editing && !editing.bar) commitEdit(); paint(); });
    sc.addEventListener('contextmenu', (e) => { e.preventDefault(); const h = hit(e); const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); if (!(h.r >= a && h.r <= b && h.c >= c && h.c <= d)) { sel = { r: h.r, c: h.c, r2: h.r, c2: h.c }; draw(); }
      Cos.menu(e, [{ label: 'Cut', icon: 'scissors', kbd: 'Ctrl+X', run: () => handle('cut') }, { label: 'Copy', icon: 'copy', kbd: 'Ctrl+C', run: () => handle('copy') }, { label: 'Paste', icon: 'clipboard', kbd: 'Ctrl+V', run: () => handle('paste') }, '-', { label: 'Insert row above', icon: 'plus-square', run: () => handle('ins-row') }, { label: 'Insert column left', icon: 'columns', run: () => handle('ins-col') }, { label: 'Delete row', icon: 'minus', run: () => handle('del-row') }, { label: 'Delete column', icon: 'x-circle', run: () => handle('del-col') }, '-', { label: 'Sort A → Z', icon: 'arrow-down', run: () => handle('sort-az') }, { label: 'Sort Z → A', icon: 'arrow-up', run: () => handle('sort-za') }, { label: 'Insert note', icon: 'message-square', run: () => handle('note') }, { label: 'Clear contents', icon: 'x', run: () => handle('clear') }]); });
    /* headers: select whole row/col, resize */
    $('#ch', ui.body).addEventListener('mousedown', (e) => { const rz = e.target.dataset.rzc; if (rz != null) return resizeStart(e, 'c', +rz); const h = e.target.closest('[data-col]'); if (!h) return; commitEdit(); const c = +h.dataset.col; if (e.shiftKey) { sel.c2 = c; sel.r = 0; sel.r2 = rows - 1; } else sel = { r: 0, c, r2: rows - 1, c2: c }; draw(); });
    $('#rh', ui.body).addEventListener('mousedown', (e) => { const rz = e.target.dataset.rzr; if (rz != null) return resizeStart(e, 'r', +rz); const h = e.target.closest('[data-row]'); if (!h) return; commitEdit(); const rr = +h.dataset.row; if (e.shiftKey) { sel.r2 = rr; sel.c = 0; sel.c2 = cols - 1; } else sel = { r: rr, c: 0, r2: rr, c2: cols - 1 }; draw(); });
    $('#ch', ui.body).addEventListener('dblclick', (e) => { const rz = e.target.dataset.rzc; if (rz == null) return; const c = +rz; let mx = 40; const cv = document.createElement('canvas').getContext('2d'); cv.font = '13px Calibri, Arial'; for (const k in sh.cells) { const p = parseKey(k); if (p && p.c === c) mx = Math.max(mx, cv.measureText(display(k)).width + 18); } snapshot(); sh.colW[c] = Math.min(500, Math.ceil(mx)); changed(true); });
    $('#corner', ui.body).onclick = () => { sel = { r: 0, c: 0, r2: rows - 1, c2: cols - 1 }; draw(); };
    function resizeStart(e, kind, i) { e.preventDefault(); e.stopPropagation(); const start = kind === 'c' ? e.clientX : e.clientY; const base = kind === 'c' ? (sh.colW[i] || DW) : (sh.rowH[i] || DH); snapshot(); const mv = (ev) => { const d = ((kind === 'c' ? ev.clientX : ev.clientY) - start) / zoom; if (kind === 'c') sh.colW[i] = Math.max(24, base + d); else sh.rowH[i] = Math.max(16, base + d); dims(); draw(); }; const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); changed(); }; document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); }
    function fillDown() { const src = { r: sel.r, c: sel.c }; const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); if (a === b && c === d) return; snapshot(); const cell = sh.cells[key(src.r, src.c)]; if (!cell) return; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { if (i === src.r && j === src.c) continue; const dr = i - src.r, dc = j - src.c; if (cell.f) sh.cells[key(i, j)] = { f: shiftFormula(cell.f, dr, dc), s: cell.s }; else sh.cells[key(i, j)] = { v: cell.v, s: cell.s }; } changed(true); }
    const shiftFormula = (f, dr, dc) => f.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, a, col, b, row) => (a ? '$' + col : CN(Math.max(0, CI(col) + dc))) + (b ? '$' + row : Math.max(1, +row + dr)));
    /* clipboard */
    const selTSV = () => { const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); const out = []; for (let i = a; i <= b; i++) { const row = []; for (let j = c; j <= d; j++) row.push(display(key(i, j))); out.push(row.join('\t')); } return out.join('\n'); };
    let clip = null;
    sc.addEventListener('copy', (e) => { if (editing) return; e.preventDefault(); e.clipboardData.setData('text/plain', selTSV()); clip = { cells: copyCells(), r: Math.min(sel.r, sel.r2), c: Math.min(sel.c, sel.c2) }; Cos.toast('Copied'); });
    sc.addEventListener('cut', (e) => { if (editing) return; e.preventDefault(); e.clipboardData.setData('text/plain', selTSV()); clip = { cells: copyCells(), r: Math.min(sel.r, sel.r2), c: Math.min(sel.c, sel.c2), cut: true }; snapshot(); eachSel((k) => delete sh.cells[k]); changed(); });
    sc.addEventListener('paste', (e) => { if (editing) return; e.preventDefault(); const t = e.clipboardData.getData('text/plain'); pasteText(t); });
    const copyCells = () => { const out = []; const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); for (let i = a; i <= b; i++) { const row = []; for (let j = c; j <= d; j++) row.push(sh.cells[key(i, j)] ? JSON.parse(JSON.stringify(sh.cells[key(i, j)])) : null); out.push(row); } return out; };
    const pasteText = (t) => { snapshot(); if (clip && clip.text === undefined && t === clipText()) { clip.cells.forEach((row, i) => row.forEach((cell, j) => { const k = key(sel.r + i, sel.c + j); if (!cell) delete sh.cells[k]; else { const c2 = JSON.parse(JSON.stringify(cell)); if (c2.f) c2.f = shiftFormula(c2.f, sel.r - clip.r, sel.c - clip.c); sh.cells[k] = c2; } })); } else { t.replace(/\r/g, '').split('\n').filter((l, i, arr) => l !== '' || i < arr.length - 1).forEach((line, i) => line.split('\t').forEach((v, j) => setCell(key(sel.r + i, sel.c + j), v))); } changed(true); };
    const clipText = () => { if (!clip) return null; return clip.cells.map((row, i) => row.map((c, j) => { void j; return c ? (c.f ? display(key(clip.r + i, clip.c + j)) : c.v) : ''; }).join('\t')).join('\n'); };

    /* ribbon */
    ui.ribbon.addEventListener('mousedown', (e) => { if (e.target.closest('button.rb')) e.preventDefault(); });
    async function handle(cmd, val, el) {
      const k0 = key(sel.r, sel.c);
      switch (cmd) {
        case 'undo': return restoreSnap(undo, redo); case 'redo': return restoreSnap(redo, undo);
        case 'copy': try { await navigator.clipboard.writeText(selTSV()); clip = { cells: copyCells(), r: Math.min(sel.r, sel.r2), c: Math.min(sel.c, sel.c2) }; Cos.toast('Copied'); } catch (e) { document.execCommand('copy'); } return;
        case 'cut': await handle('copy'); snapshot(); eachSel((k) => delete sh.cells[k]); return changed();
        case 'paste': try { pasteText(await navigator.clipboard.readText()); } catch (e) { Cos.toast('Press Ctrl+V to paste', 'clipboard'); } return;
        case 'b': case 'i': case 'u': case 's': case 'wrap': return styleSel({ [cmd]: 1 }, true);
        case 'font': return styleSel({ font: val }); case 'fs': return styleSel({ fs: +val });
        case 'color': return styleSel({ color: val }); case 'bg': return styleSel({ bg: val }); case 'border': return styleSel({ border: 1 }, true);
        case 'al-left': return styleSel({ align: 'left' }); case 'al-center': return styleSel({ align: 'center' }); case 'al-right': return styleSel({ align: 'right' });
        case 'merge': { const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); snapshot(); const top = sh.cells[key(a, c)] || (sh.cells[key(a, c)] = {}); top.s = Object.assign({}, top.s || {}); if (top.s.merge) { delete top.s.merge; eachSel((k) => { if (sh.cells[k] && sh.cells[k].s) delete sh.cells[k].s.mergedInto; }); } else { top.s.merge = [b - a + 1, d - c + 1]; top.s.align = 'center'; eachSel((k, i, j) => { if (i === a && j === c) return; const x = sh.cells[k] || (sh.cells[k] = {}); x.s = Object.assign({}, x.s || {}, { mergedInto: key(a, c) }); delete x.v; delete x.f; }); } sel = { r: a, c, r2: a, c2: c }; return changed(); }
        case 'fmt': return styleSel({ fmt: val }); case 'fmt-inr': return styleSel({ fmt: 'inr' }); case 'fmt-pct': return styleSel({ fmt: 'pct' }); case 'fmt-num2': return styleSel({ fmt: 'num2' });
        case 'ins-row': case 'del-row': case 'ins-col': case 'del-col': { snapshot(); const isRow = cmd.endsWith('row'), ins = cmd.startsWith('ins'); const at = isRow ? Math.min(sel.r, sel.r2) : Math.min(sel.c, sel.c2); const n = ins ? 1 : (isRow ? Math.abs(sel.r2 - sel.r) + 1 : Math.abs(sel.c2 - sel.c) + 1); const nc = {}; for (const [k, v] of Object.entries(sh.cells)) { const p = parseKey(k); let { r: rr, c } = p; if (isRow) { if (rr >= at) { if (!ins && rr < at + n) continue; rr += ins ? n : -n; } } else if (c >= at) { if (!ins && c < at + n) continue; c += ins ? n : -n; } const cell = Object.assign({}, v); if (cell.f) cell.f = cell.f.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, a, col, b, row) => { let ci = CI(col), ri = +row - 1; if (isRow && ri >= at) ri += ins ? n : -n; if (!isRow && ci >= at) ci += ins ? n : -n; return a + CN(Math.max(0, ci)) + b + Math.max(1, ri + 1); }); nc[key(rr, c)] = cell; } sh.cells = nc; return changed(true); }
        case 'autosum': { let a = sel.r - 1; while (a >= 0) { const c = sh.cells[key(a, sel.c)]; const v = c ? (c.f ? eng.val(sh, key(a, sel.c)) : c.v) : ''; if (typeof v !== 'number') break; a--; } snapshot(); if (a < sel.r - 1) setCell(k0, `=SUM(${key(a + 1, sel.c)}:${key(sel.r - 1, sel.c)})`); else startEdit('=SUM('); return changed(); }
        case 'sort-az': case 'sort-za': return sortSel(cmd === 'sort-az' ? 1 : -1);
        case 'clear': snapshot(); eachSel((k) => delete sh.cells[k]); return changed();
        case 'find': return findReplace();
        case 'chart-bars': case 'chart-line': case 'chart-donut': return addChart(cmd.split('-')[1]);
        case 'fx': return fnPicker();
        case 'insfn': snapshot(); startEdit('=' + val + '('); return;
        case 'link': { const u = await Cos.prompt('Link URL', 'https://', 'URL'); if (u) { snapshot(); const c = sh.cells[k0] || (sh.cells[k0] = { v: u }); c.link = u; changed(); } return; }
        case 'note': { const c0 = sh.cells[k0]; const t = await Cos.prompt('Note for ' + k0, c0 && c0.note || '', 'Note'); if (t != null) { snapshot(); const c = sh.cells[k0] || (sh.cells[k0] = {}); c.note = t; changed(); } return; }
        case 'addsheet': book.sheets.push({ name: 'Sheet' + (book.sheets.length + 1), cells: {}, colW: {}, rowH: {}, hidden: {}, charts: [] }); switchSheet(book.sheets.length - 1); return changed();
        case 'filter': { const c = sel.c; const q = await Cos.prompt('Filter column ' + CN(c) + ' — show rows containing', '', 'Text or number (use >100, <50)'); if (q == null) return; snapshot(); const fcrit = /^[<>=]/.test(q) ? crit(q) : null; for (let rr = 1; rr < rows; rr++) { const v = display(key(rr, c)); const raw = (sh.cells[key(rr, c)] || {}).v; const show = !q || (fcrit ? fcrit(typeof raw === 'number' ? raw : v) : String(v).toLowerCase().includes(q.toLowerCase())); if (!show) sh.hidden[rr] = 1; else delete sh.hidden[rr]; } return changed(true); }
        case 'unfilter': snapshot(); sh.hidden = {}; return changed(true);
        case 'dedupe': { const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); if (a === b) return Cos.toast('Select a range of rows first'); snapshot(); const seen = new Set(); const keep = []; for (let i = a; i <= b; i++) { const sig = Array.from({ length: d - c + 1 }, (_, j) => display(key(i, c + j))).join('\u0001'); if (!seen.has(sig)) { seen.add(sig); keep.push(Array.from({ length: d - c + 1 }, (_, j) => sh.cells[key(i, c + j)])); } } const removed = b - a + 1 - keep.length; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) delete sh.cells[key(i, j)]; keep.forEach((row, i) => row.forEach((cell, j) => { if (cell) sh.cells[key(a + i, c + j)] = cell; })); Cos.toast(removed + ' duplicate rows removed'); return changed(); }
        case 'split': { const dl = await Cos.prompt('Split selected cells by delimiter', ',', 'Delimiter'); if (!dl) return; snapshot(); const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2); for (let i = a; i <= b; i++) { const v = String((sh.cells[key(i, sel.c)] || {}).v || ''); v.split(dl).forEach((p, j) => setCell(key(i, sel.c + j), p.trim())); } return changed(true); }
        case 'impcsv': { const file = await Cos.pickFile('.csv,.txt,.tsv'); if (!file) return; const t = await file.text(); snapshot(); const rowsC = file.name.endsWith('.tsv') ? t.split(/\r?\n/).map((l) => l.split('\t')) : Cos.parseCSV(t); rowsC.forEach((row, i) => row.forEach((v, j) => { if (v !== '') setCell(key(sel.r + i, sel.c + j), v); })); Cos.toast(rowsC.length.toLocaleString() + ' rows imported'); return changed(true); }
        case 'expcsv': return exportCSV(); case 'expx': await save(); return Cos.formaExport(f, 'xlsx');
        case 'grid': grid = !!val; return draw(); case 'freeze': sh.freeze = !!val; changed(); return;
        case 'zin': zoom = Math.min(2, zoom + 0.1); dims(); return draw(); case 'zout': zoom = Math.max(0.5, zoom - 0.1); dims(); return draw(); case 'z100': zoom = 1; dims(); return draw();
      }
      void el;
    }
    ui.ribbon.addEventListener('click', (e) => { const b = e.target.closest('button[data-cmd]'); if (b) handle(b.dataset.cmd, b.dataset.v, b); });
    ui.ribbon.addEventListener('change', (e) => { const el = e.target.closest('[data-cmd]'); if (el) handle(el.dataset.cmd, el.type === 'checkbox' ? el.checked : el.value, el); });
    $$('.fx-q [data-cmd]', ctx.el).forEach((b) => b.onclick = () => handle(b.dataset.cmd));
    function sortSel(dir) { let a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); if (a === b) { a = 0; b = rows - 1; let mr = 0, mc = 0; for (const k in sh.cells) { const p = parseKey(k); mr = Math.max(mr, p.r); mc = Math.max(mc, p.c); } b = mr; c = 0; d = mc; const h = sh.cells[key(0, sel.c)]; if (h && typeof h.v === 'string') a = 1; } snapshot(); const data = []; for (let i = a; i <= b; i++) data.push(Array.from({ length: d - c + 1 }, (_, j) => sh.cells[key(i, c + j)])); const col = sel.c - c; const val = (row) => { const cell = row[col]; if (!cell) return ''; return cell.f ? '' : cell.v; }; data.sort((x, y) => { const p = val(x), q = val(y); if (typeof p === 'number' && typeof q === 'number') return (p - q) * dir; return String(p).localeCompare(String(q), undefined, { numeric: true }) * dir; }); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) delete sh.cells[key(i, j)]; data.forEach((row, i) => row.forEach((cell, j) => { if (cell) sh.cells[key(a + i, c + j)] = cell; })); changed(); Cos.toast('Sorted ' + (b - a + 1) + ' rows'); }
    function exportCSV() { const { rows: rr } = Cos.sheetToRows(sh, true); Cos.download(new Blob(['﻿' + rr.map((x) => x.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n')], { type: 'text/csv' }), f.name + ' - ' + sh.name + '.csv'); }
    function printSheet() { const { rows: rr } = Cos.sheetToRows(sh, true); Cos.printHTML(`<div style="padding:10mm"><h3>${esc(f.name)} — ${esc(sh.name)}</h3><table border="1" cellpadding="4" style="border-collapse:collapse;font-size:11px">${rr.map((x, i) => `<tr>${x.map((v) => `<${i === 0 ? 'th' : 'td'}>${esc(typeof v === 'number' ? fmtNum(v) : v)}</${i === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</table></div>`, f.name); }
    function fnPicker() {
      const desc = { SUM: 'Adds numbers', AVERAGE: 'Mean of numbers', IF: 'IF(test, then, else)', VLOOKUP: 'VLOOKUP(value, table, col, FALSE)', SUMIF: 'SUMIF(range, criteria, [sum_range])', COUNTIF: 'COUNTIF(range, criteria)', PMT: 'Loan payment: PMT(rate, periods, amount)', GST: 'GST(amount, rate) — tax amount', CGST: 'Half of GST', SGST: 'Half of GST', ROUND: 'ROUND(number, digits)', CONCAT: 'Join text', TODAY: 'Current date', IFERROR: 'IFERROR(value, fallback)' };
      Cos.modal({ title: 'Insert function', foot: false, body: `<div class="input-group mb-16">${icon('search', 16)}<input class="input" id="fq" placeholder="Search ${Cos.SHEET_FUNCS.length} functions"></div><div class="pick-list" id="fl"></div>`, onOpen: (m, close) => { const dr = () => { const q = $('#fq', m).value.toUpperCase(); $('#fl', m).innerHTML = Cos.SHEET_FUNCS.filter((n) => n.includes(q)).map((n) => `<button class="pick" data-f="${n}"><span class="acc-ic" style="background:#16A34A">${icon('function', 15)}</span><span class="grow"><b>${n}</b><span class="xs muted">${esc(desc[n] || '')}</span></span></button>`).join(''); $$('[data-f]', m).forEach((b) => b.onclick = () => { close(); startEdit('=' + b.dataset.f + '('); }); }; $('#fq', m).oninput = dr; dr(); } });
    }
    function findReplace() {
      Cos.modal({ title: 'Find & replace', size: 'sm', body: `<div class="col" style="gap:12px"><label class="field"><span>Find</span><input class="input" id="fw"></label><label class="field"><span>Replace with</span><input class="input" id="rw"></label><p class="xs muted" id="fr"></p></div>`, foot: `<button class="btn" id="fn">Find next</button><button class="btn primary" id="ra">Replace all</button>`,
        onOpen: (m) => { let last = -1; $('#fn', m).onclick = () => { const q = $('#fw', m).value.toLowerCase(); const ks = Object.keys(sh.cells).filter((k) => String(display(k)).toLowerCase().includes(q)).sort((a, b) => { const p = parseKey(a), r2 = parseKey(b); return p.r - r2.r || p.c - r2.c; }); if (!ks.length) return ($('#fr', m).textContent = 'No matches'); last = (last + 1) % ks.length; const p = parseKey(ks[last]); sel = { r: p.r, c: p.c, r2: p.r, c2: p.c }; ensureVisible(p.r, p.c); draw(); $('#fr', m).textContent = `Match ${last + 1} of ${ks.length}`; };
          $('#ra', m).onclick = () => { const q = $('#fw', m).value; if (!q) return; snapshot(); let n = 0; const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); for (const [k, c] of Object.entries(sh.cells)) if (!c.f && typeof c.v === 'string' && re.test(c.v)) { setCell(k, c.v.replace(re, $('#rw', m).value)); n++; } changed(); $('#fr', m).textContent = n + ' cells updated'; }; } });
    }
    /* floating charts */
    function addChart(type) { const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2), c = Math.min(sel.c, sel.c2), d = Math.max(sel.c, sel.c2); if (a === b && c === d) return Cos.toast('Select a range with labels in the first column and numbers next to it', 'bar-chart-2'); snapshot(); sh.charts.push({ id: Cos.uid('ch'), type, range: key(a, c) + ':' + key(b, d), x: colX[d + 1] + 30, y: rowY[a], w: 460, h: 290, title: (sh.cells[key(a, c + 1)] || {}).v || 'Chart' }); changed(); }
    function chartData(ch) { const [p, q] = ch.range.split(':').map(parseKey); const out = []; const series = []; for (let j = p.c + 1; j <= q.c; j++) series.push({ name: display(key(p.r, j)), v: [] }); let start = p.r; const firstNum = typeof (sh.cells[key(p.r, p.c + 1)] || {}).v === 'number'; if (!firstNum) start = p.r + 1; else series.forEach((s, i) => (s.name = 'Series ' + (i + 1))); for (let i = start; i <= q.r; i++) { out.push(String(display(key(i, p.c)))); series.forEach((s, j) => { const k = key(i, p.c + 1 + j); const cell = sh.cells[k]; const v = cell ? (cell.f ? eng.val(sh, k) : cell.v) : 0; s.v.push(typeof v === 'number' ? v : 0); }); } return { labels: out, series }; }
    function drawCharts() {
      const L = $('#charts', ui.body); L.innerHTML = sh.charts.map((ch) => { const d = chartData(ch); let svg; if (ch.type === 'donut') svg = Cos.chart.donut(d.labels.map((l, i) => ({ l, v: d.series[0] ? d.series[0].v[i] : 0, c: Cos.palette[i % 10] })), { label: 'Total' }); else if (ch.type === 'line') svg = Cos.chart.line(d.series.map((s, i) => ({ v: s.v, c: Cos.palette[i % 10] })), d.labels, { h: ch.h - 70 }); else svg = Cos.chart.bars(d.labels.map((l, i) => ({ l, v: d.series[0] ? d.series[0].v[i] : 0 })), { h: ch.h - 70, color: '#16A34A' }); return `<div class="sg-chart" data-ch="${ch.id}" style="left:${ch.x}px;top:${ch.y}px;width:${ch.w}px;height:${ch.h}px"><div class="row between sg-ch-h"><b class="small">${esc(ch.title)}</b><div class="row" style="gap:2px"><select class="select sm" data-ct="${ch.id}" style="width:90px;height:28px">${['bars', 'line', 'donut'].map((t) => `<option value="${t}" ${t === ch.type ? 'selected' : ''}>${{ bars: 'Column', line: 'Line', donut: 'Doughnut' }[t]}</option>`).join('')}</select><button class="icon-btn sm" data-cd="${ch.id}">${icon('x', 14)}</button></div></div>${svg}<i class="sg-ch-rz"></i></div>`; }).join('');
      $$('.sg-chart', L).forEach((el) => { const ch = sh.charts.find((x) => x.id === el.dataset.ch); el.onmousedown = (e) => { if (e.target.closest('select,button')) return; e.preventDefault(); e.stopPropagation(); const rz = e.target.classList.contains('sg-ch-rz'); const sx = e.clientX, sy = e.clientY, ox = rz ? ch.w : ch.x, oy = rz ? ch.h : ch.y; const mv = (ev) => { if (rz) { ch.w = Math.max(240, ox + ev.clientX - sx); ch.h = Math.max(180, oy + ev.clientY - sy); } else { ch.x = Math.max(0, ox + ev.clientX - sx); ch.y = Math.max(0, oy + ev.clientY - sy); } el.style.cssText = `left:${ch.x}px;top:${ch.y}px;width:${ch.w}px;height:${ch.h}px`; }; const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); changed(); }; document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); }; });
      $$('[data-cd]', L).forEach((b) => b.onclick = () => { sh.charts = sh.charts.filter((x) => x.id !== b.dataset.cd); changed(); });
      $$('[data-ct]', L).forEach((s) => s.onchange = () => { sh.charts.find((x) => x.id === s.dataset.ct).type = s.value; changed(); });
    }
    new ResizeObserver(() => draw()).observe(sc);
    dims(); tabsBar(); draw(); sc.focus();
  };
})();
