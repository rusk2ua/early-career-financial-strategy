import { paycheck, usd } from './calc.js';
import { FIGURES as F } from './figures.js';
import { calculator, table } from './ui.js';

const strip = (parts, label) => {
  const wrap = document.createElement('div'); wrap.className = 'chart';
  const bar = document.createElement('div'); bar.className = 'strip'; bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', label);
  const key = document.createElement('ul'); key.className = 'key';
  parts.forEach(([name, value, cls]) => {
    if (value > 0) { const s = document.createElement('span'); s.className = cls; s.style.flex = `${value} 0 0`; bar.append(s); }
    const li = document.createElement('li'), i = document.createElement('i'), b = document.createElement('b');
    i.className = cls; b.textContent = usd(value / 12) + ' a month'; li.append(i, name, b); key.append(li);
  });
  wrap.append(bar, key);
  wrap.spec = { parts: parts.map(([name, value, cls]) => ({ name, value, color: cls.replace('b', 'c'), text: usd(value / 12) + ' a month' })) };
  return wrap;
};

calculator({
  file: 'paycheck-2027.csv',
  compute(v) {
    const r = paycheck(v), n = +v.freq;
    if (r.takeHome < 0) return { error: { field: 'k401Pct', message: 'These deductions are more than your pay. Lower one of them.' } };
    const warnings = [];
    if (r.missedMatch >= 1) warnings.push(`You're leaving ${usd(r.missedMatch)} a year of employer match unclaimed. Raise your 401(k) to ${v.matchUpToPct}% to get it.`);
    if (r.k401Capped) warnings.push(`The 2027 employee limit is ${usd(F.k401)}, so your 401(k) is capped there.`);
    if (r.rothIra > r.rothLimit) warnings.push(r.rothLimit === 0
      ? 'Your income is above the 2027 limit for putting money directly in a Roth IRA.'
      : `The most you can put in a Roth IRA for 2027 at this income is ${usd(r.rothLimit)}, or ${usd(Math.floor(r.rothLimit / 12))} a month.`);
    if (r.hsa > F.hsaFamily) warnings.push(`That's more than the 2027 HSA limit, which is ${usd(F.hsaFamily)} with family coverage and ${usd(F.hsaSelf)} with coverage for just you.`);
    else if (r.hsa > F.hsaSelf) warnings.push(`This HSA amount is fine if your plan covers your family. With coverage for just you, the 2027 limit is ${usd(F.hsaSelf)}.`);
    if (r.saversMatch >= 1) warnings.push(`You may qualify for a federal Saver's Match of about ${usd(r.saversMatch)}. You must be 18 or older, not a full-time student, and not claimed as a dependent.`);
    const line = (name, y) => [name, usd(y / n), usd(y / 12), usd(y)];
    const items = [['Gross pay', r.salary], ['Federal income tax', -r.federal], ['Social Security and Medicare', -r.payroll], ['State and local tax', -r.state],
      ['Health premium', -r.premium], ['HSA', -r.hsa], ['401(k)', -r.k401], ['Take-home pay', r.takeHome],
      ['Roth IRA', -r.rothIra], ['Rent or mortgage', -v.rentMonthly * 12], ['Debt payments', -v.debtMonthly * 12], ['Everything else', -v.livingMonthly * 12],
      [r.left < 0 ? 'Short' : 'Left over', r.left]];
    return {
      answer: r.left < 0 ? `This budget runs ${usd(-r.left / 12)} short every month.` : `You'd have ${usd(r.left / 12)} left each month.`,
      detail: `Take-home is about ${usd(r.takeHome / 12)} a month, or ${usd(r.takeHome / n)} per paycheck. You're saving ${r.savedPct.toFixed(1)}% of your pay, counting ${usd(r.match)} a year from your employer. Your top federal tax rate is ${Math.round(r.marginal * 100)}%.`,
      warnings,
      nodes: [
        strip([['Taxes', r.federal + r.payroll + r.state, 'b1'], ['Savings from your pay', r.k401 + r.rothIra + r.hsa, 'b2'], ['Bills and premiums', r.bills + r.premium, 'b3'], ['Left over', Math.max(0, r.left), 'b4']], 'Where your pay goes'),
        table({ caption: '2027 estimate for a worker under 50', head: ['', 'Per paycheck', 'Per month', 'Per year'], rows: items.map(([a, b]) => line(a, b)), totals: [0, 7, 12] }),
      ],
      csv: [['Item', 'Per paycheck', 'Per month', 'Per year'], ...items.map(([a, y]) => [a, (y / n).toFixed(2), (y / 12).toFixed(2), y.toFixed(2)]), ['Employer match (on top of pay)', (r.match / n).toFixed(2), (r.match / 12).toFixed(2), r.match.toFixed(2)]],
    };
  },
});
