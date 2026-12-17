import {load} from 'cheerio';
import {randomUUID} from 'node:crypto';
import {read,json,widgetInsertion} from './project.mjs';

export const clean = text => text.replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/[ \r\n\t]+/g,' ')
  .replace(/(^|[\s])(и|а|но|или|либо|в|во|к|ко|с|со|у|на|для|по|от|до|без|из|не|ни|под|за|о|об|при|через|над|перед) (?=\S|$)/giu,'$1$2\u00a0');

export function headingHtml(value='') {
  if(typeof value!=='string'||value.length>500) throw Error('Заголовок должен быть до 500 символов');
  const $=load(value.trim(),{},false);
  if($('*').toArray().some(el=>el.name!=='em'||Object.keys(el.attribs).length)) {
    throw Error('В заголовке разрешены только текст, <em> без атрибутов и HTML-сущности');
  }
  if(!$.root().text().trim()) return '';
  $.root().find('*').addBack().contents().each((_,node)=>{
    if(node.type==='comment') $(node).remove();
    if(node.type==='text') node.data=clean(node.data);
  });
  return $.html();
}

export async function recommendationCatalog(existingId) {
  const $=load('',{},false);
  const products=new Map();
  function add(card, category) {
    const title=card.find('a.category-title').first();
    const path=title.attr('href');
    if(!path) return;
    const caption=title.clone();
    caption.find('br').replaceWith(' ');
    const name=clean(caption.text().trim());
    const image=card.find('.widget-products__item-image').first();
    if(!image.length){
      const img=card.find('img').first();
      // Keep the original CMS card when only a tab label or order changes.
      const existing=products.get(path);
      products.set(path,{path,name,image:img.attr('src')||img.attr('data-src'),
        category:existing?.category,imported:!existing?.category,html:$.html(card)});
      return;
    }
    if(products.has(path)) return;
    const link=image.children('a').first().removeAttr('id');
    const price=card.find('.product-min-price-container').first();
    const button=card.find('.widget-products__button-wrapper').first();
    const row=$('<div class="widget-products__item category-block d-flex flex-column justify-content-between"><div><div class="widget-products__item-image"></div><h3></h3></div></div>');
    row.find('.widget-products__item-image').append(image.find('.product-tags').first(),link);
    row.find('h3').append(title.text(name)).after(price);
    row.append(button);
    row.find('script,style').remove();
    row.find('*').contents().each((_,n)=>{
      if(n.type==='text') n.data=clean(n.data).replace(/^ +| +$/g,'');
    });
    price.children('.price').before(' ');
    products.set(path,{path,name,image:link.find('img').attr('src'),html:$.html(row),category,imported:!category});
  }
  for(const category of ['fotoknigi','photocards']){
    const source=load(await read('imports/'+category+'/source.html'));
    source('.bg-content-site .widget-products__items .category-block').each((_,el)=>add(source(el),category));
  }
  // Retain items from an imported widget even when absent from the book catalog.
  if(existingId){
    const widget=(await json('data/widgets.json')).find(w=>w.id===existingId && ['cms-products','cms-catalog'].includes(w.type));
    if(!widget) throw Error('Подборка не найдена');
    const source=load(await read('widgets/'+widget.id+'/source.html'));
    source('.widget-products__item, .catalog-rows .category-block').each((_,el)=>add(source(el)));
  }
  return products;
}

function productRows(paths,catalog) {
  if(!Array.isArray(paths)||!paths.length||new Set(paths).size!==paths.length||paths.some(path=>!catalog.has(path)))
    throw Error('Выберите товары из каталога без повторов');
  return paths.map(path=>catalog.get(path).html).join('\n');
}

export async function selectionHtml({paths,heading,id}) {
  const catalog=await recommendationCatalog(id);
  const title=headingHtml(heading);
  return (title?'<h2 class="widget-products-title widget-title h2">'+title+'</h2>\n':'')+
    '<div class="widget-products__items">\n'+productRows(paths,catalog)+'\n</div>';
}

export async function recommendationSource(data) {
  const tabs=data.type==='cms-catalog';
  const items=tabs?await tabbedSelection(data):'<div class="widget-products">'+await selectionHtml(data)+'</div>';
  const scope='cb-products-'+randomUUID();
  const asset=async ext=>{
    const source=tabs?await catalogAsset(ext):await read('output/widgets/products-505/widget.'+ext);
    return source.replaceAll('.site-widget-instance[data-widget-id="'+(tabs?'515':'505')+'"]','.site-widget-instance.'+scope);
  };
  const dictionary=(await json('data/widgets.json')).find(w=>w.id==='local-product-card-data');
  if(!dictionary?.hash) throw Error('Не найден общий справочник карточек');
  return [
    widgetInsertion(dictionary),
    '<div class="site-widget-instance site-widget-no-default-style '+scope+'"><div class="container container-widget">',
    items,'</div></div>',
    '<style data-cb-widget-reset>.'+scope+' *, .'+scope+' *::before, .'+scope+' *::after{all:revert;box-sizing:border-box}</style>',
    '<script type="application/json" data-cb-widget-settings data-disable-scripts="true">{}</script>',
    '<style data-cb-widget-css>'+await asset('css')+'</style>',
    '<script data-cb-widget-js>'+await asset('js')+'</script>'
  ].join('\n');
}

export async function tabbedSelection({tabs,heading,id}) {
  if(!Array.isArray(tabs)||!tabs.length) throw Error('Добавьте вкладку');
  const catalog=await recommendationCatalog(id);
  const title=headingHtml(heading);
  const $=load('<div class="catalog_product"><ul class="filter-tags"></ul></div>',{},false);
  if(title) $('.catalog_product').before($('<h2 class="gallery-widget-title widget-title h2"></h2>').html(title));
  tabs.forEach(({name,paths,url},index)=>{
    if(typeof name!=='string'||!name.trim()||name.length>100) throw Error('Укажите название каждой вкладки');
    const label=clean(name.trim());
    const tab=$('<a class="catalog-link"></a>').text(label);
    const panel=$('<div class="catalog-rows"><div class="row"></div></div>');
    for(const node of [tab,panel]) node.attr('data-category','local-'+index).toggleClass('active',index===0);
    $('.filter-tags').append($('<li class="filter-tag"></li>').append(tab));
    panel.children().html(productRows(paths,catalog)).children().wrap('<div></div>');
    if(url){
      if(typeof url!=='string'||!/^\/(?!\/)[^\s\\]*$/.test(url)) throw Error('Укажите путь раздела от корня сайта');
      panel.append($('<div class="catalog_product_show_all_products"></div>').append($('<a></a>').attr('href',url).text('Посмотреть все — '+label)));
    }
    $('.catalog_product').append(panel);
  });
  return $.html();
}

export async function catalogAsset(ext) {
  const shared=(await read('output/widgets/products-505/widget.'+ext))
    .replaceAll('.site-widget-instance[data-widget-id="505"] .widget-products','.site-widget-instance[data-widget-id="515"] .container-widget')
    .replaceAll('.widget-products-title','.gallery-widget-title')
    .replaceAll('.card-image',':is(.card-image,.category-block-images)')
    .replaceAll("querySelectorAll('.widget-products__item')","querySelectorAll('.category-block')");
  return shared+'\n'+await read('public/catalog-tabs.'+ext);
}
