import { indentHtml } from '../public/html-indent.js';
import { categoryArea } from './category-areas.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { nativeSeo } from './native-seo.mjs';
import { ROOT, read, json } from './project.mjs';
import { panelButtonCss } from './ui-buttons.mjs';
import { appearanceCss, appearanceRoles } from '../public/ui-appearance.js';
import { typographyCss, stepsCss } from '../public/ui-standards.js';
import { standardizeMarkup, standardizeLibrary } from './ui-standardization.mjs';

export const pageImports=[
  {id:'happy-new-year',url:'/happy-new-year',title:'Новый год',type:'landing'},
  {id:'home',url:'/',title:'Главная',type:'landing'},
  {id:'fotokniga-za-vas',url:'/fotokniga-za-vas',title:'Соберем за вас',type:'landing'},
  {id:'fotoknigi',url:'/fotoknigi',title:'Фотокниги',type:'category'},
  {id:'photocards',url:'/photocards',title:'Фотокарточки',type:'category'},
];

const patterns={
  split:['Баннер с изображением','Первый экран, сертификат или команда: изображение и самостоятельная текстовая панель.'],
  'feature-grid':['Преимущества и возможности','Сетка преимуществ, тематик или способов заказа.'],
  'story-gallery':['Галерея историй','Фотографии с подписями и прокруткой.'],
  steps:['Шаги заказа','Последовательность создания фотопродукта с пояснениями и ссылками.'],
  'product-selection':['Подборка продукции','Авторские карточки или неизмененная разметка CMS с вкладками и поводами.'],
  'service-price':['Стоимость услуги','Коллекции, варианты сборки и исходные тарифы.'],
  'service-table':['Таблица стоимости','Изображение и таблица стоимости услуги.'],
  request:['Заявка на сборку','Описание услуги и исходная интеграция формы. В локальном предпросмотре форма отключена.'],
  community:['Соцсети и подписка','Социальные сети и подписка с независимым оформлением карточек.'],
  faq:['Вопросы и ответы','Раскрывающиеся ответы и перечни услуг.'],
  reviews:['Отзывы клиентов','Отзывы с навигацией и исходными ссылками.'],
  editorial:['Текстовый раздел','Вступление, статьи и SEO-текст с возможностью раскрытия.'],
  'banner-slider':['Слайдер первого экрана','Серия баннеров с управлением и доступной навигацией.'],
  'catalog-controls':['Навигация каталога','Коллекции и фильтры над системным каталогом.'],
  'gift-grid':['Оформление подарка','Варианты оформления и упаковки.'],
};

// Select complete sections; descendants such as product cards keep the CMS DOM.
const sectionRules={
  'happy-new-year':[
    ['.ny-hero','split'],['.ny-features','feature-grid'],['.ny-band','quote'],['.ny-stories','story-gallery'],
    ['.cb-ny > section:not([class])','steps'],['#ny-catalog','product-selection'],['#ny-service','service-table'],
    ['.ny-events','events'],['#ny-event-catalog','product-selection'],['.ny-certificate','split'],
    ['.ny-gift-section','gift-grid'],['.ny-community','community'],['.ny-faq','faq'],['.ny-seo','editorial'],
  ],
  home:[
    ['.cb-hero-export','banner-slider'],['.hm-brand','editorial'],['.hm-section:has(> .hm-trending)','product-selection'],
    ['.hm-collections','story-gallery'],['.hm-start','steps'],['#home-events','events'],['.hm-selection','product-selection'],
    ['.hm-team','split'],['.cb-certificate','split'],['.hm-manifesto','quote'],['.ny-gift-section','gift-grid'],
    ['.hm-business','feature-grid'],['.hm-reviews-module','reviews'],['.hm-bottom','feature-grid'],['.cb-seo','editorial'],
  ],
  'fotokniga-za-vas':[
    ['.cb-szv > .hero','split'],['.cb-szv > .sec:nth-of-type(2)','feature-grid'],['.cb-szv > .sec.gray','steps'],
    ['#sertifikat','split'],['#ceny','service-price'],['.cb-szv > .sec:has(.layout-grid),.cb-szv > .sec:has(.includes)','feature-grid'],
    ['.cb-service-team','split'],['#otzyvy','reviews'],['.cb-request','request'],['.sec:has(> .two-col)','faq'],
  ],
  fotoknigi:[['#cb-catalog-install','catalog-controls'],['.cb-catalog-promotions','feature-grid'],['.cb-service-team','split'],['.cb-ideas-grid > .cb-seo','editorial']],
  photocards:[
    ['.cb-collection-hero','split'],['.cb-collection-heading','heading'],['.cb-collection-gallery','story-gallery'],
    ['.cb-collection-inline-catalog','product-selection'],['.cb-collection-manifesto','quote'],['.cb-collection-steps','steps'],
    ['.cb-collection-service','service-table'],['.cb-request','request'],['.cb-certificate','split'],['.cb-community','community'],['.cb-seo','editorial'],
  ],
};

