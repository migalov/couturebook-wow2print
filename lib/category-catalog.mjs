import fs from 'node:fs/promises';import{load}from'cheerio';import{categorySource}from'./category-import.mjs';import{json,ROOT,rewriteAssets}from'./project.mjs';import path from'node:path';
// Local preview only. Never exported to wow2print; the published page uses native CMS AJAX.
export async function categoryCatalog(id,tags){
  const page=(await json('data/pages.json')).find(p=>p.id===id&&p.type==='category');
  if(!page)throw Error('Категория не найдена');
  if(!/^[a-z0-9;-]{0,2000}$/.test(tags))throw Error('Некорректные фильтры');
  const url=new URL(page.source);url.searchParams.set('tags',tags);
  const {html}=await categorySource(url.href);
  const $=load(html),widget=$('.bg-content-site .widget-products').first();
  if(!widget.length)throw Error('CMS не вернула каталог');
  await fs.mkdir(path.join(ROOT,'data/catalog-snapshots',id),{recursive:true});
  await fs.writeFile(path.join(ROOT,'data/catalog-snapshots',id,'latest.html'),html);
  widget.find('script,style').remove();
  return {html:await rewriteAssets(widget.html()),source:url.href};
}
