import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { ROOT, read, json, saveResource } from './project.mjs';
import { appearanceCss, appearanceRoles } from '../public/ui-appearance.js';
import { typographyCss, stepsCss } from '../public/ui-standards.js';
import { buildUiStylesheet, localUiContent } from './ui-css.mjs';
import { embedLargeButtons } from './ui-buttons.mjs';
import { catalogPromotions, promotionMarkup } from './catalog-promotions.mjs';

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

export function applyPageLayouts($){
  $('.cb-ui-split.ny-hero').addClass('cb-ui-split--viewport').find('.ny-hero-copy').removeClass('ny-plaid');
  $('.cb-ui-steps:has(.cb-ui-steps__list)').not('.cb-ui-steps--cards').each((i,n)=>{
    const steps=$(n).addClass('cb-ui-steps--cards');
    if(steps.find('.cb-ui-steps__item-link').length)steps.addClass('cb-ui-steps--light');
    steps.find('.hm-heading,.cb-collection-heading,.head').addClass('cb-ui-steps__heading');
  });
  $('.cb-banner-type-4-wrap,.cb-collection-hero').each((i,n)=>{
    const panel=$(n).addClass('cb-ui-split cb-ui-split--viewport cb-ui-split--collection').attr('data-cb-ui-block','split');
    if(!panel.attr('data-cb-ui-variant'))panel.attr('data-cb-ui-variant','collection');
    panel.children('picture').addClass('ny-hero-media');
    const copy=panel.children('.cb-cell-text,.cb-collection-hero-copy');
    copy.addClass('ny-hero-copy');
    copy.find('h1,h2').addClass('cb-ui-split__title');
    copy.find('p').addClass('cb-ui-split__description');
  });
}

async function stepTemplate(id){
  const linked=id==='three-links',four=id==='four';
  const $=load(await read('ui-blocks/steps/'+(linked?'happy-new-year-05':'home-05')+'.html'),{},false);
  const rows=$('.cb-ui-steps__item').toArray().map(item=>{
    const row=$(item),link=row.children('a');
    const clean=node=>node.text().trim().replace(/[ \t\r\n]+/g,' ');
    return [clean(row.children('h3')),clean(row.children('p').first()),clean(link),link.attr('href')];
  });
  if(four)rows.splice(0,rows.length,
    ['Подготовьте фотографии','Соберите кадры, которые хотите сохранить в&nbsp;книге.','→ Выбрать фотокнигу','/fotoknigi'],
    ['Обсудите детали','Выберите коллекцию и&nbsp;оформление вместе со&nbsp;специалистом.','→ Соберем за&nbsp;вас','/fotokniga-za-vas'],
    ['Утвердите макет','Проверьте готовую историю и&nbsp;согласуйте макет перед&nbsp;печатью.'],
    ['Получите фотокнигу','Выберите удобный способ получения готовой книги.']);
  const heading=four?'Четыре шага до&nbsp;<em>готовой</em> фотокниги':'Начните <em>создавать</em> с&nbsp;COUTURE BOOK';
  const cards=rows.map(([title,text,label,url],i)=>{
    const href=url?.startsWith('#')?'/happy-new-year'+url:url;
    return `<li class="cb-ui-steps__item">
      <span class="cb-ui-steps__number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>
      <h3 class="cb-ui-steps__item-title">${title}</h3>
      <p class="cb-ui-steps__item-text">${text}</p>
      ${label?`<a class="cb-ui-steps__item-link" href="${href}">${label}</a>`:''}
    </li>`.replace(/ +\n/g,'\n');
  });
  return `<section class="cb-ui-steps cb-ui-steps--cards${linked?' cb-ui-steps--light':''}" data-cb-ui-block="steps" data-cb-ui-variant="${id}" style="--cb-ui-step-columns:${rows.length}">
  <header class="cb-ui-steps__heading">
    <p class="cb-ui-steps__kicker" data-cb-ui-kicker${linked?' hidden':''}>${four?'Как это работает':'Ваша выгода'}</p>
    <h2 class="cb-ui-steps__title"${linked?' hidden':''}>${heading}</h2>
  </header>
  <ol class="cb-ui-steps__list">${cards.join('\n    ')}</ol>
</section>`;
}

export async function buildSteps(block){
  block.variants=[];
  for(const [id,title] of [['three','Три шага'],['three-links','Три шага со ссылками'],['four','Четыре шага']]){
    await write(`ui-blocks/steps/${id}.html`,await stepTemplate(id));
    block.variants.push({id,title,layout:id});
  }
  block.appearance=appearanceRoles('steps');
  block.description='Три или четыре шага. Фон карточек и цвет чисел Font2Light задаются отдельно. Заголовки, описания и ссылки можно скрыть.';
  await write('ui-blocks/steps/styles.css',appearanceCss('steps')+'\n'+standardCss('steps',block.className));
}

