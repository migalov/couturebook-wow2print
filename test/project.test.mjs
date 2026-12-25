import test, { after, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { ROOT, read, list, getResource, resourcePath, previewPage, rewriteAssets, widgetUses } from '../lib/project.mjs';
import { uiBlocks, uiBlock, uiBlockPage } from '../lib/ui-blocks.mjs';
import { currentAppearance, currentBackground, setElementAppearance, setBlockBackground, textureUrl } from '../public/ui-appearance.js';
import { extractWidgetSection } from '../lib/widget-extraction.mjs';

process.env.PORT = '3108';
const { server } = await import('../server.mjs');
await new Promise(resolve=>server.listening ? resolve() : server.once('listening',resolve));
after(()=>new Promise(resolve=>server.close(resolve)));
const base = 'http://127.0.0.1:3108';
test('restart rejects foreign origins and requires a watch process', async () => {
  const restart = Origin => fetch(base+'/api/restart', {method:'POST', headers:{Origin}});
  const instance = async () => (await (await fetch(base+'/api/live-reload')).json()).instance;
  const before = await instance();
  assert.ok(before);
  assert.equal((await restart('https://example.org')).status, 403);
  assert.equal((await restart(base)).status, 409);
  assert.equal(await instance(), before);
});
const put = (kind,id,slot,content,origin=base) => fetch(`${base}/api/resource/${kind}/${id}`,{method:'PUT',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({slot,content})});

const categoryFixture='<!doctype html><html><head><title>Imported category</title><style>.imported-category{color:#231f20;background:#fff}</style></head><body><!-- BEGIN HEADER --><header>CMS header</header><!-- END HEADER --><main class="imported-category"><div class="container content-html-source"><div style="margin:15px auto"><section id="imported-top"><h1>Category top</h1></section></div></div><div class="bg-content-site"><div class="category-block" data-product="actual-product"><a href="/produkciya/actual-product">Actual product</a></div></div><div class="container content-html-source"><div style="margin:15px auto"><section id="imported-bottom"><h2>Category bottom</h2></section></div></div></main><!-- BEGIN FOOTER --><footer>CMS footer</footer><!-- END FOOTER --></body></html>';

test('category shells omit the CMS reload guard and widget expansion preserves document attributes',async()=>{
  const {categoryParts}=await import('../lib/page-creation.mjs');
  const guard='<script>function reloadPage(){if(!document.documentElement.hasAttribute("lang")){location.reload();}}reloadPage();</script>';
  const shell=categoryParts(categoryFixture.replace('</body>',guard+'</body>')).shell;
  assert.doesNotMatch(shell,/location\.reload\(\)/);
  const html=load(await previewPage('categories','status-collection'));
  // The original shell is a fragment; the complete imported shell below has attributes.
  const original=await read('data/pages.json'),id='test-document-attributes-'+Date.now();
  try{
    const response=await fetch(base+'/api/categories',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({title:'Document attributes',slug:id,content:categoryFixture.replace('<html>','<html lang="ru" data-import-check="kept">').replace('<body>','<body data-body-check="kept">')})});
    assert.equal(response.status,201);
    const $=load(await previewPage('categories',id));
    assert.equal($('html').attr('lang'),'ru');assert.equal($('html').attr('data-import-check'),'kept');assert.equal($('body').attr('data-body-check'),'kept');
  }finally{await fs.writeFile(path.join(ROOT,'data/pages.json'),original);await fs.rm(path.join(ROOT,'pages',id),{recursive:true,force:true});}
});

test('category assets mirror CSS and relative fonts, retain remote images and report failed resources',async()=>{
  const {categoryAssets}=await import('../lib/category-import.mjs'),original=await read('data/assets.json'),originalFetch=globalThis.fetch,created=[];
  const prefix='https://couturebook.ru/test-import-assets-'+Date.now(),requests=[];
  const fetchMock=mock.method(globalThis,'fetch',async(url,options)=>{
    requests.push(url);
    if(url===prefix+'/theme.css')return new Response('@font-face{font-family:Test;src:url("./font.woff2")} .image{background:url("./photo.jpg")}',{headers:{'Content-Type':'text/css'}});
    if(url===prefix+'/font.woff2')return new Response('test-font');
    if(url===prefix+'/missing.css')return new Response('',{status:404});
    if(String(url).startsWith('https:'))throw Error('Unexpected request: '+url);
    return originalFetch(url,options);
  });
  try{
    const result=await categoryAssets(`<html><head><link rel="stylesheet" href="${prefix}/theme.css"><link rel="stylesheet" href="${prefix}/missing.css"></head><body><img src="./photo.jpg"></body></html>`,prefix+'/page');
    const assets=(await list()).assets;
    for(const url of [prefix+'/theme.css',prefix+'/font.woff2']){assert.ok(assets[url]);created.push(assets[url].local);}
    const $=load(result.html);assert.match($('link').first().attr('href'),/^\/assets\/mirror\//);
    assert.equal($('img').attr('src'),prefix+'/photo.jpg');assert.ok(!requests.some(url=>url.endsWith('photo.jpg')));
    const css=await read('public'+assets[prefix+'/theme.css'].local);assert.ok(css.includes(assets[prefix+'/font.woff2'].local));assert.ok(css.includes(prefix+'/photo.jpg'));
    assert.equal(result.warnings.length,1);assert.equal(result.warnings[0].url,prefix+'/missing.css');
    const before=requests.length;await categoryAssets(`<html><head><link rel="stylesheet" href="${prefix}/theme.css"></head></html>`);assert.equal(requests.length,before);
    const beforeCatalog=requests.length;
    const catalog=await categoryAssets('<html><head><link rel="stylesheet" href="/css/catalog-page.css?v=2"><link rel="preload" as="script" href="/js/catalog-page.js"></head><body><script src="https://couturebook.ru/js/catalog-page.js?v=2"></script></body></html>');
    assert.equal(load(catalog.html)('link,script').length,0);
    assert.equal(requests.length,beforeCatalog);
  }finally{fetchMock.mock.restore();await fs.writeFile(path.join(ROOT,'data/assets.json'),original);for(const local of created)await fs.unlink(path.join(ROOT,'public',local));}
});

test('category import creates two editable areas and keeps actual catalog only in its shell',async()=>{
  const registry=await read('data/pages.json'),created=[];
  const post=data=>fetch(base+'/api/categories',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)});
  try{
    const slug='test-category-'+Date.now();
    const response=await post({title:'Imported category',slug,content:categoryFixture});
    assert.equal(response.status,201);const {page}=await response.json();created.push(page.id);
    assert.equal(page.type,'category');assert.deepEqual(page.slots,['top','bottom']);assert.equal(page.display,undefined);
    const resource=await getResource('categories',page.id);
    assert.match(resource.content.top,/Category top/);assert.match(resource.content.bottom,/<section id="imported-bottom">\n\t<h2>Category bottom<\/h2>\n<\/section>/);
    for(const html of Object.values(resource.content))assert.doesNotMatch(html,/Actual product|bg-content-site|Category (top|bottom).*Category (top|bottom)/s);
    assert.equal(await read(`pages/${page.id}/import-source.html`),categoryFixture);
    assert.match(await read(page.shell),/CB:TOP/);assert.match(await read(page.shell),/CB:BOTTOM/);
    let rendered=load(await(await fetch(base+page.url)).text());
    assert.equal(rendered('.bg-content-site .category-block').length,1);assert.equal(rendered('[data-product=actual-product]').text(),'Actual product');
    assert.equal(rendered('#imported-top').closest('.content-html-source').nextAll('.bg-content-site').length,1);
    assert.equal((await put('categories',page.id,'top','<h1 id="changed-top">Edited top</h1>')).status,200);
    rendered=load(await previewPage('categories',page.id));assert.equal(rendered('#changed-top').text(),'Edited top');assert.equal(rendered('#imported-bottom > h2').text(),'Category bottom');assert.equal(rendered('.category-block').length,1);
    for(const slot of page.slots){const html=await(await fetch(`${base}/api/export/categories/${page.id}/${slot}`)).text();assert.doesNotMatch(html,/Actual product|category-block|<html|<body/);}
    assert.equal((await post({title:'Collision',slug,content:categoryFixture})).status,400);
    for(const content of ['<section>Fragment</section>',categoryFixture.replace('class="bg-content-site"','class="not-catalog"'),categoryFixture.replace('class="bg-content-site"','class="calculation-container"'),categoryFixture.replace('content-html-source','other-root')]){
      assert.equal((await post({title:'Invalid category',slug:'test-invalid-category',content})).status,400);
    }
    assert.equal((await fetch(base+'/api/categories',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({})})).status,403);
  }finally{
    await fs.writeFile(path.join(ROOT,'data/pages.json'),registry);
    for(const id of created)for(const directory of ['pages','data/history/categories'])await fs.rm(path.join(ROOT,directory,id),{recursive:true,force:true});
  }
});