const write=async(name,value)=>{const file=path.join(ROOT,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,value);};
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// CSS parsing preserves nested media/container rules and quoted strings. It does
// not apply a regular-expression prefix to declarations or keyframes.
export function cssRules(css,transform){
  css=css.replace(/\/\*[\s\S]*?\*\//g,'');
  let result='',start=0,quote='',paren=0;
  for(let i=0;i<css.length;i++){
    const c=css[i];
    if(quote){if(c===quote&&css[i-1]!=='\\')quote='';continue;}
    if(c==='"'||c==="'"){quote=c;continue;}
    if(c==='('||c==='[')paren++;
    if(c===')'||c===']')paren--;
    if(c===';'&&!paren){start=i+1;continue;}
    if(c!=='{'||paren)continue;
    const prelude=css.slice(start,i).trim();let depth=1,j=i+1,q='';
    for(;j<css.length&&depth;j++){
      const n=css[j];if(q){if(n===q&&css[j-1]!=='\\')q='';continue;}
      if(n==='"'||n==="'"){q=n;continue;}if(n==='{')depth++;if(n==='}')depth--;
    }
    const body=css.slice(i+1,j-1);
    if(/^@(media|supports|container|layer)\b/i.test(prelude)){
      const nested=cssRules(body,transform);if(nested)result+=prelude+'{'+nested+'}\n';
    }else if(/^@(?:-webkit-)?keyframes\b/i.test(prelude))result+=prelude+'{'+body+'}\n';
    else if(!prelude.startsWith('@'))result+=transform(prelude,body)||'';
    start=j;i=j-1;
  }
  return result;
}
export function selectorList(value){
  const parts=[];let start=0,depth=0,quote='';
  for(let i=0;i<value.length;i++){
    const c=value[i];if(quote){if(c===quote&&value[i-1]!=='\\')quote='';continue;}
    if(c==='"'||c==="'"){quote=c;continue;}if(c==='('||c==='[')depth++;if(c===')'||c===']')depth--;
    if(c===','&&!depth){parts.push(value.slice(start,i).trim());start=i+1;}
  }
  parts.push(value.slice(start).trim());return parts.filter(Boolean);
}
const querySelector=selector=>selector.replace(/::[\w-]+(?:\([^)]*\))?/g,'').replace(/:(hover|focus-visible|focus-within|focus|active|visited|checked|disabled|enabled|target)\b/g,'').replace(/\.(?:is-active|is-visible|active|show)\b/g,'').trim();
const varsFallback={
  '--color-white':'#fff','--color-black':'#231f20','--color-brown':'#ab9371','--color-gray-3':'#d7d9d9','--color-gray-4':'#f2f3f3','--color-gray-5':'#848381',
  '--color-bronze':'#ab9371','--bronze':'#ab9371',
  '--font-unique':'"TT Livret Display"','--company-color1':'#ab9371','--szv-vh':'100vh','--cb-header-h':'100px',
};
function selectorsFor($,css){
  const cache=new Map();
  cssRules(css,selectors=>{for(const selector of selectorList(selectors)){
    try{cache.set(selector,$(querySelector(selector)).toArray());}catch{cache.set(selector,[]);}
  }return '';});return cache;
}
export function componentCss($,node,css,scope,cache=selectorsFor($,css)){
  const inside=new Set($(node).find('*').addBack().toArray()),ancestors=$(node).parents().toArray();
  const safeIs=(n,s)=>{try{return $(n).is(querySelector(s));}catch{return false;}};
  const inherited=body=>(body.match(/(?:^|;)\s*(?:--[\w-]+|color|font(?:-[\w-]+)?|line-height)\s*:[^;]+/g)||[]).map(d=>d.replace(/^;/,'')).join(';');
  const result=`${scope}{min-width:0;font-family:var(--cb-ui-font-body,FontRegular,Inter,Arial,sans-serif)}\n`+cssRules(css,(selectors,body)=>{
    const found=[];let inherit='';
    for(const selector of selectorList(selectors)){
      const matches=cache.get(selector)||[];
      // Selection, pseudo-elements and interactive states do not define the
      // ancestor's normal text color. In particular, `.page ::selection` must
      // never turn an otherwise dark-on-white component's headings white.
      const normalAncestor=!/::|:(?:hover|focus(?:-visible|-within)?|active|visited|checked|disabled|enabled|target)\b/.test(selector);
      if(!matches.some(n=>inside.has(n))){if(normalAncestor&&matches.some(n=>ancestors.includes(n)))inherit=inherited(body);continue;}
      // Remove only complete leading ancestor compounds, retaining states and
      // descendant relationships inside the selected section.
      let relative=selector;
      const chunks=relative.split(/\s+(?![^([]*[\])])/);
      while(chunks.length>1&&ancestors.some(a=>safeIs(a,chunks[0]))&&!safeIs(node,chunks[0])){chunks.shift();if(/^[>+~]$/.test(chunks[0]))chunks.shift();}
      relative=chunks.join(' ');
      const first=relative.match(/^[^\s>+~]+/)?.[0];
      if(first&&safeIs(node,first)){
        const states=(first.match(/::?[\w-]+(?:\([^)]*\))?/g)||[]).filter(s=>!/^:(?:first|last|nth|only)-/.test(s)).join('');
        found.push(scope+states+relative.slice(first.length));
      }else if(!/^(?:html|body|:root|\.content-html-source|\.page-full-container|\.container-breadcrumb)\b/.test(relative))found.push(scope+' '+relative.replace(/^[>+~]\s*/,''));
    }
    return (inherit?`${scope}{${inherit}}\n`:'')+(found.length?`${[...new Set(found)].join(',')}{${body}}\n`:'');
  });
  const values={...varsFallback};
  for(const match of css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)[;}/]/g))if(!match[2].includes('var('))values[match[1]]=match[2].trim();
  return result.replace(/var\((--[\w-]+)\)/g,(all,key)=>values[key]?`var(${key}, ${values[key]})`:all);
}

