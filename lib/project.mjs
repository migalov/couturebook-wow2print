import {faqMarkup,faqStyle} from '../public/faq.js';
import { indentHtml } from '../public/html-indent.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { randomUUID } from 'node:crypto';
import { localUiContent, attachUiStylesheet, portableUiContent } from './ui-css.mjs';
import { removeCatalogDependencies } from './catalog-dependencies.mjs';

import {widgetLabel} from '../public/widget-library.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = name => fs.readFile(path.join(ROOT, name), 'utf8');
export const json = async name => JSON.parse(await read(name));
const layoutSlots = ['header','footer','head','body-site','body-after-content','body-constructor'];
export async function list() {
  return { pages: await json('data/pages.json'), products: await json('data/products.json'), widgets: await json('data/widgets.json'), layout: layoutSlots, assets: (await json('data/assets.json')).assets, report: await json('imports/status-collection/report.json') };
}

export function validId(id) { return /^[a-z0-9][a-z0-9-]{0,100}$/.test(id); }
export function resourcePath(kind, id, slot) {
  if (!validId(id)) throw new Error('Invalid identifier');
  if (kind === 'pages' && slot === 'content') return `pages/${id}/content.html`;
  if (kind === 'categories' && ['top','bottom'].includes(slot)) return `pages/${id}/${slot}.html`;
  if (kind === 'products' && ['top','bottom','gallery'].includes(slot)) return `products/${id}/${slot}.html`;
  if (kind === 'widgets' && slot === 'source') return `widgets/${id}/source.html`;
  if (kind === 'layout' && layoutSlots.includes(id) && slot === 'source') return `layout/${id}.html`;
  throw new Error('Invalid resource or editable area');
}

export async function getResource(kind, id) {
  let slots, title;
  if (kind === 'categories' || kind === 'pages') {
    const page = (await json('data/pages.json')).find(p => p.id === id && (kind === 'categories' ? p.type === 'category' : ['landing','blog'].includes(p.type)));
    if (!page) throw new Error('Category not found');
    slots = page.slots; title = page.title;
  } else if (kind === 'products') {
    const product = (await json('data/products.json')).find(p => p.id === id);
    if (!product) throw new Error('Product not found');
    slots = ['top','gallery','bottom']; title = product.shortTitle || product.title;
  } else if (kind === 'widgets') {
    const widget = (await json('data/widgets.json')).find(w => w.id === id);
    if (!widget) throw new Error('Widget not found');
    slots = ['source']; title = widget.title;
  } else if (kind === 'layout' && layoutSlots.includes(id)) { slots = ['source']; title = id; }
  else throw new Error('Resource not found');
  const content = {};
  for (const slot of slots) content[slot] = await read(resourcePath(kind, id, slot));
  return { kind, id, title, slots, content };
}

export async function saveResource(kind, id, slot, content) {
  if (typeof content !== 'string' || Buffer.byteLength(content) > 2_000_000) throw new Error('Invalid content');
  if(kind==='categories' && slot==='top' && content.includes('data-cb-collection')){
    const page=(await json('data/pages.json')).find(p=>p.id===id && p.type==='category');
    if(page)content=await (await import('./collection-schema.mjs')).refreshSchema(page,content);
  }
  content=localUiContent(content);
  if (kind === 'pages' || kind === 'categories') content = indentHtml(content);
  const resource = await getResource(kind, id);
  if (!resource.slots.includes(slot)) throw new Error('Invalid area');
  if(kind==='widgets')await validateWidgetGraph(id,content);
  const name = resourcePath(kind, id, slot), target = path.join(ROOT, name);
  const previous = await read(name);
  const history = path.join(ROOT, 'data/history', kind, id, slot);
  await fs.mkdir(history, { recursive: true });
  await fs.writeFile(path.join(history, `${Date.now()}.html`), previous);
  // The target stays intact if writing the temporary file fails.
  const temporary = `${target}.tmp`;
  await fs.writeFile(temporary, content);
  await fs.rename(temporary, target);
  return content;
}

