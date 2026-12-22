import { indentHtml } from '../public/html-indent.js';
import { setCategoryMarker } from '../lib/category-areas.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = 'https://couturebook.ru';
const force = process.argv.includes('--refresh');
const manifest = { importedAt: new Date().toISOString(), assets: {}, failures: [], disabledIntegrations: [] };
const pending = new Map();
const allowed = new Set(['couturebook.ru', 'static0.wow2print.com', 'code.jquery.com', 'fonts.googleapis.com', 'fonts.gstatic.com']);
const write = async (name, value) => {
  const target = path.join(root, name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
};
const exists = async name => fs.access(path.join(root, name)).then(() => true, () => false);

async function source(slug) {
  const name = `imports/${slug}/source.html`;
  if (!force && await exists(name)) return fs.readFile(path.join(root, name), 'utf8');
  const response = await fetch(`${site}/${slug}`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${slug}: HTTP ${response.status}`);
  const text = await response.text();
  await write(name, text);
  return text;
}

function assetUrl(value, base = site) {
  if (!value || /^(data:|blob:|#|javascript:|mailto:|tel:)/i.test(value)) return null;
  try { const u = new URL(value, base); return allowed.has(u.hostname) ? u.href : null; } catch { return null; }
}

async function cssUrls(text, base) {
  const matches = [...text.matchAll(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi)];
  const replacements = await Promise.all(matches.map(async m => {
    const url = assetUrl(m[2].trim(), base);
    return url ? [m[0], `url("${await asset(url)}")`] : null;
  }));
  for (const pair of replacements) if (pair) text = text.split(pair[0]).join(pair[1]);
  return text;
}

async function asset(url) {
  if (pending.has(url)) return pending.get(url);
  const job = (async () => {
    const u = new URL(url);
    const ext = path.extname(u.pathname) || (u.hostname === 'fonts.googleapis.com' ? '.css' : '.bin');
    const local = `/assets/mirror/${createHash('sha256').update(url).digest('hex').slice(0, 20)}${ext}`;
    try {
      const disk = path.join(root, 'public', local);
      let bytes;
      if (await exists(`public${local}`) && !force) bytes = await fs.readFile(disk);
      else {
        const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        bytes = Buffer.from(await response.arrayBuffer());
        if (ext === '.css') bytes = Buffer.from(await cssUrls(bytes.toString('utf8'), url));
        await fs.mkdir(path.dirname(disk), { recursive: true });
        await fs.writeFile(disk, bytes);
      }
      manifest.assets[url] = { local, bytes: bytes.length };
      return local;
    } catch (error) {
      manifest.failures.push({ url, error: error.message });
      return url;
    }
  })();
  pending.set(url, job);
  return job;
}

async function localize(html) {
  const $ = load(html, { xml: false }, false);
  const tasks = [];
  $('img[src],source[src],script[src],link[rel="stylesheet"][href],link[rel="preload"][href],video[poster]').each((i, el) => {
    const attr = el.tagName === 'link' ? 'href' : el.tagName === 'video' ? 'poster' : 'src';
    const url = assetUrl($(el).attr(attr));
    if (url) tasks.push(asset(url).then(local => $(el).attr(attr, local)));
  });
  $('style,[style]').each((i, el) => tasks.push((async () => {
    if (el.tagName === 'style') $(el).text(await cssUrls($(el).text(), site));
    else $(el).attr('style', await cssUrls($(el).attr('style'), site));
  })()));
  // Images in hover scripts, JSON settings and selection data are dependencies too.
  const media = [...new Set([...html.matchAll(/https?:\/\/static0\.wow2print\.com\/[^\s"'<>\\)]+/g)].map(m => m[0]))];
  const mediaPairs = await Promise.all(media.map(async url => [url, await asset(url)]));
  await Promise.all(tasks);
  let result = $.html();
  for (const [url, local] of mediaPairs) result = result.split(url).join(local);
  return result;
}

const keepScripts = new Set(['/js/cbh.min.js', '/js/collection.min.js', '/js/seo.js', '/splide.min.js']);
function previewOnly(html) {
  const $ = load(html);
  let jquery = false;
  $('script').each((i, el) => {
    const node = $(el), src = node.attr('src'), code = node.text();
    if (/json/i.test(node.attr('type') || '')) return;
    if (src) {
      const pathname = new URL(src, site).pathname;
      if (/jquery.*\.js$/.test(pathname) && !jquery) { jquery = true; return; }
      if (keepScripts.has(pathname) || /\/widget\/assets\//.test(pathname)) return;
    } else if (!/bitrix|b24-form|roistat|metrika|yaCounter|VK\.|unisender|popupFor|dolyame|_tmr|yclid/i.test(code)
      && (node.closest('.content-html-source').length || /data-cbh-home|toogleSiteMap|showScrollbars|IntersectionObserver|imgElement\.src/.test(code))) return;
    if (node.attr('data-b24-form')) node.replaceWith('<div class="cb-local-form">Форма заявки · локальный предпросмотр</div>');
    else node.remove();
    manifest.disabledIntegrations.push(src || code.slice(0, 100));
  });
  $('iframe,noscript,meta[name="csrf-token"],meta[name="csrf-param"],base').remove();
  $('link[rel="preconnect"],link[rel="dns-prefetch"]').remove();
  $('input[name="YUPE_TOKEN"]').remove();
  $('form').attr('action', '#').attr('onsubmit', 'return false');
  $('[onload],[onerror]').removeAttr('onload').removeAttr('onerror');
  $('body').append('<style>.cb-local-form{min-height:180px;display:grid;place-items:center;background:#f2f3f3;color:#848381;padding:32px;text-align:center}.cookie-container,.b24-widget-button-wrapper{display:none!important}</style>');
  return $.html();
}

function region(html, name) {
  const start = `<!-- BEGIN ${name} -->`, end = `<!-- END ${name} -->`;
  const a = html.indexOf(start), b = html.indexOf(end, a + start.length);
  return a >= 0 && b > a ? html.slice(a + start.length, b) : '';
}

const raw = await source('status-collection');
if (process.argv.includes('--assets-only')) {
  const previous = JSON.parse(await fs.readFile(path.join(root, 'data/assets.json'), 'utf8'));
  Object.assign(manifest.assets, previous.assets);
  await localize(previewOnly(raw));
  await write('data/assets.json', manifest);
  console.log(JSON.stringify({ assets: Object.keys(manifest.assets).length, failures: manifest.failures }, null, 2));
  process.exit(0);
}
const $raw = load(raw);
const settings = JSON.parse($raw('#cb-collection-catalog-settings').text());
if (await exists('pages/status-collection/top.html') && !force) {
  throw new Error('Already imported. --refresh explicitly replaces imported working files; back up your edits first.');
}
const top = region(raw, 'HEAD SECTION');
const bottom = region(raw, 'FOOT SECTION');
if (!top || !bottom || $raw('.content-html-source').length !== 2) throw new Error('Category regions not found');
await write('pages/status-collection/top.html', indentHtml(top));
await write('pages/status-collection/bottom.html', indentHtml(bottom));
await write('pages/status-collection/settings.json', settings);
for (const name of ['HEADER', 'FOOTER', 'HEAD', 'BODY SITE', 'BODY AFTER CONTENT', 'BODY CONSTRUCTOR']) {
  await write(`layout/${name.toLowerCase().replaceAll(' ', '-')}.html`, region(raw, name));
}
await localize(previewOnly(raw));

// Store the CMS catalog separately. It is rendered in place, never exported as an editable area.
const preview = load(previewOnly(raw));
setCategoryMarker(preview('.content-html-source').eq(0), 'top');
setCategoryMarker(preview('.content-html-source').eq(1), 'bottom');
for (const [name, marker] of [['HEADER', 'HEADER'], ['FOOTER', 'FOOTER']]) {
  // Replace only complete marker-delimited regions; preserve the surrounding CMS shell.
  const html = preview.html();
  const start = `<!-- BEGIN ${name} -->`, end = `<!-- END ${name} -->`;
  const a = html.indexOf(start), b = html.indexOf(end, a + start.length);
  if (a >= 0 && b > a) preview.root().html(html.slice(0, a + start.length) + `<!-- CB:${marker} -->` + html.slice(b));
}
await write('layout/category.html', await localize(preview.html()));
await write('imports/status-collection/preview-top.html', await localize(previewOnly(`<html><head></head><body><div class="content-html-source">${top}</div></body></html>`)));
await write('imports/status-collection/preview-bottom.html', await localize(previewOnly(`<html><head></head><body><div class="content-html-source">${bottom}</div></body></html>`)));

const products = [];
for (const [url, config] of Object.entries(settings.products)) {
  const anchor = $raw('.category-block .category-title').filter((i, e) => $raw(e).attr('href') === url).first();
  const card = anchor.closest('.category-block');
  const id = url.split('/').pop();
  products.push({ id, url, title: anchor.text().trim(), ...config, image: card.find('img').first().attr('src'), price: card.find('.price').text().replace(/\s+/g,' ').trim(), parameters: card.find('.additional-description').text().trim() });
  const productRaw = await source(`produkciya/${id}`);
  const $p = load(productRaw);
  const slots = { top: '', bottom: '', gallery: '' };
  $p('.content-html-source').each((i, el) => {
    const e = $p(el);
    if (e.hasClass('mt-3')) slots.gallery = e.html();
    else if (e.children('.mt-3').length) slots.top = e.children('.mt-3').html();
    else if (e.children('.my-5').length) slots.bottom = e.children('.my-5').html();
  });
  for (const [slot, html] of Object.entries(slots)) await write(`products/${id}/${slot}.html`, html);
  // Product snapshots are local presentation copies; calculators remain static.
  await write(`imports/produkciya/${id}/preview.html`, await localize(previewOnly(productRaw)));
  console.log(`Product ${id}`);
}
await write('data/products.json', products);
await write('data/pages.json', [{ id: 'status-collection', title: 'Коллекция Статус · Status', type: 'category', source: `${site}/status-collection`, slots: ['top','bottom'], importedAt: manifest.importedAt }]);

const widgetRaw = await source('test-widget');
const $w = load(widgetRaw);
const widgets = [];
$w('.site-widget-instance,.container.container-widget').filter((i, el) => !$w(el).parents('.site-widget-instance,.container.container-widget').length).each((i, el) => {
  const node = $w(el);
  const cmsId = node.attr('data-widget-id') || node.find('[class*="widget-products-"]').attr('class')?.match(/widget-products-(\d+)/)?.[1] || null;
  const id = `imported-${cmsId || i + 1}`;
  const extra = [];
  let next = node.next();
  while (next.length && ['style','script'].includes(next[0].tagName)) { extra.push($w.html(next)); next = next.next(); }
  widgets.push({ id, cmsId, hash: null, title: node.find('h2').first().text(), type: node.find('.widget-products').length ? 'recommended' : 'catalog', noDefaultStyle: node.hasClass('site-widget-no-default-style'), source: `${site}/test-widget`, usedOn: [], html: $w.html(node) + extra.join('\n') });
});
for (const w of widgets) {
  await write(`widgets/${w.id}/source.html`, w.html);
  await localize(w.html); // mirror dependencies for future previews
  delete w.html;
}
await write('data/widgets.json', widgets);
await write('data/assets.json', manifest);
await write('imports/status-collection/report.json', { source: `${site}/status-collection`, type: 'category', importedAt: manifest.importedAt, editableAreas: ['top','bottom'], products: products.length, widgetExamples: widgets.length, mirroredAssets: Object.keys(manifest.assets).length, failures: manifest.failures });
console.log(JSON.stringify({ products: products.length, widgets: widgets.length, assets: Object.keys(manifest.assets).length, failures: manifest.failures }, null, 2));
