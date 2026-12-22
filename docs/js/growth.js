import { about, growth, usd } from './calc.js';
import { calculator, lineChart, table } from './ui.js';

calculator({
  file: 'growth-and-waiting.csv',
  compute(v) {
    const years = v.stopAge - v.age;
    if (years < 1) return { error: { field: 'stopAge', message: 'Pick an age after your current one.' } };
    if (v.delay >= years) return { error: { field: 'delay', message: 'Waiting this long leaves no years to save.' } };
    const base = { balance: v.balance, monthly: v.monthly, raisePct: v.raise, returnPct: v.ret, inflationPct: v.infl, years };
    const now = growth({ ...base, feePct: v.fee });
    const wait = growth({ ...base, feePct: v.fee, delayYears: v.delay });
    const pricey = growth({ ...base, feePct: v.fee + 1 });
    const a = now[years], w = wait[years], p = pricey[years];
    const ages = now.map((r) => v.age + r.year);
    const series = [{ name: 'Start now', color: 'c2', values: now.map((r) => r.real) }];
    if (v.delay > 0) series.push({ name: `Wait ${v.delay} years`, color: 'c3', values: wait.map((r) => r.real) });
    return {
      answer: `By ${v.stopAge}, you'd have about ${about(a.real)} in today's money.`,
      detail: `Your statement would show about ${about(a.balance)}, but prices will have risen too. ` +
        (v.delay > 0 ? `Waiting ${v.delay} ${v.delay === 1 ? 'year' : 'years'} costs about ${about(a.real - w.real)} of that. ` : '') +
        `Paying 1 point more in yearly fees would cost about ${about(a.real - p.real)}.`,
      nodes: [
        lineChart({ series, x: ages, xTitle: 'Age', fmt: usd, label: `Balance by age in today's money, reaching ${usd(a.real)} at ${v.stopAge}` }),
        table({
          caption: 'Year by year. "Today\'s money" takes out inflation.',
          head: ['Age', 'You put in', 'Balance', "Today's money", 'If you wait'],
          rows: now.map((r, i) => [v.age + r.year, usd(r.contributed), usd(r.balance), usd(r.real), usd(wait[i].real)]),
        }),
      ],
      csv: [['Age', 'Total put in', 'Balance', "Balance in today's money", "If you wait, in today's money", "With 1 point more in fees, in today's money"],
        ...now.map((r, i) => [v.age + r.year, r.contributed.toFixed(2), r.balance.toFixed(2), r.real.toFixed(2), wait[i].real.toFixed(2), pricey[i].real.toFixed(2)])],
    };
  },
});
