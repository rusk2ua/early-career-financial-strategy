// Builds docs/*.html from src/pages/*.html. Run: node tools/build.js
// {{$k401}} prints a figure from src/figures.json as dollars; {{ex.name}} prints a worked
// example computed by docs/js/calc.js, so the text can't drift from the calculators.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const F = JSON.parse(fs.readFileSync(path.join(root, 'src/figures.json'), 'utf8'));
const SOURCES = JSON.parse(fs.readFileSync(path.join(root, 'src/sources.json'), 'utf8'));
fs.writeFileSync(path.join(root, 'docs/js/figures.js'), '// Generated from src/figures.json by tools/build.js. Edit that file, not this one.\nexport const FIGURES = ' + JSON.stringify(F, null, 2) + ';\n');
const C = await import('../docs/js/calc.js');
const { usd } = C;
const near = (n, to) => usd(Math.round(n / to) * to);

const pay = (salary, k401Pct, more = {}) => C.paycheck({ status: 'single', salary, k401Pct, k401Type: 'pretax', matchRatePct: 50, matchUpToPct: 6, premiumMonthly: 130, hsaMonthly: 0, statePct: 4, rothIraMonthly: 0, rentMonthly: 0, debtMonthly: 0, livingMonthly: 0, ...more });
const grow = (o) => C.growth({ monthly: 300, raisePct: 3, returnPct: 8, feePct: 0.05, inflationPct: 3, years: 35, ...o }).at(-1);
const aim = (o) => C.retireTarget({ age: 25, retireAge: 57, spending: 45000, withdrawalPct: 3.5, balance: 0, returnPct: 8, inflationPct: 3, realRaisePct: 1, pay: 61000, workStart: 25, ssPct: F.ssPlanPct, ssAge: F.ssPlanAge, ...o });
const [p6, p10, p80] = [pay(61000, 6), pay(61000, 10), pay(80000, 15)];
const card = C.debtVsInvest({ balance: 6000, aprPct: F.cardApr, minimum: 180, extra: 150, returnPct: 8, years: 5 });
const cardMin = C.debtVsInvest({ balance: 6000, aprPct: F.cardApr, minimum: 180, extra: 0, returnPct: 8, years: 10 });
const yrs = (m) => `${Math.floor(m / 12)} years${m % 12 ? ` and ${m % 12} months` : ''}`;
const S = F.status.single;

const plan = aim({ monthly: 0 });

export const ex = {
  match61: usd(p6.match), take61: near(p6.takeHome / 12, 10), take61at10: near(p10.takeHome / 12, 10), cost61: near((p6.takeHome - p10.takeHome) / 12, 5),
  extra61: near((p10.k401 - p6.k401) / 12, 1),
  take80: near(p80.takeHome / 12, 10), top22at80: usd(80000 - S.std - S.brackets[2][0]), line22: usd(S.std + S.brackets[2][0]),
  start25: near(grow({}).real, 1000), start30: near(grow({ delayYears: 5 }).real, 1000), start35: near(grow({ delayYears: 10 }).real, 1000), start25nominal: near(grow({}).balance, 1000),
  feeCost: near(grow({}).real - grow({ feePct: 1.05 }).real, 1000), lowReturn: near(grow({ returnPct: 6 }).real, 1000),
  target57: near(plan.target, 1000), noSs57: near(plan.noSs, 1000), needNoSs: near(aim({ monthly: 0, ssPct: 0 }).needed, 10),
  ssFull: near(plan.need.full, 100), ssCut: near(plan.need.benefit, 100), ssRest: near(45000 - plan.need.benefit, 100), ssForever: near((45000 - plan.need.benefit) / 0.035, 1000), ssBridge: near(plan.need.bridge, 1000), cardMonths: card.a.payoff, cardInterest: near(card.a.interest, 10), cardMinTime: yrs(cardMin.a.payoff), cardMinInterest: near(cardMin.a.interest, 10),
  cardRate: F.cardApr + '%', line24: usd(S.std + S.brackets[3][0]),
  megaRoom: near(F.k415 - F.k401, 1), rateRows: [10, 15, 20, 25, 30, 35].map((p) => {
    const r = aim({ monthly: 61000 * p / 1200 });
    return `<tr><th scope="row">${p}%</th><td class="n">${near(61000 * p / 1200, 5)}</td><td class="n">${r.hitAge}</td><td class="n">${aim({ monthly: 61000 * p / 1200, ssPct: 0 }).hitAge}</td></tr>`;
  }).join('\n'),
  low20: aim({ monthly: 61000 * 0.2 / 12, returnPct: 6 }).hitAge, age15: aim({ monthly: 61000 * 0.15 / 12 }).hitAge, age20: aim({ monthly: 61000 * 0.2 / 12 }).hitAge, age25: aim({ monthly: 61000 * 0.25 / 12 }).hitAge,
  need57pct: Math.round(plan.needed * 1200 / 61000),
  need57: near(aim({ monthly: 500 }).needed, 10),
  bracketRows: S.brackets.map(([lo, r], i) => `<tr><th scope="row">${Math.round(r * 100)}%</th>` + ['single', 'hoh', 'joint'].map((k) => `<td class="n">${i ? 'Over ' + usd(F.status[k].brackets[i][0]) : 'From $0'}</td>`).join('') + '</tr>').join('\n'),
};

