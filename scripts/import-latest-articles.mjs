import fs from 'node:fs/promises';
import {load} from 'cheerio';
import {createPage} from '../lib/page-creation.mjs';
import {categorySource} from '../lib/category-import.mjs';
import {json,read,saveResource,exportCode} from '../lib/project.mjs';
const catalog=await categorySource('https://couturebook.ru/blog');
await fs.mkdir('imports/blog/latest',{recursive:true});
await fs.writeFile('imports/blog/latest/source.html',catalog.html);
const $=load(catalog.html);
const cards=$('.widget-blog__news_item').toArray().slice(0,9);
if(cards.length!==9)throw Error('Expected nine CMS article cards');
const report=[];
for(const card of cards){
 const c=$(card),url=new URL(c.attr('data-url'),'https://couturebook.ru'),slug=url.pathname.split('/').filter(Boolean).at(-1);
 const source=await categorySource(url.href),s=load(source.html),title=s('article.blog-post h1').first().text().trim();
 if(!(await json('data/pages.json')).some(p=>p.id===slug))await createPage({type:'blog',slug,title,content:source.html,sourceUrl:undefined});
 const area=s('.content-html-source');
 if(area.length!==1)throw Error('Invalid area '+slug);
 const r=load('<div class="cb-blog-article"></div>',{},false),a=r('.cb-blog-article');
 const image=c.find('.blog-post__preview').attr('style')?.match(/url\(['"]?([^'"\)]+)/)?.[1]||area.find('img').first().attr('src');
 const hero=r('<header class="cb-blog-article__hero"><div class="cb-blog-article__hero-copy"><time class="cb-blog-article__label"></time><h1></h1></div></header>');
 if(image)hero.prepend(r('<img>').attr({src:new URL(image,url).href,alt:title}));
 hero.find('time').text(c.find('.blog-post__date-value').text().trim()||s('.blog-post__date-value').first().text().trim());hero.find('h1').text(title);a.append(hero);
 let body,number=0;
 function section(heading){const sec=r('<section class="cb-blog-article__section"><div><span class="cb-blog-article__label"></span><h2></h2></div><div class="cb-blog-article__body"></div></section>');sec.find('span').text(String(++number).padStart(2,'0'));sec.find('h2').text(heading);body=sec.find('.cb-blog-article__body');a.append(sec);}
 for(const n of area.contents().toArray()){
  const e=s(n);if(e.is('h2,h3')&&e.text().trim()){section(e.text().trim());continue;}
  if(!body)section('');body.append(s.html(n));
 }
 function normalize(n){if(n.type==='text')n.data=n.data.replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/[ \t\r\n]+/g,' ').replace(/(?<![\p{L}])((?:в|во|на|с|со|к|ко|у|о|об|обо|от|до|по|из|за|для|без|при|про|над|под|перед|через|между|и|а|но|или|либо|да|не|ни)) +(?=\S)/giu,'$1\u00a0');else if(!['script','style','pre','code','textarea'].includes(n.name)&&!n.attribs?.style?.includes('white-space'))for(const child of n.children||[])normalize(child);}
 normalize(a[0]);
 const css=await read('public/cb-blog.css');
 let content='<style>\n'+css+'\n</style>\n'+r.html();
 if(slug==='4-kanona-pozicionirovaniya-tisneniya-dlya-avtorskoy-fotoknigi')content=await read('pages/'+slug+'/content.html');
 await saveResource('pages',slug,'content',content);
 await fs.mkdir('output/blog-install/articles',{recursive:true});await fs.writeFile('output/blog-install/articles/'+slug+'.html',await exportCode(content));
 report.push({id:slug,url:url.href,title,image});console.log(title);
}
const pages=await json('data/pages.json');for(const p of pages){const row=report.find(r=>r.id===p.id);if(row){p.source=row.url;p.image=row.image;}}
await fs.writeFile('data/pages.json',JSON.stringify(pages,null,2)+'\n');
await fs.writeFile('imports/blog/latest/report.json',JSON.stringify(report,null,2)+'\n');
