// All of the site's math lives here. No page access, no storage, no network:
// numbers in, numbers out. tests/calc.test.js pins the behavior.
import { FIGURES as F } from './figures.js';

const monthlyRate = (annualPct) => Math.pow(1 + annualPct / 100, 1 / 12) - 1;

/** Federal income tax on taxable income, by filing status. */
export function federalTax(taxable, status = 'single') {
  const b = F.status[status].brackets;
  let tax = 0;
  for (let i = 0; i < b.length; i++) {
    const [lo, rate] = b[i];
    const hi = i + 1 < b.length ? b[i + 1][0] : Infinity;
    if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * rate;
  }
  return tax;
}

export function marginalRate(taxable, status = 'single') {
  let rate = 0;
  for (const [lo, r] of F.status[status].brackets) if (taxable > lo) rate = r;
  return rate;
}

/** Federal Saver's Match: 50% of up to $2,000, shrinking to zero across the income range. */
export function saversMatch(magi, contributions, status = 'single') {
  const { matchFull, matchEnd } = F.status[status];
  const pct = magi <= matchFull ? 0.5 : magi >= matchEnd ? 0
    : 0.5 * (1 - (magi - matchFull) / (matchEnd - matchFull));
  return Math.min(Math.max(contributions, 0), 2000) * pct;
}

/** The most a person under 50 can put directly in a Roth IRA at this income. */
export function rothIraLimit(magi, status = 'single') {
  const { rothLo, rothHi } = F.status[status];
  if (magi <= rothLo) return F.ira;
  if (magi >= rothHi) return 0;
  const cut = F.ira * (magi - rothLo) / (rothHi - rothLo);
  return Math.max(200, Math.ceil((F.ira - cut) / 10) * 10);
}

/** Yearly paycheck breakdown for one wage earner under 50. */
export function paycheck(i) {
  const salary = i.salary;
  const k401 = Math.min(salary * i.k401Pct / 100, F.k401);
  const pretaxK = i.k401Type === 'roth' ? 0 : k401;
  const match = Math.min(k401, salary * i.matchUpToPct / 100) * i.matchRatePct / 100;
  const premium = i.premiumMonthly * 12;
  const hsa = i.hsaMonthly * 12;
  const ficaWages = Math.max(0, salary - premium - hsa);
  const agi = Math.max(0, ficaWages - pretaxK);
  const taxable = Math.max(0, agi - F.status[i.status].std);
  const federal = federalTax(taxable, i.status);
  const payroll = Math.min(ficaWages, F.ssWageBase) * F.ssRate + ficaWages * F.medicareRate
    + Math.max(0, ficaWages - F.status[i.status].addlMedicare) * 0.009;
  const state = agi * i.statePct / 100;
  const takeHome = salary - k401 - premium - hsa - federal - payroll - state;
  const rothIra = i.rothIraMonthly * 12;
  const bills = (i.rentMonthly + i.debtMonthly + i.livingMonthly) * 12;
  const left = takeHome - rothIra - bills;
  const saved = k401 + match + rothIra + hsa;
  return {
    salary, k401, match, premium, hsa, federal, payroll, state, takeHome, rothIra, bills, left,
    agi, taxable, marginal: marginalRate(taxable, i.status),
    saved, savedPct: salary > 0 ? saved / salary * 100 : 0,
    // The IRS adds pre-tax retirement contributions back in for the match test.
    saversMatch: saversMatch(agi + pretaxK, k401 + rothIra, i.status),
    rothLimit: rothIraLimit(agi, i.status),
    k401Capped: salary * i.k401Pct / 100 > F.k401,
    missedMatch: Math.max(0, salary * i.matchUpToPct / 100 * i.matchRatePct / 100 - match),
  };
}

/**
 * Month-by-month growth. Contributions land at the end of each month and step up once a year.
 * Fees come off the return. Row 0 is today.
 */
export function growth({ balance = 0, monthly, raisePct = 0, returnPct, feePct = 0, inflationPct = 0, years, delayYears = 0 }) {
  const r = monthlyRate(((1 + returnPct / 100) * (1 - feePct / 100) - 1) * 100);
  let b = balance, put = balance;
  const rows = [{ year: 0, balance: b, contributed: put, real: b }];
  for (let y = 1; y <= years; y++) {
    const pay = y > delayYears ? monthly * Math.pow(1 + raisePct / 100, y - 1) : 0;
    for (let m = 0; m < 12; m++) { b = b * (1 + r) + pay; put += pay; }
    rows.push({ year: y, balance: b, contributed: put, real: b / Math.pow(1 + inflationPct / 100, y) });
  }
  return rows;
}

