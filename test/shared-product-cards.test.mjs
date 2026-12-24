import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import {read} from '../lib/project.mjs';

const dir = 'output/product-cards-install/';
const snippet = load(await read(dir + 'widget-append.html'))('script').text().trim();

function install(pathname, markup, hostname = 'couturebook.ru') {
  const $ = load(markup);
  const links = [];
  const classes = [];
  const document = {
    readyState: 'complete',
    querySelector(selector) {
      if (selector === 'link[data-cb-product-cards]') return links[0];
      const element = $(selector).first();
      return element.length ? {dataset:element.data()} : null;
    },
    getElementById(id) { return this.querySelector('#' + id); },
    createElement() { return {dataset:{}}; },
    documentElement: {classList:{add:name=>classes.push(name)}},
    head: {append:link=>links.push(link)}
  };
  for (let i=0; i<2; ++i) runInNewContext(snippet,{document, location:{pathname,hostname}});
  assert.deepEqual(classes,links.length ? ['cb-product-cards'] : []);
  return links.length;
}

test('Shared cards require the approved path and its matching page marker', async () => {
  const native = await read('pages/travel/top.html');
  const books = await read('pages/fotoknigi/top.html');
  const article = '<article class="cb-blog-article"><div class="widget-products-504"></div></article>';
  const blog = '/blog/fotoknigi-dlya-podarka-k-novomu-godu';
  for (const html of [native,books,article]) {
    assert.equal(install('/legacy',html),0);
    assert.equal(install('/preview/abcd',html),0);
  }
  assert.equal(install('/family',native),0);
  assert.equal(install('/travel',books),0);
  assert.equal(install('/fotoknigi','<div class="widget-products"></div>'),0);
  assert.equal(install(blog,article.replace('504','473')),0);
  assert.equal(install(blog,article),1);
  assert.equal(install('/travel/',native),1);
  assert.equal(install('/fotoknigi',books),1);
  assert.equal(install('/preview/abcd',native,'127.0.0.1'),1);
});

test('Installation files match the source CSS, dictionary and standalone exports', async () => {
  const css = await read('public/css/cb-product-cards.css');
  assert.equal(await read(dir+'css/cb-product-cards.css'),css);
  const version = createHash('sha256').update(css.replace(/\r\n/g,'\n')).digest('hex').slice(0,12);
  assert.ok(snippet.includes('/css/cb-product-cards.css?v='+version));
  for (const file of ['widgets/local-product-card-data/source.html',
    'output/categories/widgets/product-card-data.html','output/categories/widgets/product-card-display.html',
    'output/blog-install/widgets/product-card-data.html']) {
    assert.ok((await read(file)).replace(/\r\n/g,'\n').includes(snippet.replace(/\r\n/g,'\n')),file);
  }
});
