import fs from 'node:fs/promises';
import { setCategoryMarker } from '../lib/category-areas.mjs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { load } from 'cheerio';
import { ROOT, read, json } from '../lib/project.mjs';
import { pageImports, buildImportedUi } from '../lib/imported-ui.mjs';

const site='https://couturebook.ru';
const write=async(name,value)=>{const file=path.join(ROOT,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');};
const exists=name=>fs.access(path.join(ROOT,name)).then(()=>true,()=>false);
const assets=await json('data/assets.json'),failures=[],jobs=new Map();
const allowed=new Set(['couturebook.ru','static0.wow2print.com','code.jquery.com','fonts.googleapis.com','fonts.gstatic.com']);
const isImage=url=>/\.(avif|gif|ico|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(url);
async function cssUrls(css,base){
  for(const match of [...css.matchAll(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi)]){
    if(/^(data:|#)/.test(match[2]))continue;
    const url=new URL(match[2],base).href;
    css=css.split(match[0]).join(`url("${isImage(url)?url:await mirror(url)}")`);
  }
  return css;
}
async function mirror(url){
  if(jobs.has(url))return jobs.get(url);
  if(isImage(url)||!allowed.has(new URL(url).hostname))return url;
  const task=(async()=>{
    const old=assets.assets[url];if(old&&await exists('public'+old.local))return old.local;
    const ext=path.extname(new URL(url).pathname)||'.css';
    const local='/assets/mirror/'+createHash('sha256').update(url).digest('hex').slice(0,20)+ext;
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('HTTP '+response.status);
      let bytes=Buffer.from(await response.arrayBuffer());if(ext==='.css')bytes=Buffer.from(await cssUrls(bytes.toString('utf8'),url));
      await fs.writeFile(path.join(ROOT,'public'+local),bytes);assets.assets[url]={local,bytes:bytes.length};return local;
    }catch(error){failures.push({url,error:error.message});return url;}
  })();jobs.set(url,task);return task;
}
function absoluteAssets($){
  $('[src],[srcset],[poster],link[href]').each((i,n)=>{
    const e=$(n);
    for(const attr of ['src','poster',...(n.tagName==='link'?['href']:[])]){
      const value=e.attr(attr);if(value&&!/^(data:|blob:|#)/.test(value))e.attr(attr,new URL(value,site).href);
    }
    if(e.attr('srcset'))e.attr('srcset',e.attr('srcset').split(',').map(p=>{const [url,...size]=p.trim().split(/\s+/);return [new URL(url,site).href,...size].join(' ');}).join(', '));
  });
}
function shellOnly($){
  let jquery=false;
  $('script').each((i,n)=>{
    const e=$(n),src=e.attr('src'),code=e.text();
    if(/json/i.test(e.attr('type')||''))return;
    if(src){
      const pathname=new URL(src,site).pathname;
      if(/jquery.*\.js$/.test(pathname)&&!jquery){jquery=true;return;}
      if(['/js/cbh.min.js','/js/seo.js','/js/collection.min.js','/splide.min.js'].includes(pathname)||pathname.includes('/widget/assets/'))return;
    }else if(!/bitrix|b24-form|roistat|metrika|yaCounter|VK\.|unisender|popupFor|dolyame|_tmr|yclid|__cbCookieConsent/i.test(code)
      &&(e.closest('.content-html-source').length||/data-cbh-home|toogleSiteMap|showScrollbars|imgElement\.src/.test(code)))return;
    e.remove();
  });
  $('iframe,noscript,base,meta[name="csrf-token"],meta[name="csrf-param"],link[rel="preconnect"],link[rel="dns-prefetch"]').remove();
  $('form').attr('action','#').attr('onsubmit','return false');
  $('[onload],[onerror]').removeAttr('onload').removeAttr('onerror');
  $('html').removeClass('cb-catalog-pending');
}

// Re-import must never silently replace the user's editor work.
for(const page of pageImports)for(const slot of page.type==='landing'?['content']:['top','bottom']){
  if(await exists(`pages/${page.id}/${slot}.html`))throw Error(`Already imported: ${page.id}. Working files were not overwritten.`);
}

for(const page of pageImports){
  const filename=`imports/${page.id}/source.html`;
  if(!await exists(filename)){
    const response=await fetch(site+page.url,{signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error(page.id+': '+response.status);
    await write(filename,await response.text());
  }
  const $=load(await read(filename));absoluteAssets($);
  const roots=$('.content-html-source').filter((i,n)=>!$(n).parents('.content-html-source').length);
  if(roots.length!==(page.type==='landing'?1:2))throw Error('Unexpected editable areas: '+page.id);
  page.slots=page.type==='landing'?['content']:['top','bottom'];
  page.source=site+page.url;page.shell=`imports/${page.id}/shell.html`;page.remoteImages=true;page.importedAt=new Date().toISOString();
  page.image=roots.find('img[src]').first().attr('src');
  // Mirror code and fonts only. Image URLs and picture source sets stay remote.
  const tasks=[];
  $('link[rel="stylesheet"][href],script[src]').each((i,n)=>{const attr=n.tagName==='link'?'href':'src',url=$(n).attr(attr);if(url&&allowed.has(new URL(url,site).hostname))tasks.push(mirror(new URL(url,site).href));});
  $('style,[style]').each((i,n)=>tasks.push(cssUrls(n.tagName==='style'?$(n).text():$(n).attr('style'),site)));
  const downloaded=await Promise.allSettled(tasks);for(const result of downloaded)if(result.status==='rejected')throw result.reason;
  shellOnly($);
  roots.each((i,n)=>{
    if(page.type==='category')setCategoryMarker($(n),page.slots[i]);
    else $(n).html('<!-- CB:CONTENT -->');
  });
  $('body').attr('data-cb-remote-images','true');
  await write(page.shell,$.html());
  await write(`imports/${page.id}/report.json`,{...page,cmsProducts:$('.bg-content-site .category-block').length,images:'remote',failures});
  console.log('Imported source and shell: '+page.id);
}
await write('data/assets.json',assets);
await write('data/ui-imports.json',pageImports);
const report=await buildImportedUi({writePages:true});
const pages=await json('data/pages.json');
await write('data/pages.json',[...pages,...pageImports]);
await write('imports/pages-patterns.md',[
  '# Импорт страниц и паттерны UI-kit','',
  'Изображения оставлены по исходным URL. Исходный HTTP HTML хранится отдельно от рабочих областей. Системные каталоги не входят в экспорт редактируемых областей.','',
  '| Страница | Паттерн | Секция |','|---|---|---|',
  ...report.flatMap(p=>p.sections.map(s=>`| ${p.url} | ${s.pattern} | ${s.title.replaceAll('|','/')} |`)),
  '',`Ошибки скачивания кода/шрифтов: ${failures.length}. Подробности — import-dependencies.json.`,
].join('\n'));
await write('imports/import-dependencies.json',{images:'remote',failures,dependencies:[...jobs.keys()]});
console.log(JSON.stringify({pages:pageImports.length,sections:report.reduce((n,p)=>n+p.sections.length,0),failures},null,2));
