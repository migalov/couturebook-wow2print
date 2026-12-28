import http from 'node:http';
import { load } from 'cheerio';
import {recommendationCatalog,recommendationSource,selectionHtml,tabbedSelection} from './lib/recommendations.mjs';
import { liveReload, injectLiveReload } from './lib/live-reload.mjs';
import { categoryCatalog } from './lib/category-catalog.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { transform } from 'esbuild';
import { ROOT, previewForms, json, list, getResource, saveResource, writeCategoryExport, createWidget, widgetInsertion, widgetTitle, renameWidget, exportCode, previewPage, rewriteAssets, widgetUses } from './lib/project.mjs';
import { extractWidgetSection } from './lib/widget-extraction.mjs';
import { uiBlocks, uiBlock, uiKitPage, uiBlockPage } from './lib/ui-blocks.mjs';
import { createPage, updatePageUrl } from './lib/page-creation.mjs';

const port = Number(process.env.PORT || 3000);
const instance = randomUUID();
const restartSignal = path.join(ROOT, 'tmp', 'restart-' + port + '.json');
const canRestart = process.env.WATCH_REPORT_DEPENDENCIES === '1' && process.connected;
if (canRestart) {
  // Register a per-port signal with node --watch without touching project sources.
  await fs.mkdir(path.dirname(restartSignal), { recursive: true });
  await fs.writeFile(restartSignal, '{}');
  await import(pathToFileURL(restartSignal).href, { with: { type: 'json' } });
}
const reload = liveReload(ROOT);
const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.ico':'image/x-icon' };
const send = (res,status,body,type='application/json; charset=utf-8', { autoReload = true } = {}) => { if(autoReload && type.startsWith('text/html') && body.length) body=injectLiveReload(body.toString()); res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}); res.end(typeof body === 'object' && !Buffer.isBuffer(body) ? JSON.stringify(body) : body); };
async function body(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > 2_100_000) throw new Error('Request too large'); chunks.push(chunk); }
  return JSON.parse(Buffer.concat(chunks).toString());
}
const previewCsp = `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src http://127.0.0.1:${port}/api/live-reload http://localhost:${port}/api/live-reload; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'`;
function pageCsp(id,host,html) {
  const frames = [...previewForms.values()]
    .filter(key => html.includes('data-preview-form="' + key + '"'))
    .map(key => 'http://' + host + '/preview-forms/' + key);
  let policy = frames.length ? previewCsp.replace("frame-src 'none'", 'frame-src ' + frames.join(' ')) : previewCsp;
  if (html.includes('data-cb-certificate-price')) {
    policy = policy.replace('; frame-src', ` http://${host}/productCalculation/; frame-src`);
  }
  if (!id || !/^[a-z0-9-]+$/.test(id)) return policy;
  return policy.replace('; frame-src', ` http://${host}/api/category-catalog/${id}; frame-src`);
}
const previews = new Map();
function uiOptions(url){
  const raw=url.searchParams.get('appearance')||'{}';
  if(raw.length>16000)throw new Error('Too many appearance settings');
  return {appearance:JSON.parse(raw),background:url.searchParams.get('background')||'default'};
}