test('URL category imports retain original HTTP source and reject off-site URLs and redirects',async()=>{
  const {categorySource,categoryUrl}=await import('../lib/category-import.mjs');
  for(const url of ['http://couturebook.ru/a','https://evil.example/a','https://couturebook.ru:444/a','https://user:pass@couturebook.ru/a','https://127.0.0.1/a'])assert.throws(()=>categoryUrl(url));
  const originalFetch=globalThis.fetch,registry=await read('data/pages.json');let id;
  const fetchMock=mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='https://couturebook.ru/test-category-source')return new Response(categoryFixture,{headers:{'Content-Type':'text/html; charset=utf-8'}});
    if(url==='https://couturebook.ru/test-category-redirect')return new Response(null,{status:302,headers:{Location:'https://example.com/private'}});
    if(url==='https://couturebook.ru/test-category-error')return new Response('Error',{status:404});
    if(url==='https://couturebook.ru/test-category-json')return new Response('{}',{headers:{'Content-Type':'application/json'}});
    if(String(url).startsWith('https:'))throw Error('Unexpected network request: '+url);
    return originalFetch(url,options);
  });
  try{
    const response=await fetch(base+'/api/categories',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({title:'From URL',slug:'test-url-category-'+Date.now(),content:'',sourceUrl:'https://couturebook.ru/test-category-source'})});
    assert.equal(response.status,201);const {page}=await response.json();id=page.id;
    assert.equal(page.source,'https://couturebook.ru/test-category-source');assert.equal(await read(`pages/${id}/import-source.html`),categoryFixture);
    await assert.rejects(categorySource('https://couturebook.ru/test-category-redirect'));
    await assert.rejects(categorySource('https://couturebook.ru/test-category-error'));
    await assert.rejects(categorySource('https://couturebook.ru/test-category-json'));
  }finally{fetchMock.mock.restore();await fs.writeFile(path.join(ROOT,'data/pages.json'),registry);if(id)await fs.rm(path.join(ROOT,'pages',id),{recursive:true});}
});

