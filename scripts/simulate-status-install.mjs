import fs from 'node:fs/promises';import{load}from'cheerio';import{categorySource}from'../lib/category-import.mjs';import{read,exportCode}from'../lib/project.mjs';
const id=process.argv[2]||'status-collection';
if(!['status-collection','photocards'].includes(id))throw Error('Expected status-collection or photocards');
const output=id==='status-collection'?'output/status-remote-simulation':'output/photocards-remote-simulation';
const source='https://couturebook.ru/'+id;const {html}=await categorySource(source);const $=load(html);const roots=$('.content-html-source').filter((i,n)=>!$(n).parents('.content-html-source').length);if(roots.length!==2)throw Error('Expected two CMS areas');
const before=$('.bg-content-site').prop('outerHTML');
for(const[i,slot]of['top','bottom'].entries()){const root=roots.eq(i),child=root.children().first();const area=root.children().length===1&&child.is('div')&&/margin/.test(child.attr('style')||'')?child:root;area.html(await exportCode(await read(`pages/${id}/${slot}.html`)));}
if(before!==$('.bg-content-site').prop('outerHTML'))throw Error('CMS catalog modified outside allowed slots');
await fs.mkdir(output,{recursive:true});await fs.writeFile(output+'/source.html',html);await fs.writeFile(output+'/installed.html',$.html());
// Only the browser simulation copy blocks integrations. The installed artifact above is exact.
$('script').each((i,n)=>{const s=$(n),code=s.text(),src=s.attr('src')||'';if(/bitrix|b24-form|roistat|metrika|yaCounter|unisender|dolyame|_tmr|yclid|__cbCookieConsent|popupFor|VK\./i.test(code+src)){if(s.attr('data-b24-form'))s.replaceWith('<p>Форма заявки отключена в симуляции</p>');else s.remove();}});
$('iframe,noscript,base').remove();$('form').attr('action','#').attr('onsubmit','return false');
$('[src],[href],[poster]').each((i,n)=>{const e=$(n);for(const attr of ['src','href','poster']){const value=e.attr(attr);if(value&&!/^(#|data:|blob:|tel:|mailto:|javascript:)/i.test(value))e.attr(attr,new URL(value,source).href);}});
// Inline CSS URLs also resolve against the original remote page.
$('style,[style]').each((i,n)=>{const e=$(n),attr=n.tagName==='style'?null:'style',css=attr?e.attr(attr):e.text();const result=css.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi,(all,q,url)=>url.startsWith('data:')?all:`url("${new URL(url,source).href}")`);if(attr)e.attr(attr,result);else e.text(result);});
await fs.writeFile(output+'/browser.html',$.html());console.log(JSON.stringify({id,cmsCards:$('.bg-content-site .category-block').length,filterInputs:$('.tags-block input').length,nativeAjax:html.includes('getProductsForCategory'),slots:roots.length}));
