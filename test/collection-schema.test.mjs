import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {updateSchema} from '../lib/collection-schema.mjs';
import {read,json} from '../lib/project.mjs';

const list=html=>JSON.parse(load(html)('[data-cb-collection]').text())['@graph'][1];
test('collection price, addition, removal and invalid input',async()=>{
  const top=await read('pages/status-collection/top.html');
  const first=list(top).itemListElement[0].item;
  const row={url:first.url,price:'8 999.00'};
  const extra={url:'/produkciya/example',title:'Example </script>',price:'990'};
  const next=updateSchema(top,[row,extra]);
  const result=list(next);
  assert.equal(result.numberOfItems,2);
  assert.equal(result.itemListElement[0].item.offers.lowPrice,'8999');
  assert.equal(result.itemListElement[0].item.name,first.name);
  assert.equal(result.itemListElement[1].item.name,extra.title);
  assert.equal(list(updateSchema(next,[extra])).itemListElement[0].position,1);
  assert.throws(()=>updateSchema(top,[row,row]));
  assert.throws(()=>updateSchema(top,[{...row,price:''}]));
});
test('all collection exports match local JSON-LD',async()=>{
  for(const p of await json('data/pages.json')){
    if(p.type!=='category'||!p.title.startsWith('Коллекция '))continue;
    const local=list(await read('pages/'+p.id+'/top.html'));
    assert.equal(local.numberOfItems,local.itemListElement.length);
    assert.deepEqual(list(await read('output/categories/'+p.id+'/top.html')),local);
  }
});

test('idea exports contain unique products and rebuild consistently',async()=>{
  const {refreshSchema}=await import('../lib/collection-schema.mjs');
  const pages=(await json('data/pages.json')).filter(p=>p.categoryGroup==='ideas');
  for(const page of pages){
    const top=await read('pages/'+page.id+'/top.html');
    assert.equal(await refreshSchema(page,top)===top,true,page.id);
    const exported=load(await read('output/categories/'+page.id+'/top.html'))('[data-cb-idea-schema]');
    assert.equal(exported.length,1);
    const [meta,items]=JSON.parse(exported.text())['@graph'];
    assert.equal(meta.url,'https://couturebook.ru'+page.url);
    assert.deepEqual(items,list(top));
    assert.ok(items.numberOfItems>0);
    assert.equal(new Set(items.itemListElement.map(x=>x.item.url)).size,items.numberOfItems);
  }
});
