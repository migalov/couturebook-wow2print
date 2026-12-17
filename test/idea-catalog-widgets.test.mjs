import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {read,json,previewPage,exportCode} from '../lib/project.mjs';

const catalogs={
  travel:['255f74a3f0c28eb87cc2b865677554c7','Каталог Путешествия'],
  family:['ec9a4dfa1419bfe14a2fabe8d161e0df','Каталог Семья'],
  love:['ae4a6277df88260f2d75c74a393f1935','Каталог Про любовь'],
  svadba:['ca938171af8857ae32a3a0cc6dd37400','Свадебная коллекция'],
  pregnancy:['722775c77669ff0c1b36041834d017e4','Каталог Беременность'],
  kids:['f8d01b7c31fdad0c62e84f07688c1dce','Каталог Детство']
};

function selections($){
  const href=node=>new URL(node.attr('href'),'https://couturebook.ru').href;
  const text=node=>node.text().replace(/\s+/g,' ').trim();
  return $('.catalog_product .catalog-link').toArray().map(link=>{
    const category=$(link).attr('data-category');
    const panel=$('.catalog-rows').filter((_,el)=>$(el).attr('data-category')===category);
    const cards=panel.find('.category-block').toArray().map(card=>({
      path:href($(card).find('a.category-title')),
      price:text($(card).find('.price')),
      images:$(card).find('img').map((_,img)=>img.attribs['data-src']||img.attribs.src).get()
    }));
    return {category,label:text($(link)),url:href(panel.find('.catalog_product_show_all_products a')),cards};
  });
}

test('Idea pages use the supplied CMS insertions and preserve remote tab selections',async()=>{
  const widgets=await json('data/widgets.json');
  for(const [id,[hash,title]] of Object.entries(catalogs)){
    const matches=widgets.filter(w=>w.hash===hash);
    assert.equal(matches.length,1,id);
    assert.equal(matches[0].type,'cms-catalog');
    assert.equal(matches[0].cmsId,null);
    const insertion='<div class="widget-container" data-hash="'+hash+'">'+title+'</div>';
    const bottom=await read('pages/'+id+'/bottom.html');
    for(const html of [bottom,await exportCode(bottom),await read('output/categories/'+id+'/bottom.html'),await read('output/ideas/'+id+'/bottom.html')]){
      assert.equal(html.split(insertion).length,2,id);
      assert.equal(load(html)('.cb-idea-tabs .category-block').length,0,id);
    }
    const original=selections(load(await read('imports/idea-catalogs/'+id+'.html')));
    assert.deepEqual(original.map(t=>t.cards.length),[4,4,4,4]);
    assert.deepEqual(selections(load(await read('widgets/'+matches[0].id+'/source.html'))),original,id);
    const preview=load(await previewPage('categories',id));
    assert.equal(preview('#cb-card-products').length,1,id);
    assert.equal(preview('.cb-idea-tabs script').length,0,id);
    assert.deepEqual(selections(preview),original,id);
  }
});
