import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { load } from 'cheerio';
import { ROOT, json } from './project.mjs';
import { removeCatalogDependencies } from './catalog-dependencies.mjs';

const hosts=new Set(['couturebook.ru','static0.wow2print.com','code.jquery.com','fonts.googleapis.com','fonts.gstatic.com']);
export function categoryUrl(value){
  let url;try{url=new URL(value);}catch{throw Error('Укажите полный адрес категории: https://couturebook.ru/...');}
  if(url.protocol!=='https:'||url.hostname!=='couturebook.ru'||url.port||url.username||url.password)throw Error('Импорт по ссылке доступен только с https://couturebook.ru');
  url.hash='';return url.href;
}
async function download(url,limit,validate){
  const signal=AbortSignal.timeout(20000);
  for(let redirects=0;redirects<4;redirects++){
    validate(url);
    const response=await fetch(url,{signal,redirect:'manual'});
    if([301,302,303,307,308].includes(response.status)){
      await response.body?.cancel();const location=response.headers.get('location');if(!location)throw Error('Переадресация без адреса');
      url=new URL(location,url).href;continue;
    }
    if(!response.ok){await response.body?.cancel();throw Error(`Не удалось загрузить страницу или ресурс: HTTP ${response.status}`);}
    if(Number(response.headers.get('content-length'))>limit){await response.body?.cancel();throw Error('Превышен размер файла');}
    const chunks=[];let size=0;
    for await(const chunk of response.body){size+=chunk.length;if(size>limit)throw Error('Превышен размер файла');chunks.push(chunk);}
    return {bytes:Buffer.concat(chunks),url,type:response.headers.get('content-type')||''};
  }
  throw Error('Слишком много переадресаций');
}
export async function categorySource(value){
  const source=categoryUrl(value),result=await download(source,2_000_000,categoryUrl);
  if(!/text\/html|application\/xhtml\+xml/i.test(result.type))throw Error('По ссылке должна находиться HTML-страница категории');
  return {html:result.bytes.toString('utf8'),source:result.url};
}

// Reuse known assets, download only code and fonts, and keep photographs remote.
export async function categoryAssets(html,base='https://couturebook.ru/'){
  const $=load(html),manifest=await json('data/assets.json'),added={},warnings=[],pending=new Map();
  removeCatalogDependencies($,manifest.assets);
  const exists=file=>fs.access(file).then(()=>true,()=>false);
  const absolute=(value,origin=base)=>{
    if(!value||/^(data:|blob:|#|javascript:|tel:|mailto:)/i.test(value))return value;
    if(/^\/assets\/mirror\/[a-f0-9]+\.[a-z0-9]+$/i.test(value))return value;
    try{return new URL(value,origin).href;}catch{return value;}
  };
  const validAsset=value=>{const u=new URL(value);if(u.protocol!=='https:'||!hosts.has(u.hostname)||u.port||u.username||u.password)throw Error('Источник ресурса не поддерживается');};
  async function css(text,origin,ancestors=new Set()){
    for(const match of [...text.matchAll(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi)]){
      const url=absolute(match[2].trim(),origin);
      text=text.split(match[0]).join(`url("${await mirror(url,ancestors)}")`);
    }
    return text;
  }
  async function mirror(url,ancestors=new Set()){
    if(!url||!/^https:/i.test(url))return url;
    let u;try{validAsset(url);u=new URL(url);}catch{return url;}
    const ext=path.extname(u.pathname)||(u.hostname==='fonts.googleapis.com'?'.css':'');
    if(!['.css','.js','.woff','.woff2','.ttf','.otf','.eot'].includes(ext))return url;
    const known=manifest.assets[url]||added[url];
    if(known&&await exists(path.join(ROOT,'public',known.local)))return known.local;
    if(url.includes('TT-LIVRET-DISPLAY-MEDIUM_0_69f1fadde500c6')){
      const replacement=Object.entries(manifest.assets).find(([key])=>key.includes('TT-Livret-Display-Medium_'))?.[1];
      if(replacement&&await exists(path.join(ROOT,'public',replacement.local)))return replacement.local;
    }
    if(ancestors.has(url))return url;
    if(pending.has(url))return ext==='.css'&&ancestors.size?url:pending.get(url);
    if(ancestors.size>8)return url;
    const job=(async()=>{
      try{
        const result=await download(url,10_000_000,validAsset);
        let bytes=result.bytes;
        if(ext==='.css')bytes=Buffer.from(await css(bytes.toString('utf8'),result.url,new Set([...ancestors,url])));
        const local='/assets/mirror/'+createHash('sha256').update(url).digest('hex').slice(0,20)+ext;
        await fs.writeFile(path.join(ROOT,'public',local),bytes);
        added[url]={local,bytes:bytes.length};return local;
      }catch(error){warnings.push({url,error:error.message});return url;}
    })();pending.set(url,job);return job;
  }
  $('[src],[href],[poster]').each((i,n)=>{
    const node=$(n);
    for(const attr of ['src','href','poster'])if(node.attr(attr))node.attr(attr,absolute(node.attr(attr)));
  });
  $('[srcset]').each((i,n)=>{const node=$(n),value=node.attr('srcset');if(!/^\s*data:/i.test(value))node.attr('srcset',value.split(',').map(p=>{const [url,...size]=p.trim().split(/\s+/);return [absolute(url),...size].join(' ');}).join(', '));});
  const jobs=[];
  $('link[rel="stylesheet"][href],link[rel="preload"][as="font"][href],script[src]').each((i,n)=>{
    const node=$(n),attr=n.tagName==='link'?'href':'src',url=node.attr(attr);
    if(n.tagName==='script'&&!/jquery[^/]*\.js|\/js\/(cbh|collection|seo)(\.min)?\.js|\/splide\.min\.js|\/widget\/assets\//i.test(url))return;
    jobs.push(()=>mirror(url).then(local=>node.attr(attr,local)));
  });
  $('style,[style]').each((i,n)=>jobs.push(async()=>{
    const node=$(n);if(n.tagName==='style')node.text(await css(node.text(),base));else node.attr('style',await css(node.attr('style'),base));
  }));
  // Limit requests so a large category does not overwhelm the local connection.
  let cursor=0;
  const results=await Promise.allSettled(Array.from({length:Math.min(4,jobs.length)},async()=>{while(cursor<jobs.length)await jobs[cursor++]();}));
  for(const result of results)if(result.status==='rejected')throw result.reason;
  if(Object.keys(added).length){
    const current=await json('data/assets.json'),temporary=path.join(ROOT,'data',`assets-${randomUUID()}.tmp`);
    try{await fs.writeFile(temporary,JSON.stringify({...current,assets:{...current.assets,...added}},null,2)+'\n');await fs.rename(temporary,path.join(ROOT,'data/assets.json'));}
    finally{await fs.unlink(temporary).catch(()=>{});}
  }
  return {html:$.html(),warnings};
}
