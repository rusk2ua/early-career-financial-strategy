import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Runs docs/js/count.js with a stand-in page and returns what it sends.
function start() {
  const sent = [], on = {}, status = { textContent: '' };
  let changed;
  const document = { documentElement: { dataset: {} }, referrer: '', querySelector: () => status, addEventListener: (type, f) => { on[type] = f; } };
  const names = { document, location: { hostname: 'payfutureyou.com', pathname: '/growth.html', origin: 'https://payfutureyou.com' }, navigator: {},
    performance: { getEntriesByType: () => [{ type: 'navigate' }] }, window: { addEventListener() {} },
    MutationObserver: class { constructor(f) { changed = f; } observe() {} }, fetch: (_, o) => { sent.push(JSON.parse(o.body).action); return Promise.resolve(); } };
  new Function(...Object.keys(names), fs.readFileSync('docs/js/count.js', 'utf8'))(...Object.values(names));
  sent.length = 0;
  return { sent, click: (id) => on.click({ target: { closest: () => ({ id }) } }), say: (text) => { status.textContent = text; changed(); } };
}

test('"Save PDF, then reset" counts the PDF and the reset', () => {
  const p = start();
  p.click('reset-save-pdf'); p.say('Making your PDF…'); p.say('PDF downloaded.');
  assert.deepEqual(p.sent, ['pdf', 'reset']);
});
test('a failed PDF keeps the numbers, so no reset is counted', () => {
  const p = start();
  p.click('reset-save-pdf'); p.say("The PDF couldn't be made. Check your connection and try again, or download the CSV.");
  assert.deepEqual(p.sent, ['pdf-failed']);
});
test('a plain PDF, CSV or reset counts once, even after a PDF with a reset', () => {
  const p = start();
  p.click('reset-save-pdf'); p.say('PDF downloaded.'); p.sent.length = 0;
  p.click('download-pdf'); p.say('PDF downloaded.'); p.click('download'); p.click('reset-only'); p.click('reset-save');
  assert.deepEqual(p.sent, ['pdf', 'csv', 'reset', 'csv', 'reset']);
});