test('imported components inherit normal text colors without selection or hover colors',async()=>{
  const {componentCss}=await import('../lib/imported-ui.mjs');
  const $=load('<main class="page"><section class="panel"><h2>Readable heading</h2></section></main>');
  const css=componentCss($,$('.panel')[0],'.page{color:#231f20}.page ::selection{background:#860808;color:#fff}.page:hover{color:#fff}.panel h2{color:inherit}.panel button{background:var(--bronze);color:#fff}', '.component');
  assert.match(css,/\.component\{color:#231f20\}/);
  assert.doesNotMatch(css,/\.component\{color:#fff\}/);
  assert.match(css,/\.component h2\{color:inherit\}/);
});

test('imported button backgrounds have a fallback when a theme variable is missing',async()=>{
  const {componentCss}=await import('../lib/imported-ui.mjs');
  const $=load('<main class="page"><section class="panel"><button>Request</button></section></main>');
  const css=componentCss($,$('.panel')[0],'.panel button{background:var(--bronze);color:#fff}', '.component');
  assert.match(css,/background:var\(--bronze, #ab9371\)/);
});

test('create and import pages preserve the local shell, reject collisions and never import a system catalog',async()=>{
  const original=await read('data/pages.json'),created=[];
  const post=data=>fetch(base+'/api/pages',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)});
  try{
    for(const [suffix,content] of [['empty',''],['import','<!doctype html><html><head><style>.imported{color:red}</style></head><body><header>Do not copy this header</header><main class="content-html-source"><section class="imported"><h1>Imported story</h1></section></main></body></html>']]){
      const id='test-page-'+suffix+'-'+Date.now();
      const response=await post({title:'Test page',slug:id,display:'full',content});
      assert.equal(response.status,201);const {page}=await response.json();created.push(page.id);
      assert.equal((await post({title:'Collision',slug:id,display:'full',content:''})).status,400);
      const resource=await getResource('pages',page.id);assert.deepEqual(resource.slots,['content']);
      const preview=load(await (await fetch(base+page.url)).text());
      assert.equal(preview('.bg-content-site,.category-block').length,0);
      assert.ok(preview('.content-html-source').length);
      if(content){assert.match(resource.content.content,/Imported story|color:red/);assert.doesNotMatch(resource.content.content,/Do not copy this header/);assert.ok(preview('.imported').length);assert.equal(await read(`pages/${page.id}/import-source.html`),content);}
    }
    for(const slug of ['../escape','admin','api','ui-kit'])assert.equal((await post({title:'Test',slug,display:'center',content:''})).status,400);
    assert.equal((await post({title:'Test',slug:'test-bad-import',display:'full',content:'<html><body><div class="content-html-source">Top</div><div class="bg-content-site">Catalog</div><div class="content-html-source">Bottom</div></body></html>'})).status,400);
    assert.equal((await fetch(base+'/api/pages',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({})})).status,403);
  }finally{
    await fs.writeFile(path.join(ROOT,'data/pages.json'),original);
    for(const id of created)await fs.rm(path.join(ROOT,'pages',id),{recursive:true});
  }
});

test('full-document import retains classes that scope the editable area styles',async()=>{
  const {importContent}=await import('../lib/page-creation.mjs');
  const html=importContent('<!doctype html><html><head><style>.travel-page h2{color:red}</style></head><body><main class="content-html-source travel-page"><h2>Story</h2></main></body></html>');
  const $=load(html,{},false);
  assert.equal($('.travel-page h2').text(),'Story');
  assert.match($('style').text(),/\.travel-page h2/);
  assert.equal($('.content-html-source').length,0);
});

test('standalone widgets and interactive drafts preserve isolation and do not change source',async()=>{
  const original=await read('data/widgets.json');let id;
  try{
    const response=await fetch(base+'/api/widgets',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({title:'New widget',content:''})});
    assert.equal(response.status,201);id=(await response.json()).widget.id;
    const resource=await getResource('widgets',id);assert.match(resource.content.source,/cb-custom-widget/);
    for(const editor of [false,true]){
      const draft=await fetch(`${base}/api/preview/widgets/${id}`,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({slot:'source',content:'<div class="widget-container" data-cb-preview-node="n1" data-local-widget="imported-435"></div>',editor})});
      const {url}=await draft.json(),rendered=await fetch(base+url),html=await rendered.text();
      assert.equal(load(html)('script[src="/editor-preview.js"]').length,editor?1:0);
      assert.match(rendered.headers.get('content-security-policy'),/connect-src http:\/\/127\.0\.0\.1:3108\/api\/live-reload http:\/\/localhost:3108\/api\/live-reload;/);
      assert.ok(load(html)('[data-cb-preview-node="n1"][data-cb-preview-linked]').length);
    }
    assert.equal((await getResource('widgets',id)).content.source,resource.content.source);
  }finally{await fs.writeFile(path.join(ROOT,'data/widgets.json'),original);if(id)await fs.rm(path.join(ROOT,'widgets',id),{recursive:true});}
});

test('section extraction preserves ancestors and dependencies without copying sibling sections',async()=>{
  const marker='12345678-1234-1234-1234-123456789012';
  const content=`<style>.page .section{color:red}</style><div class="page"><main class="inner"><section class="section" data-cb-extract="${marker}"><h2>Selected</h2></section><section id="unrelated">Other</section></main></div><script>window.sectionReady=true</script>`;
  const extracted=load(extractWidgetSection(content,marker),{},false);
  assert.equal(extracted('.page > .inner > .section').length,1);
  assert.equal(extracted('#unrelated,[data-cb-extract]').length,0);
  assert.match(extracted('style').text(),/\.page \.section/);
  assert.match(extracted('script').text(),/sectionReady/);
  const hero=await uiBlock('hero','gray'),quote=await uiBlock('quote','gray');
  const $=load(hero.code+quote.code,{},false);$('.cb-ui-hero').attr('data-cb-extract',marker);
  const standalone=load(extractWidgetSection($.html(),marker),{},false);
  assert.equal(standalone('[data-cb-ui-style="hero"]').length,1);
  assert.equal(standalone('[data-cb-ui-style="quote"],.cb-ui-quote').length,0);
  assert.throws(()=>extractWidgetSection('<section></section>',marker));
});

test('saved section becomes an editable shared widget, supports UI-kit blocks and exports resolved code',async()=>{
  const registry=await read('data/widgets.json'),source=await read('widgets/imported-435/source.html');let created;
  const marker='12345678-1234-1234-1234-123456789012';
  const post=payload=>fetch(base+'/api/widgets',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  try{
    assert.equal((await post({title:'Invalid',content:'<section></section>',marker})).status,400);
    const snippet=await uiBlock('hero','gray',{appearance:{'title:0':{color:'bronze',style:'italic'}},background:'green'});
    const $=load(snippet.code,{},false);$('.cb-ui-hero').attr('data-cb-extract',marker);
    const response=await post({title:'Temporary widget integration test',content:$.html(),marker});assert.equal(response.status,201);
    const result=await response.json();created=result.widget;
    assert.equal(created.hash,null);assert.equal(created.cmsId,null);
    const saved=await getResource('widgets',created.id);assert.match(saved.content.source,/cb-ui-text--bronze/);
    const quantity=await uiBlock('quantity','default');
    assert.equal((await put('widgets',created.id,'source',saved.content.source+quantity.code)).status,200);
    await fs.writeFile(path.join(ROOT,'widgets/imported-435/source.html'),result.insertion);
    let preview=load(await previewPage('widgets','imported-435'));
    assert.equal(preview('.cb-ui-hero.cb-ui-bg--green').length,1);
    assert.equal(preview('[data-cb-ui-script="quantity"]').length,1);
    assert.ok((await widgetUses()).find(w=>w.id===created.id).usedOn.some(u=>u.kind==='widgets'&&u.id==='imported-435'));
    const updated=saved.content.source.replace(/Соберите/g,'Проверка обновления');
    assert.equal((await put('widgets',created.id,'source',updated)).status,200);
    assert.equal((await put('widgets',created.id,'source','<div class="widget-container" data-local-widget="imported-435"></div>')).status,400);
    assert.equal((await getResource('widgets',created.id)).content.source,updated);
    const exported=await fetch(base+'/api/export-code',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({content:result.insertion})});
    assert.equal(exported.status,200);const code=await exported.text();
    assert.match(code,/cb-ui-hero/);assert.doesNotMatch(code,/data-local-widget|data-cb-extract|\/assets\/mirror\//);
    const external=await fetch(base+'/api/widgets',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({})});assert.equal(external.status,403);
  }finally{
    await fs.writeFile(path.join(ROOT,'widgets/imported-435/source.html'),source);
    await fs.writeFile(path.join(ROOT,'data/widgets.json'),registry);
    if(created){
      await fs.unlink(path.join(ROOT,'widgets',created.id,'source.html'));
      await fs.rmdir(path.join(ROOT,'widgets',created.id)).catch(async error=>{
        if(!['ENOTEMPTY','EBUSY'].includes(error.code))throw error;
        await new Promise(resolve=>setTimeout(resolve,150));
        await fs.rmdir(path.join(ROOT,'widgets',created.id));
      });
      const history=path.join(ROOT,'data/history/widgets',created.id,'source');
      for(const file of await fs.readdir(history).catch(()=>[]))await fs.unlink(path.join(history,file));
      await fs.rmdir(history).catch(()=>{});await fs.rmdir(path.dirname(history)).catch(()=>{});
    }
  }
});

test('import contains two category slots, 13 Status products and four distinct widget roots',async()=>{
  const project = await list();
  assert.equal(project.products.filter(p=>p.id.startsWith('status-')).length,13);
  const imported=project.widgets.filter(w=>w.id.startsWith('imported-'));
  assert.equal(imported.length,4);
  assert.equal(imported.filter(w=>w.noDefaultStyle).length,2);
  assert.ok(imported.every(w=>w.hash === null));
  const page = await getResource('categories','status-collection');
  assert.deepEqual(page.slots,['top','bottom']);
  const request = project.widgets.find(widget => widget.id === 'local-photobook-request');
  assert.ok(request?.hash);
  const bottom = load(page.content.bottom);
  assert.equal(bottom(`.widget-container[data-hash="${request.hash}"]`).length, 1);
  assert.equal(bottom('script[data-b24-form]').length, 0);
  const widget = load(await read(`widgets/${request.id}/source.html`));
  assert.equal(widget('script[data-b24-form^="inline/9/"]').length, 1);
});

for (const [key, path, form, field] of [
  ['photobook', '/fotokniga-za-vas', 'inline/9/yfk7n7', 'Количество страниц'],
  ['photocards', '/photocards', 'inline/55/z6slcj', 'Количество фотографий'],
  ['cliche', '/individual-noe-ulishe', 'inline/15/8zs984', 'Надпись для клише']
]) {
  test(key + ' preview isolates Bitrix and provides offline fields',async()=>{
    const page = await fetch(base + path);
    const url = base + '/preview-forms/' + key;
    assert.ok(page.headers.get('content-security-policy').includes('frame-src ' + url + ';'));
    const main = load(await page.text());
    assert.equal(main('.request-bitrix .cb-local-form').attr('data-preview-form'),key);
    assert.equal(main('script[data-b24-form]').length,0);
    const frame = await fetch(url + '?embedded');
    const policy = frame.headers.get('content-security-policy');
    assert.match(policy,/sandbox allow-scripts;/);
    assert.match(policy,/connect-src 'none'; form-action 'none'/);
    const $ = load(await frame.text());
    assert.equal($('script[data-b24-form]').attr('data-b24-form'),form);
    assert.ok($('.form-placeholder[inert]').text().includes(field));
    assert.equal($('.request-info,nav').length,0);
  });
}

test('color proof product uses the CMS calculator directly between editable areas',async()=>{
  const id='cvetoproba-couture-book';
  const $=load(await previewPage('products',id));
  assert.equal($('.cb-proof-start a').attr('href'),'#cb-proof-order');
  const calculator=$('#cb-proof-order').closest('.content-html-source').nextAll('.card-calculation-container[data-product-id="93"]');
  assert.equal(calculator.find('form.calculation-module').length,1);
  assert.equal(calculator.find('input[data-module="18577"][data-object="1"]').length,4);
  assert.equal(calculator.find('button.btn-create-layout').length,1);
  const gallery=calculator.find('.calculation-gallery-container');
  assert.ok(gallery.find('.main-gallery-item img').length>1);
  assert.equal(gallery.next('.content-html-source').find('.cb-proof-note').length,1);
  assert.equal(calculator.find('.content-html-source img').length,0);
  assert.equal($('.content-html-source :is(form, .btn-create-layout, input[name="paper"])').length,0);
  assert.equal(calculator.nextAll('.content-html-source').find('.cb-proof-end').length,1);
  const faq=$('.cb-proof-end .cb-faq').first();
  assert.equal(faq.find('header h2').text(),'Другие вопросы');
  assert.equal(faq.find('header p').length,0);
  assert.ok(faq.find('details').length>0);
  assert.equal($('.cb-proof-start a').text(),'Заказать цветопробу');
});

test('preview keeps catalog, resolves assets locally and disables remote integrations',async()=>{
  const html = await previewPage('categories','status-collection');
  const $ = load(html);
  assert.equal($('.content-html-source').length,2);
  assert.equal($('.bg-content-site .category-block').length,13);
  assert.equal($('script[src^="http"],link[rel="stylesheet"][href^="http"]').length,0);
  assert.equal($('script[data-b24-form],iframe').length,0);
  assert.equal($('.cb-local-form').length,1);
  assert.ok($('h1').text().includes('Соберите'));
});

test('category previews keep native CMS products and omit catalog-page dependencies from all areas',async()=>{
  const $=load(await previewPage('categories','heritage-collection'));
  assert.equal($('.bg-content-site .category-block').length,5);
  assert.equal($('#catalog-page').length,1);
  const assets=JSON.parse(await read('data/assets.json')).assets;
  const script=assets['https://couturebook.ru/js/catalog-page.js'].local;
  const css=assets['https://couturebook.ru/css/catalog-page.css'].local;
  assert.equal($(`script[src="${script}"],link[href="${css}"]`).length,0);
  const draft=load(await previewPage('categories','heritage-collection',{
    head:'<link rel="stylesheet" href="/css/catalog-page.css?v=3">',
    bottom:`<script src="${script}"></script><link rel="stylesheet" href="${css}">`
  }));
  assert.equal(draft(`script[src="${script}"],link[href="${css}"],link[href*="catalog-page.css"]`).length,0);
  assert.equal(draft('.bg-content-site .category-block').length,5);
  // Already mirrored dependencies are removed from imports as well.
  const {categoryAssets}=await import('../lib/category-import.mjs');
  const imported=await categoryAssets(`<html><head><link rel="stylesheet" href="${css}"></head><body><script src="${script}"></script></body></html>`);
  assert.equal(load(imported.html)('link,script').length,0);
});

test('optional product slots are inserted around the preserved calculator',async()=>{
  const html = await previewPage('products','status-combi-03',{top:'<p id="test-top">Top</p>',gallery:'<p id="test-gallery">Gallery</p>',bottom:'<p id="test-bottom">Bottom</p>'});
  const $ = load(html);
  assert.equal($('#test-top').length,1); assert.equal($('#test-gallery').length,1); assert.equal($('#test-bottom').length,1);
  assert.equal($('.calculation-container').length,1);
  assert.equal($('#test-top').closest('.content-html-source').nextAll('.calculation-container').length,1);
});

test('saved content survives reread; external origins cannot write; invalid slots are rejected',async()=>{
  const file = 'products/status-combi-03/top.html', original = await read(file);
  try {
    const rejected = await put('products','status-combi-03','top','bad','https://example.com');
    assert.equal(rejected.status,403); assert.equal(await read(file),original);
    const content = `${original}\n<!-- persistence-test -->`;
    const response = await put('products','status-combi-03','top',content);
    assert.equal(response.status,200);
    const reloaded = await (await fetch(`${base}/api/resource/products/status-combi-03`)).json();
    assert.equal(reloaded.content.top,content);
    assert.equal((await put('products','status-combi-03','calculator','bad')).status,400);
  } finally { await fs.writeFile(path.join(ROOT,file),original); }
  assert.throws(()=>resourcePath('products','../../AGENTS','top'));
});

test('shared widgets expand from current files and report their category usage',async()=>{
  const categoryFile = 'pages/status-collection/top.html', widgetFile = 'widgets/imported-435/source.html';
  const categoryOriginal = await read(categoryFile), widgetOriginal = await read(widgetFile);
  try {
    await fs.writeFile(path.join(ROOT,categoryFile),'<div class="widget-container" data-local-widget="imported-435"></div>');
    await fs.writeFile(path.join(ROOT,widgetFile),'<section id="shared-widget-test">Version A</section>');
    assert.match(await previewPage('categories','status-collection'),/Version A/);
    await fs.writeFile(path.join(ROOT,widgetFile),'<section id="shared-widget-test">Version B</section>');
    assert.match(await previewPage('categories','status-collection'),/Version B/);
    const widgets = await widgetUses();
    assert.ok(widgets.find(w=>w.id === 'imported-435').usedOn.some(u=>u.id === 'status-collection'&&u.slot === 'top'));
  } finally {
    await fs.writeFile(path.join(ROOT,categoryFile),categoryOriginal);
    await fs.writeFile(path.join(ROOT,widgetFile),widgetOriginal);
  }
});

test('export restores asset URLs; preview overrides do not overwrite source',async()=>{
  const top = await read('pages/status-collection/top.html');
  const local = await rewriteAssets(top);
  assert.match(local,/\/assets\/mirror\//);
  assert.doesNotMatch(await rewriteAssets(local,true),/\/assets\/mirror\//);
  await previewPage('categories','status-collection',{top:'<h1>Draft only</h1>'});
  assert.equal(await read('pages/status-collection/top.html'),top);
  const exported = await (await fetch(`${base}/api/export/categories/status-collection/top`)).text();
  assert.doesNotMatch(exported,/class="main"|<html|<body/);
  assert.match(exported,/cb-collection-hero/);
});

test('UI library serves portable snippets and standalone previews for every variant',async()=>{
  const blocks = await uiBlocks();
  assert.equal(blocks.filter(b=>!b.imported).length,15);
  assert.equal(blocks.filter(b=>!b.imported).reduce((n,b)=>n+[...b.variants,...(b.legacyVariants||[])].filter(v=>!v.imported).length,0),22);
  for(const block of blocks) for(const variant of block.variants){
    const snippet = await uiBlock(block.id,variant.id);
    const $ = load(snippet.code,{},false);
    assert.equal($(`[data-cb-ui-block="${block.id}"]`).length,1);
    assert.equal($(`style[data-cb-ui-style="${block.id}"]`).length,1);
    assert.doesNotMatch(snippet.code,/ui-kit\.css|admin\.css/);
    if(!variant.imported)assert.doesNotMatch(snippet.code,/cb-collection-page|cb-szv/);
    const preview = load(await uiBlockPage(block.id,variant.id));
    if(!variant.imported)assert.equal(preview('img[src^="http"]').length,0);
    assert.ok(preview('html[lang=ru]').length);
  }
  const api = await fetch(`${base}/api/ui-blocks`);
  assert.equal(api.status,200);
  assert.equal((await api.json()).length,blocks.length);
  const page = await fetch(`${base}/ui-kit`);
  assert.equal(page.status,200);
  assert.equal(load(await page.text())('.uikit-example').length,blocks.reduce((n,b)=>n+b.variants.length,0));
});

test('CMS product adapter keeps original content and avoids legacy global CSS/JS',async()=>{
  const block = await uiBlock('products','default');
  const $ = load(block.html,{},false);
  assert.equal($('.category-block').length,4);
  assert.equal($('.category-title').length,4);
  assert.equal($('style').length,0);
  assert.equal($('script:not([type="application/json"])').length,0);
  assert.equal($('.category-block img').length,4);
  assert.match(block.script,/root\.querySelectorAll/);
  const config=JSON.parse($('.cb-ui-products__data').text());
  assert.equal(config['/produkciya/status-combi-02'].shortTitle,'Azure');
});

test('UI snippet renders inside real category shell without overwriting content or catalog',async()=>{
  const original=await read('pages/status-collection/bottom.html');
  const bronze=await uiBlock('events','bronze'),gray=await uiBlock('quote','gray');
  const html=await previewPage('categories','status-collection',{bottom:original+bronze.code+gray.code});
  const $=load(html);
  assert.equal($('.cb-ui-events--bronze').length,1);
  assert.equal($('.cb-ui-quote--gray').length,1);
  assert.equal($('.bg-content-site .category-block').length,13);
  assert.equal(await read('pages/status-collection/bottom.html'),original);
  assert.equal($('.bg-content-site img[src^="http"]').length,0); // Related CMS widgets may retain remote photographs.
});

test('draft preview allows component scripts in its own sandboxed document and stays off disk',async()=>{
  const original=await read('products/status-combi-03/top.html');
  const snippet=await uiBlock('quantity','default');
  const response=await fetch(`${base}/api/preview/products/status-combi-03`,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({slot:'top',content:snippet.code})});
  assert.equal(response.status,200);
  const draft=await response.json();
  assert.match(draft.url,/^\/preview\/[a-f0-9-]+$/);
  const rendered=await fetch(base+draft.url);
  assert.equal(rendered.status,200);
  assert.match(rendered.headers.get('content-security-policy'),/script-src 'self' 'unsafe-inline'/);
  assert.match(rendered.headers.get('content-security-policy'),/connect-src http:\/\/127\.0\.0\.1:3108\/api\/live-reload http:\/\/localhost:3108\/api\/live-reload;/);
  assert.match(await rendered.text(),/data-cb-ui-script="quantity"/);
  assert.equal(await read('products/status-combi-03/top.html'),original);
});

test('panel element appearance is independent from its background and other elements',async()=>{
  const appearance={'title:0':{color:'black',style:'normal'},'description:0':{color:'white',style:'italic'},'button:0':{color:'bronze',fill:'white',style:'italic'},'button:1':{color:'white',fill:'black',style:'normal'}};
  for(const background of ['bronze','gray']){
    const block=await uiBlock('hero',background,{appearance});
    const $=load(block.html,{},false);
    assert.ok($('.cb-ui-hero').hasClass('cb-ui-hero--'+background));
    assert.ok($('.cb-ui-hero__title').hasClass('cb-ui-text--black'));
    assert.ok($('.cb-ui-hero__title').hasClass('cb-ui-hero__title--type-normal'));
    assert.ok($('.cb-ui-hero__description').hasClass('cb-ui-hero__description--type-italic'));
    assert.ok($('.cb-ui-hero__button').eq(0).hasClass('cb-ui-text--bronze'));
    assert.ok($('.cb-ui-hero__button').eq(0).hasClass('cb-ui-bg--white'));
    assert.ok($('.cb-ui-hero__button').eq(1).hasClass('cb-ui-text--white'));
    assert.match(block.css,/cb-ui-hero__title--type-normal/);
  }
  const response=await fetch(`${base}/api/ui-blocks/hero/bronze?`+new URLSearchParams({appearance:JSON.stringify(appearance)}));
  assert.equal(response.status,200);
  const exported=load((await response.json()).code,{},false);
  assert.ok(exported('.cb-ui-hero__button').eq(0).hasClass('cb-ui-bg--white'));
  assert.ok(exported('.cb-ui-hero__button').eq(0).hasClass('cb-ui-text--bronze'));
  await assert.rejects(uiBlock('hero','gray',{appearance:{'title:0':{color:'red;display:none'}}}));
  await assert.rejects(uiBlock('hero','gray',{appearance:{unknown:{color:'white'}}}));
});

test('shared palette exports independent text, button and section backgrounds with a local texture preview',async()=>{
  const appearance={'title:0':{color:'red'},'description:0':{color:'green'},'button:0':{color:'white',fill:'red'},'button:1':{color:'red',fill:'green'}};
  for(const background of ['red','green','tartan','transparent','default']){
    const query=new URLSearchParams({appearance:JSON.stringify(appearance),background});
    const response=await fetch(`${base}/api/ui-blocks/hero/gray?${query}`);
    assert.equal(response.status,200);
    const block=await response.json(),$=load(block.code,{},false);
    assert.equal($('.cb-ui-hero').hasClass('cb-ui-bg--'+background),background!=='default');
    assert.ok($('.cb-ui-hero__title').hasClass('cb-ui-text--red'));
    assert.ok($('.cb-ui-hero__description').hasClass('cb-ui-text--green'));
    assert.ok($('.cb-ui-hero__button').eq(0).hasClass('cb-ui-bg--red'));
    assert.ok($('.cb-ui-hero__button').eq(1).hasClass('cb-ui-bg--green'));
    assert.ok(block.css.includes(textureUrl));
    assert.doesNotMatch(block.code,/\/assets\/section-texture/); // Export uses the public URL.
    const preview=await (await fetch(`${base}/ui-kit/block/hero/gray?${query}`)).text();
    assert.match(preview,/href="\/ui-components\.css"/);
    assert.ok(!preview.includes(textureUrl));
    const shell=load(await previewPage('categories','status-collection',{top:block.code}));
    assert.equal(shell('.bg-content-site .category-block').length,13);
    assert.ok(shell('.cb-ui-hero__title').hasClass('cb-ui-text--red'));
    assert.ok(!(await rewriteAssets(shell.html(),true)).includes('/assets/section-texture.jpg'));
  }
  for(const block of await uiBlocks()){
    const snippet=await uiBlock(block.id,null,{background:'tartan'});
    assert.ok(load(snippet.html,{},false)('[data-cb-ui-block]').hasClass('cb-ui-bg--tartan'));
    assert.ok(snippet.css.includes(`.${block.className}.cb-ui-bg--tartan`));
  }
  assert.equal((await fetch(base+'/assets/section-texture.jpg')).status,200);
  assert.equal((await fetch(base+'/api/ui-blocks/hero/gray?background=unknown')).status,400);
});

test('local pages and UI previews use one shared component stylesheet and the file supports revalidation',async()=>{
  const first=await fetch(base+'/ui-components.css');assert.equal(first.status,200);
  assert.match(first.headers.get('content-type'),/text\/css/);
  assert.equal(first.headers.get('cache-control'),'no-cache');
  const css=await first.text();assert.ok(css.includes(textureUrl));
  assert.match(css,/cb-ui-component:steps:start/);
  const cached=await fetch(base+'/ui-components.css',{headers:{'If-None-Match':first.headers.get('etag')}});
  assert.equal(cached.status,304);
  const block=await uiBlock('steps','three');
  assert.doesNotMatch(block.localCode,/<style|ui-components\.css/);
  for(const url of ['/ui-kit','/ui-kit/block/steps/three','/','/happy-new-year','/fotokniga-za-vas','/fotoknigi','/photocards','/status-collection']){
    const response=await fetch(base+url);assert.equal(response.status,200);
    const $=load(await response.text());
    assert.equal($('link[href="/ui-components.css"]').length,1,url);
    assert.equal($('style[data-cb-ui-style],style[data-cb-ui-standards]').length,0,url);
  }
});

test('community headings use the Light file and fluid sizing in both layouts and exports',async()=>{
  const {portableUiContent}=await import('../lib/ui-css.mjs');
  const cards=await Promise.all(['happy-new-year-13','photocards-15'].map(id=>uiBlock('community',id)));
  const exported=await portableUiContent(cards.map(c=>c.localCode).join(''));
  for(const css of [...cards.map(c=>c.css),exported]){
    assert.equal(css.match(/@font-face\{font-family:FontLight;[^}]*Inter-Light\.ttf[^}]*font-weight:300/g)?.length,1);
    assert.match(css,/\.ny-community-card,\.cb-community__card\) h2\{[^}]*font-size:clamp\(24px, 1\.5vw, 30px\)!important/);
  }
});

