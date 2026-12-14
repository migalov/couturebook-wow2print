import {load} from 'cheerio';
import {randomUUID} from 'node:crypto';
import {read,json,widgetInsertion} from './project.mjs';

const clean = text => text.replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/[ \r\n\t]+/g,' ')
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
    if(!path || products.has(path)) return;
    const image=card.find('.widget-products__item-image').first();
    const link=image.children('a').first().removeAttr('id');
    const name=clean(title.text().trim());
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
    const widget=(await json('data/widgets.json')).find(w=>w.id===existingId && w.type==='cms-products');
    if(!widget) throw Error('Подборка не найдена');
    const source=load(await read('widgets/'+widget.id+'/source.html'));
    source('.widget-products__item').each((_,el)=>add(source(el)));
  }
  return products;
}

export async function selectionHtml({paths,heading,id}) {
  const catalog=await recommendationCatalog(id);
  if(!Array.isArray(paths)||!paths.length||new Set(paths).size!==paths.length||paths.some(path=>!catalog.has(path)))
    throw Error('Выберите товары из каталога без повторов');
  const title=headingHtml(heading);
  return (title?'<h2 class="widget-products-title widget-title h2">'+title+'</h2>\n':'')+
    '<div class="widget-products__items">\n'+paths.map(path=>catalog.get(path).html).join('\n')+'\n</div>';
}

export async function recommendationSource({paths,heading}) {
  const items=await selectionHtml({paths,heading});
  const scope='cb-products-'+randomUUID();
  const asset=async ext=>(await read('output/widgets/products-505/widget.'+ext))
    .replaceAll('.site-widget-instance[data-widget-id="505"]','.site-widget-instance.'+scope);
  const dictionary=(await json('data/widgets.json')).find(w=>w.id==='local-product-card-data');
  if(!dictionary?.hash) throw Error('Не найден общий справочник карточек');
  return [
    widgetInsertion(dictionary),
    '<div class="site-widget-instance site-widget-no-default-style '+scope+'"><div class="container container-widget"><div class="widget-products">',
    items,'</div></div></div>',
    '<style data-cb-widget-reset>.'+scope+' *, .'+scope+' *::before, .'+scope+' *::after{all:revert;box-sizing:border-box}</style>',
    '<script type="application/json" data-cb-widget-settings data-disable-scripts="true">{}</script>',
    '<style data-cb-widget-css>'+await asset('css')+'</style>',
    '<script data-cb-widget-js>'+await asset('js')+'</script>'
  ].join('\n');
}