export async function writeCategoryExport(id, slot, content) {
  resourcePath('categories', id, slot);
  const target = path.join(ROOT, 'output/categories', id, slot + '.html');
  const html = indentHtml(await exportCode(content));
  await fs.mkdir(path.dirname(target), {recursive:true});
  const temporary = target + '.' + randomUUID() + '.tmp';
  await fs.writeFile(temporary, html);
  await fs.rename(temporary, target);
}

export function widgetTitle(value){
  if(typeof value!=='string') throw Error('Укажите название виджета');
  const title=value.trim().replace(/[ \t\n\r]+/g,' ').replace(/ё/g,'е').replace(/Ё/g,'Е')
    .replace(/(^|\s)(и|а|но|или|либо|в|во|к|ко|с|со|у|на|для|по|от|до|без|из|не|ни|под|за|о|об|при|через|над|перед) (?=\S)/giu,'$1$2\u00a0');
  if(!title || title.length>150) throw Error('Введите название виджета длиной от 1 до 150 символов');
  return title;
}

export function widgetInsertion(widget){
  const $=load('<div class="widget-container"></div>',{},false);
  $('div').attr(widget.hash?'data-hash':'data-local-widget',widget.hash||widget.id).text(widgetLabel(widget.hash && widget.cmsLabel || widget.title));
  return $.html();
}

// Patch the reference in place so unrelated CMS markup, CSS and scripts stay byte-identical.
export function updateWidgetReferences(html, widget, previousHash) {
  const $ = load(html, {sourceCodeLocationInfo:true}, false);
  const changes = [];
  $('.widget-container').each((_, node) => {
    const ref = $(node), local = ref.attr('data-local-widget');
    if (local ? local !== widget.id : !previousHash || ref.attr('data-hash') !== previousHash) return;
    const loc = node.sourceCodeLocation;
    const attr = loc.attrs[local ? 'data-local-widget' : 'data-hash'];
    const value = widget.hash ? `data-hash="${widget.hash}"` : `data-local-widget="${widget.id}"`;
    changes.push([attr.startOffset, attr.endOffset, value]);
    if (local && loc.attrs['data-hash']) {
      const duplicate = loc.attrs['data-hash'];
      changes.push([duplicate.startOffset, duplicate.endOffset, '']);
    }
    if (loc.endTag && node.children.every(child => child.type === 'text')) {
      const label = widgetLabel(widget.hash && widget.cmsLabel || widget.title);
      changes.push([loc.startTag.endOffset, loc.endTag.startOffset, $('<div>').text(label).html()]);
    }
  });
  for (const [start,end,value] of changes.sort((a,b)=>b[0]-a[0])) {
    html = html.slice(0,start) + value + html.slice(end);
  }
  return html;
}

async function updateWidgetUses(widget, previousHash, written) {
  const {usedOn} = (await widgetUses()).find(item => item.id === widget.id);
  for (const {kind,id,slot} of usedOn) {
    const name = resourcePath(kind,id,slot);
    const before = await read(name);
    const after = updateWidgetReferences(before,widget,previousHash);
    if (before === after) continue;
    const history = path.join(ROOT,'data/history',kind,id,slot);
    await fs.mkdir(history,{recursive:true});
    const backup = path.join(history,Date.now()+'.html');
    await fs.writeFile(backup,before,{flag:'wx'});
    const target = path.join(ROOT,name), temp = target+'.'+randomUUID()+'.tmp';
    try {
      await fs.writeFile(temp,after);
      if (await read(name) !== before) throw Error('Вставка изменена параллельно. Повторите сохранение.');
      await fs.rename(temp,target);
      written.push({target,backup,kind,id,slot,after});
    } finally {
      await fs.unlink(temp).catch(()=>{});
    }
  }
}

