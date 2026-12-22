import { indentHtml } from '../public/html-indent.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { load } from 'cheerio';
import { ROOT, read, json, validId } from './project.mjs';
import { localUiContent } from './ui-css.mjs';
import { categorySource, categoryAssets } from './category-import.mjs';
import { categoryArea, setCategoryMarker } from './category-areas.mjs';

export function pageUrl(value, pages, currentId) {
  if (typeof value !== 'string') throw Error('Укажите URL страницы');
  const raw = value.trim().replace(/^https?:\/\/(?:www\.)?couturebook\.ru(?=\/|$)/i, '');
  const url = raw.startsWith('/') ? raw : '/' + raw;
  if (url === '/' && currentId === 'home' && raw === '/') return url;
  if (url.length > 512 || !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(url))
    throw Error('Введите путь, например /about_project/team. Допустимы латинские буквы, цифры, дефис и подчеркивание.');
  const pathname = url.replace(/\/$/, '');
  if (/^\/(admin|api|preview|preview-forms|ui-kit|widget|produkciya|assets|css|js|index)(\/|$)/i.test(pathname) || pathname === '/blog')
    throw Error('Этот адрес зарезервирован');
  if (pages.some(p => p.id !== currentId && (p.url || '/' + p.id) === pathname))
    throw Error('Страница с таким адресом уже существует');
  return pathname;
}

export function pageInput(data) {
  const type=data.type??'landing';
  if(!['landing','category','blog'].includes(type))throw Error('Неизвестный тип страницы');
  if (typeof data.title !== 'string' || !data.title.trim() || data.title.trim().length > 150) throw Error('Укажите название: от 1 до 150 символов');
  const id = String(data.slug || '').replace(/^\/+|\/+$/g, '');
  if (!validId(id)) throw Error('Адрес: латинские буквы в нижнем регистре, цифры и дефис');
  if (/^(admin|api|preview|ui-kit|widget|produkciya|assets|index|status-collection)$/.test(id)) throw Error('Этот адрес зарезервирован');
  if (type==='landing'&&!['center', 'full'].includes(data.display)) throw Error('Выберите отображение страницы');
  if (typeof data.content !== 'string' || Buffer.byteLength(data.content) > 2_000_000) throw Error('HTML не должен превышать 2 МБ');
  return { id, title: data.title.trim(), type, ...(type==='landing'?{display:data.display}:{}) };
}

