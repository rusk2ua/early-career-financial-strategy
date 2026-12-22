import { download } from './ui.js';
document.querySelector('#download').addEventListener('click', () => {
  const rows = [];
  document.querySelectorAll('main table').forEach((t) => {
    rows.push([t.caption.textContent]);
    t.querySelectorAll('tr').forEach((r) => rows.push([...r.cells].map((c) => c.textContent.trim())));
    rows.push([]);
  });
  download('2027-key-numbers.csv', rows);
});