let widgetWrites=Promise.resolve();
export function renameWidget(id,value,hash,cmsLabel,saveContent){
  const write=widgetWrites.then(async()=>{
    const title=widgetTitle(value), widgets=await json('data/widgets.json');
    const widget=widgets.find(w=>w.id===id);
    if(!widget) throw Error('Виджет не найден');
    const previousHash = widget.hash;
    if(hash!==undefined){
      if(!id.startsWith('local-') || typeof hash!=='string' || (hash && !/^[a-f0-9]{32}$/i.test(hash)))
        throw Error('Проверьте хэш CMS');
      if(hash && widgets.some(w=>w.id!==id && w.hash?.toLowerCase()===hash.toLowerCase()))
        throw Error('Хэш уже используется другим виджетом');
      if(hash!==widget.hash) delete widget.cmsLabel;
      widget.hash=hash||null;
      if(hash && typeof cmsLabel==='string' && cmsLabel.trim()) widget.cmsLabel=cmsLabel.trim();
    }
    if(saveContent) await saveContent();
    if(widget.title===title && hash===undefined) return title;
    widget.title=title;
    const written=[];
    const temporary=path.join(ROOT,'data',`widgets-${randomUUID()}.tmp`);
    try{
      await fs.writeFile(temporary,JSON.stringify(widgets,null,2)+'\n',{flag:'wx'});
      if(hash!==undefined) await updateWidgetUses(widget, previousHash, written);
      await fs.rename(temporary,path.join(ROOT,'data/widgets.json'));
    }catch(error){
      await fs.unlink(temporary).catch(()=>{});
      await Promise.all(written.map(({backup,target})=>fs.copyFile(backup,target)));
      throw error;
    }
    for (const {kind,id,slot,after} of written) {
      if (kind==='categories') await writeCategoryExport(id,slot,after);
    }
    return title;
  });
  widgetWrites=write.catch(()=>{});
  return write;
}
export function createWidget(title,content,{recommendations=false,type}={}) {
  const write=widgetWrites.then(async()=>{
    title=widgetTitle(title);
    if(type==='faq')content=faqMarkup('',title,[])+'\n'+faqStyle;
    if(typeof content!=='string'||!content.trim()||Buffer.byteLength(content)>2_000_000)throw new Error('Invalid widget content');
    content=localUiContent(content);
    const widgets=await json('data/widgets.json'),id=`local-${randomUUID()}`;
    const widget={id,title,cmsId:null,hash:null,noDefaultStyle:false,createdAt:new Date().toISOString()};
    if(type==='faq')widget.type='faq';
    else if(recommendations) Object.assign(widget,{type:type==='cms-catalog'?type:'cms-products',noDefaultStyle:true});
    const directory=path.join(ROOT,'widgets',id),filename=path.join(directory,'source.html');
    const temporary=path.join(ROOT,'data',`widgets-${randomUUID()}.tmp`);
    await fs.mkdir(directory);
    try{
      await fs.writeFile(filename,content,{flag:'wx'});
      await fs.writeFile(temporary,JSON.stringify([...widgets,widget],null,2)+'\n',{flag:'wx'});
      await fs.rename(temporary,path.join(ROOT,'data/widgets.json'));
    }catch(error){
      await fs.unlink(temporary).catch(()=>{});await fs.unlink(filename).catch(()=>{});await fs.rmdir(directory).catch(()=>{});throw error;
    }
    return {...widget,usedOn:[]};
  });
  widgetWrites=write.catch(()=>{});return write;
}

async function validateWidgetGraph(id,content){
  const widgets=await json('data/widgets.json');
  async function visit(current,html,ancestry){
    if(ancestry.has(current))throw new Error('Виджет не может включать сам себя, в том числе через другие виджеты');
    if(ancestry.size>8)throw new Error('Too many nested widgets');
    const next=new Set([...ancestry,current]),$=load(html,{},false);
    for(const node of $('.widget-container').toArray()){
      const local=$(node).attr('data-local-widget'),hash=$(node).attr('data-hash');
      const target=widgets.find(w=>local?w.id===local:w.hash&&w.hash===hash);
      if(target)await visit(target.id,target.id===id?content:await read(`widgets/${target.id}/source.html`),next);
    }
  }
  await visit(id,content,new Set());
}

