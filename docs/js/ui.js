// Shared behavior for the calculator pages. Values stay in this tab's memory:
// nothing is written to storage, cookies or the address bar, and nothing is sent.
import { toCsv } from './calc.js';

export const $ = (s, root = document) => root.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function table({ caption, head, rows, totals = [] }) {
  const box = el('div', 'scroll' + (rows.length > 14 ? ' tall' : ''));
  box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', caption);
  const t = el('table'), tr = el('tr'), th = el('thead'), tb = el('tbody');
  t.append(el('caption', '', caption));
  head.forEach((h, i) => { const c = el('th', i ? 'n' : '', h); c.scope = 'col'; tr.append(c); });
  th.append(tr); t.append(th, tb);
  rows.forEach((r, n) => {
    const line = el('tr', totals.includes(n) ? 'total' : '');
    r.forEach((v, i) => { const c = el(i ? 'td' : 'th', i ? 'n' : '', v); if (!i) c.scope = 'row'; line.append(c); });
    tb.append(line);
  });
  box.append(t);
  box.spec = { caption, head, rows, totals };
  return box;
}

/** Line chart: series = [{name, color:'c2', values}], x = labels, fmt = value formatter. */
export function lineChart({ series, x, xTitle, fmt, label }) {
  const W = Math.max(280, Math.min(680, $('#out').clientWidth - 34)), H = W < 480 ? 260 : 320, L = 62, R = 14, T = 10, B = 44;
  const box = el('div', 'chart');
  if (series.length > 1) {
    const lg = el('ul', 'legend');
    series.forEach((s) => { const li = el('li'), i = el('i'); i.style.background = `var(--${s.color})`; li.append(i, s.name); lg.append(li); });
    box.append(lg);
  }
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  const all = series.flatMap((d) => d.values);
  const top = Math.max(1, ...all), low = Math.min(0, ...all);
  const raw = (top - low) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw);
  const y0 = Math.floor(low / step) * step, y1 = Math.ceil(top / step) * step;
  const n = x.length - 1 || 1;
  const px = (i) => L + (W - L - R) * i / n, py = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
  const short = (v) => { const a = Math.abs(v), g = v < 0 ? '-$' : '$'; return a >= 1e6 ? g + +(a / 1e6).toFixed(2) + 'M' : a >= 1e3 ? g + +(a / 1e3).toFixed(1) + 'K' : g + a; };
  for (let v = y0; v <= y1 + step / 2; v += step) {
    s.append(svg('line', { x1: L, x2: W - R, y1: py(v), y2: py(v), class: 'grid' }), svg('text', { x: L - 8, y: py(v) + 4, 'text-anchor': 'end' }, short(Math.round(v))));
  }
  const every = Math.max(1, Math.ceil(n / (W < 480 ? 4 : 7)));
  for (let i = 0; i <= n; i += every) if (x[i] !== undefined) s.append(svg('text', { x: px(i), y: H - B + 20, 'text-anchor': 'middle' }, x[i]));
  s.append(svg('text', { x: (L + W - R) / 2, y: H - 4, 'text-anchor': 'middle' }, xTitle));
  series.forEach((d) => {
    const p = svg('path', { d: d.values.map((v, i) => (i ? 'L' : 'M') + px(i).toFixed(1) + ' ' + py(v).toFixed(1)).join(''), fill: 'none', 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
    p.style.stroke = `var(--${d.color})`; if (d.dash) p.setAttribute('stroke-dasharray', '7 5');
    s.append(p);
  });
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' });
  s.append(cross);
  const tip = el('div', 'tip'); tip.hidden = true;
  const move = (ev) => {
    const r = s.getBoundingClientRect();
    const i = Math.max(0, Math.min(n, Math.round(((ev.clientX - r.left) / r.width * W - L) / (W - L - R) * n)));
    if (x[i] === undefined) return;
    cross.setAttribute('x1', px(i)); cross.setAttribute('x2', px(i)); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(el('div', '', `${xTitle} ${x[i]}`), ...series.map((d) => el('div', '', `${d.name}: ${fmt(d.values[i])}`)));
    tip.hidden = false;
    const left = r.left - box.getBoundingClientRect().left + px(i) / W * r.width + 16;
    tip.style.left = Math.max(4, left + tip.offsetWidth > box.clientWidth ? left - tip.offsetWidth - 32 : left) + 'px';
  };
  const leave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  s.addEventListener('pointermove', move); s.addEventListener('pointerdown', move); s.addEventListener('pointerleave', leave);
  box.append(s, tip);
  box.spec = { series, x, xTitle, short, y0, y1, step };
  return box;
}

export const download = (name, rows) => saveFile(name, new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }));

