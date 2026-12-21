import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {updateCatalogProducts} from '../public/catalog-settings.js';
import {recommendationCatalog,selectionHtml} from '../lib/recommendations.mjs';
import {read,exportCode} from '../lib/project.mjs';

test('additional catalog cards survive export and can be replaced or removed',async()=>{
  const paths=[...(await recommendationCatalog()).keys()].slice(0,2);
  const source=await read('pages/status-collection/top.html');
  const version='123456789abc';
  const draft=updateCatalogProducts(source,await selectionHtml({paths}),version);
  const exported=load(await exportCode(draft));
  const links=doc=>load(doc('template[data-cb-extra-products]').html())('a.category-title');
  assert.deepEqual(links(exported).toArray().map(a=>a.attribs.href),paths);
  assert.equal(exported('.widget-container[data-hash="305309b97aca9ff1f3e3441b5732e555"]').length,1);
  assert.equal(exported('[data-cb-native-catalog-runtime]').length,0);
  const changed=updateCatalogProducts(draft,await selectionHtml({paths:paths.slice(1)}),version);
  assert.equal(links(load(changed)).length,1);
  const removed=updateCatalogProducts(changed,'',version);
  assert.equal(load(removed)('template[data-cb-extra-products]').length,0);
  assert.equal(load(removed)('#cb-status-product-data').text(),load(source)('#cb-status-product-data').text());
});