export async function rewriteAssets(html, reverse = false, remoteImages = false) {
  const { assets } = await json('data/assets.json');
  const byLocal = new Map(Object.entries(assets).map(([url, asset]) => [asset.local, url]));
  const isImage = value => /\.(avif|gif|ico|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(value);
  const rewrite = value => {
    if (reverse) return byLocal.get(value) || value;
    if (remoteImages && isImage(byLocal.get(value) || value)) return byLocal.get(value) || value;
    try {
      const url = new URL(value, 'https://couturebook.ru').href;
      if (assets[url]) return assets[url].local;
      if (url.includes('TT-LIVRET-DISPLAY-MEDIUM_0_69f1fadde500c6')) {
        return Object.entries(assets).find(([u]) => u.includes('TT-Livret-Display-Medium_'))?.[1].local || value;
      }
      return value;
    } catch { return value; }
  };
  const $ = load(html, {}, /<!doctype\s+html|<html[\s>]/i.test(html));
  $('img[src],source[src],script[src],link[rel="stylesheet"][href],link[rel="preload"][href],video[poster]').each((i, el) => {
    const attr = el.tagName === 'link' ? 'href' : el.tagName === 'video' ? 'poster' : 'src';
    $(el).attr(attr, rewrite($(el).attr(attr)));
  });
  const css = text => text.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi, (whole, quote, url) => `url("${rewrite(url.trim())}")`);
  $('style,[style]').each((i, el) => {
    if (el.tagName === 'style') $(el).text(css($(el).text()));
    else $(el).attr('style', css($(el).attr('style')));
  });
  let result = $.html();
  // Keep author HTML out of this transformation except at preview/export time.
  const pairs = reverse ? [...byLocal].map(([local,url]) => [local,url]) : Object.entries(assets).map(([url,a]) => remoteImages && isImage(url) ? [a.local,url] : [url,a.local]);
  for (const [from,to] of pairs.sort((a,b) => b[0].length - a[0].length)) result = result.split(from).join(to);
  return result;
}

export const previewForms = new Map([
  ['9', 'photobook'],
  ['55', 'photocards'],
  ['15', 'cliche']
]);

