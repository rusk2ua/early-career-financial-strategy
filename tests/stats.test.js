import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dated, issues, lastDays, perDay, perPage } from '../deploy/stats/report.js';

const now = new Date('2027-03-20T15:00:00Z');
const row = (daysAgo, page, action, n, detail = '') => [new Date(now - daysAgo * 86400000).toISOString().slice(0, 13) + ':00Z', page, action, detail, n];
const steady = (n) => Array.from({ length: 15 }, (_, i) => row(i, 'growth.html', 'view', n));
const used = Array.from({ length: 15 }, (_, i) => row(i, 'growth.html', 'use', 5));

test('totals per day and per page add up, and exports are kept apart by page', () => {
  const rows = dated([row(0, 'growth.html', 'pdf', 2), row(0, 'growth.html', 'pdf', 1), row(1, 'target.html', 'csv', 4), row(9, 'growth.html', 'pdf', 9)]);
  const days = lastDays(7, now);
  assert.equal(days.length, 7);
  assert.deepEqual(perDay(rows, days, 'pdf').slice(-2), [0, 3]);
  const by = Object.fromEntries(perPage(rows, days, ['growth.html', 'target.html']).map((p) => [p.page, p]));
  assert.equal(by['growth.html'].pdf, 3);
  assert.equal(by['growth.html'].csv, 0);
  assert.equal(by['target.html'].csv, 4);
});
test('lastDays has no gaps or repeats across a clock change', () => {
  const d = lastDays(30, now);
  assert.equal(new Set(d).size, 30);
});
test('steady use raises no issues', () => assert.deepEqual(issues(dated([...steady(10), ...used]), now, ['growth.html']), []));
test('errors, failed PDFs, broken links and missing pages are flagged, fixes first', () => {
  const rows = dated([...steady(10), ...used, row(1, '404.html', 'missing', 6, '/old.html'), row(1, '404.html', 'missing', 2, '/rare.html'),
    row(1, '404.html', 'broken', 1, '/debt.html'), row(2, 'growth.html', 'error', 3, 'growth.js:12'), row(2, 'growth.html', 'pdf-failed', 1)]);
  const got = issues(rows, now, ['growth.html']);
  assert.deepEqual(got.map((i) => i.level), ['fix', 'fix', 'fix', 'look']);
  assert.ok(!JSON.stringify(got).includes('rare'));
});
test('a drop, a spike, an outage and an unused calculator are flagged', () => {
  const week = (a, b) => dated([...Array.from({ length: 8 }, (_, i) => row(i, 'index.html', 'view', a)), ...Array.from({ length: 7 }, (_, i) => row(i + 8, 'index.html', 'view', b))]);
  assert.match(issues(week(2, 10), now, [])[0].title, /fell by more than half/);
  assert.match(issues(week(40, 10), now, [])[0].title, /more than tripled/);
  assert.match(issues(dated(steady(10).slice(2)), now, [])[0].title, /No page views/);
  assert.match(issues(dated(steady(10)), now, ['growth.html'])[0].title, /Few people use/);
});
