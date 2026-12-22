import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { categoryParts } from '../lib/page-creation.mjs';
import { exportCode, getResource, json, read } from '../lib/project.mjs';
import { indentHtml } from '../public/html-indent.js';

function checkShell(shell, id) {
  const $ = load(shell);
  const nodes = $('.content-html-source, .bg-content-site');
  assert.equal(nodes.length, 3, id);
  assert.ok(nodes.eq(1).is('.bg-content-site'), id);
  assert.equal(nodes.parents('.content-html-source, .bg-content-site').length, 0, id);
  for (const [index, slot] of [[0, 'TOP'], [2, 'BOTTOM']]) {
    const root = nodes.eq(index);
    const marker = `<!-- CB:${slot} -->`;
    assert.ok(root.is('div.container.content-html-source'), id);
    assert.equal(root.html().trim(), `<div style="margin: 15px auto">${marker}</div>`, id);
    assert.equal(shell.split(marker).length, 2, id);
  }
}

test('category import normalizes empty and legacy CMS regions without stripping authored HTML', () => {
  const authored = '<div class="banner" style="margin: 15px auto">Banner</div>';
  for (const [source, expected] of [
    ['', ''], [authored, authored], ['<p>A</p><p>B</p>', '<p>A</p><p>B</p>'],
    ['<div style="margin-top: 15px"><p>Text</p></div>', '<p>Text</p>'],
    ['<div style="margin:15px auto"><p>Text</p></div>', '<p>Text</p>']
  ]) {
    const raw = `<html><body><div class="content-html-source">${source}</div>
      <div class="bg-content-site">Catalog</div>
      <div class="content-html-source"><p>Bottom</p></div></body></html>`;
    const { shell, content } = categoryParts(raw);
    checkShell(shell, source);
    assert.deepEqual(content, { top: expected, bottom: '<p>Bottom</p>' });
    assert.equal(load(shell)('.bg-content-site').text(), 'Catalog');
  }
});

test('all registered categories keep both CMS wrappers and the catalog outside exports', async () => {
  const pages = (await json('data/pages.json')).filter(p => p.type === 'category');
  assert.ok(pages.length);
  for (const { id, shell = 'layout/category.html' } of pages) {
    checkShell(await read(shell), id);
    const { slots, content } = await getResource('categories', id);
    assert.deepEqual(slots, ['top', 'bottom'], id);
    for (const slot of slots) {
      const label = id + '/' + slot;
      const html = indentHtml(await exportCode(content[slot]));
      assert.doesNotMatch(html, /<!-- CB:(TOP|BOTTOM) -->/, label);
      const $ = load(html, {}, false);
      assert.equal($('.content-html-source, .bg-content-site, .calculation-container').length, 0, label);
      assert.equal($.root().children('div[style="margin: 15px auto"], div[style="margin-top: 15px"]').length, 0, label);
    }
  }
});
