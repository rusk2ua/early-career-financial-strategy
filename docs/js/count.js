// Counts page views and a few actions, as totals only. It sends the page name and the action, and nothing else:
// no cookies, no visitor ID, and never anything you type. It runs only on payfutureyou.com, and not at all
// if your browser asks sites not to track you.
const on = /(^|\.)payfutureyou\.com$/.test(location.hostname) && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1' && !navigator.webdriver;
const missing = document.documentElement.dataset.page === 'missing';
const page = missing ? '404.html' : location.pathname.split('/').pop() || 'index.html';
const sent = {};

function count(action, detail, limit = 1) {
  sent[action] = (sent[action] || 0) + 1;
  if (!on || sent[action] > limit) return;
  fetch('/api/count', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ page, action, detail }) }).catch(() => {});
}

// The browser names the previous page only when it was on this site.
const from = document.referrer ? new URL(document.referrer) : null;
const inside = from?.origin === location.origin;
if (missing) {
  count('missing', location.pathname);
  if (inside) count('broken', from.pathname);
} else {
  count('view');
  if (!inside && performance.getEntriesByType('navigation')[0]?.type === 'navigate') count('visit');
}

document.addEventListener('input', () => count('use'));
let resetAfterPdf = false;
document.addEventListener('click', (e) => {
  const id = e.target.closest?.('button')?.id;
  if (id === 'download' || id === 'reset-save') count('csv', undefined, 20);
  if (id === 'reset-save' || id === 'reset-only') count('reset', undefined, 20);
  if (id === 'download-pdf' || id === 'reset-save-pdf') resetAfterPdf = id === 'reset-save-pdf';
});
// A PDF is counted when it has been made, which the page announces in its status line.
// "Save PDF, then reset" resets only after that, so its reset is counted then too.
const status = document.querySelector('#save-status');
if (status) new MutationObserver(() => {
  if (status.textContent === 'PDF downloaded.') {
    count('pdf', undefined, 20);
    if (resetAfterPdf) count('reset', undefined, 20);
  } else if (status.textContent.startsWith("The PDF couldn't")) count('pdf-failed', undefined, 20);
}).observe(status, { childList: true });
// Script errors: the file and line only, never the message.
window.addEventListener('error', (e) => {
  const file = (e.filename || '').split('/').pop();
  if (file) count('error', `${file}:${e.lineno}`, 3);
});
