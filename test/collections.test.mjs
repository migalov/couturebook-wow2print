import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {load} from 'cheerio';
import {read,previewPage,exportCode} from '../lib/project.mjs';

const categories = [
  ['status-collection',13], ['kollekciya-klassika',13], ['heritage-collection',5],
  ['kollekciya-light',13], ['kollekciya-minimalizm',9], ['premium-collection',7], ['photocards',12]
];
const runtime = (await read('public/cb-native-catalog.js')).trim().replaceAll('\r','');

for (const [id,count] of categories) {
  test(id + ' retains CMS products and exports a single portable catalog', async () => {
    const [top,bottom,preview] = await Promise.all([
      read(`pages/${id}/top.html`),read(`pages/${id}/bottom.html`),previewPage('categories',id)
    ]);
    const $ = load(preview);
    assert.equal($('.bg-content-site .category-block').length,count);
    assert.equal($('[data-cb-native-catalog]').attr('data-cb-category-id'),id);
    assert.equal($('.cb-collection-hero h1').length,1);
    const exp = await exportCode(top);
    const head = load(exp);
    assert.equal($('#cb-card-products').length,1);
    const productWidget = '.widget-container[data-hash="07df6e7af1f1f60ee5041f8ef141fc0f"]';
    assert.equal(head(productWidget).length,1);
    assert.equal(JSON.parse(head('#cb-status-product-data,#cb-collection-catalog-settings').text()).products,undefined);
    const portableTop = load(await read(`output/categories/${id}/top.html`));
    assert.equal(portableTop('#cb-card-products,[data-local-widget]').length,0);
    assert.equal(portableTop(productWidget).length,1);
    assert.doesNotMatch(exp,/\/api\/category-catalog|local-preview\.js/);
    assert.equal(head('script[data-cb-native-catalog-runtime]').length,1);
    const script = head('script[data-cb-native-catalog-runtime]');
    const scriptPath = script.attr('src').split('?')[0];
    assert.match(script.attr('src'),/^\/js\/cb-native-catalog\.js\?v=[a-f0-9]{12}$/);
    assert.equal($('script[data-cb-native-catalog-runtime]').attr('src'),script.attr('src'));
    assert.equal((await read('public'+scriptPath)).trim().replaceAll('\r',''),runtime);
    assert.equal((await read('output/categories'+scriptPath)).trim().replaceAll('\r',''),runtime);
    const controls = load(head('template[data-controls]').html());
    assert.equal(controls('.cb-catalog-sort option').length,id === 'photocards' ? 5 : 7);
    const styleLink = head('link[data-cb-collection-css]').attr('href');
    const styles = styleLink ? await read('public'+styleLink.split('?')[0]) : head('[data-cb-catalog-design]').text();
    assert.match(styles,/\.cb-native-catalog__toolbar \.cb-sort-panel/);
    assert.doesNotMatch(exp,/\/css\/collection\.min\.css/);
    assert.match(bottom,/data-b24-form/);
    if (id === 'photocards') {
      assert.equal($('.cb-collection-inline-catalog .category-block').length,4);
      assert.equal($('script[data-cb-photocards-catalog]').length,1);
      assert.match($('script[data-cb-photocards-catalog]').text(),/hiddenProductUrlFragments/);
      return;
    }
    assert.match(styleLink,/^\/css\/cb-collections\.css\?v=[a-f0-9]{12}$/);
    assert.equal(head('.category-block').length,0);
    assert.equal($('.cb-collection-gallery img').length,4);
    for (const n of $('.cb-collection-gallery img,.cb-collection-hero img').toArray()) {
      const src = $(n).attr('src');
      if (src.startsWith('/assets/collections/')) await fs.access('public'+src);
    }
    assert.ok($('.cb-collection-service tbody tr').length >= 2);
    assert.equal($('.cb-status[data-cb-collection-id="'+id+'"]').length,2);
    const related = $('.cb-status-related');
    assert.equal(related.find('.category-block').length,4);
    assert.equal(related.find('script,style,.tags-block,.cb-catalog-controls,[data-cb-native-catalog]').length,0);
    const products = JSON.parse($('#cb-card-products').text());
    related.find('.category-title').each((_,a) => {
      const item = products[new URL($(a).attr('href'),'https://couturebook.ru').pathname];
      assert.ok(item?.collectionLabel && item.shortTitle && item.description);
    });
  });
}
