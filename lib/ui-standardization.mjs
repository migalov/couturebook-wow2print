import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { ROOT, read, json, saveResource } from './project.mjs';
import { appearanceCss, appearanceRoles } from '../public/ui-appearance.js';
import { typographyCss, stepsCss } from '../public/ui-standards.js';
import { buildUiStylesheet, localUiContent } from './ui-css.mjs';

const start='/* cb-ui-standard-start */',end='/* cb-ui-standard-end */';
const stripStandard=css=>css.replace(/\/\* cb-ui-standard-start \*\/[\s\S]*?\/\* cb-ui-standard-end \*\//g,'');
const standardCss=(id,root)=>`${start}\n${typographyCss(root)}${id==='steps'?stepsCss:''}\n${end}`;
const write=async(name,value)=>{const file=path.join(ROOT,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,value);};

export function standardizeMarkup($){
  $('.cb-ui-feature-grid.cb-catalog-promotions').each((i,node)=>{
    const root=$(node).addClass('cb-ui-feature-grid--promotions');
    root.children('.cb-catalog-promo').addClass('cb-ui-feature-grid__promo');
    root.children('.cb-catalog-promo--gift').addClass('cb-ui-feature-grid__promo--gift');
    root.children('.cb-catalog-promo--service').addClass('cb-ui-feature-grid__promo--service');
  });
  $('[class*="__kicker"],[class*="-kicker"],[class*="eyebrow"],.over,.overline').attr('data-cb-ui-kicker','');
  $('.cb-collection-steps').addClass('cb-ui-steps').attr('data-cb-ui-block','steps');
  $('.cb-ui-steps').each((i,node)=>{
    const root=$(node);
    const lists=root.find('ol').filter((i,list)=>$(list).children('li').find('h3,h4').length>0);
    lists.each((i,list)=>{
      const items=$(list).addClass('cb-ui-steps__list').children('li');
      const previous=root.attr('style')||'';
      root.attr('style',previous.replace(/--cb-ui-step-columns\s*:[^;]+;?/g,'').trim()+`;--cb-ui-step-columns:${items.length}`);
      items.each((index,item)=>{
        const row=$(item).addClass('cb-ui-steps__item');
        let number=row.children('span').filter((i,n)=>/^\d{1,2}$/.test($(n).text().trim())).first();
        if(!number.length){row.prepend(`<span class="cb-ui-steps__number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>`);number=row.children().first();}
        number.addClass('cb-ui-steps__number');
        row.children('h3,h4').addClass('cb-ui-steps__item-title');
        row.children('p').addClass('cb-ui-steps__item-text');
        row.children('a').addClass('cb-ui-steps__item-link');
      });
    });
    root.find('[data-cb-ui-kicker]').addClass('cb-ui-steps__kicker');
  });
}

function stepTemplate(count){
  const rows=[
    ['Подготовьте фотографии','Соберите кадры, которые хотите сохранить в книге.','Выбрать фотокнигу','https://couturebook.ru/fotoknigi'],
    ['Обсудите детали','Выберите коллекцию и оформление вместе со специалистом.','Соберем за вас','https://couturebook.ru/fotokniga-za-vas'],
    ['Утвердите макет','Проверьте готовую историю и согласуйте макет перед печатью.'],
    ['Получите фотокнигу','Выберите удобный способ получения готовой книги.'],
  ];
  return `<section class="cb-ui-steps" data-cb-ui-block="steps" data-cb-ui-variant="${count===3?'three':'four'}" style="--cb-ui-step-columns:${count}"><header class="cb-ui-steps__heading"><p class="cb-ui-steps__kicker" data-cb-ui-kicker>Как это работает</p><h2 class="cb-ui-steps__title">${count===3?'Три':'Четыре'} шага до <em>готовой</em> фотокниги</h2></header><ol class="cb-ui-steps__list">${rows.slice(0,count).map(([title,text,label,url],i)=>`<li class="cb-ui-steps__item"><span class="cb-ui-steps__number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><h3 class="cb-ui-steps__item-title">${title}</h3><p class="cb-ui-steps__item-text">${text}</p>${label?`<a class="cb-ui-steps__item-link" href="${url}">${label}</a>`:''}</li>`).join('')}</ol></section>`;
}

// Source variants remain addressable for old insertions and exports. The public
// library lists reusable layouts instead of repeating every page's text/theme.
function layoutKey(block,variant,html){
  if(['heading','quote','hero','events','service-table','gift-grid','community','faq','reviews','editorial','banner-slider','catalog-controls','request'].includes(block.id))return 'default';
  if(block.id==='split')return /cb-service-team|team-sec/.test(html)?'team':/certificate|gift-sec/.test(html)?'certificate':'hero';
  if(block.id==='product-selection')return /data-tab=|data-category=/.test(html)?'tabs':'grid';
  if(block.id==='story-gallery')return /ny-story-carousel/.test(html)?'carousel':'grid';
  if(block.id==='feature-grid')return /cb-catalog-promotions/.test(html)?'promotions':/hm-business/.test(html)?'business':'features';
  return variant.id;
}

export async function standardizeLibrary(){
  const blocks=await json('data/ui-blocks.json');let before=0,after=0;
  for(const block of blocks){
    const all=[...block.variants,...(block.legacyVariants||[])];
    before+=block.variants.length;
    const seen=new Set(),variants=[],legacy=[];
    for(const variant of all){
      const file=`ui-blocks/${block.id}/${variant.id}.html`,$=load(await read(file),{},false);
      standardizeMarkup($);const html=$.html();await write(file,html);
      const key=layoutKey(block,variant,html);
      if(block.id!=='steps'&&!seen.has(key)){seen.add(key);variants.push({...variant,layout:key});}else legacy.push(variant);
    }
    if(block.id==='steps'){
      for(const [id,count] of [['three',3],['four',4]]){
        await write(`ui-blocks/steps/${id}.html`,stepTemplate(count));
        variants.push({id,title:`${count===3?'Три':'Четыре'} шага`,layout:id});
      }
      block.appearance=appearanceRoles('steps');
      block.description='Единый блок на три или четыре шага. Числа Font2Light; цвет каждого числа, заголовка и текста задается отдельно.';
    }
    // Avoid accumulating duplicate compatibility entries after repeated builds.
    const visibleIds=new Set(variants.map(v=>v.id));
    block.variants=variants;block.legacyVariants=[...new Map(legacy.filter(v=>!visibleIds.has(v.id)).map(v=>[v.id,v])).values()];
    after+=variants.length;
    let css=block.id==='steps'?appearanceCss('steps'):stripStandard(await read(`ui-blocks/${block.id}/styles.css`));
    css+='\n'+standardCss(block.id,block.className).replace(end,
      (block.id==='feature-grid'?await read('ui-blocks/feature-grid/promotions.css')+'\n':'')+end);
    await write(`ui-blocks/${block.id}/styles.css`,css);
  }
  await write('data/ui-blocks.json',JSON.stringify(blocks,null,2)+'\n');
  await buildUiStylesheet();
  return {before,after};
}

// This migration works on current editor buffers saved on disk, preserving their
// text, links, IDs, custom appearance and scripts. It never reimports source HTML.
export async function standardizeSavedContent(){
  const pages=await json('data/pages.json'),widgets=await json('data/widgets.json'),products=await json('data/products.json');
  const resources=[...pages.map(p=>[p.type==='landing'?'pages':'categories',p.id,p.slots]),...widgets.map(w=>['widgets',w.id,['source']]),...products.map(p=>['products',p.id,['top','gallery','bottom']])];
  let changed=0;
  for(const [kind,id,slots]of resources)for(const slot of slots){
    const filename=`${kind==='categories'||kind==='pages'?'pages':kind}/${id}/${slot==='content'?'content':slot}.html`;
    const original=await read(filename);if(!original.trim())continue;
    const $=load(original,{},false);standardizeMarkup($);
    const html=localUiContent($.html());
    if(html!==original){await saveResource(kind,id,slot,html);changed++;}
  }
  return changed;
}