function annotate($,node,id,root){
  const scope=$(node);scope.addClass(root).attr('data-cb-ui-block',id);
  scope.find('*').not('style,script,template').each((i,e)=>{
    // Product markup is supplied by CMS and is styled/adapted without edits.
    if($(e).closest('.category-block').length)return;
    const old=($(e).attr('class')||'').split(/\s+/).find(c=>c&&!c.startsWith('cb-ui-'));
    $(e).addClass(`${root}__${old?old.replace(/[^a-zA-Z0-9-]/g,'-'):e.tagName}`);
  });
  const role=(selector,name)=>scope.find(selector).filter((i,e)=>!$(e).closest('.category-block').length).addClass(`${root}__${name}`);
  role('h1,h2','title');role('h3,h4','item-title');
  role('[class*="kicker"],[class*="eyebrow"],.overline','kicker');
  role('p','description');
  role('a[class*="btn"],button[type="submit"],a[class*="button"],.cb-catalog-promo > a','button');
  if(id==='quote')role('h2','text');
  if(id==='events'){role('h3','name');role('.ny-event-description,.ny-event-copy','summary');}
  if(id==='heading'){
    scope.children('p').not('[class*="kicker"]').addClass('cb-ui-heading__description');
  }
}
function canonicalCss(id,root){
  const selector=`.${root}.${root}`;
  const titles=id==='quote'?'text':'title';
  return `\n/* Shared UI-kit typography; layout remains specific to the pattern. */
${selector} .${root}__${titles}{font-family:var(--cb-ui-font-display,Font2Light,"TT Livret Display",Georgia,serif)!important;font-weight:300!important}
${selector} .${root}__${titles} em{font-family:var(--cb-ui-font-accent,var(--font-unique,"TT Livret Display")),Georgia,serif!important;font-weight:300!important;font-style:italic!important}
${selector} .${root}__item-title{font-family:var(--cb-ui-font-display,Font2Light,"TT Livret Display",Georgia,serif)!important;font-weight:300!important}
${selector} .${root}__description{font-family:var(--cb-ui-font-body,FontRegular,Inter,Arial,sans-serif)}
${selector} .${root}__button{font-family:var(--cb-ui-font-medium,FontMedium,Inter,Arial,sans-serif)!important}
${selector},${selector} *{box-sizing:border-box}
${selector} img{max-width:100%}
${selector} [hidden]{display:none!important}
${selector} :is(a,button,input,summary):focus-visible{outline:2px solid currentColor;outline-offset:4px}
`+typographyCss(root)+(id==='steps'?stepsCss:'')+panelButtonCss(root)+appearanceCss(id);
}