export function categoryParts(html) {
  if(!/<!doctype\s+html|<html[\s>]/i.test(html))throw Error('Для категории нужен полный HTML страницы с каталогом и двумя областями .content-html-source');
  const $=load(html);
  const roots=$('.content-html-source').filter((i,n)=>!$(n).parents('.content-html-source').length);
  if(roots.length!==2)throw Error(`В категории должны быть две области .content-html-source — над каталогом и под ним. Найдено: ${roots.length}`);
  if($('.calculation-container').length)throw Error('Это страница продукта. Импортируйте страницу категории');
  if(roots.find('.bg-content-site,.category-block').length)throw Error('Каталог не должен находиться в редактируемой области');
  const nodes=$('*').toArray(),catalog=$('.bg-content-site').toArray().find(n=>nodes.indexOf(n)>nodes.indexOf(roots[0])&&nodes.indexOf(n)<nodes.indexOf(roots[1]));
  if(!catalog)throw Error('Между редактируемыми областями не найден системный каталог .bg-content-site');
  const content={};
  for(const [index,slot] of ['top','bottom'].entries()){
    const root=roots.eq(index);
    content[slot]=localUiContent(categoryArea(root).html()||'');
    setCategoryMarker(root,slot);
  }
  // The CMS guard reloads when a fragment-rendered preview has no html lang.
  // Local navigation belongs to the editor; keep the original guard in the HTTP source only.
  $('script:not([src])').each((i,node)=>{
    const code=$(node).text();
    if(/function\s+reloadPage\s*\(/.test(code)&&/hasAttribute\(['"]lang['"]\)/.test(code)&&/location\.reload\(\)/.test(code))$(node).remove();
  });
  return {content,shell:$.html()};
}

export function blogParts(html) {
  if(!/<!doctype\s+html|<html[\s>]/i.test(html))throw Error('Для блога нужен полный HTML статьи');
  const $=load(html);
  const roots=$('.content-html-source').filter((i,n)=>!$(n).parents('.content-html-source').length);
  if(roots.length!==1)throw Error('В статье должна быть одна область .content-html-source');
  if($('.calculation-container,.bg-content-site .category-block').length)throw Error('Это страница каталога или продукта');
  const content={content:localUiContent(roots.html()||'')};
  roots.html('<!-- CB:CONTENT -->');
  return {content,shell:$.html()};
}

export function importContent(html) {
  if (!html.trim()) return '';
  const full = /<!doctype\s+html|<html[\s>]/i.test(html);
  const $ = load(html, {}, full);
  if (!full) return localUiContent($.html());
  const roots = $('.content-html-source').filter((i, n) => !$(n).parents('.content-html-source').length);
  if (roots.length > 1) throw Error('В HTML несколько редактируемых областей. Импортируйте код одной области, чтобы не перенести системный каталог.');
  if (!roots.length) throw Error('В полной странице не найдена .content-html-source. Вставьте HTML нужной области.');
  const content = roots.first();
  // Keep author dependencies, including rules that sit outside the editable root.
  const dependencies = $('style,link[rel="stylesheet"],script').filter((i, n) => !$(n).closest('.content-html-source').length && !/json/i.test($(n).attr('type') || ''));
  const wrapper=content.clone().removeClass('content-html-source');
  if(!wrapper.attr('class'))wrapper.removeAttr('class');
  const body=Object.keys(wrapper.get(0).attribs).length?$.html(wrapper):content.html();
  return localUiContent(dependencies.map((i, n) => $.html(n)).get().join('\n') + '\n' + body);
}

let writes = Promise.resolve();
function queueWrite(action) {
  const job = writes.then(action);
  writes = job.catch(() => {});
  return job;
}

export function updatePageUrl(kind, id, value, saveContent) {
  return queueWrite(async () => {
    const pages = await json('data/pages.json');
    const page = pages.find(p => p.id === id && (p.type === 'category' ? 'categories' : 'pages') === kind);
    if (!page) throw Error('Страница не найдена');
    page.url = pageUrl(value, pages, id);
    const temporary = path.join(ROOT, 'data', `pages-${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, JSON.stringify(pages, null, 2) + '\n', { flag: 'wx' });
      const content = await saveContent();
      await fs.rename(temporary, path.join(ROOT, 'data/pages.json'));
      return {url:page.url, content};
    } finally {
      await fs.unlink(temporary).catch(() => {});
    }
  });
}

export function createPage(data) {
  return queueWrite(async () => {
    const values = pageInput(data), pages = await json('data/pages.json');
    if (pages.some(p => p.id === values.id)) throw Error('Этот локальный ID уже занят');
    const url = pageUrl(data.url || (values.type==='blog'?'/blog/':'/') + values.id, pages);
    let content,shell,rawSource=data.content,source,warnings=[];
    if(values.type==='blog'){
      if(data.sourceUrl){
        if(data.content.trim())throw Error('Выберите один источник: ссылка или HTML');
        const downloaded=await categorySource(data.sourceUrl);rawSource=downloaded.html;source=downloaded.source;
        if(!new URL(source).pathname.startsWith('/blog/'))throw Error('Укажите ссылку на статью /blog/');
      }
      ({content,shell}=blogParts(rawSource));
    }
    else if(values.type==='category'){
      if(data.sourceUrl){
        if(data.content.trim())throw Error('Выберите один источник: ссылка или HTML');
        const downloaded=await categorySource(data.sourceUrl);rawSource=downloaded.html;source=downloaded.source;
      }
      categoryParts(rawSource); // Validate before downloading any dependencies.
      const localized=await categoryAssets(rawSource,source);warnings=localized.warnings;
      ({content,shell}=categoryParts(localized.html));
    }
    else {
    content={content:importContent(data.content)};
    const $ = load(await read('layout/category.html'));
    $('.bg-content-site,.container-breadcrumb,script[type="application/ld+json"]').remove();
    const roots = $('.content-html-source');
    roots.slice(1).remove();
    roots.first().replaceWith(`<div class="container${values.display === 'center' ? ' page-full-container' : ''}"><div class="content-html-source"><!-- CB:CONTENT --></div></div>`);
    $('title').text(values.title);
    shell=$.html();
    }
    const page = { ...values, url, slots: Object.keys(content), shell: `pages/${values.id}/shell.html`, remoteImages: true, createdAt: new Date().toISOString(),...(source?{source}:{}) };
    const directory = path.join(ROOT, 'pages', page.id), temporary = path.join(ROOT, 'data', `pages-${randomUUID()}.tmp`);
    await fs.mkdir(directory); // An existing directory is never overwritten.
    try {
      for(const [slot,html] of Object.entries(content))await fs.writeFile(path.join(directory, slot+'.html'), indentHtml(html), { flag: 'wx' });
      await fs.writeFile(path.join(directory, 'shell.html'), shell, { flag: 'wx' });
      if (rawSource.trim()) await fs.writeFile(path.join(directory, 'import-source.html'), rawSource, { flag: 'wx' });
      if(values.type==='category')await fs.writeFile(path.join(directory,'import-report.json'),JSON.stringify({source,importedAt:page.createdAt,warnings},null,2)+'\n',{flag:'wx'});
      await fs.writeFile(temporary, JSON.stringify([...pages, page], null, 2) + '\n', { flag: 'wx' });
      await fs.rename(temporary, path.join(ROOT, 'data/pages.json'));
    } catch (error) {
      await fs.unlink(temporary).catch(() => {});
      for (const name of ['content.html','top.html','bottom.html', 'shell.html', 'import-source.html','import-report.json']) await fs.unlink(path.join(directory, name)).catch(() => {});
      await fs.rmdir(directory).catch(() => {});
      throw error;
    }
    return {...page,importWarnings:warnings};
  });
}