export const server = http.createServer(async (req,res) => {
  try {
    const host = req.headers.host;
    if (![ `127.0.0.1:${port}`, `localhost:${port}` ].includes(host)) return send(res,403,{error:'Localhost only'});
    const url = new URL(req.url,`http://${host}`);
    const formPreview = url.pathname.match(/^\/preview-forms\/(photobook|photocards|cliche)$/);
    if (formPreview && req.method === 'GET') {
      const id = 'local-' + formPreview[1] + '-request';
      const { content } = await getResource('widgets', id);
      const layout = await fs.readFile(path.join(ROOT,'layout/category.html'),'utf8');
      let fonts = layout.match(/@font-face\s*\{[^}]*font-family:\s*(?:FontRegular|Font2Regular|TT Livret Display);[^}]*\}/g)?.join('\n') || '';
      // Sandboxed pages cannot load same-origin fonts without CORS.
      for (const [url] of fonts.matchAll(/\/assets\/mirror\/[a-f0-9]+\.ttf/g)) {
        const bytes = await fs.readFile(path.join(ROOT,'public',url)).catch(()=>null);
        if (bytes) fonts = fonts.replaceAll(url,'data:font/ttf;base64,'+bytes.toString('base64'));
      }
      const shell = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Предпросмотр форм Битрикс24</title><style>${fonts}*{box-sizing:border-box}body{margin:0;font:14px FontRegular,Arial,sans-serif}</style>
        <body><!-- REQUEST PREVIEW --></body></html>`;
      const notice = `<nav style="padding:16px;text-align:center;background:#f1ece4">
        <a href="/preview-forms/photobook">Фотокнига</a> · <a href="/preview-forms/photocards">Фотокарточки</a>
        — предпросмотр Битрикс24. Отправка отключена. Используйте тестовые данные.
      </nav>`;
      const guard = `<script>
        // The sandbox has an opaque origin. Keep Bitrix drafts in memory for this page only.
        for (const key of ['localStorage','sessionStorage']) {
          const items = new Map();
          Object.defineProperty(window,key,{value:{
            getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,String(v)),
            removeItem:k=>items.delete(k),clear:()=>items.clear()
          }});
        }
        document.addEventListener('submit', function(e){e.preventDefault();e.stopImmediatePropagation()}, true);
        document.addEventListener('click', function(e){
          if(e.target.closest('[type=submit]')){e.preventDefault();e.stopImmediatePropagation()}
        }, true);
      </script>`;
      res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Content-Security-Policy', `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://cdn-ru.bitrix24.ru/b35515002/crm/form/ https://myphotopages.bitrix24.ru/bitrix/js/crm/site/form/dist/ https://fineart-print.bitrix24.ru/bitrix/js/crm/site/form/dist/; style-src 'self' 'unsafe-inline' https://myphotopages.bitrix24.ru/bitrix/js/crm/site/form/dist/ https://fineart-print.bitrix24.ru/bitrix/js/crm/site/form/dist/; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'`);
      let body = notice + guard + content.source;
      const key = formPreview[1];
      if (key === 'cliche' || url.searchParams.has('embedded')) {
        const $ = load(content.source,{},false);
        const fallback = load(await fs.readFile(path.join(ROOT,'lib/form-preview.html'),'utf8'),{},false);
        fallback('[data-forms]').each((_,el) => {
          if (!fallback(el).attr('data-forms').split(' ').includes(key)) fallback(el).remove();
        });
        body = guard + $('style').toString() + `
          <div class="cb-${key}-request" style="margin:0;padding:0">
            <div class="request-bitrix">${$('.request-bitrix').html()}</div>
            ${fallback.html()}
            <small>Предпросмотр. Отправка отключена.</small>
          </div>
          <script>
            new ResizeObserver(() => parent.postMessage({
              type:'cb-form-height', height:document.body.offsetHeight
            }, '*')).observe(document.body);
          </script>`;
      }
      return send(res,200,shell.replace('<!-- REQUEST PREVIEW -->',()=>body),'text/html; charset=utf-8',{autoReload:false});
    }
    if(url.pathname==='/api/live-reload' && req.method==='GET') return send(res,200,{revision:reload.revision(),instance});
    if (!['GET','HEAD'].includes(req.method) && req.headers.origin !== `http://${host}`) return send(res,403,{error:'Invalid origin'});
    // Mirror only the four certificate calculators for the local landing page.
    if (req.method === 'POST' && /^\/productCalculation\/(45|219|253|254)$/.test(url.pathname)) {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 1024) return send(res,413,{error:'Request too large'});
      }
      const params = new URLSearchParams(raw);
      if (params.get('circulationValue') !== '1' || [...params].some(([name,value]) =>
        !/^(?:circulationValue|ProductCalculationModule\[\d+\]|ProductCalculationModuleParams\[\d+\]\[property\])$/.test(name) ||
        !/^\d{1,6}$/.test(value))) return send(res,400,{error:'Invalid certificate options'});
      const response = await fetch('https://couturebook.ru' + url.pathname, {
        method:'POST', body:params, headers:{'X-Requested-With':'XMLHttpRequest'},
        signal:AbortSignal.timeout(7000), redirect:'error'
      });
      if (!response.ok) return send(res,502,{error:'Calculation unavailable'});
      const {prices} = await response.json();
      return send(res,200,{prices});
    }
    if (url.pathname === '/api/restart' && req.method === 'POST') {
      if (!canRestart) return send(res,409,{error:'Запустите проект через start.cmd.'});
      await fs.writeFile(restartSignal, JSON.stringify({instance}));
      return send(res,202,{instance});
    }
    const catalogRequest=url.pathname.match(/^\/api\/category-catalog\/([a-z0-9-]+)$/);
    if(catalogRequest && req.method==='GET')return send(res,200,await categoryCatalog(catalogRequest[1],url.searchParams.get('tags')||''));
    if (url.pathname === '/api/health') return send(res,200,{ok:true});
    if(url.pathname==='/ui-components.css'&&['GET','HEAD'].includes(req.method)){
      const filename=path.join(ROOT,'public','ui-components.css'),stat=await fs.stat(filename);
      const etag=`W/"${stat.size}-${stat.mtimeMs}"`;
      res.setHeader('ETag',etag);res.setHeader('Cache-Control','no-cache');
      res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','text/css; charset=utf-8');
      if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end();}
      const bytes=req.method==='HEAD'?'':await fs.readFile(filename);
      res.writeHead(200);return res.end(bytes);
    }
    if(url.pathname==='/api/export-code'&&req.method==='POST'){
      const {content,includeUiStyles}=await body(req);
      return send(res,200,await exportCode(content,{includeUiStyles}),'text/plain; charset=utf-8');
    }
    if(url.pathname==='/api/minify-download'&&req.method==='POST'){
      const { content, loader } = await body(req);
      if (typeof content !== 'string' || !['css','js'].includes(loader)) return send(res,400,{error:'Ожидается код CSS или JS'});
      const { code } = await transform(content,{
        loader, minifyWhitespace:true, charset:'utf8', legalComments:'inline'
      });
      return send(res,200,code,'text/plain; charset=utf-8');
    }
    if(url.pathname==='/api/pages'&&req.method==='POST')return send(res,201,{page:await createPage(await body(req))});
    if(url.pathname==='/api/categories'&&req.method==='POST')return send(res,201,{page:await createPage({...await body(req),type:'category'})});
    if(url.pathname==='/api/recommendations'){
      if(req.method==='GET'){
        const catalog=await recommendationCatalog(url.searchParams.get('id'));
        return send(res,200,[...catalog.values()].map(({path,name,image,imported,category})=>({path,name,image,imported,category})));
      }
      if(req.method==='POST'){
        const data=await body(req);
        return send(res,200,{html:data.type==='cms-catalog'?await tabbedSelection(data):await selectionHtml(data)});
      }
    }
    if(url.pathname==='/api/widgets'&&req.method==='POST'){
      const data=await body(req);
      const recommendations=['cms-products','cms-catalog'].includes(data.type);
      const content=recommendations ? await recommendationSource(data) : data.marker ? extractWidgetSection(data.content,data.marker) : (data.content || '<section class="cb-custom-widget"><p>Новый виджет</p></section>');
      const widget=await createWidget(data.title,content,{recommendations,type:data.type});
      return send(res,201,{widget,insertion:widgetInsertion(widget)});
    }
    const draft=url.pathname.match(/^\/preview\/([a-f0-9-]+)$/);
    if(draft && req.method === 'GET'){
      const cached=previews.get(draft[1]);
      if(!cached || Date.now()-cached.createdAt>30*60*1000)return send(res,404,{error:'Preview expired'});
      res.setHeader('Content-Security-Policy',pageCsp(cached.categoryId,host,cached.html));
      return send(res,200,cached.html,'text/html; charset=utf-8');
    }
    if (url.pathname === '/api/ui-blocks' && req.method === 'GET') return send(res,200,await uiBlocks());
    const uiApi = url.pathname.match(/^\/api\/ui-blocks\/([a-z0-9-]+)\/([a-z0-9-]+)$/);
    if (uiApi && req.method === 'GET') return send(res,200,await uiBlock(uiApi[1],uiApi[2],uiOptions(url)));
    const uiPreview = url.pathname.match(/^\/ui-kit\/block\/([a-z0-9-]+)\/([a-z0-9-]+)$/);
    if (url.pathname === '/ui-kit' || uiPreview) {
      const uiCsp=previewCsp.replace(/connect-src [^;]+/,"connect-src 'self'");
      res.setHeader('Content-Security-Policy',uiPreview?uiCsp:uiCsp.replace("frame-src 'none'","frame-src 'self'"));
      return send(res,200,uiPreview ? await uiBlockPage(uiPreview[1],uiPreview[2],uiOptions(url)) : await uiKitPage(),'text/html; charset=utf-8');
    }
    if (url.pathname === '/api/project') {
      const project = await list(); project.widgets = await widgetUses();
      return send(res,200,project);
    }
    const resource = url.pathname.match(/^\/api\/(resource|export|preview)\/(pages|categories|products|widgets|layout)\/([a-z0-9-]+)(?:\/([a-z-]+))?$/);
    if (resource) {
      const [,action,kind,id,slot] = resource;
      if (action === 'resource' && req.method === 'GET') return send(res,200,await getResource(kind,id));
      if (action === 'resource' && req.method === 'PUT') {
        const data = await body(req);
        if(kind==='widgets' && data.slot==='source' && data.title!==undefined){
          const title=widgetTitle(data.title);
          let content;
          await renameWidget(id,title,data.hash,data.cmsLabel,data.content===undefined ? null : async()=>{
            content=await saveResource(kind,id,data.slot,data.content);
          });
          return send(res,200,{saved:true,content,title});
        }
        const saveContent=()=>saveResource(kind,id,data.slot,data.content);
        const result=data.url===undefined ? {content:await saveContent()}
          : await updatePageUrl(kind,id,data.url,()=>data.content===undefined ? undefined : saveContent());
        const {content}=result;
        if(kind==='categories' && content!==undefined){
          try { await writeCategoryExport(id,data.slot,content); }
          catch(error) { throw new Error('Область сохранена, но файл экспорта не обновлен. ' + error.message); }
        }
        return send(res,200,{saved:true,...result});
      }
      if (action === 'export' && req.method === 'GET') {
        const value = (await getResource(kind,id)).content[slot];
        if (value === undefined) throw new Error('Unknown area');
        return send(res,200,await exportCode(value),'text/plain; charset=utf-8');
      }
      if (action === 'preview' && req.method === 'POST') {
        const data = await body(req);
        const resource = await getResource(kind,id);
        if (!resource.slots.includes(data.slot) || typeof data.content !== 'string') throw new Error('Invalid area');
        const override = kind === 'layout' ? {[id]:data.content} : {[data.slot]:data.content};
        let html = await previewPage(kind === 'layout' ? 'categories' : kind,kind === 'layout' ? 'status-collection' : id,override);
        if(data.editor===true)html=html.replace('</body>','<script src="/editor-preview.js"></script></body>');
        const token=randomUUID();
        previews.set(token,{html,createdAt:Date.now(),categoryId:kind==='categories'?id:kind==='layout'?'status-collection':null});
        while(previews.size>20)previews.delete(previews.keys().next().value);
        return send(res,200,{url:`/preview/${token}`});
      }
      return send(res,405,{error:'Method not allowed'});
    }
    if(url.pathname==='/blog'){
      if(url.search){res.writeHead(302,{Location:'https://couturebook.ru/blog'+url.search});return res.end();}
      res.setHeader('Content-Security-Policy',previewCsp);
      return send(res,200,await previewPage('blog-catalog','blog'),'text/html; charset=utf-8');
    }
    const page=(await json('data/pages.json')).find(p=>(p.url||'/'+p.id)===url.pathname);
    if(page){
      const html = await previewPage(page.type==='category'?'categories':'pages',page.id);
      res.setHeader('Content-Security-Policy',pageCsp(page.type==='category'?page.id:null,host,html));
      return send(res,200,html,'text/html; charset=utf-8');
    }
    if (url.pathname.startsWith('/produkciya/') || url.pathname.startsWith('/widget/')) {
      const [kind,id] = url.pathname.startsWith('/widget/') ? ['widgets',url.pathname.split('/').pop()] : ['products',url.pathname.split('/').pop()];
      const html = await previewPage(kind,id);
      res.setHeader('Content-Security-Policy',pageCsp(null,host,html));
      return send(res,200,html,'text/html; charset=utf-8');
    }
    const relative = url.pathname === '/' || url.pathname === '/admin' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\//,'');
    const publicRoot = path.join(ROOT,'public'), filename = path.resolve(publicRoot,relative);
    if (!filename.startsWith(publicRoot + path.sep)) return send(res,403,{error:'Forbidden'});
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res,405,{error:'Method not allowed'});
    const bytes = await fs.readFile(filename);
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; frame-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
    return send(res,200,req.method === 'HEAD' ? '' : bytes,mime[path.extname(filename)] || 'application/octet-stream', { autoReload: filename !== path.join(publicRoot, 'index.html') });
  } catch (error) {
    send(res,error.code === 'ENOENT' ? 404 : 400,{error:error.code === 'ENOENT' ? 'Not found' : error.message});
  }
});
server.on('close', () => reload.close());

server.listen(port,'127.0.0.1',() => console.log(`COUTURE BOOK: http://127.0.0.1:${port}/admin`));
import {syncCollections} from './lib/collection-schema.mjs';
server.once('listening',async()=>{
  const stop=await syncCollections(true);
  server.once('close',stop);
});
