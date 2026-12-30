import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { render } from '../tools/build.js';
const files = fs.readdirSync('src/pages');
const page = Object.fromEntries(files.map((f) => [f, fs.readFileSync('docs/' + f, 'utf8')]));

test('docs/ is up to date with src/', () => { for (const f of files) assert.equal(page[f], render(f), `${f}: run node tools/build.js`); });
test('internal links and anchors exist', () => {
  for (const f of files) for (const [, h] of page[f].matchAll(/href="([^"]+)"/g)) {
    if (/^(https:|data:)/.test(h)) continue;
    const [p, a] = h.split('#');
    if (p) assert.ok(fs.existsSync('docs/' + p), `${f} -> ${h}`);
    if (a) assert.ok(page[p || f].includes(`id="${a}"`), `${f} -> ${h}`);
  }
});
test('nothing loads from another site, and pages can only connect to this one', () => {
  for (const f of files) {
    assert.ok(!/(src|srcset)="https?:/.test(page[f]), f);
    assert.ok(page[f].includes("connect-src 'self'"), f);
    assert.ok(page[f].includes("never sees or stores what you type"), f);
  }
});
test('no storage, cookies or network calls in the scripts', () => {
  for (const f of fs.readdirSync('docs/js').filter((n) => n.endsWith('.js') && n !== 'count.js')) assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(fs.readFileSync('docs/js/' + f, 'utf8')), f);
});
test('every calculator has Reset, a save-first prompt and a download', () => {
  const calcs = files.filter((f) => page[f].includes('<form'));
  assert.equal(calcs.length, 4);
  for (const f of calcs) for (const id of ['reset-open', 'reset-save', 'reset-save-pdf', 'download', 'download-pdf']) assert.ok(page[f].includes(`id="${id}"`), f + id);
});
test('no leftover template tags', () => { for (const f of files) assert.ok(!/\{\{|undefined|NaN/.test(page[f]), f); });
test('regression: no control inside a form is named "reset", which would mask form.reset()', () => {
  for (const f of files) assert.ok(!/(id|name)="(reset|submit)"/.test(page[f]), f);
});
test('the Social Security assumption is stated, and the calculator starts from it', () => {
  for (const f of ['index.html', 'retire-early.html', 'about.html']) assert.ok(/70%/.test(page[f]) && /68/.test(page[f]), f);
  const F = JSON.parse(fs.readFileSync('src/figures.json', 'utf8'));
  assert.ok(page['target.html'].includes(`name="ssPct" value="${F.ssPlanPct}"`) && page['target.html'].includes(`name="ssAge" value="${F.ssPlanAge}"`));
});
test('each calculator lists its sources for the PDF, and all of them are on the 2027 page', () => {
  for (const f of files.filter((n) => page[n].includes('<form'))) {
    const found = page[f].match(/<ul id="sources">([\s\S]*?)<\/ul>/);
    assert.ok(found, `${f}: no source list`);
    const urls = [...found[1].matchAll(/href="(https:[^"]+)"/g)].map((m) => m[1]);
    assert.ok(urls.length >= 2 && page[f].includes('id="method"'), f);
    for (const u of urls) assert.ok(page['numbers.html'].includes(`href="${u}"`), `${f}: ${u}`);
  }
});
test('regression: PDF text avoids the half sign, which cuts off the rest of a line', () => {
  assert.ok(fs.readFileSync('docs/js/pdf.js', 'utf8').includes("replace(/(\\d)½/g, '$1 1/2')"));
});
test('every page ends with the not-financial-advice note', () => {
  for (const f of files) { const foot = page[f].split('<footer>')[1]; assert.ok(foot.includes("It isn't financial advice") && foot.includes('fee-only financial advisor'), f); }
});
test('the counter sends only the page, the action and an error or address, and stores nothing', () => {
  const code = fs.readFileSync('docs/js/count.js', 'utf8');
  assert.equal(code.match(/fetch\(/g).length, 1);
  assert.ok(code.includes("JSON.stringify({ page, action, detail })"));
  assert.ok(!/\.value|localStorage|sessionStorage|indexedDB|document\.cookie|XMLHttpRequest|sendBeacon|WebSocket/.test(code));
  for (const f of files) assert.ok(page[f].includes('src="js/count.js"'), f);
});
test('regression: the debt page gives the SAVE notice dates and the final 30-day notice', () => {
  assert.ok(!page['debt.html'].includes('into 2027'));
  for (const s of ['Notices began July 1, 2026', 'by the end of 2026', 'a final notice gives you 30 more']) assert.ok(page['debt.html'].includes(s), s);
});
