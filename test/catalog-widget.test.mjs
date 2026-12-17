import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {read,json,exportCode} from '../lib/project.mjs';
import {catalogAsset,recommendationSource,tabbedSelection} from '../lib/recommendations.mjs';

test('515 preserves native tabs and product links with isolated CMS assets',async()=>{
  const widget=(await json('data/widgets.json')).find(w=>w.cmsId==='515');
  assert.equal(widget.type,'cms-catalog');
  assert.equal(widget.hash,null);
  const $=load(await read('widgets/'+widget.id+'/source.html'));
  const example=load(await read('imports/test-widget/515-heading.html'));
  const heading=example('.site-widget-instance-515 .gallery-widget-title').text().trim();
  assert.ok(heading);
  assert.equal($('.gallery-widget-title + .catalog_product').prev().text(),heading);
  const links=doc=>doc('.site-widget-instance-515 .category-title').map((_,a)=>doc(a).attr('href')).get();
  for(const mode of ['desktop','mobile']){
    const raw=load(await read('imports/test-widget/515-'+mode+'.html'));
    assert.deepEqual(links($),links(raw));
    assert.equal(links(raw).length,16);
  }
  assert.equal($('.catalog-link').length,4);
  assert.equal($('.catalog-rows.active').length,1);
  assert.equal($('.site-widget-instance-515 script:not([type="application/x-cb-disabled"])').length,0);
  for(const ext of ['css','js']){
    const asset=await catalogAsset(ext);
    assert.equal(asset.replaceAll('\r',''),(await read('output/widgets/catalog-515/widget.'+ext)).replaceAll('\r',''));
    assert.ok(asset.includes('[data-widget-id="515"]'));
    assert.ok(!asset.includes('[data-widget-id="505"]'));
  }
});

test('local catalog supports repeated products across tabs and validates each selection',async()=>{
  const paths=['/produkciya/kshs-travel','/produkciya/cbk-mini-6'];
  const tabs=[{name:'Друзьям и близким',paths,url:'/druz-yam-i-blizkim'},{name:'Себе',paths:[paths[0]]}];
  const html=await recommendationSource({type:'cms-catalog',heading:'Для <em>семьи</em>',tabs});
  const $=load(await exportCode(html));
  assert.equal($('.catalog-link.active').text(),'Друзьям и близким');
  assert.deepEqual($('.category-title').map((_,a)=>$(a).attr('href')).get(),[...paths,paths[0]]);
  assert.equal($('.catalog_product_show_all_products a').attr('href'),tabs[0].url);
  assert.equal($('.gallery-widget-title em').text(),'семьи');
  assert.equal($('h2.gallery-widget-title.widget-title.h2 + .catalog_product').length,1);
  assert.equal(load(await tabbedSelection({tabs,heading:'  '}))('.gallery-widget-title').length,0);
  assert.ok(!html.includes('data-widget-id="515"'));
  for(const tab of [{paths:[]},{paths:[paths[0],paths[0]]},{url:'//example.com'},{name:' '}])
    await assert.rejects(tabbedSelection({tabs:[{...tabs[0],...tab}]}));
});