const nav = [['index.html', 'Start here'], ['debt.html', 'Debt and savings'], ['accounts.html', 'Accounts'], ['investing.html', 'Investing'], ['work.html', 'Work and pay'], ['retire-early.html', 'Retire early'], ['calculators.html', 'Calculators'], ['numbers.html', '2027 numbers']];

const field = (s) => {
  const [name, label, val, min, max, step, pre, suf, hint] = s.split('|').map((x) => x.trim());
  return `<div class="f"><label for="${name}">${label}</label><div class="in">${pre ? `<span aria-hidden="true">${pre}</span>` : ''}<input type="number" id="${name}" name="${name}" value="${val}" min="${min}" max="${max}" step="${step}" inputmode="decimal" autocomplete="off" required aria-describedby="${name}-err${hint ? ` ${name}-hint` : ''}">${suf ? `<span aria-hidden="true">${suf}</span>` : ''}</div>${hint ? `<small id="${name}-hint">${hint}</small>` : ''}<div class="err" id="${name}-err" role="alert"></div></div>`;
};
const calcEnd = `<div class="row"><button type="button" id="reset-open">Reset</button></div>
<p class="private">Nothing you type is stored or sent. It's gone when you reset or close the page.</p>
</form>
<section aria-label="Your result">
<p class="answer" id="answer" aria-live="polite">This calculator needs JavaScript turned on.</p><p id="detail"></p>
<div id="warn"></div>
<div class="row"><button type="button" class="go" id="download-pdf" disabled>Download as PDF</button><button type="button" id="download" disabled>Download as CSV</button></div>
<p class="private" id="save-status" role="status"></p>
<div id="out"></div>
</section></div>
<dialog aria-labelledby="dlg-t"><h2 id="dlg-t">Save your results first?</h2>
<p>Resetting clears your numbers and brings back the example. This site keeps no copy.</p>
<div class="row"><button type="button" class="go" id="reset-save-pdf">Save PDF, then reset</button><button type="button" id="reset-save">Save CSV, then reset</button><button type="button" id="reset-only">Reset without saving</button><button type="button" id="reset-cancel">Keep my numbers</button></div></dialog>`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const sources = (calc) => `<ul${calc ? ' id="sources"' : ''}>\n` + SOURCES.filter((s) => !calc || s.calcs.includes(calc)).map((s) => `<li${s.note ? ` data-note="${s.note}"` : ''}><a href="${s.url}">${esc(s.label)}</a>${s.note ? `, ${s.note}` : ''}</li>`).join('\n') + '\n</ul>';

export function render(file) {
  const raw = fs.readFileSync(path.join(root, 'src/pages', file), 'utf8');
  const [, head, body] = raw.match(/^<!--(.*?)-->\n([\s\S]*)$/);
  const m = JSON.parse(head);
  const inner = body
    .replace(/\{\{sources ?([\w-]*)\}\}/g, (_, c) => sources(c))
    .replace(/\{\{calc-end\}\}/g, () => calcEnd)
    .replace(/\{\{field (.*?)\}\}/g, (_, s) => field(s))
    .replace(/\{\{ex\.(\w+)\}\}/g, (_, k) => { if (ex[k] === undefined) throw new Error(`${file}: no example "${k}"`); return ex[k]; })
    .replace(/\{\{\$([\w.]+)\}\}/g, (_, k) => { const v = k.split('.').reduce((o, p) => o?.[p], F); if (typeof v !== 'number') throw new Error(`${file}: no figure "${k}"`); return usd(v); });
  const here = m.nav || file;
  return `<!DOCTYPE html>
<!-- Generated from src/pages/${file}. Edit that file instead, or your change will be overwritten. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="same-origin">
<title>${esc(m.title)} | Early Career Financial Strategy</title>
<meta name="description" content="${esc(m.description)}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='%23d6336c' d='M0 3h4v10H0z'/%3E%3Cpath fill='%232f5fe0' d='M5 3h5v10H5z'/%3E%3Cpath fill='%230b8f7a' d='M11 3h5v10h-5z'/%3E%3C/svg%3E">
<link rel="stylesheet" href="css/site.css">
${m.script ? `<script type="module" src="js/${m.script}"></script>\n` : ''}<script type="module" src="js/count.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap"><a class="wordmark" href="index.html">Early Career Financial Strategy</a>
<nav class="main" aria-label="Main">${nav.map(([h, t]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></div></header>
<main class="wrap" id="main">
${inner.trim()}
</main>
<footer><div class="wrap">
<p><strong>This site is for education. It isn't financial advice.</strong> Everyone's circumstances are different. Before you act on anything here, work with a fee-only financial advisor, or otherwise make sure it's right for you as part of a complete financial plan.</p>
<p><strong>This site never sees or stores what you type.</strong> No cookies, ads or sign-ups. It counts visits and downloads only as anonymous totals. <a href="about.html">How that works</a></p>
<p>Uses 2027 US federal figures, checked December 2026. <a href="https://github.com/rusk2ua/early-career-financial-strategy">Source on GitHub</a></p>
</div></footer>
</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of fs.readdirSync(path.join(root, 'src/pages'))) fs.writeFileSync(path.join(root, 'docs', f), render(f));
  console.log('Built', fs.readdirSync(path.join(root, 'src/pages')).length, 'pages');
}
