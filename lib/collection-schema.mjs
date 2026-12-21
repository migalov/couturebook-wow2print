import {watchFile, unwatchFile} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {load} from 'cheerio';
import {ROOT,read,json,saveResource,writeCategoryExport} from './project.mjs';

const widget='widgets/local-product-card-data/source.html';
const products='data/products.json';
const marker=/<script\b[^>]*\bdata-cb-collection\b[^>]*>([\s\S]*?)<\/script>/i;
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();

export function updateSchema(top,rows,labels={}){
  const match=top.match(marker);
  if(!match)return top;
  const graph=JSON.parse(match[1]);
  const nodes=graph['@graph'];
  const list=nodes.find(x=>x['@type']==='ItemList');
  const base=new URL(nodes.find(x=>x['@type']==='CollectionPage').url);
  const idea=match[0].includes('data-cb-idea-schema');
  const normalize=idea?value=>String(value??'').replace(/[ \t\r\n]+/g,' ').trim():clean;
  const old=new Map(list.itemListElement.map(x=>[x.item.url,x.item]));
  const seen=new Set();
  const prefix=list.name.split(' | ').at(-1);
  list.itemListElement=rows.map((row,i)=>{
    const url=new URL(row.url,base);
    const price=clean(row.price).replace(/\s/g,'').replace(',','.');
    if(url.origin!==base.origin||!url.pathname.startsWith('/produkciya/')||seen.has(url.href)||
      !/^\d+(\.\d{1,2})?$/.test(price)||Number(price)<=0)throw Error('Некорректная карточка или цена '+url.href);
    seen.add(url.href);
    const prior=old.get(url.href);
    const info=labels[url.pathname]||row;
    const name=info.shortTitle&&idea?normalize([info.collectionLabel,info.shortTitle].filter(Boolean).join(' — ')):info.shortTitle?prefix+' '+clean(info.shortTitle):normalize(row.title);
    const description=[info.description||row.title,row.parameters].map(normalize).filter(Boolean).join(', ').replace(/ I /g,', ');
    const item=prior?{...prior}:{'@type':'Product',url:url.href,brand:{'@type':'Brand',name:'COUTURE BOOK'}};
    // Keep the supplied editorial names and descriptions for Status.
    if(!prior||prefix!=='Status')Object.assign(item,{name,description});
    if(!item.name||!item.description)throw Error('Нет описания '+url.href);
    item.offers={'@type':'AggregateOffer',priceCurrency:'RUB',lowPrice:String(Number(price))};
    return {'@type':'ListItem',position:i+1,item};
  });
  list.numberOfItems=rows.length;
  const text=JSON.stringify(graph,null,'\t').replaceAll('<','\\u003c');
  return top.replace(marker,()=>match[0].replace(match[1],()=>'\n'+text+'\n'));
}

async function ideaSource(page){
  const bottom='pages/'+page.id+'/bottom.html';
  const tabs=load(await read(bottom))('.cb-idea-tabs');
  const hash=tabs.find('[data-hash]').first().attr('data-hash');
  if(!hash)return bottom;
  const entry=(await json('data/widgets.json')).find(w=>w.hash===hash&&w.type==='cms-catalog');
  if(!entry)throw Error('Нет виджета каталога '+page.id);
  return 'widgets/'+entry.id+'/source.html';
}

function ideaTemplate(page,top){
  const $=load(top);
  $('br').replaceWith(' ');
  const url=new URL(page.url,'https://couturebook.ru').href;
  const name='Фотокниги — '+page.title.split(' · ').at(-1).replace(/^(Для|Про) /,'$1 ');
  const description=$('.cb-ui-hero__description').toArray().map(el=>$(el).text().trim()).join(' ')||$('h1').first().text().trim();
  const graph={'@context':'https://schema.org','@graph':[
    {'@type':'CollectionPage','@id':url+'#webpage',url,name,description:description.replace(/[ \t\r\n]+/g,' '),inLanguage:'ru',
      isPartOf:{'@id':'https://couturebook.ru/#website'},publisher:{'@id':'https://couturebook.ru/#organization'},
      mainEntity:{'@id':url+'#products'}},
    {'@type':'ItemList','@id':url+'#products',name,itemListElement:[]}
  ]};
  return '<script type="application/ld+json" data-cb-collection data-cb-idea-schema>'+JSON.stringify(graph)+'</script>\n'+top.replace(marker,'').trimStart();
}

