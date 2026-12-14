import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {read,json} from '../lib/project.mjs';

test('CMS products use separate custom assets and shared product data', async () => {
  const widget=(await json('data/widgets.json')).find(w=>w.cmsId==='505');
  assert.equal(widget.type,'cms-products');
  assert.equal(widget.hash,null);
  const $=load(await read('widgets/'+widget.id+'/source.html'));
  for(const type of ['css','js']){
    const asset=await read('output/widgets/products-505/widget.'+type);
    assert.equal($('[data-cb-widget-'+type+']').text().replaceAll('\r',''),asset.replaceAll('\r',''));
    assert.ok(asset.includes('[data-widget-id="505"]'));
  }
  const data=load(await read('widgets/local-product-card-data/source.html'));
  const products=JSON.parse(data('#cb-card-products').text());
  for(const mode of ['desktop','mobile']){
    const page=load(await read('imports/heritage-test/'+mode+'.html'));
    const root=page('.site-widget-instance-505');
    const cards=root.find(mode==='desktop'?'.widget-products__items .category-block':'.slider-inner .category-block');
    assert.equal(cards.length,4);
    cards.each((i,card)=>{
      const href=page(card).find('.widget-products__item-image a').attr('href');
      assert.equal(page(card).find('.category-title').attr('href'),mode==='desktop'?href:undefined);
      assert.equal($('.site-widget-instance-505 .category-title').eq(i).attr('href'),href);
      for(const field of ['shortTitle','description','collectionLabel']) assert.ok(products[href][field]);
    });
  }
});

import {headingHtml,recommendationCatalog,recommendationSource,selectionHtml} from '../lib/recommendations.mjs';
import {exportCode} from '../lib/project.mjs';

test('recommendations generate isolated widgets from both original catalogs', async()=>{
  const catalog=await recommendationCatalog();
  const all=[];
  for(const category of ['fotoknigi','photocards']){
    const raw=load(await read('imports/'+category+'/source.html'));
    const paths=raw('.bg-content-site .widget-products__items .category-title').map((_,a)=>raw(a).attr('href')).get();
    assert.ok(paths.length);
    for(const path of paths) assert.equal(catalog.get(path).category,category);
    all.push(...paths);
  }
  assert.deepEqual([...catalog.keys()],all);
  const paths=[all.at(-1),all[0]];
  const source=await recommendationSource({paths,heading:'Для <em>подарка</em>&nbsp;сегодня'});
  const $=load(await exportCode(source));
  assert.equal($('.widget-products-title').html(),'Для&nbsp;<em>подарка</em>&nbsp;сегодня');
  assert.deepEqual($('.category-title').map((_,a)=>$(a).attr('href')).get(),paths);
  assert.equal($('.widget-products__item-image img').length,2);
  assert.equal($('.price').length,2);
  assert.equal($('.site-widget-instance [id],.category-block script,.category-block style').length,0);
  assert.equal($('.widget-container[data-hash="07df6e7af1f1f60ee5041f8ef141fc0f"]').length,1);
  const scope=$('.site-widget-instance').attr('class').split(' ').at(-1);
  for(const field of ['css','js'])assert.ok($('[data-cb-widget-'+field+']').text().includes(scope));
  assert.ok(!source.includes('data-widget-id="505"'));
  assert.ok(!(await selectionHtml({paths})).includes('widget-products-title'));
  await assert.rejects(selectionHtml({paths:[paths[0],paths[0]]}));
  await assert.rejects(selectionHtml({paths:['/']}));
  assert.throws(()=>headingHtml('<em onclick="x()">A</em>'));
  assert.throws(()=>headingHtml('<script>1</script>'));
  assert.equal(headingHtml('  '),'');
});

test('Heritage uses one widget and keeps the page kicker when exporting a snapshot',async()=>{
  const html=await read('pages/heritage-collection/bottom.html');
  const source=load(html,{},false);
  const ref=source('.cb-status-related > .widget-container[data-local-widget]');
  assert.equal(ref.length,1);
  assert.equal(source('.cb-status-related .category-block').length,0);
  const id=ref.attr('data-local-widget');
  assert.equal(source('[data-local-widget="'+id+'"]').length,1);
  const widget=load(await read('widgets/'+id+'/source.html'));
  const $=load(await exportCode(html));
  const section=$('.cb-status-related');
  assert.equal(section.length,1);
  assert.equal(section.find('header .cb-collection-kicker').text(),'Ваш список желаний');
  assert.equal(section.find('header h2').html(),widget('.widget-products-title').html());
  assert.equal(section.find('.widget-products-title,[data-local-widget],.widget-container,script,style').length,0);
  const urls=cards=>cards.find('a.category-title').toArray().map(a=>a.attribs.href);
  assert.deepEqual(urls(section.find('.cb-native-catalog__grid')),urls(widget('.widget-products__items')));
  ref.attr('data-cb-cms-hash','505');
  await assert.rejects(exportCode(source.html()),/хэш/);
});
