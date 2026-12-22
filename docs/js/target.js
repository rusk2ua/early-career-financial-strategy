import { about, retireTarget, usd } from './calc.js';
import { calculator, lineChart, table } from './ui.js';

calculator({
  file: 'retire-early-plan.csv',
  compute(v) {
    if (v.retireAge <= v.age) return { error: { field: 'retireAge', message: 'Pick an age after your current one.' } };
    if (v.workStart > v.age + 5) return { error: { field: 'workStart', message: 'Use the age you started, or expect to start, full-time work.' } };
    const r = retireTarget(v), s = r.need;
    const on = r.projected >= r.target;
    const ages = r.rows.map((x) => v.age + x.year);
    const warnings = [];
    if (r.bridgeYears > 0) warnings.push(`Most retirement accounts charge a 10% penalty before 59½. Stopping at ${v.retireAge} means about ${about(r.bridge)} of spending has to come from money you can reach early. The Retire early page explains how.`);
    warnings.unshift(s.benefit > 0
      ? `This counts on Social Security of about ${about(s.benefit)} a year from age ${Math.max(v.ssAge, v.retireAge)}. That's ${v.ssPct}% of what today's formula would pay for ${Math.min(35, v.retireAge - v.workStart)} years of work. Without it, you'd need about ${about(r.noSs)}.`
      : 'This leaves out Social Security.' + (v.ssPct > 0 ? ' You need about 10 years of work to qualify.' : ''));
    return {
      answer: on ? `You're on track to stop at ${v.retireAge}.` : `At this pace you'd have ${Math.round(r.pct)}% of what you need by ${v.retireAge}.`,
      detail: `Stopping at ${v.retireAge} and spending ${usd(v.spending)} a year takes about ${about(r.target)} in today's money. You're heading for about ${about(r.projected)}. ` +
        (on ? `You could reach the target around age ${r.hitAge}.` : `Saving about ${about(r.needed)} a month would get you there on time. ${r.hitAge ? `At ${usd(v.monthly)} a month, you'd get there around age ${r.hitAge}.` : 'At your current pace you would not get there by 75.'}`),
      warnings,
      nodes: [
        lineChart({ series: [{ name: 'Your savings', color: 'c2', values: r.rows.map((x) => x.real) }, { name: 'What you\'d need to stop at that age', color: 'c3', dash: true, values: r.needs }], x: ages, xTitle: 'Age', fmt: usd, label: `Savings by age in today's money, reaching ${usd(r.projected)} against a target of ${usd(r.target)}` }),
        table({ caption: "Year by year, before retirement. The last two columns are in today's money.", head: ['Age', 'Balance', "Today's money", 'Needed to stop then'], rows: r.rows.map((x, k) => [v.age + x.year, usd(x.balance), usd(x.real), usd(r.needs[k])]) }),
      ],
      csv: [['Age', 'Balance', "Balance in today's money", "Needed to stop at that age, in today's money"],
        ...r.rows.map((x, k) => [v.age + x.year, x.balance.toFixed(2), x.real.toFixed(2), r.needs[k].toFixed(2)]),
        [], ['Social Security counted per year', s.benefit.toFixed(2)], ['Social Security today\'s formula would pay per year', s.full.toFixed(2)]],
    };
  },
});
