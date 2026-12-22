import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCatalogSettings,catalogProductRank,catalogLayout,catalogSettingsFromLayout} from '../public/catalog-settings.js';
import {read,previewPage,exportCode} from '../lib/project.mjs';
import {load} from 'cheerio';
const ids=['status-collection','heritage-collection','premium-collection','kollekciya-klassika','kollekciya-light','kollekciya-minimalizm'];
const promos=['new-year','gift','service'];
const available=[...promos,'stamp','proof'];
test('catalog JSON rejects invalid layouts before applying the draft',()=>{
 for(const value of [null,[],{products:{}},{recommendedOrder:['https://example.com/a']},{recommendedOrder:['/produkciya/a','/produkciya/a']},{promoOrder:['other']},{promoOrder:['gift'],promoAfter:[0,1]},{promoOrder:['gift','gift','service']},{promoAfter:[0,-2,2]},{promoAfter:[1,2]},{promoAfter:[1,2,2.5]}]) {
  assert.throws(()=>validateCatalogSettings(value,promos));
 }
 assert.deepEqual(validateCatalogSettings({recommendedOrder:['/produkciya/a'],promoOrder:['service','gift','new-year'],promoAfter:[12,0,12]},promos).promoAfter,[12,0,12]);
});
for(const id of ids) test(id+' has independent portable JSON using actual CMS paths',async()=>{
 const html=await read('pages/'+id+'/top.html');
 const $=load(html),preview=load(await previewPage('categories',id));
 const settings=validateCatalogSettings(JSON.parse($('#cb-status-product-data').text()),available);
 const paths=new Set(preview('.bg-content-site .widget-products .category-title').toArray().map(a=>new URL(preview(a).attr('href'),'https://couturebook.ru').pathname.replace(/\/$/,'')));
 assert.ok(paths.size>0);
 const products=Array.from(paths,path=>({path}));
 const layout=catalogLayout(products,settings,promoItems);
 const ordered=layout.filter(item=>item.type==='product').map(item=>item.path);
 assert.deepEqual(new Set(ordered),paths);
 if(!settings.recommendedOrder)assert.deepEqual(ordered,[...paths]);
 const selected=settings.promoOrder??promos;
 const rendered=preview('[data-cb-native-catalog] [data-cb-promo-options][hidden] [data-catalog-promo]').map((_,el)=>el.attribs['data-catalog-promo']).get();
 assert.deepEqual(rendered,available);
 const positions=settings.promoAfter??[5,7,11];
 const expected=selected.map((id,i)=>({id,after:Math.min(positions[i],paths.size-1)})).sort((a,b)=>a.after-b.after);
 assert.deepEqual(layout.filter(item=>item.type==='promo').map(({id,after})=>({id,after})),expected);
 assert.deepEqual(JSON.parse(load(await exportCode(html))('#cb-status-product-data').text()),settings);
 assert.deepEqual(JSON.parse(load(await read('output/categories/'+id+'/top.html'))('#cb-status-product-data').text()),settings);
});

const examples=[
 {path:'/produkciya/cbk-mini-2',title:'Фотокнига Azure'},
 {path:'/produkciya/cbk-mini-9',title:'Коллекция Almond'},
 {path:'/produkciya/cbk-mini-20',title:'Фотокнига на Юбилей'},
 {path:'/produkciya/cbk-mini-21',title:'Azure, большой формат'},
 {path:'/produkciya/extra',title:'Другая книга'}
];
const promoItems=promos.map(id=>({id,title:id}));
test('keyword groups, exact slugs and legacy paths use the first matching rule and stable CMS order',()=>{
 const paths=keys=>catalogLayout(examples,{recommendedOrder:keys,promoAfter:[99,99,99]},promoItems).filter(i=>i.type==='product').map(i=>i.path.split('/').pop());
 assert.deepEqual(paths(['aZuRe','юбилей','Almond']),['cbk-mini-2','cbk-mini-21','cbk-mini-20','cbk-mini-9','extra']);
 assert.deepEqual(paths(['cbk-mini-9','cbk-mini-2']),['cbk-mini-9','cbk-mini-2','cbk-mini-20','cbk-mini-21','extra']);
 assert.deepEqual(paths(['/produkciya/cbk-mini-9']),['cbk-mini-9','cbk-mini-2','cbk-mini-20','cbk-mini-21','extra']);
 assert.equal(catalogProductRank({path:'/produkciya/x',title:'Елка для\u00a0дома'},['ёлка для дома']),0);
 assert.equal(catalogProductRank(examples[2],['cbk-mini-2']),Infinity);
 assert.equal(catalogProductRank({path:'/produkciya/z',shortTitle:'Almond'},['almond']),0);
 assert.doesNotThrow(()=>validateCatalogSettings({recommendedOrder:['Azure','Юбилей','Almond'],promoAfter:[-1,0,9]},promos));
});
test('moving mixed cards and promotions round-trips through JSON, including before-first and shared positions',()=>{
 const settings={recommendedOrder:['Azure','Almond'],promoOrder:['service','gift','new-year'],promoAfter:[-1,0,0]};
 let list=catalogLayout(examples,settings,promoItems);
 const key=item=>item.type==='promo'?item.id:item.path;
 assert.equal(list[0].id,'service');
 assert.deepEqual(list.slice(2,4).map(key),['gift','new-year']);
 const last=list.pop();list.splice(0,0,last);
 const json=validateCatalogSettings(catalogSettingsFromLayout(list,settings),promos);
 assert.deepEqual(catalogLayout(examples,json,promoItems).map(key),list.map(key));
});
test('portable runtime embeds the exact editor matching function',async()=>{
 const normalize = text => text.replaceAll('\r\n','\n');
 assert.ok(normalize(await read('public/cb-native-catalog.js')).includes(normalize(catalogProductRank.toString())));
});

