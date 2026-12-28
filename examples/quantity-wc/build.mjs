import { readFile, writeFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { load } from 'cheerio';
import { uiBlock } from '../../lib/ui-blocks.mjs';
import { exportCode } from '../../lib/project.mjs';

const file = name => new URL(name, import.meta.url);
const { html } = await uiBlock('quantity', 'default');
const $ = load(html, {}, false);
const root = $('.cb-ui-quantity');
if (root.length !== 1 || root.children('input').length !== 1) throw Error('Check quantity template');
root[0].name = 'cb-quantity-v1';
// Exclude this instance from the legacy quantity initializer on mixed pages.
root.attr('data-cb-ui-ready', 'true');
root.children('button').attr('disabled', '');
const { code } = await transform(await readFile(file('quantity.js'), 'utf8'), { minify: true });
const local = $.html() + '\n<script data-cb-ui-script="quantity">' + code + '</script>';
const snippet = await exportCode(local);
if (!snippet.includes('data-cb-ui-export') || !snippet.includes('<cb-quantity-v1')) throw Error('Incomplete export');
await writeFile(file('wow2print.html'), snippet);
await writeFile(file('preview.html'), `<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Проверка счетчика</title><body>
<h1>Количество экземпляров</h1>
${snippet}
<p>Второй экземпляр</p>
${snippet}
<p id="result">Проверка…</p>
<script>
window.addEventListener('load', () => {
  const [a,b] = document.querySelectorAll('cb-quantity-v1');
  const input = a.querySelector('input');
  let changes = 0;
  a.addEventListener('change', () => changes++);
  const check = ok => { if (!ok) throw Error('Quantity test failed'); };
  check(a.querySelector('button').disabled);
  a.lastElementChild.click();
  check(input.value === '2' && changes === 1 && b.querySelector('input').value === '1');
  input.value = '120';
  input.dispatchEvent(new Event('change', { bubbles: true }));
  check(input.value === '99' && a.lastElementChild.disabled);
  a.parentNode.insertBefore(a, a.nextSibling);
  a.firstElementChild.click();
  check(input.value === '98' && changes === 3);
  input.value = '0';
  input.dispatchEvent(new Event('change', { bubbles: true }));
  check(input.value === '1' && a.firstElementChild.disabled);
  b.lastElementChild.click();
  check(b.querySelector('input').value === '2');
  b.firstElementChild.click();
  document.getElementById('result').textContent = 'OK — оба счетчика прошли проверку';
});
</script></body></html>`);
