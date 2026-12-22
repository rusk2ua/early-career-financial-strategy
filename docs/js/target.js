import { about, retireTarget, usd } from './calc.js';
import { calculator, lineChart, table } from './ui.js';

calculator({
  file: 'retire-early-plan.csv',
  compute(v) {
    if (v.retireAge <= v.age) return { error: { field: 'retireAge', message: 'Pick an age after your current one.' } };
    const r = retireTarget(v);
    const on = r.projected >= r.target;
    const ages = r.rows.map((x) => v.age + x.year);
    const warnings = [];
    if (r.bridgeYears > 0) warnings.push(`Most retirement accounts charge a 10% penalty before 59½. Stopping at ${v.retireAge} means about ${about(r.bridge)} of spending has to come from money you can reach early. The Retire early page explains how.`);
    return {
      answer: on ? `You're on track to stop at ${v.retireAge}.` : `At this pace you'd have ${Math.round(r.pct)}% of what you need by ${v.retireAge}.`,
      detail: `Spending ${usd(v.spending)} a year takes about ${about(r.target)} in today's money. You're heading for about ${about(r.projected)}. ` +
        (on ? `You could reach the target around age ${r.hitAge}.` : `Saving about ${about(r.needed)} a month would get you there on time. ${r.hitAge ? `At ${usd(v.monthly)} a month, you'd get there around age ${r.hitAge}.` : 'At your current pace you would not get there by 75.'}`),
      warnings,
      nodes: [
        lineChart({ series: [{ name: 'Your savings', color: 'c2', values: r.rows.map((x) => x.real) }, { name: 'What you need', color: 'c3', dash: true, values: r.rows.map(() => r.target) }], x: ages, xTitle: 'Age', fmt: usd, label: `Savings by age in today's money, reaching ${usd(r.projected)} against a target of ${usd(r.target)}` }),
        table({ caption: "Year by year, before retirement. The last two columns are in today's money.", head: ['Age', 'Balance', "Today's money", 'Yearly spending it supports'], rows: r.rows.map((x) => [v.age + x.year, usd(x.balance), usd(x.real), usd(x.real * v.withdrawalPct / 100)]) }),
      ],
      csv: [['Age', 'Balance', "Balance in today's money", "Yearly spending it supports, in today's money", "Target in today's money"],
        ...r.rows.map((x) => [v.age + x.year, x.balance.toFixed(2), x.real.toFixed(2), (x.real * v.withdrawalPct / 100).toFixed(2), r.target.toFixed(2)])],
    };
  },
});
