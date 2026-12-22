import { about, debtVsInvest, usd } from './calc.js';
import { calculator, lineChart, table } from './ui.js';

const span = (m) => { const y = Math.floor(m / 12), k = m % 12; return [y && `${y} ${y === 1 ? 'year' : 'years'}`, k && `${k} ${k === 1 ? 'month' : 'months'}`].filter(Boolean).join(' '); };

calculator({
  file: 'debt-vs-invest.csv',
  compute(v) {
    const r = debtVsInvest(v);
    if (r.error) return { error: { field: 'minimum', message: `This has to be more than the monthly interest, ${usd(r.interest, 2)}.` } };
    const { a, b } = r, end = v.years * 12;
    const when = (p) => (p ? `debt-free in ${span(p)}` : `still in debt after ${v.years} years`);
    const yearly = a.rows.filter((x) => x.month % 12 === 0);
    const gap = Math.abs(r.advantage);
    return {
      answer: gap < 50 ? 'It comes out about even.' : r.advantage > 0 ? `Paying the debt first leaves you about ${about(gap)} ahead.` : `Investing the extra leaves you about ${about(gap)} ahead, if markets cooperate.`,
      detail: `Debt first: ${when(a.payoff)}, paying about ${about(a.interest)} in interest. Investing the extra: ${when(b.payoff)}, paying about ${about(b.interest)}. This compares where you'd stand after ${v.years} years, spending the same ${usd(v.minimum + v.extra)} a month either way.`,
      warnings: r.advantage < -50 ? ['Paying down debt is a sure thing. Investment returns are not, and a bad stretch could wipe out this gap. Get any employer match first, then pick the one you will stick with.'] : [],
      nodes: [
        lineChart({ series: [{ name: 'Debt first', color: 'c2', values: yearly.map((x) => x.net) }, { name: 'Invest the extra', color: 'c3', values: b.rows.filter((x) => x.month % 12 === 0).map((x) => x.net) }], x: yearly.map((x) => x.month / 12), xTitle: 'Year', fmt: usd, label: 'Investments minus debt, by year, for each plan' }),
        table({ caption: 'Year by year. The CSV download has every month.', head: ['Year', 'Debt first: owed', 'Debt first: invested', 'Invest extra: owed', 'Invest extra: invested'], rows: yearly.map((x) => { const y = b.rows[x.month]; return [x.month / 12, usd(x.debt), usd(x.invested), usd(y.debt), usd(y.invested)]; }) }),
      ],
      csv: [['Month', 'Debt first: owed', 'Debt first: interest so far', 'Debt first: invested', 'Invest extra: owed', 'Invest extra: interest so far', 'Invest extra: invested'],
        ...a.rows.slice(0, end + 1).map((x, i) => { const y = b.rows[i]; return [x.month, x.debt, x.interest, x.invested, y.debt, y.interest, y.invested].map((c, k) => (k ? c.toFixed(2) : c)); })],
    };
  },
});
