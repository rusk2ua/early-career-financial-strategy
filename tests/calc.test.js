import test from 'node:test';
import assert from 'node:assert/strict';
import { socialSecurity, needAt, federalTax, paycheck, growth, retireTarget, debtVsInvest, saversMatch, rothIraLimit, toCsv, usd } from '../docs/js/calc.js';
const SS = { pay: 61000, workStart: 25, ssPct: 70, ssAge: 68 };
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const job = { salary: 80000, status: 'single', k401Pct: 15, k401Type: 'pretax', matchRatePct: 50, matchUpToPct: 6, premiumMonthly: 0, hsaMonthly: 0, statePct: 0, rothIraMonthly: 0, rentMonthly: 0, debtMonthly: 0, livingMonthly: 0 };

test('2027 federal tax, worked by hand', () => {
  near(federalTax(12800), 1280);
  near(federalTax(52025), 1280 + 39225 * 0.12);
  near(federalTax(63400), 5987 + 11375 * 0.22);
  assert.equal(federalTax(0), 0);
});
test('paycheck adds up, and Roth 401(k) does not cut tax', () => {
  const r = paycheck(job);
  near(r.federal, 1280 + (51400 - 12800) * 0.12); near(r.payroll, 6120); near(r.match, 2400);
  near(r.takeHome + r.k401 + r.federal + r.payroll, 80000);
  near(paycheck({ ...job, k401Type: 'roth' }).federal, federalTax(63400));
});
test('regression: the old $80K sample budget does not fit once tax is right', () => {
  const r = paycheck({ ...job, statePct: 4, rothIraMonthly: 625, livingMonthly: 4000 });
  assert.ok(r.takeHome / 12 < 4500 && r.left < 0);
});
test('contribution limits and wage base are applied', () => {
  const r = paycheck({ ...job, salary: 300000, k401Pct: 20 });
  assert.equal(r.k401, 25500); assert.ok(r.k401Capped);
  near(r.payroll, 192300 * 0.062 + 300000 * 0.0145 + 100000 * 0.009);
});
test("Saver's Match matches the published $30,000 example (about 18%)", () => {
  assert.equal(saversMatch(20500, 2000), 1000); assert.equal(saversMatch(35500, 2000), 0);
  near(saversMatch(30000, 2000), 366.67);
});
test('Roth IRA limit shrinks across the income range', () => {
  assert.equal(rothIraLimit(158000), 7500); assert.equal(rothIraLimit(165500), 3750); assert.equal(rothIraLimit(173000), 0);
});
test('growth matches the textbook annuity formula', () => {
  const r = Math.pow(1.08, 1 / 12) - 1;
  near(growth({ monthly: 100, returnPct: 8, years: 30 }).at(-1).balance, 100 * (Math.pow(1 + r, 360) - 1) / r, 0.1);
  near(growth({ monthly: 100, returnPct: 0, years: 2 }).at(-1).balance, 2400);
});
test("regression: $2.72M in 30 years is about $1.12M in today's money, not $1.6M", () => near(2718797 / 1.03 ** 30, 1120108, 100));
test('saving the suggested amount lands on the target', () => {
  const g = { age: 25, retireAge: 57, spending: 45000, withdrawalPct: 3.5, balance: 5000, monthly: 760, returnPct: 8, inflationPct: 3, realRaisePct: 1, ...SS };
  const { needed, target } = retireTarget(g);
  near(retireTarget({ ...g, monthly: needed }).projected, target, 1);
});
test('debt: equal rates tie, high rates favor payoff, tiny payments are refused', () => {
  const d = { balance: 6000, minimum: 180, extra: 150, years: 5, returnPct: 8 };
  const same = (Math.pow(1.08, 1 / 12) - 1) * 1200;
  near(debtVsInvest({ ...d, aprPct: same }).advantage, 0);
  assert.ok(debtVsInvest({ ...d, aprPct: 22.36 }).advantage > 0);
  assert.ok(debtVsInvest({ ...d, aprPct: 3 }).advantage < 0);
  assert.equal(debtVsInvest({ ...d, aprPct: 22.36, minimum: 100 }).error, 'minimum');
});
test('formatting', () => { assert.equal(usd(-1234.5), '-$1,235'); assert.equal(toCsv([['a,b', 1]]), '"a,b",1\r\n'); });
test('suggested savings stay finite at the edges of the form', () => {
  for (const returnPct of [0, 15]) for (const inflationPct of [0, 10]) for (const balance of [0, 5e7]) for (const [age, retireAge] of [[14, 75], [74, 75]]) {
    const { needed } = retireTarget({ age, retireAge, spending: 45000, withdrawalPct: 3.5, balance, monthly: 0, returnPct, inflationPct, realRaisePct: 0, ...SS });
    assert.ok(Number.isFinite(needed) && needed >= 0);
  }
});
test('Social Security follows the 2027 formula, worked by hand', () => {
  near(socialSecurity(60000, 35), 12 * (0.9 * 1340 + 0.32 * (5000 - 1340)));
  near(socialSecurity(60000, 45), socialSecurity(60000, 35));
  assert.equal(socialSecurity(60000, 9), 0);
  assert.equal(socialSecurity(500000, 35), socialSecurity(192300, 35));
});
test('target pays for the gap plus the spending Social Security does not cover', () => {
  const i = { ...SS, spending: 45000, withdrawalPct: 3.5 }, b = socialSecurity(61000, 32) * 0.7;
  near(needAt(57, i).target, (45000 - b) / 0.035 + b * 11);
  near(needAt(57, { ...i, ssPct: 0 }).target, 45000 / 0.035);
  near(needAt(70, i).target, (45000 - socialSecurity(61000, 35) * 0.7) / 0.035);
  near(needAt(68, { ...i, spending: 10000 }).target, 0);
});
test('regression: counting Social Security never raises the target', () => {
  const i = { ...SS, spending: 45000, withdrawalPct: 3.5 };
  for (let age = 25; age <= 75; age++) assert.ok(needAt(age, i).target <= 45000 / 0.035 + 0.01, `age ${age}`);
});