export async function buildImportedUi({writePages=false}={}){
  let records;try{records=await json('data/ui-imports.json');}catch(error){if(error.code==='ENOENT')return null;throw error;}
  const manifest=(await json('data/ui-blocks.json')).filter(b=>!b.imported);
  // Remove only previously generated source variants from base components.
  for(const b of manifest){b.variants=[...new Map([...b.variants,...(b.legacyVariants||[])].filter(v=>!v.imported).map(v=>[v.id,v])).values()];delete b.legacyVariants;}
  const groups=new Map(),reports=[];
  for(const page of records){
    const raw=await read(`imports/${page.id}/source.html`),$=load(raw);
    const roots=$('.content-html-source').filter((i,n)=>!$(n).parents('.content-html-source').length);
    const area = root => page.type==='category' ? categoryArea(root) : root;
    const originalSlots=roots.map((i,n)=>area($(n)).html()).get();
    let sourceCss=$('style').map((i,n)=>$(n).text()).get().join('\n');
    const assets=(await json('data/assets.json')).assets;
    for(const node of roots.find('link[rel="stylesheet"][href]').toArray()){
      const url=new URL($(node).attr('href'),'https://couturebook.ru').href,local=assets[url]?.local;
      if(local)sourceCss+='\n'+await read('public'+local);
    }
    const cache=selectorsFor($,sourceCss),entries=[];
    for(const [selector,type] of sectionRules[page.id]){
      roots.find(selector).each((i,n)=>{if(!entries.some(e=>e.node===n))entries.push({node:n,type});});
    }
    // Any remaining authored top-level section also becomes a reusable pattern.
    roots.find('section').each((i,n)=>{if(!entries.some(e=>e.node===n||$(n).parents().toArray().includes(e.node)))entries.push({node:n,type:'feature-grid'});});
    entries.sort((a,b)=>a.node.startIndex-b.node.startIndex); // Stable source order below uses DOM position.
    const all=roots.find('*').toArray();entries.sort((a,b)=>all.indexOf(a.node)-all.indexOf(b.node));
    for(let i=0;i<entries.length;i++){
      const entry=entries[i],{type,node}=entry;
      // Nested headings are included in the containing component, not duplicated.
      if(type==='heading'&&entries.some(e=>e!==entry&&$(node).parents().toArray().includes(e.node)))continue;
      const root=manifest.find(b=>b.id===type)?.className||`cb-ui-${type}`;
      const variant=`${page.id}-${String(i+1).padStart(2,'0')}`;
      const title=$(node).find('h1,h2,h3').first().text().replace(/\s+/g,' ').trim()||patterns[type]?.[0]||'Заголовок секции';
      const scope=`.${root}[data-cb-ui-variant="${variant}"]`;
      const css=componentCss($,node,sourceCss,scope,cache);
      annotate($,node,type,root);$(node).attr('data-cb-ui-variant',variant);
      const item={...entry,root,variant,title,css,source:page.url};
      if(!groups.has(type))groups.set(type,[]);groups.get(type).push(item);
      entry.compiled=item;
    }
    standardizeMarkup($);
    // Capture after every annotation, so nested components remain intact.
    for(const entry of entries.filter(e=>e.compiled))entry.compiled.html=nativeSeo($.html(entry.node));
    const sections=entries.filter(e=>e.compiled).map(({compiled:c})=>({pattern:c.type,variant:c.variant,title:c.title,sourceClass:$(c.node).attr('class')}));
    reports.push({...page,sections});
    if(writePages){
      for(let i=0;i<roots.length;i++){
        const target=roots.eq(i),slot=page.type==='landing'?'content':i===0?'top':'bottom';
        // Keep the original author scripts and layout CSS on the page. Every UI
        // snippet also carries its own scoped dependencies for copying/insertion.
        const used=entries.filter(e=>e.compiled&&target.find(e.node).length).map(e=>e.compiled);
        const dependencies=[...new Set(used.map(e=>e.type))].map(id=>`<!-- CB:UI:${id} -->`).join('\n');
        await write(`imports/${page.id}/original-${slot}.html`,originalSlots[i]);
        const inner=area(target).html();
        await write(`imports/${page.id}/compiled-${slot}.html`,nativeSeo(inner)+'\n'+dependencies);
      }
    }
  }
  const runtime=await read('scripts/imported-pattern-runtime.js');
  for(const [id,variants]of groups){
    const root=variants[0].root,base=manifest.find(b=>b.id===id);
    let baseCss=base?await read(`ui-blocks/${id}/styles.css`):'';
    const marker='/* Imported page variants */';baseCss=baseCss.split(marker)[0];
    const css=baseCss+'\n'+marker+'\n'+variants.map(v=>v.css).join('\n')+canonicalCss(id,root);
    await write(`ui-blocks/${id}/styles.css`,css);
    // A standalone pattern has its own generic carousel/tab initialization.
    // Page scripts remain authoritative on complete imported pages.
    const script=runtime.replaceAll('__PATTERN_ID__',id);
    if(!base&&id!=='banner-slider')await write(`ui-blocks/${id}/script.js`,script);
    if(id!=='banner-slider')for(const v of variants)await write(`ui-blocks/${id}/${v.variant}.html`,v.html);
    const item=base||{id,title:patterns[id][0],description:patterns[id][1],className:root,appearance:appearanceRoles(id),variants:[],imported:true};
    item.variants.push(...variants.map(v=>({id:v.variant,title:`${v.title.slice(0,70)} · ${v.source}`,imported:true})));
    if(!base)manifest.push(item);
  }
  await write('data/ui-blocks.json',JSON.stringify(manifest,null,2)+'\n');
  await write('imports/pages-patterns.json',JSON.stringify(reports,null,2)+'\n');
  await standardizeLibrary();
  if(writePages){
    for(const page of records)for(const slot of page.type==='landing'?['content']:['top','bottom']){
      let html=await read(`imports/${page.id}/compiled-${slot}.html`);
      const used=[...html.matchAll(/<!-- CB:UI:([a-z0-9-]+) -->/g)].map(m=>m[1]);
      html=html.replace(/<!-- CB:UI:[a-z0-9-]+ -->/g,'');
      await write(`pages/${page.id}/${slot}.html`,indentHtml(html));
    }
  }
  return reports;
}