function safePreview(html) {
  const $ = load(html, {}, /<!doctype\s+html|<html[\s>]/i.test(html));
  $('script').each((i, el) => {
    const e = $(el), text = e.text(), src = e.attr('src') || '';
    if (/json/i.test(e.attr('type') || '')) return;
    const localCatalog = /^\/js\/cb-(?:(?:native|photobooks)-catalog|for-photographers)\.js(?:\?v=[a-f0-9]{12})?$/.test(src);
    if (src && !localCatalog && !/\/assets\/mirror\/|jquery[^/]*\.js|\/js\/(cbh|collection|seo)\.min\.js|\/js\/seo\.js|\/splide\.min\.js|\/widget\/assets\//i.test(src)) { e.remove(); return; }
    // local-preview removes the CMS cookie banner. Its inline handler needs excluded CMS helpers.
    if (text.includes('getCookie(cookieName)') && text.includes('.cookie-container .agree-button')) { e.remove(); return; }
    const form = e.attr('data-b24-form');
    if (form) {
      const key = previewForms.get(form.match(/^inline\/(\d+)\//)?.[1]);
      const placeholder = $('<div class="cb-local-form">Форма заявки · локальный предпросмотр</div>');
      if (key) placeholder.attr('data-preview-form',key);
      e.replaceWith(placeholder);
      return;
    }
    if (/bitrix|b24-form|roistat|metrika|yaCounter|VK\.|unisender|popupFor|dolyame|_tmr|yclid|__cbCookieConsent/i.test(text + src)) {
      e.remove();
    }
  });
  $('iframe,noscript,base').remove();
  $('img[src=""]').remove();
  $('form').attr('action','#').attr('onsubmit','return false');
  return $.html();
}

// A collection's wishlist already has its own layout, catalog runtime and shared JSON.
async function renderRelated($,ref,widget,exporting,widgets){
  const header=ref.siblings('header.cb-collection-heading');
  if(header.length!==1) throw Error('Для подборки нужен один заголовок секции');
  const hash=ref.attr('data-cb-cms-hash') || widget.hash;
  if(exporting && hash){
    if(!/^[a-f0-9]{32}$/i.test(hash) || widgets.some(w=>w.hash===hash && w.type!=='cms-products'))
      throw Error('Проверьте хэш вставки рекомендованной продукции');
    ref.replaceWith(widgetInsertion({...widget,hash})+'<script data-cb-related-products>'+await read('public/related-products.js')+'</script>');
    return;
  }
  const source=load(await read('widgets/'+widget.id+'/source.html'),{},false);
  const title=source('.widget-products-title').first();
  const cards=source('.widget-products__items > .widget-products__item');
  if(!cards.length) throw Error('В подборке нет карточек товаров');
  const previewId=ref.attr('data-cb-preview-node');
  if(title.length && !header.children('h2').length){
    const h2=$('<h2></h2>').html(title.html());
    if(previewId) h2.attr('data-cb-preview-proxy',previewId);
    header.append(h2);
  }
  const catalog=$('<div class="cb-native-catalog"><div class="cb-native-catalog__grid"></div></div>');
  catalog.children().append(cards);
  if(previewId) ref.html(catalog).attr('data-cb-preview-linked','true');
  else ref.replaceWith(catalog);
}

async function expandWidgets(html, depth = 0, ancestry = new Set(), localOnly = false) {
  if (depth > 8) throw new Error('Too many nested widgets');
  const $ = load(html, {}, /<!doctype\s+html|<html[\s>]/i.test(html));
  // Keep the original promo markup in the editable slot for later reuse.
  const config = $('script#cb-status-product-data').first();
  if (config.length && $('[data-cb-native-catalog]').length) {
    const {promoOrder} = JSON.parse(config.text());
    if (Array.isArray(promoOrder)) {
      $('[data-cb-native-catalog] aside [data-catalog-promo]').each((_, node) => {
        if (!promoOrder.includes($(node).attr('data-catalog-promo'))) $(node).closest('aside').remove();
      });
    }
  }
  const nodes = $('.widget-container[data-local-widget],.widget-container[data-hash]').toArray();
  const widgets = await json('data/widgets.json');
  for (const node of nodes) {
    const e = $(node), local = e.attr('data-local-widget'), hash = e.attr('data-hash');
    const widget = widgets.find(w => local ? w.id === local : w.hash && w.hash === hash);
    if(widget?.type==='cms-products' && e.parent().is('.cb-status-related')){
      await renderRelated($,e,widget,localOnly,widgets);
      continue;
    }
    if(localOnly && local && widget?.hash){
      e.replaceWith(widgetInsertion(widget));
      continue;
    }
    if(localOnly&&!local){
      if(!e.children().length) e.text(widgetLabel(widget ? widget.cmsLabel || widget.title : e.text()));
      continue;
    }
    if (!widget) {if(localOnly)throw new Error(`Unknown local widget: ${local}`);continue;}
    if (ancestry.has(widget.id)) throw new Error(`Cyclic widget: ${widget.id}`);
    const source=await read(`widgets/${widget.id}/source.html`);
    // Idea pages already load the dictionary and render both grids from these tabs.
    let expanded;
    if(widget.type==='cms-catalog' && e.parent().is('.cb-idea-tabs')){
      const catalog=load(source,{},false)('.container-widget').first();
      catalog.find('script,style').remove();
      expanded=catalog.prop('outerHTML');
    }else{
      expanded=await expandWidgets(source, depth + 1, new Set([...ancestry, widget.id]),localOnly);
    }
    // Only the interactive draft carries this marker. Its widget is one selectable unit.
    if(e.attr('data-cb-preview-node'))e.html(expanded).attr('data-cb-preview-linked','true');
    else e.replaceWith(expanded);
  }
  return $.html();
}

export async function exportCode(content,{includeUiStyles=true}={}){
  if(typeof content!=='string'||Buffer.byteLength(content)>2_000_000)throw new Error('Invalid content');
  const expanded=await expandWidgets(content,0,new Set(),true);
  const collectionSlot = expanded.includes('data-cb-collection-id') &&
    load(expanded,{},false).root().children('.cb-collection-page[data-cb-collection-id]').length > 0;
  return rewriteAssets(includeUiStyles===false || collectionSlot ? localUiContent(expanded) : await portableUiContent(expanded),true);
}

export async function buildPage(kind, id, override = {}) {
  if (!validId(id)) throw new Error('Invalid identifier');
  let html;
  const importedPage = ['pages','categories'].includes(kind) ? (await json('data/pages.json')).find(p=>p.id===id) : null;
  if(kind==='blog-catalog'){
    html=await read('imports/blog/source.html');
    for(const name of ['HEADER','FOOTER']){
      const start=`<!-- BEGIN ${name} -->`,end=`<!-- END ${name} -->`,a=html.indexOf(start),b=html.indexOf(end,a+start.length);
      if(a>=0&&b>a)html=html.slice(0,a+start.length)+await read(`layout/${name.toLowerCase()}.html`)+html.slice(b);
    }
  } else if (importedPage?.shell) {
    const resource=await getResource(kind,id);
    html=await read(importedPage.shell);
    for(const slot of resource.slots)html=html.replace(`<!-- CB:${slot.toUpperCase()} -->`,()=>override[slot]??resource.content[slot]);
    for(const name of ['HEADER','FOOTER']){
      const start=`<!-- BEGIN ${name} -->`,end=`<!-- END ${name} -->`,a=html.indexOf(start),b=html.indexOf(end,a+start.length);
      if(a>=0&&b>a)html=html.slice(0,a+start.length)+(override[name.toLowerCase()]??await read(`layout/${name.toLowerCase()}.html`))+html.slice(b);
    }
  } else if (kind === 'products') {
    const resource = await getResource(kind, id);
    const $ = load(await read(`imports/produkciya/${id}/preview.html`));
    // Replace enabled slots, and make disabled optional slots visible when content is added.
    for (const slot of resource.slots) {
      const content = override[slot] ?? resource.content[slot];
      const selector = slot === 'gallery' ? '.content-html-source.mt-3' : `.container.content-html-source:has(> .${slot === 'top' ? 'mt-3' : 'my-5'})`;
      const target = $(selector).first();
      if (target.length) {
        if (slot === 'gallery') target.html(content); else target.children().first().html(content);
      } else if (content.trim()) {
        const block = `<div class="container content-html-source"><div class="${slot === 'top' ? 'mt-3' : 'my-5 mx-0'}">${content}</div></div>`;
        if (slot === 'top') $('.calculation-container').first().before(block);
        else if (slot === 'gallery') $('.calculation-gallery-container').first().after(`<div class="content-html-source mt-3">${content}</div>`);
        else $('.calculation-container').first().after(block);
      }
    }
    html = $.html();
    // Imported product shells share our editable local header/footer as well.
    for (const name of ['HEADER','FOOTER']) {
      const start = `<!-- BEGIN ${name} -->`, end = `<!-- END ${name} -->`;
      const a = html.indexOf(start), b = html.indexOf(end, a + start.length);
      if (a >= 0 && b > a) html = html.slice(0,a + start.length) + await read(`layout/${name.toLowerCase()}.html`) + html.slice(b);
    }
  } else {
    html = await read('layout/category.html');
    const category = await getResource('categories', id === 'status-collection' ? id : 'status-collection');
    html = html.replace('<!-- CB:TOP -->', () => kind === 'widgets' ? `<div class="content-html-source">${override.source ?? ''}</div>` : override.top ?? category.content.top);
    html = html.replace('<!-- CB:BOTTOM -->', () => kind === 'widgets' ? '' : override.bottom ?? category.content.bottom);
    if (kind === 'widgets') {
      const $ = load(html);
      $('.bg-content-site').remove();
      html = $.html();
    }
    for (const slot of ['header','footer']) html = html.replace(`<!-- CB:${slot.toUpperCase()} -->`, () => override[slot] ?? '');
    // Markers are filled below from disk unless an explicit layout override was supplied.
    // (The caller always provides header/footer through the wrapper.)
  }
  html = safePreview(await expandWidgets(html));
  html = await rewriteAssets(html,false,Boolean(importedPage?.remoteImages));
  const $ = load(html);
  const localPages=[...await json('data/pages.json'), ...await json('data/products.json')];
  $('a[href]').each((i,el) => {
    const e = $(el), href = e.attr('href');
    const normalized = href.replace('https://couturebook.ru','');
    const local=localPages.find(p=>p.url===normalized.split(/[?#]/)[0]);
    if(local)e.attr('href',normalized);
    else if (/^\/produkciya\/status-[a-z0-9-]+$/.test(normalized)) e.attr('href', normalized);
    else if (!href.startsWith('#') && !/^(tel:|mailto:|https?:|\/assets\/)/.test(href)) e.attr('href',new URL(href,'https://couturebook.ru').href);
  });
  $('body').append('<script src="/local-preview.js"></script>');
  return $.html();
}

export async function previewPage(kind, id, overrides = {}) {
  const actual = { header: await read('layout/header.html'), footer: await read('layout/footer.html'), ...overrides };
  if (kind === 'widgets' && actual.source === undefined) actual.source = (await getResource(kind,id)).content.source;
  let html = await buildPage(kind,id,actual);
  for (const [slot,label] of [['head','HEAD'],['body-site','BODY SITE'],['body-after-content','BODY AFTER CONTENT'],['body-constructor','BODY CONSTRUCTOR']]) {
    const start = `<!-- BEGIN ${label} -->`, end = `<!-- END ${label} -->`;
    const a = html.indexOf(start), b = html.indexOf(end,a + start.length);
    const content = await rewriteAssets(safePreview(overrides[slot] ?? await read(`layout/${slot}.html`)),false,['pages','categories'].includes(kind)&&(await json('data/pages.json')).some(p=>p.id===id&&p.remoteImages));
    if (a >= 0 && b > a) html = html.slice(0,a + start.length) + content + html.slice(b);
    else html = html.replace('</body>',content + '</body>');
  }
  if(kind==='categories') {
    const $=load(html);
    removeCatalogDependencies($,(await json('data/assets.json')).assets);
    html=$.html();
  }
  return attachUiStylesheet(html);
}

export async function widgetUses() {
  const widgets = await json('data/widgets.json');
  const all = await list();
  const candidates = [...all.pages.map(p => [p.type==='category'?'categories':'pages',p.id]), ...all.products.map(p => ['products',p.id]), ...all.widgets.map(w=>['widgets',w.id]), ...layoutSlots.map(s => ['layout',s])];
  const byId=new Map(widgets.map(w=>[w.id,w])),byHash=new Map(widgets.filter(w=>w.hash).map(w=>[w.hash,w]));
  widgets.forEach(w=>w.usedOn=[]);
  for (const [kind,id] of candidates) {
    const resource = await getResource(kind,id);
    for (const [slot,html] of Object.entries(resource.content)) {
      const $=load(html,{},false),used=new Set();
      for(const node of $('.widget-container').toArray()){
        const local=$(node).attr('data-local-widget'),widget=local?byId.get(local):byHash.get($(node).attr('data-hash'));
        if(widget)used.add(widget);
      }
      for(const widget of used)widget.usedOn.push({kind,id,slot});
    }
  }
  return widgets;
}
