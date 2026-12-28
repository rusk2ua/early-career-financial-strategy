// Turns the hourly totals from /api/stats into the numbers and issues the stats page shows. No page code here,
// so tests/stats.test.js can check it. A row is [hour in UTC, page, action, detail, count].

const DAY = 86400000;
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The last n dates, oldest first, in this computer's time zone. */
export function lastDays(n, now) {
  const noon = new Date(now); noon.setHours(12, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => key(new Date(noon.getTime() - (n - 1 - i) * DAY)));
}
export const dated = (rows) => rows.map(([at, page, action, detail, n]) => ({ day: key(new Date(at)), at, page, action, detail, n }));
export const total = (rows, action) => rows.reduce((t, r) => t + (r.action === action ? r.n : 0), 0);

/** One number per date for an action, on one page or on all of them. */
export function perDay(rows, days, action, page) {
  const sums = Object.fromEntries(days.map((d) => [d, 0]));
  for (const r of rows) if (r.action === action && (!page || r.page === page) && r.day in sums) sums[r.day] += r.n;
  return days.map((d) => sums[d]);
}

const ACTIONS = ['view', 'visit', 'use', 'pdf', 'csv', 'reset'];
/** One line per page, busiest first. Pages in `exporters` can export reports; the others show no export counts. */
export function perPage(rows, days, exporters) {
  const keep = new Set(days), pages = {};
  for (const r of rows) {
    if (!keep.has(r.day) || !ACTIONS.includes(r.action)) continue;
    pages[r.page] ??= { page: r.page, view: 0, visit: 0, use: 0, pdf: 0, csv: 0, reset: 0 };
    pages[r.page][r.action] += r.n;
  }
  for (const p of exporters) pages[p] ??= { page: p, view: 0, visit: 0, use: 0, pdf: 0, csv: 0, reset: 0 };
  return Object.values(pages).map((p) => ({ ...p, exports: exporters.includes(p.page) })).sort((a, b) => b.view - a.view || a.page.localeCompare(b.page));
}

const times = (n) => (n === 1 ? 'once' : `${n} times`);
const group = (rows, action) => {
  const g = {};
  for (const r of rows) if (r.action === action) { const k = `${r.page}\n${r.detail}`; g[k] ??= { page: r.page, detail: r.detail, n: 0 }; g[k].n += r.n; }
  return Object.values(g).sort((a, b) => b.n - a.n);
};

/** Problems worth a look, most serious first. Uses the last 7 full days and compares them with the 7 before. */
export function issues(rows, now, exporters) {
  const found = [], add = (level, title, detail) => found.push({ level, title, detail });
  const days = lastDays(15, now), today = days.at(-1), week = new Set(days.slice(-8)), full = days.slice(-8, -1), before = days.slice(0, 7);
  const recent = rows.filter((r) => week.has(r.day));
  for (const e of group(recent, 'error')) add('fix', `Script error on ${e.page}`, `${e.detail}, seen ${times(e.n)} in the last 7 days.`);
  for (const p of exporters) {
    const failed = total(recent.filter((r) => r.page === p), 'pdf-failed');
    if (failed) add('fix', `PDF export failed on ${p}`, `It failed ${times(failed)} in the last 7 days.`);
  }
  for (const b of group(recent, 'broken')) add('fix', `Broken link on ${b.detail}`, `Someone followed a link there to a page that doesn't exist, ${times(b.n)} in the last 7 days.`);
  for (const m of group(recent, 'missing')) if (m.n >= 5) add('look', `Missing page: ${m.detail}`, `Asked for ${times(m.n)} in the last 7 days. If it moved, consider a redirect.`);

  const sum = (d, action) => perDay(rows, d, action).reduce((a, b) => a + b, 0);
  const now7 = sum(full, 'view'), prev7 = sum(before, 'view');
  const last2 = sum([days.at(-2), today], 'view');
  if (now7 + prev7 >= 70 && last2 === 0) add('fix', 'No page views since yesterday', 'The site or its counter may be down. Open the site to check.');
  else if (prev7 >= 50 && now7 < prev7 / 2) add('look', 'Page views fell by more than half', `${now7} in the last 7 full days, down from ${prev7} in the 7 before.`);
  else if (prev7 >= 50 && now7 > prev7 * 3) add('look', 'Page views more than tripled', `${now7} in the last 7 full days, up from ${prev7} in the 7 before. Someone may have shared a link, or a bot may be visiting.`);

  const fortnight = new Set(days);
  for (const p of exporters) {
    const r = rows.filter((x) => x.page === p && fortnight.has(x.day)), views = total(r, 'view'), used = total(r, 'use');
    if (views >= 50 && used < views / 10) add('look', `Few people use the calculator on ${p}`, `${used} of ${views} views in the last 15 days.`);
  }
  return found.sort((a, b) => (a.level === 'fix' ? 0 : 1) - (b.level === 'fix' ? 0 : 1));
}
