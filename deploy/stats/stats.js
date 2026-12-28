import { emailOf, finish, signIn, signOut, token } from './auth.js';
import { dated, issues, lastDays, perDay, perPage, total } from './report.js';
import { EXPORTERS } from './config.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const svg = (tag, attrs, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
const num = (n) => n.toLocaleString('en-US');
const nice = (day, opts = { month: 'short', day: 'numeric' }) => new Date(day + 'T12:00').toLocaleDateString('en-US', opts);
const MEASURES = [['visit', 'Visits'], ['view', 'Page views'], ['use', 'Calculators used'], ['pdf', 'PDF exports'], ['csv', 'CSV exports'], ['reset', 'Resets']];
for (const [v, t] of MEASURES) $('#measure').append(new Option(t, v));

let rows = [], now = new Date(), loaded = 0;

function table(caption, head, lines) {
  const box = el('div', 'scroll' + (lines.length > 14 ? ' tall' : '')), t = el('table'), h = el('thead'), b = el('tbody'), tr = el('tr');
  box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', caption);
  head.forEach((x, i) => { const c = el('th', i ? 'n' : '', x); c.scope = 'col'; tr.append(c); });
  for (const line of lines) { const r = el('tr'); line.forEach((x, i) => { const c = el(i ? 'td' : 'th', i ? 'n' : '', x); if (!i) c.scope = 'row'; r.append(c); }); b.append(r); }
  h.append(tr); t.append(el('caption', '', caption), h, b); box.append(t);
  return box;
}

/** Columns over time. Long ranges are grouped into weeks so the columns stay readable. */
function columns(days, values, name) {
  const size = days.length > 100 ? 7 : 1, bins = [];
  for (let i = days.length; i > 0; i -= size) { const a = Math.max(0, i - size); bins.unshift({ from: days[a], to: days[i - 1], n: values.slice(a, i).reduce((x, y) => x + y, 0) }); }
  const W = Math.max(300, Math.min(1080, $('#chart').clientWidth - 34)), H = 280, L = 48, R = 8, T = 10, B = 30;
  const top = Math.max(4, ...bins.map((b) => b.n)), mag = 10 ** Math.floor(Math.log10(top / 4)), step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= top / 4 && Number.isInteger(m * 1)) || 10 * mag);
  const max = Math.ceil(top / step) * step, w = (W - L - R) / bins.length, y = (v) => T + (H - T - B) * (1 - v / max);
  const box = el('div', 'chart'), tip = el('div', 'tip'); tip.hidden = true;
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${name} per ${size > 1 ? 'week' : 'day'}. The table below has the numbers.` });
  for (let v = 0; v <= max; v += step) s.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, num(v)));
  const every = Math.ceil(bins.length / (W / 80));
  bins.forEach((b, i) => {
    const x = L + i * w, bar = Math.min(28, Math.max(1, w - 2)), label = size > 1 ? `Week of ${nice(b.from)}` : nice(b.from, { weekday: 'short', month: 'short', day: 'numeric' });
    const hit = svg('rect', { x, y: T, width: w, height: H - T - B, class: 'hit' });
    hit.addEventListener('pointerenter', () => { tip.textContent = `${label}: ${num(b.n)}`; tip.hidden = false; const at = (x + w / 2) / W * s.clientWidth + 16; tip.style.left = Math.max(4, Math.min(at - tip.offsetWidth / 2, box.clientWidth - tip.offsetWidth - 4)) + 'px'; });
    s.append(hit, svg('rect', { x: x + (w - bar) / 2, y: y(b.n), width: bar, height: H - B - y(b.n), rx: Math.min(3, bar / 3), class: 'bar', 'pointer-events': 'none' }));
    if (i % every === 0) s.append(svg('text', { x: x + w / 2, y: H - 8, 'text-anchor': 'middle' }, nice(b.from)));
  });
  s.addEventListener('pointerleave', () => { tip.hidden = true; });
  box.append(s, tip);
  return box;
}

function draw() {
  const days = lastDays(+$('#range').value, now), page = $('#page').value, keep = new Set(days);
  const shown = rows.filter((r) => keep.has(r.day) && (!page || r.page === page));
  $('#tiles').replaceChildren(...MEASURES.slice(0, 5).map(([a, t]) => { const d = el('div'); d.append(el('dt', '', t), el('dd', '', num(total(shown, a)))); return d; }));

  const found = issues(rows, now, EXPORTERS);
  $('#issues').replaceChildren(...(found.length ? found.map((i) => {
    const d = el('div', 'issue ' + i.level), p = el('p');
    p.append(el('b', '', i.level === 'fix' ? 'Fix:' : 'Check:'), i.title); d.append(p, el('p', 'private', i.detail)); return d;
  }) : [el('p', '', 'No issues found in the last 7 days.')]));

  const measure = $('#measure').value, name = MEASURES.find(([a]) => a === measure)[1], values = perDay(rows, days, measure, page);
  $('#chart').replaceChildren(columns(days, values, name));
  $('#days').replaceChildren(table(`${name} by day`, ['Day', name], days.map((d, i) => [nice(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }), num(values[i])]).reverse()));
  const rate = (p) => (p.exports && p.view ? Math.round(100 * p.use / p.view) + '%' : '–');
  $('#pages').replaceChildren(table('Totals for these dates. Pages without a calculator have no exports.', ['Page', 'Views', 'Visits started', 'Used', 'Used, % of views', 'PDF exports', 'CSV exports', 'Resets'],
    perPage(rows, days, EXPORTERS).map((p) => [p.page, num(p.view), num(p.visit), num(p.use), rate(p), ...['pdf', 'csv', 'reset'].map((a) => (p.exports ? num(p[a]) : '–'))])));
}

async function show() {
  const id = await token();
  $('#signed-out').hidden = !!id; $('#sign-out').hidden = !id; $('#report').hidden = !id || !loaded;
  if (!id) { $('#message').textContent = ''; $('#who').textContent = ''; return; }
  $('#who').textContent = emailOf(id);
  const need = Math.max(16, +$('#range').value + 1);
  if (loaded < need) {
    $('#message').textContent = 'Loading…';
    const r = await fetch(`/api/stats?days=${need}`, { headers: { 'x-auth': id } });
    if (r.status === 401) { sessionStorage.removeItem('tokens'); return show(); }
    if (!r.ok) throw new Error();
    const got = await r.json();
    rows = dated(got.rows); now = new Date(got.now); loaded = need;
    const pick = $('#page').value, names = [...new Set([...EXPORTERS, ...rows.map((x) => x.page)])].filter((p) => p !== '404.html').sort();
    $('#page').replaceChildren(new Option('All pages', ''), ...names.map((p) => new Option(p, p))); $('#page').value = pick;
  }
  $('#message').textContent = ''; $('#report').hidden = false;
  draw();
}
const run = () => show().catch(() => { $('#message').textContent = "The stats couldn't be loaded. Reload the page to try again."; });

$('#sign-in').addEventListener('click', signIn);
$('#sign-out').addEventListener('click', signOut);
$('#range').addEventListener('change', run);
for (const s of ['#page', '#measure']) $(s).addEventListener('change', draw);
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width && loaded) { width = innerWidth; draw(); } });
finish().catch(() => {}).then(run);
