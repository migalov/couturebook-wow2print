import fs from 'node:fs/promises';
import {load} from 'cheerio';
import {read,json,saveResource,exportCode} from '../lib/project.mjs';
// Refresh styling without reimporting prose or touching CMS shells and snapshots.
const css=await read('public/cb-blog.css');
for(const {id} of await json('imports/blog/latest/report.json')){
 const raw=await read('pages/'+id+'/content.html'),$=load(raw,{},false);
 $('style').filter((i,n)=>$(n).text().includes('/* COUTURE BOOK')||$(n).text().includes('/* Existing articles receive readable typography')).remove();
 if(id==='4-kanona-pozicionirovaniya-tisneniya-dlya-avtorskoy-fotoknigi'){
  const h=$('.cb-blog-article__hero h1');if(!h.find('em').length)h.html(h.html().replace('тиснения','<em>тиснения</em>'));
 }
 const content='<style>\n'+css+'\n</style>\n'+$.html();
 if(content!==raw)await saveResource('pages',id,'content',content);
 await fs.writeFile('output/blog-install/articles/'+id+'.html',await exportCode(content));
}
await fs.copyFile('public/cb-blog.css','output/blog-install/cb-blog.css');
const id='4-kanona-pozicionirovaniya-tisneniya-dlya-avtorskoy-fotoknigi';
await fs.writeFile('output/blog-install/article.html',await exportCode(await read('pages/'+id+'/content.html')));
console.log('Updated nine article areas and exports');
