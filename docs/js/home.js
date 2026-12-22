import { paycheck, usd } from './calc.js';
const slider = document.querySelector('#pay');
const draw = () => {
  const r = paycheck({ salary: +slider.value, status: 'single', k401Pct: 10, k401Type: 'pretax', matchRatePct: 50, matchUpToPct: 6, premiumMonthly: 130, hsaMonthly: 0, statePct: 4, rothIraMonthly: 0, rentMonthly: 0, debtMonthly: 0, livingMonthly: 0 });
  document.querySelector('#pay-out').textContent = usd(r.salary);
  const parts = { tax: r.federal + r.payroll + r.state + r.premium, save: r.k401, match: r.match, live: r.takeHome };
  for (const k in parts) {
    document.querySelector(`#s-${k}`).style.flex = `${parts[k]} 0 0`;
    document.querySelector(`#v-${k}`).textContent = usd(parts[k] / 12) + ' a month';
  }
};
slider.addEventListener('input', draw);
window.addEventListener('pageshow', () => { slider.value = slider.defaultValue; draw(); });
draw();