test('hidden CMS cards retain their product order without shifting visible promo positions',()=>{
 const result=catalogSettingsFromLayout([{type:'product',path:'/produkciya/hidden',visible:false},{type:'promo',id:'gift'},{type:'product',path:'/produkciya/shown'},{type:'promo',id:'service'}]);
 assert.deepEqual(result.recommendedOrder,['hidden','shown']);
 assert.deepEqual(result.promoAfter,[-1,0]);
});

test('exports keep all editor options and select only requested promotions through JSON',async()=>{
 const source=await read('pages/premium-collection/top.html');
 const raw=load(source)('#cb-status-product-data').text();
 for(const promoOrder of [[],['gift'],['proof','stamp'],available]){
  const settings=validateCatalogSettings({...JSON.parse(raw),promoOrder,promoAfter:promoOrder.map(()=>3)},available);
  const {html}=updateCatalogOrder(source,{id:'cb-status-product-data',textContent:raw},settings);
  const output=load(await exportCode(html));
  assert.deepEqual(JSON.parse(output('#cb-status-product-data').text()).promoOrder,promoOrder);
  assert.deepEqual(output('[data-cb-promo-options] [data-catalog-promo]').map((_,el)=>el.attribs['data-catalog-promo']).get(),available);
  assert.equal(output('[data-cb-native-catalog] aside').length,0);
  assert.deepEqual(catalogLayout(examples,settings,available.map(id=>({id}))).filter(item=>item.type==='promo').map(item=>item.id),promoOrder);
 }
});

import {catalogOrder,catalogSelector,updateCatalogOrder} from '../public/catalog-settings.js';

test('photocards order edits preserve exclusions, presentation and CMS markup',async()=>{
 const source=await read('pages/photocards/top.html');
 const script=load(source)(catalogSelector); const config={id:script.attr("id"),textContent:script.text()};
 const before=JSON.parse(config.textContent);
 const order=validateCatalogSettings(catalogOrder(config),[]);
 assert.equal(order.recommendedOrder.length,12);
 const reversed={recommendedOrder:order.recommendedOrder.slice().reverse()};
 const {html}=updateCatalogOrder(source,config,reversed);
 const saved=JSON.parse(load(html)(catalogSelector).text());
 assert.deepEqual(saved,{...before,...reversed});
 assert.equal(html.replaceAll("\r","").replace(load(html)(catalogSelector).text(),''),source.replaceAll("\r","").replace(config.textContent,''));
});
import {catalogProductHidden,toggleCatalogProduct} from '../public/catalog-settings.js';
test('visibility keeps similar slugs separate and counts visible products for promos',()=>{
 const products=['a','a-2','b'].map(key=>({path:'/produkciya/'+key}));
 const path=products[0].path;
 const hidden=toggleCatalogProduct(path,products,{promoAfter:[0]});
 const layout=catalogLayout(products,hidden,[{id:'gift'}]);
 assert.deepEqual(layout.map(item=>item.visible),[false,true,undefined,true]);
 assert.deepEqual(catalogSettingsFromLayout(layout,hidden).promoAfter,[0]);
 assert.equal(catalogProductHidden(path,toggleCatalogProduct(path,products,hidden)),false);
 const shown=toggleCatalogProduct(path,products,{hiddenProductUrlFragments:['/PRODUKCIYA/A']});
 assert.deepEqual(products.map(p=>catalogProductHidden(p.path,shown)),[false,true,false]);
 assert.throws(()=>validateCatalogSettings({hiddenProductPaths:['']},[]));
});
test('photocards can restore one excluded product and export the other exclusions',async()=>{
 const source=await read('pages/photocards/top.html');
 const script=load(source)(catalogSelector);
 const config={id:script.attr('id'),textContent:script.text()};
 const order=catalogOrder(config);
 const products=order.recommendedOrder.map(slug=>({path:'/produkciya/'+slug.split('/').pop()}));
 const excluded=products.filter(p=>catalogProductHidden(p.path,order));
 assert.equal(excluded.length,4);
 const next=toggleCatalogProduct(excluded[0].path,products,order);
 const saved=JSON.parse(load(updateCatalogOrder(source,config,next).html)(catalogSelector).text());
 assert.deepEqual(excluded.map(p=>catalogProductHidden(p.path,saved)),[false,true,true,true]);
});