const modified=async file=>(await stat(path.join(ROOT,file))).mtimeMs;
export async function refreshSchema(page,top){
  const {id,shell='layout/category.html'}=page;
  const idea=page.categoryGroup==='ideas';
  const topics=idea&&top.includes('data-idea-topics');
  if(idea)top=ideaTemplate(page,top);
  if(!marker.test(top))return top;
  const labels=JSON.parse(load(await read(widget))('#cb-card-products').text());
  let rows;
  if(id==='status-collection' && await modified(products)>await modified(shell)){
    rows=(await json(products)).filter(p=>p.collection==='status-status');
  }else{
    const $=load(await read(topics?await ideaSource(page):shell));
    if(idea)$('br').replaceWith(' ');
    const grid=$('.bg-content-site .widget-products').first();
    const cards=topics?$('.catalog-rows .category-block'):grid.find('.widget-products__item');
    if(!cards.length)throw Error('Нет каталога '+id);
    rows=cards.toArray().map(el=>{
      const card=$(el);
      return {url:card.find('a[href*="/produkciya/"]').first().attr('href'),
        title:card.find('.category-title').first().text(),price:card.find('.price').first().text(),
        parameters:card.find('.additional-description').first().text()};
    });
  }
  if(topics){
    const paths=new Set();
    rows=rows.filter(row=>{
      const key=new URL(row.url,'https://couturebook.ru').pathname;
      if(paths.has(key))return false;
      paths.add(key);
      row.url=key;
      return true;
    });
  }
  return updateSchema(top,rows,labels);
}

async function rebuild(page){
  const {id}=page;
  const top=await read('pages/'+id+'/top.html');
  if(page.categoryGroup!=='ideas'&&!marker.test(top))return;
  const next=await refreshSchema(page,top);
  if(next!==top){
    if(await read('pages/'+id+'/top.html')!==top)throw Error('Страница изменилась '+id);
    await saveResource('categories',id,'top',next);
  }
  const output=await read('output/categories/'+id+'/top.html').catch(e=>{
    if(e.code!=='ENOENT')throw e;
    return '';
  });
  if(next!==top || output.match(marker)?.[1]!==next.match(marker)[1])
    await writeCategoryExport(id,'top',next);
}

export async function syncCollections(watch=false){
  const pages=(await json('data/pages.json')).filter(p=>p.type==='category'&&(p.categoryGroup==='ideas'||/^Коллекция /.test(p.title)));
  let queue=Promise.resolve();
  const run=page=>queue=queue.catch(()=>{}).then(()=>rebuild(page));
  const stop=[];
  for(const page of pages){
    if(watch){
      const files=[widget,page.shell||'layout/category.html'];
      if(page.categoryGroup==='ideas'&&(await read('pages/'+page.id+'/top.html')).includes('data-idea-topics')){
        files.push(...new Set(['pages/'+page.id+'/bottom.html',await ideaSource(page)]));
      }
      if(page.id==='status-collection')files.push(products);
      for(const file of files){
        const target=path.join(ROOT,file);
        const listener=()=>run(page).catch(console.error);
        watchFile(target,{interval:1200,persistent:false},listener);
        stop.push(()=>unwatchFile(target,listener));
      }
    }
    await run(page).catch(error=>{if(!watch)throw error;console.error(page.id,error)});
  }
  return ()=>stop.forEach(fn=>fn());
}

