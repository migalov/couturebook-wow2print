import http from'node:http';import fs from'node:fs/promises';import{load}from'cheerio';
const html=await fs.readFile('output/status-remote-simulation/browser.html','utf8');const fixture=await fs.readFile('test/fixtures/status-catalog-browser.txt','utf8');
http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://127.0.0.1:3012');if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}if(!['/status-collection','/dynamic','/photocards'].includes(url.pathname)){res.writeHead(404);res.end();return;}
res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' https://couturebook.ru https://code.jquery.com; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: https:; font-src 'self' data: https:; connect-src 'self'; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'");res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');
if(req.headers['x-requested-with']==='XMLHttpRequest'){
 if(url.pathname==='/photocards'){res.writeHead(404);res.end();return;}
 const remote=new URL('https://couturebook.ru/status-collection');remote.searchParams.set('tags',url.searchParams.get('tags')||'');const response=await fetch(remote,{headers:{'X-Requested-With':'XMLHttpRequest'},signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('CMS HTTP '+response.status);const body=await response.text();const $=load(body,{},false);await fs.writeFile('output/status-remote-simulation/ajax-result.json',JSON.stringify({source:remote.href,status:response.status,cards:$('.category-block').length,receivedAt:new Date().toISOString()},null,2));res.end(body);return;
}
if(url.pathname==='/photocards'){
 const photos=await fs.readFile('output/photocards-remote-simulation/browser.html','utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
 if(!photos){res.writeHead(404);res.end();return;}
 res.end(photos);return;
}
res.end(url.pathname==='/dynamic'?html.replace('</body>','<output id="check-result" style="position:fixed;inset:0 auto auto 0;background:white;z-index:999999;padding:20px">Проверка…</output><script>'+fixture+'</script></body>'):html);
}catch(e){res.writeHead(502);res.end(String(e.message));}}).listen(3012,'127.0.0.1',()=>console.log('Remote install simulation: http://127.0.0.1:3012/status-collection'));