/**
 * Yearly Social Security at full retirement age, in today's dollars, from the 2027 formula.
 * Treats today's pay as a career average, so it ignores raises. Years short of 35 count as zero.
 */
export function socialSecurity(pay, yearsWorked) {
  if (yearsWorked < 10) return 0;
  const aime = Math.min(pay, F.ssWageBase) * Math.min(yearsWorked, 35) / 35 / 12;
  const [a, b] = F.ssBend;
  return 12 * (0.9 * Math.min(aime, a) + 0.32 * Math.max(0, Math.min(aime, b) - a) + 0.15 * Math.max(0, aime - b));
}

/**
 * Savings needed to stop at a given age. Social Security covers part of spending once it starts.
 * Until then savings stand in for it, dollar for dollar, with no growth assumed on that money.
 */
export function needAt(age, i) {
  const full = socialSecurity(i.pay, age - i.workStart);
  const benefit = full * i.ssPct / 100;
  const used = Math.min(benefit, i.spending);
  const gap = Math.max(0, i.ssAge - age);
  // With a very long wait, the stand-in would cost more than doing without the benefit, so cap it.
  const target = Math.min((i.spending - used) / (i.withdrawalPct / 100) + used * gap, i.spending / (i.withdrawalPct / 100));
  return { target, benefit, full, used, gap, bridge: used * gap };
}

/** How much to have, whether you are on track, and what it would take. All in today's dollars. */
export function retireTarget(i) {
  const years = Math.max(0, i.retireAge - i.age);
  const need = needAt(i.retireAge, i), target = need.target;
  const raisePct = ((1 + i.inflationPct / 100) * (1 + i.realRaisePct / 100) - 1) * 100;
  const run = (monthly, n) => growth({ balance: i.balance, monthly, raisePct, returnPct: i.returnPct, inflationPct: i.inflationPct, years: n });
  const all = run(i.monthly, Math.max(years, 75 - i.age));
  const rows = all.slice(0, years + 1);
  const projected = rows[years].real;
  // The balance is linear in the monthly amount, so two runs give the exact answer.
  const base = run(0, years)[years].real;
  const perDollar = run(1, years)[years].real - base;
  const needed = years === 0 ? null : Math.max(0, (target - base) / perDollar);
  const hit = all.find((r) => r.real >= needAt(i.age + r.year, i).target);
  return {
    years, target, projected, needed, rows, need,
    needs: rows.map((r) => needAt(i.age + r.year, i).target),
    noSs: i.spending / (i.withdrawalPct / 100),
    pct: target > 0 ? projected / target * 100 : 100,
    hitAge: hit ? i.age + hit.year : null,
    bridgeYears: Math.max(0, 59.5 - i.retireAge),
    bridge: Math.max(0, 59.5 - i.retireAge) * i.spending,
  };
}

/**
 * Same money, two orders. Budget = minimum + extra every month in both.
 * Plan A sends all of it to the debt, then invests. Plan B pays the minimum and invests the extra.
 */
export function debtVsInvest({ balance, aprPct, minimum, extra, returnPct, years }) {
  const dr = aprPct / 1200, ir = monthlyRate(returnPct), budget = minimum + extra;
  if (balance > 0 && minimum <= balance * dr) return { error: 'minimum', interest: balance * dr };
  const sim = (toDebt) => {
    let d = balance, inv = 0, interest = 0, payoff = balance > 0 ? null : 0;
    const rows = [{ month: 0, debt: d, invested: 0, interest: 0, net: -d }];
    const last = years * 12;
    for (let m = 1; m <= last; m++) {
      const int = d * dr;
      interest += int;
      const pay = Math.min(d + int, toDebt);
      d = d + int - pay;
      if (d < 0.005) d = 0;
      if (d === 0 && payoff === null) payoff = m;
      inv = inv * (1 + ir) + (budget - pay);
      rows.push({ month: m, debt: d, invested: inv, interest, net: inv - d });
    }
    return { rows, payoff, interest, net: rows[last].net };
  };
  const a = sim(budget), b = sim(minimum);
  return { a, b, advantage: a.net - b.net };
}

export const usd = (n, dp = 0) => (n < 0 && Math.abs(n) >= 0.5 * 10 ** -dp ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** Rounded for sentences: three significant figures, since these are estimates. */
export const about = (n) => { const a = Math.abs(n); const u = a >= 1000 ? 10 ** (Math.floor(Math.log10(a)) - 2) : 1; return usd(Math.round(n / u) * u); };

export function toCsv(rows) {
  const cell = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
