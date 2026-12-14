import { indentHtml } from '../public/html-indent.js';
import fs from 'node:fs/promises';
import {load} from 'cheerio';
import {createPage} from '../lib/page-creation.mjs';
import {json,read,exportCode,getResource} from '../lib/project.mjs';
const slug='4-kanona-pozicionirovaniya-tisneniya-dlya-avtorskoy-fotoknigi';
const raw=await read('imports/blog/article-source.html'),$=load(raw),title=$('article.blog-post h1').text().trim();
const pages=await json('data/pages.json');
if(!pages.some(p=>p.id===slug))await createPage({type:'blog',slug,title,content:raw});
if(process.argv.includes('--compose')){
 const catalog=load(await read('imports/blog/source.html'));
 const card=catalog('.widget-blog__news_item').filter((i,n)=>catalog(n).attr('data-url')==='/blog/'+slug);
 const image=card.find('.blog-post__preview').attr('style')?.match(/url\(['"]?([^'")]+)/)?.[1];
 if(!image)throw Error('Missing actual article cover');
 const area=$('.content-html-source'),lead=area.children('p').first();
 const root=load('<div class="cb-blog-article"></div>',{},false),article=root('.cb-blog-article');
 const hero=root('<header class="cb-blog-article__hero"><img><div class="cb-blog-article__hero-copy"><time class="cb-blog-article__label"></time><h1></h1><p></p></div></header>');
 hero.find('img').attr({src:image,alt:title});hero.find('time').text($('.blog-post__date-value').first().text()).attr('datetime','2026-11-10');hero.find('h1').text(title);hero.find('p').html(lead.html());article.append(hero);
 let section,body,count=0,products;
 const gallery=root('<div class="cb-blog-article__gallery"></div>');
 for(const node of area.children().toArray()){
  const e=$(node);
  if(node===lead[0])continue;
  if(e.hasClass('container-widget')||e.hasClass('widget-container')||e.find('.widget-products').length){products=e;continue;}
  if(e.is('h2')&&e.text().trim()){
   section=root('<section class="cb-blog-article__section"><div><span class="cb-blog-article__label"></span><h2></h2></div><div class="cb-blog-article__body"></div></section>');
   section.find('.cb-blog-article__label').text(count===0?'Глава 1':count<=4?'Канон '+count:'Практика');count++;section.find('h2').text(e.text().trim());body=section.find('.cb-blog-article__body');article.append(section);continue;
  }
  if(!e.text().trim()&&!e.find('img').length)continue;
  if(e.is('script,style'))continue;
  // Retain original illustrations and prose, omitting only empty editor spacers.
  if(!body){gallery.append($.html(e));continue;}
  body.append($.html(e));
 }
 if(gallery.children().length)hero.after(gallery);
 if(products){const panel=root('<section class="cb-blog-article__products"><h2>Книги с тиснением</h2></section>');panel.append($.html(products));article.append(panel);}
 const cta=root('<section class="cb-blog-article__cta"><img><div><h2>Тиснение по вашему макету</h2><a href="/individual-noe-ulishe">Индивидуальное тиснение</a></div></section>');cta.find('img').attr({src:image,alt:'Персональное тиснение на обложке фотокниги',loading:'lazy'});article.append(cta);
 // Typography normalization touches prose only, never scripts, styles or preserved code.
 function normalize(node){
  if(node.type==='text')node.data=node.data.replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/[ \t\r\n]+/g,' ').replace(/(?<![\p{L}])((?:в|во|на|с|со|к|ко|у|о|об|обо|от|до|по|из|за|для|без|при|про|над|под|перед|через|между|и|а|но|или|либо|да|не|ни)) +(?=\S)/giu,'$1\u00a0');
  else if(!['script','style','pre','code','textarea'].includes(node.name)&&!node.attribs?.style?.includes('white-space'))for(const child of node.children||[])normalize(child);
 }
 normalize(article[0]);await fs.writeFile('pages/'+slug+'/content.html',indentHtml(root.html())+'\n');
}
await fs.mkdir('output/blog-install',{recursive:true});
await fs.copyFile('public/cb-blog.css','output/blog-install/cb-blog.css');
await fs.writeFile('output/blog-install/article.html',await exportCode((await getResource('pages',slug)).content.content));
await fs.writeFile('output/blog-install/head.html','<link rel="stylesheet" href="/css/cb-blog.css?v=1">\n');
console.log('Blog package: output/blog-install; article: /blog/'+slug);

await fs.copyFile('public/assets/blog-newsletter.jpeg','output/blog-install/blog-newsletter.jpeg');
await fs.writeFile('output/blog-install/footer-prefix.html',(await read('imports/blog/subscribe.html')).replace('/assets/blog-newsletter.jpeg','/images/blog-newsletter.jpeg'));