// Source variants remain addressable for old insertions and exports. The public
// library lists reusable layouts instead of repeating every page's text/theme.
const extraLayouts = [
  {block:'feature-grid', id:'columns', title:'Четыре текстовые колонки'},
  {block:'story-gallery', id:'portraits', title:'Четыре вертикальных фото'}
];
function layoutKey(block,variant,html){
  if(extraLayouts.some(item=>item.block===block.id && item.id===variant.id))return variant.id;
  if(['heading','quote','hero','events','service-table','gift-grid','community','faq','reviews','editorial','banner-slider','catalog-controls','request'].includes(block.id))return 'default';
  if(block.id==='split'&&variant.id==='home-overlay')return 'overlay';
  if(block.id==='split')return /cb-service-team|team-sec/.test(html)?'team':/certificate|gift-sec/.test(html)?'certificate':'hero';
  if(block.id==='product-selection')return /data-tab=|data-category=/.test(html)?'tabs':'grid';
  if(block.id==='story-gallery')return /ny-story-carousel/.test(html)?'carousel':'grid';
  if(block.id==='feature-grid')return /cb-catalog-promotions/.test(html)?(variant.id.startsWith('promo-')?variant.id:'promotions'):/hm-business/.test(html)?'business':'features';
  return variant.id;
}

export async function standardizeLibrary(){
  const blocks=await json('data/ui-blocks.json');let before=0,after=0;
  const promotions=blocks.find(b=>b.id==='feature-grid');
  if(promotions){
    await write('ui-blocks/feature-grid/fotoknigi-02.html',promotionMarkup(catalogPromotions,'fotoknigi-02'));
  }
  for(const block of blocks){
    if(block.id==='split'&&!block.variants.some(v=>v.id==='home-overlay')){
      block.variants.splice(1,0,{id:'home-overlay',imported:true,title:'На весь экран · текст поверх фото'});
    }
    const extra=extraLayouts.find(item=>item.block===block.id);
    if(extra && !block.variants.some(v=>v.id===extra.id)){
      block.variants.push({id:extra.id,title:extra.title});
    }
    const all=[...block.variants,...(block.legacyVariants||[])];
    before+=block.variants.length;
    const seen=new Set(),variants=[],legacy=[];
    for(const variant of all){
      const file=`ui-blocks/${block.id}/${variant.id}.html`,$=load(await read(file),{},false);
      standardizeMarkup($);
      if(variant.id!=='home-overlay')embedLargeButtons($,block.id);
      if(block.id==='split'||block.id==='steps')applyPageLayouts($);
      const html=$.html();await write(file,html);
      const key=layoutKey(block,variant,html);
      if(block.id!=='steps'&&!seen.has(key)){seen.add(key);variants.push({...variant,layout:key});}else legacy.push(variant);
    }
    if(block.id==='steps'){
      await buildSteps(block);
      variants.push(...block.variants);
    }
    // Avoid accumulating duplicate compatibility entries after repeated builds.
    const visibleIds=new Set(variants.map(v=>v.id));
    block.variants=variants;block.legacyVariants=[...new Map(legacy.filter(v=>!visibleIds.has(v.id)).map(v=>[v.id,v])).values()];
    after+=variants.length;
    if(block.id==='steps')continue;
    let css=stripStandard(await read(`ui-blocks/${block.id}/styles.css`));
    css+='\n'+standardCss(block.id,block.className).replace(end,
      (block.id==='community'?await read('ui-blocks/community/social-background.css'):'')+
      (extra?await read(`ui-blocks/${block.id}/${extra.id}.css`):'')+
      (block.id==='feature-grid'?await read('ui-blocks/feature-grid/promotions.css')+'\n':'')+
      (block.id==='split'?await read('ui-blocks/split/viewport.css'):'')+
      (block.id==='banner-slider'?await read('ui-blocks/banner-slider/carousel.css'):'')+
      (['split','banner-slider'].includes(block.id)?await read(`ui-blocks/${block.id}/overlay.css`):'')+end);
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
  const resources=[...pages.map(p=>[p.type==='category'?'categories':'pages',p.id,p.slots]),...widgets.map(w=>['widgets',w.id,['source']]),...products.map(p=>['products',p.id,['top','gallery','bottom']])];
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