test('export restores only needed CSS once for repeated blocks and preserves individual editor rules',async()=>{
  const block=await uiBlock('steps','three',{appearance:{'number:0':{color:'red'}}});
  const content=block.localCode+block.code+'<style data-cb-editor-style="custom">[data-cb-style-scope="custom"]{color:green}</style>';
  const response=await fetch(base+'/api/export-code',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({content})});
  assert.equal(response.status,200);
  const html=await response.text(),$=load(html,{},false);
  assert.equal($('style[data-cb-ui-export]').length,1);
  assert.equal($('.cb-ui-steps').length,2);
  assert.equal($('.cb-ui-steps__number.cb-ui-text--red').length,2);
  assert.equal($('style[data-cb-editor-style="custom"]').length,1);
  assert.equal(($('style[data-cb-ui-export]').text().match(/cb-ui-steps-standard/g)||[]).length,1);
  assert.doesNotMatch(html,/ui-components\.css|cb-ui-quantity/);
  const bare=await fetch(base+'/api/export-code',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({content,includeUiStyles:false})});
  assert.equal(bare.status,200);
  const fragment=load(await bare.text(),{},false);
  assert.equal(fragment('style').length,1);
  assert.equal(fragment('style[data-cb-editor-style="custom"]').text(),'[data-cb-style-scope="custom"]{color:green}');
  assert.equal(fragment('.cb-ui-steps__number.cb-ui-text--red').length,2);
});