function saveFile(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = el('a'); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Wire up a calculator. compute(values) returns
 * { answer, detail, warnings, nodes, csv, error: {field, message} }.
 */
export function calculator({ file, compute }) {
  const form = $('form'), out = $('#out'), dlg = $('dialog');
  const btnCsv = $('#download'), btnPdf = $('#download-pdf'), status = $('#save-status'), fields = [...form.elements].filter((e) => e.name);
  let csv = null, last = null;

  const read = () => {
    const v = {}; let ok = true;
    for (const f of fields) {
      const err = $('#' + f.id + '-err');
      if (f.type !== 'number') { v[f.name] = f.value; continue; }
      const bad = f.value === '' || !f.checkValidity();
      err.textContent = bad ? `Enter a number from ${(+f.min).toLocaleString('en-US')} to ${(+f.max).toLocaleString('en-US')}.` : '';
      f.toggleAttribute('aria-invalid', bad);
      if (bad) ok = false;
      v[f.name] = +f.value;
    }
    return ok ? v : null;
  };
  const fail = (message) => {
    csv = last = null; btnCsv.disabled = btnPdf.disabled = true;
    $('#answer').textContent = message; $('#detail').textContent = '';
    $('#warn').replaceChildren(); out.replaceChildren();
  };
  const run = () => {
    const v = read();
    if (!v) return fail('Fix the highlighted number to see your result.');
    const r = compute(v);
    if (r.error) {
      const f = form.elements[r.error.field];
      $('#' + f.id + '-err').textContent = r.error.message; f.setAttribute('aria-invalid', '');
      return fail('Fix the highlighted number to see your result.');
    }
    $('#answer').textContent = r.answer; $('#detail').textContent = r.detail;
    $('#warn').replaceChildren(...(r.warnings || []).map((w) => el('p', '', w)));
    out.replaceChildren(...r.nodes);
    btnCsv.disabled = btnPdf.disabled = false; last = r;
    csv = [['Your inputs', ''], ...fields.map((f) => [form.querySelector(`label[for="${f.id}"]`).textContent, f.tagName === 'SELECT' ? f.selectedOptions[0].text : +f.value]), [], ...r.csv];
  };
  const save = () => { if (csv) download(file, csv); };
  const shown = (f) => {
    if (f.tagName === 'SELECT') return f.selectedOptions[0].text;
    const units = [...f.parentElement.querySelectorAll('span')].map((s) => s.textContent), n = (+f.value).toLocaleString('en-US');
    if (units[0] === '$') return '$' + n;
    return units[0] ? n + (units[0].startsWith('%') ? '' : ' ') + units[0] : f.value;
  };
  // Returns true if the PDF was saved, so Reset never clears numbers after a failed save.
  const savePdf = async () => {
    if (!last) return false;
    const r = last;
    const report = {
      title: $('h1').textContent, page: location.pathname.split('/').pop() || '', answer: r.answer, detail: r.detail, warnings: r.warnings || [],
      inputs: fields.map((f) => [form.querySelector(`label[for="${f.id}"]`).textContent, shown(f)]),
      specs: r.nodes.map((n) => n.spec), method: $('#method').textContent,
      sources: [...document.querySelectorAll('#sources li')].map((li) => { const a = $('a', li); return { label: a.textContent, url: a.href, note: li.dataset.note }; }),
    };
    status.textContent = 'Making your PDF…'; btnPdf.disabled = true;
    try {
      const { buildPdf } = await import('./pdf.js');
      saveFile(file.replace('.csv', '.pdf'), await buildPdf(report));
      status.textContent = 'PDF downloaded.';
      return true;
    } catch {
      status.textContent = "The PDF couldn't be made. Check your connection and try again, or download the CSV.";
      return false;
    } finally { btnPdf.disabled = !last; }
  };
  const clear = () => { form.reset(); status.textContent = ''; run(); };

  form.addEventListener('input', run);
  form.addEventListener('submit', (e) => e.preventDefault());
  btnCsv.addEventListener('click', save);
  btnPdf.addEventListener('click', savePdf);
  $('#reset-open').addEventListener('click', () => (csv ? dlg.showModal() : clear()));
  $('#reset-save').addEventListener('click', () => { save(); dlg.close(); clear(); });
  $('#reset-save-pdf').addEventListener('click', async () => { dlg.close(); if (await savePdf()) clear(); });
  $('#reset-only').addEventListener('click', () => { dlg.close(); clear(); });
  $('#reset-cancel').addEventListener('click', () => dlg.close());
  let w = innerWidth;
  window.addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; run(); } });
  // Some browsers refill forms on Back or refresh. Start clean instead.
  window.addEventListener('pageshow', clear);
  clear();
}
