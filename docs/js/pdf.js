// Builds the PDF in the browser. The library and fonts load from this site, only when asked for.
import { heading, body, strong } from './vendor/pdf-fonts.js';

const INK = '#17204a', SOFT = '#4d587f', LINE = '#c3cee8', PAPER = '#eaf0fb', LINK = '#2349c4', MARK = '#ffd95c';
const COLOR = { c1: '#d6336c', c2: '#2f5fe0', c3: '#b87400', c4: '#0b8f7a' };
const SITE = 'https://rusk2ua.github.io/early-career-financial-strategy/';
const W = 612, H = 792, M = 48, IN = W - 2 * M, FOOT = H - 58;

const library = () => window.jspdf ? Promise.resolve(window.jspdf) : new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = new URL('./vendor/jspdf.umd.min.js', import.meta.url).href;
  s.onload = () => ok(window.jspdf); s.onerror = () => { s.remove(); no(new Error('library')); };
  document.head.append(s);
});

const plain = (v) => typeof v === 'string' ? v.replace(/(\d)½/g, '$1 1/2').replace(/½/g, '1/2')
  : Array.isArray(v) ? v.map(plain)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;

/** report = { title, page, answer, detail, warnings, inputs:[[label,value]], specs:[chart|strip|table], method, sources:[{label,note,url}] } */
export async function buildPdf(input) {
  // The PDF library drops the rest of a line after a ½, so spell it out.
  const report = plain(input);
  const { jsPDF } = await library();
  const d = new jsPDF({ unit: 'pt', format: 'letter' });
  for (const [name, data] of Object.entries({ heading, body, strong })) { d.addFileToVFS(name + '.ttf', data); d.addFont(name + '.ttf', name, 'normal'); }
  d.setProperties({ title: report.title, subject: 'Early Career Financial Strategy', creator: SITE });
  let y = M;
  const font = (f, size, color = INK) => { d.setFont(f, 'normal'); d.setFontSize(size); d.setTextColor(color); };
  const room = (h) => { if (y + h > FOOT) { d.addPage(); y = M; return true; } return false; };
  const para = (text, { f = 'body', size = 10.5, color = INK, lead = 1.45, after = 8, x = M, w = IN } = {}) => {
    font(f, size, color);
    for (const line of d.splitTextToSize(text, w)) { room(size * lead); font(f, size, color); d.text(line, x, y + size); y += size * lead; }
    y += after;
  };
  const head = (text, keep = 60) => { room(keep + 34); y += 6; para(text, { f: 'heading', size: 15, lead: 1.2, after: 6 }); };

  // Masthead: the pay strip from the home page.
  let x = 0;
  for (const [c, share] of [['c1', 0.22], ['c2', 0.1], ['c3', 0.04], ['c4', 0.64]]) { d.setFillColor(COLOR[c]); d.rect(x, 0, W * share - 1.5, 9, 'F'); x += W * share; }
  font('heading', 10); d.text('Early Career Financial Strategy', M, y);
  font('body', 9, SOFT); d.text(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), W - M, y, { align: 'right' });
  y += 20;
  para(report.title, { f: 'heading', size: 24, lead: 1.15, after: 10 });

  // The answer, boxed.
  font('heading', 15); const a = d.splitTextToSize(report.answer, IN - 32);
  font('body', 10.5); const b = d.splitTextToSize(report.detail, IN - 32);
  const boxH = 26 + a.length * 19 + b.length * 15.2;
  d.setFillColor(PAPER); d.rect(M, y, IN, boxH, 'F'); d.setFillColor(MARK); d.rect(M, y, 5, boxH, 'F');
  let ty = y + 26; font('heading', 15); a.forEach((l) => { d.text(l, M + 18, ty); ty += 19; });
  font('body', 10.5, SOFT); b.forEach((l) => { d.text(l, M + 18, ty); ty += 15.2; });
  y += boxH + 12;
  report.warnings.forEach((w) => {
    font('body', 10); const n = d.splitTextToSize(w, IN - 14).length * 14.5; room(n);
    d.setFillColor(MARK); d.rect(M, y + 2, 3, n - 3, 'F'); para(w, { size: 10, x: M + 12, w: IN - 14, after: 7 });
  });

  // Inputs in two columns.
  head('What you entered', 80);
  const half = Math.ceil(report.inputs.length / 2), col = (IN - 24) / 2;
  for (let i = 0; i < half; i++) {
    room(18);
    [report.inputs[i], report.inputs[i + half]].forEach((r, c) => {
      if (!r) return;
      const cx = M + c * (col + 24);
      font('strong', 9.5); const vw = d.getTextWidth(r[1]); d.text(r[1], cx + col, y + 11, { align: 'right' });
      font('body', 9.5, SOFT); d.text(d.splitTextToSize(r[0], col - vw - 8)[0], cx, y + 11);
      d.setDrawColor(LINE); d.setLineWidth(0.5); d.line(cx, y + 16.5, cx + col, y + 16.5);
    });
    y += 18;
  }
  y += 6;

  for (const s of report.specs) if (s.series) chart(s); else if (s.parts) strip(s); else table(s);

  function legend(items) {
    let lx = M;
    items.forEach(([name, color]) => {
      font('body', 9.5); const w = d.getTextWidth(name) + 34;
      if (lx + w > W - M) { lx = M; y += 15; }
      d.setFillColor(COLOR[color]); d.rect(lx, y + 5, 14, 3, 'F'); d.text(name, lx + 19, y + 10); lx += w;
    });
    y += 20;
  }
  function chart({ series, x: xs, xTitle, short, y0, y1, step }) {
    head("How it plays out", 250);
    legend(series.map((s) => [s.name, s.color]));
    const h = 190, L = M + 44, R = W - M - 4, top = y + 4, n = xs.length - 1 || 1;
    const px = (i) => L + (R - L) * i / n, py = (v) => top + h * (1 - (v - y0) / (y1 - y0));
    d.setLineWidth(0.5); d.setDrawColor(LINE); font('body', 8.5, SOFT);
    for (let v = y0; v <= y1 + step / 2; v += step) { d.line(L, py(v), R, py(v)); d.text(short(Math.round(v)), L - 6, py(v) + 3, { align: 'right' }); }
    const every = Math.max(1, Math.ceil(n / 8));
    for (let i = 0; i <= n; i += every) d.text(String(xs[i]), px(i), top + h + 14, { align: 'center' });
    d.text(xTitle, (L + R) / 2, top + h + 28, { align: 'center' });
    d.setLineWidth(1.8); d.setLineJoin('round');
    series.forEach((s) => {
      d.setDrawColor(COLOR[s.color]); d.setLineDashPattern(s.dash ? [5, 4] : [], 0);
      const p = s.values.map((v, i) => [px(i), py(v)]);
      if (p.length > 1) d.lines(p.slice(1).map((q, i) => [q[0] - p[i][0], q[1] - p[i][1]]), p[0][0], p[0][1]);
    });
    d.setLineDashPattern([], 0); y = top + h + 40;
  }
  function strip({ parts }) {
    head('Where your pay goes', 90);
    const total = parts.reduce((t, p) => t + p.value, 0) || 1; let sx = M;
    parts.forEach((p) => { const w = IN * p.value / total; if (w > 0) { d.setFillColor(COLOR[p.color]); d.rect(sx, y, Math.max(w - 1.5, 0.5), 28, 'F'); } sx += w; });
    y += 38;
    parts.forEach((p, i) => {
      const cx = M + i * IN / parts.length;
      d.setFillColor(COLOR[p.color]); d.rect(cx, y + 2, 8, 8, 'F');
      font('body', 9, SOFT); d.text(p.name, cx + 12, y + 9); font('strong', 10); d.text(p.text, cx + 12, y + 23);
    });
    y += 36;
  }
  function table({ caption, head: cols, rows, totals = [] }) {
    head('The details', rows.length <= 14 ? 40 + 15 * rows.length : 110); para(caption, { size: 9.5, color: SOFT, after: 4 });
    const first = cols[0] ? 60 : 180, cw = (IN - first) / (cols.length - 1), at = (i) => M + first + cw * i - 6;
    const header = () => {
      font('strong', 8.5); const cells = cols.map((c, i) => d.splitTextToSize(c, i ? cw - 10 : first - 8)), n = Math.max(...cells.map((c) => c.length));
      d.setFillColor(PAPER); d.rect(M, y, IN, 9 + n * 11, 'F');
      cells.forEach((c, i) => c.forEach((l, k) => d.text(l, i ? at(i) : M + 6, y + 13 + k * 11, { align: i ? 'right' : 'left' })));
      y += 9 + n * 11;
    };
    header();
    rows.forEach((r, k) => {
      if (room(15)) header();
      const bold = totals.includes(k);
      r.forEach((v, i) => { font(bold || !i ? 'strong' : 'body', 9); d.text(String(v), i ? at(i) : M + 6, y + 11, { align: i ? 'right' : 'left' }); });
      d.setDrawColor(LINE); d.setLineWidth(0.4); d.line(M, y + 15, W - M, y + 15); y += 15;
    });
    y += 10;
  }

  head('How it works'); para(report.method, { size: 10 });
  head('Official figures and further reading', 70);
  report.sources.forEach((s) => {
    font('body', 10, LINK); const lines = d.splitTextToSize(s.label + (s.note ? `, ${s.note}` : ''), IN); room(lines.length * 14 + 13);
    font('body', 10, LINK);
    lines.forEach((l) => { d.textWithLink(l, M, y + 10, { url: s.url }); d.setDrawColor(LINK); d.setLineWidth(0.4); d.line(M, y + 12, M + d.getTextWidth(l), y + 12); y += 14; });
    font('body', 8, SOFT); d.text(new URL(s.url).hostname.replace(/^www\./, ''), M, y + 8); y += 17;
  });

  const pages = d.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    d.setPage(p); d.setDrawColor(LINE); d.setLineWidth(0.5); d.line(M, H - 46, W - M, H - 46);
    font('body', 8, SOFT); d.text('An estimate for general education, not personal financial advice. Made in your browser. The site keeps no copy.', M, H - 33);
    font('body', 8, LINK); d.textWithLink(SITE.replace('https://', '') + report.page, M, H - 21, { url: SITE + report.page });
    font('body', 8, SOFT); d.text(`Page ${p} of ${pages}`, W - M, H - 21, { align: 'right' });
  }
  return d.output('blob');
}