test('storage landing exports used variants and palette without unrelated component designs',async()=>{
  const {exportCode}=await import('../lib/project.mjs');
  const html=await exportCode(await read('pages/storage-photobooks/content.html'));
  const css=load(html,{},false)('style[data-cb-ui-export]').text();
  assert.match(css,/data-cb-ui-variant="happy-new-year-01"/);
  assert.match(css,/data-cb-ui-variant="happy-new-year-13"/);
  assert.match(css,/cb-ui-feature-grid--columns/);
  assert.match(css,/cb-ui-story-gallery--portraits/);
  assert.match(css,/cb-ui-text--bronze/);
  assert.doesNotMatch(css,/data-cb-ui-variant="(?:home|photocards)-|cb-ui-bg--tartan|cb-ui-feature-grid--promotions/);
});

test('appearance helpers migrate legacy classes and preserve element choices on section background changes',()=>{
  const element=names=>({classList:new Set(names)});
  // Use a small DOMTokenList equivalent so the same editor helpers run in Node.
  const dom=names=>{
    const node=element(names);
    node.classList.remove=(...tokens)=>tokens.forEach(t=>node.classList.delete(t));
    const add=node.classList.add.bind(node.classList);
    node.classList.add=(...tokens)=>tokens.forEach(add);
    return node;
  };
  const title=dom(['cb-ui-heading__title','cb-ui-heading__title--text-bronze','cb-ui-heading__title--type-italic']);
  assert.equal(currentAppearance(title,'cb-ui-heading__title').color,'bronze');
  setElementAppearance(title,'cb-ui-heading__title',{color:'red',style:'italic'});
  assert.ok(!title.classList.has('cb-ui-heading__title--text-bronze'));
  assert.equal(currentAppearance(title,'cb-ui-heading__title').color,'red');
  const before=[...title.classList],section=dom(['cb-ui-heading','cb-ui-heading--gray']);
  for(const background of ['tartan','red','green','default']){
    setBlockBackground(section,background);
    assert.equal(currentBackground(section),background);
    assert.deepEqual([...title.classList],before);
  }
  setElementAppearance(title,'cb-ui-heading__title',{});
  assert.deepEqual([...title.classList],['cb-ui-heading__title']);
  const button=dom(['cb-ui-hero__button','cb-ui-hero__button--fill-bronze']);
  assert.equal(currentAppearance(button,'cb-ui-hero__button').fill,'bronze');
  setElementAppearance(button,'cb-ui-hero__button',{fill:'bronze'});
  assert.ok(button.classList.has('cb-ui-bg--bronze-fill'));
  assert.equal(currentAppearance(button,'cb-ui-hero__button').fill,'bronze');
});

test('five imported pages have editable slots, live routes, remote images and preserved category catalogs',async()=>{
  const project=await list();
  for(const id of ['happy-new-year','home','fotokniga-za-vas','fotoknigi','photocards']){
    const page=project.pages.find(p=>p.id===id);
    assert.ok(page);assert.equal(page.remoteImages,true);
    const kind=page.type==='category'?'categories':'pages';
    const resource=await getResource(kind,id);
    assert.deepEqual(resource.slots,page.type==='landing'?['content']:['top','bottom']);
    const response=await fetch(base+page.url);assert.equal(response.status,200);
    const $=load(await response.text());
    assert.ok($('[data-cb-ui-block]').length>0);
    assert.ok($('img[src^="https://static0.wow2print.com/"]').length>0);
    assert.equal($('script[src^="http"],iframe').length,0);
    if(id==='fotoknigi')assert.equal($('.bg-content-site .category-block').length,61);
    if(id==='photocards')assert.equal($('.bg-content-site .category-block').length,12);
    for(const slot of resource.slots){
      const exported=await fetch(`${base}/api/export/${kind}/${id}/${slot}`);
      assert.equal(exported.status,200);
      const html=await exported.text();
      assert.doesNotMatch(html,/<html|<body|\/assets\/mirror\//i);
      assert.equal(load(html,{},false)('.bg-content-site').length,0);
    }
  }
});

test('import pattern report covers all five sources and references generated UI variants',async()=>{
  const report=JSON.parse(await read('imports/pages-patterns.json'));
  assert.equal(report.length,5);
  assert.equal(report.reduce((sum,p)=>sum+p.sections.length,0),58);
  const manifest=await uiBlocks();
  for(const page of report)for(const section of page.sections){
    const block=manifest.find(b=>b.id===section.pattern);
    assert.ok(block&&[...block.variants,...(block.legacyVariants||[])].some(v=>v.id===section.variant));
    const snippet=await uiBlock(block.id,section.variant);
    assert.ok(load(snippet.html,{},false)(`[data-cb-ui-variant="${section.variant}"]`).length);
  }
  const dependencies=JSON.parse(await read('imports/import-dependencies.json'));
  assert.ok(dependencies.dependencies.every(url=>! /\.(avif|gif|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(url)));
});

test('announcements keep independent text styling and optional headings in export',async()=>{
  const {portableUiContent}=await import('../lib/ui-css.mjs');
  assert.equal(load((await uiBlock('announcement','link')).html)('h2,a').length,0);
  for(const background of ['light','green']){
    const block=await uiBlock('announcement','default',{background,appearance:{'title:0':{color:'bronze',style:'italic'}}});
    const $=load(await portableUiContent(block.localCode),{},false);
    assert.equal($(`.cb-ui-bg--${background} h2.cb-ui-text--bronze.cb-ui-announcement__title--type-italic`).length,1);
    assert.equal($('a').length,0);
    assert.match($('style').text(),/cb-ui-announcement__text/);
  }
});

test('compact UI library keeps old variants available and uses the Typographic System scale',async()=>{
  const blocks=await uiBlocks();
  assert.equal(blocks.reduce((n,b)=>n+b.variants.length,0),43);
  for(const id of ['promo-gift','promo-new-year','promo-service']){
    await assert.rejects(uiBlock('feature-grid',id),/Unknown UI block variant/);
  }
  for(const [id,variant] of [['feature-grid','columns'],['story-gallery','portraits']]){
    assert.ok(blocks.find(b=>b.id===id).variants.some(v=>v.id===variant));
    const snippet=await uiBlock(id,variant);
    assert.ok(snippet.css.includes('.cb-ui-'+id+'--'+variant));
  }
  for(const id of ['heading','hero','quote','events'])assert.equal(blocks.find(b=>b.id===id).variants.length,1);
  const legacy=await uiBlock('heading','bronze');assert.match(legacy.html,/cb-ui-heading--bronze/);
  for(const block of blocks){
    const snippet=await uiBlock(block.id);
    assert.match(snippet.css,/cb-ui-typography-standard/);
    for(const [width,size]of [[768,28],[1025,32],[1440,36]])assert.ok(snippet.css.includes(`@media(min-width:${width}px)`)&&snippet.css.includes(`font-size:${size}px!important`));
  }
});

test('homepage slider keeps both banner layouts, source content and portable controls',async()=>{
  const {exportCode}=await import('../lib/project.mjs');
  const block=await uiBlock('banner-slider','home-01');
  const snapshot=html=>{
    const $=load(html);
    return $('.home-hero__slide').toArray().map(n=>[
      $(n).text().replace(/\s+/g,' ').trim(),
      ...$(n).find('a,img,source').toArray().map(el=>
        ['href','src','srcset','data-home-hero-src','data-home-hero-srcset','alt'].map(k=>$(el).attr(k)))
    ]);
  };
  assert.deepEqual(snapshot(block.html),snapshot(await read('imports/home/original-content.html')));
  const $=load(await exportCode(block.localCode));
  assert.equal($('[data-cb-slide-layout="split"].cb-ui-split--viewport').length,4);
  assert.equal($('[data-cb-slide-layout="overlay"].cb-ui-split--overlay').length,5);
  assert.equal($('.home-hero__slide.is-current').length,1);
  assert.equal($('.home-hero__slide[inert]').length,8);
  assert.match($('style').text(),/\.cb-ui-split--overlay \.cb-ui-split__photo/);
  assert.match($('script[data-cb-ui-script="banner-slider"]').text(),/cb:show-slide/);
});

test('standalone photo banner uses the homepage campaign without slider initialization',async()=>{
  const home=load((await uiBlock('banner-slider','home-01')).html);
  const campaign=home('.home-hero__campaign--heritage');
  const banner=await uiBlock('split','home-overlay');
  const $=load(banner.code);
  assert.equal($('.cb-ui-split__cover').attr('href'),campaign.attr('href'));
  assert.equal($('picture img').attr('src'),campaign.find('img').attr('data-home-hero-src'));
  assert.equal($('picture source').attr('srcset'),campaign.find('source').attr('data-home-hero-srcset'));
  assert.equal($('[inert], [data-home-hero-src]').length,0);
});

test('mobile copy preserves rich desktop content, escapes text and travels with the export',async()=>{
  const {exportCode}=await import('../lib/project.mjs');
  for(const [id,variant] of [['split','happy-new-year-01'],['hero','gray'],['steps','three']]){
    const plain=await uiBlock(id,variant);
    const block=await uiBlock(id,variant,{appearance:{'title:0':{mobileText:'Книга для семьи <img src=x>',color:'red'}}});
    const selector='.cb-ui-'+id+'__title';
    const original=load(plain.html)(selector).first().html();
    for(const html of [block.code,await exportCode(block.localCode)]){
      const $=load(html),title=$(selector).first();
      assert.equal(title.children('.cb-ui-copy--main').html(),original);
      assert.equal(title.children('.cb-ui-copy--mobile').text(),'Книга для семьи <img src=x>');
      assert.equal(title.find('img').length,0);
      assert.ok(title.hasClass('cb-ui-text--red'));
      assert.match($('style').text(),/max-width:767px[^}]*cb-ui-copy--main/);
    }
    assert.doesNotMatch(plain.html,/cb-ui-copy--/);
  }
});

test('steps expose actual Font2Light numbers and independent colors across every saved page and export',async()=>{
  const blocks=await uiBlocks(),steps=blocks.find(b=>b.id==='steps');
  assert.deepEqual(steps.variants.map(v=>v.id),['three','three-links','four']);
  const linked=await uiBlock('steps','three-links',{background:'green',appearance:{
    'title:0':{hidden:false},'item:0':{fill:'black'},'number:0':{color:'white'},'item-link:1':{hidden:true}
  }});
  const cards=load(linked.localCode);
  assert.equal(cards('.cb-ui-steps.cb-ui-bg--green .cb-ui-steps__item.cb-ui-bg--black .cb-ui-steps__number.cb-ui-text--white').length,1);
  assert.equal(cards('.cb-ui-steps__title[hidden]').length,0);
  assert.equal(cards('.cb-ui-steps__kicker[hidden]').length,1);
  assert.equal(cards('.cb-ui-steps__item-link:not([hidden])').length,2);
  for(const variant of [...steps.variants,...steps.legacyVariants]){
    const snippet=await uiBlock('steps',variant.id,{background:'white',appearance:{'number:0':{color:'red'},'item-title:0':{color:'green'},'item-text:0':{color:'bronze'}}});
    const $=load(snippet.code,{},false);
    assert.ok($('.cb-ui-steps__number').length>=3);
    assert.ok($('.cb-ui-steps__number').first().hasClass('cb-ui-text--red'));
    assert.ok($('.cb-ui-steps__item-title').first().hasClass('cb-ui-text--green'));
    assert.ok($('.cb-ui-steps__item-text').first().hasClass('cb-ui-text--bronze'));
    assert.match(snippet.css,/font:300 56px\/1 Font2Light/);
  }
  const project=await list();
  for(const page of project.pages){
    const resource=await getResource(page.type==='category'?'categories':'pages',page.id);
    for(const html of Object.values(resource.content)){
      const $=load(html,{},false);
      $('.cb-ui-steps__list > li').each((i,n)=>assert.equal($(n).children('.cb-ui-steps__number').length,1));
    }
  }
});

test('category pages and editor drafts can request only their own catalog from the preview server', async () => {
  const id = 'kollekciya-light';
  const draft = await fetch(base+'/api/preview/categories/'+id, {
    method:'POST', headers:{Origin:base,'Content-Type':'application/json'},
    body:JSON.stringify({slot:'bottom',content:'<p>Preview</p>',editor:true})
  });
  const {url} = await draft.json();
  for (const route of ['/'+id,url]) {
    const response = await fetch(base+route);
    const policy = response.headers.get('content-security-policy');
    const sources = policy.match(/connect-src ([^;]+)/)[1].split(' ');
    assert.deepEqual(sources.filter(x=>!x.endsWith('/api/live-reload')),[base+'/api/category-catalog/'+id]);
    await response.text();
  }
});

test('Status filtered preview reads actual CMS HTML and keeps a raw local snapshot',async()=>{
  const {categoryCatalog}=await import('../lib/category-catalog.mjs');
  const snapshot=path.join(ROOT,'data/catalog-snapshots/status-collection/latest.html');
  const previous=await fs.readFile(snapshot).catch(()=>null);
  let requested;
  const fixture='<html><body><div class="bg-content-site"><div class="widget-products"><div class="widget-products__items"><article class="category-block"><a class="category-title" href="/produkciya/cms-item">CMS item</a><span class="price">12345</span></article></div><script>window.cmsScript=true</script></div></div></body></html>';
  const stub=mock.method(globalThis,'fetch',async url=>{requested=url;return new Response(fixture,{headers:{'Content-Type':'text/html'}});});
  try{
    const result=await categoryCatalog('status-collection','layflat;novinka');
    assert.equal(new URL(requested).searchParams.get('tags'),'layflat;novinka');
    assert.equal(new URL(requested).hostname,'couturebook.ru');
    assert.match(result.html,/12345/);assert.doesNotMatch(result.html,/<script/);
    assert.equal(await fs.readFile(snapshot,'utf8'),fixture);
    await assert.rejects(categoryCatalog('status-collection','../../evil'),/Некорректные/);
  }finally{stub.mock.restore();if(previous)await fs.writeFile(snapshot,previous);else await fs.rm(snapshot,{force:true});}
});

test('Status export contains native adapter and scoped styles without local preview API',async()=>{
  const {exportCode}=await import('../lib/project.mjs');
  const top=await exportCode(await read('pages/status-collection/top.html'));
  assert.match(top,/data-hash="305309b97aca9ff1f3e3441b5732e555"/);
  assert.match(await read('public/js/cb-native-catalog.js'),/MutationObserver/);
  assert.doesNotMatch(top,/\/api\/category-catalog|\/local-preview\.js|\/ui-components\.css/);
  const $=load(top);assert.equal($('.category-block').length,0);
  assert.ok($('[data-cb-ui-block]').length>=5);
  assert.equal($('script#cb-status-product-data').attr('type'),'application/json');
});

test('blog import preserves article shell and exports only editable content',async()=>{
  const {blogParts}=await import('../lib/page-creation.mjs');
  const {exportCode}=await import('../lib/project.mjs');
  const source='<html><head><title>Article</title></head><body><h1>CMS title</h1><article class="content-html-source article-body"><p>Article body</p></article><aside>Related articles</aside></body></html>';
  assert.throws(()=>blogParts('<html><body>No area</body></html>'));
  assert.throws(()=>blogParts('<html><body><div class="content-html-source"></div><div class="content-html-source"></div></body></html>'));
  const original=await read('data/pages.json'),id='test-blog-'+Date.now();let created=false;
  try{
    const response=await fetch(base+'/api/pages',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({type:'blog',title:'Article',slug:id,content:source})});
    assert.equal(response.status,201);created=true;
    const {page}=await response.json();assert.equal(page.url,'/blog/'+id);
    const resource=await getResource('pages',id);assert.deepEqual(resource.slots,['content']);
    const exported=await exportCode(resource.content.content);
    assert.match(exported,/Article body/);assert.doesNotMatch(exported,/CMS title|Related articles|content-html-source/);
    const preview=load(await (await fetch(base+page.url)).text());
    assert.equal(preview('.content-html-source.article-body p').text(),'Article body');
    assert.equal(preview('aside').text(),'Related articles');
    assert.equal(preview('h1').text(),'CMS title');
    assert.equal(await read(`pages/${id}/import-source.html`),source);
  }finally{
    if(created){await fs.writeFile(path.join(ROOT,'data/pages.json'),original);await fs.rm(path.join(ROOT,'pages',id),{recursive:true});}
  }
});
