import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {read,previewPage,exportCode,getResource} from '../lib/project.mjs';

test('blog catalog retains CMS card markup, data and pagination',async()=>{
 const source=load(await read('imports/blog/source.html'));
 const preview=load(await previewPage('blog-catalog','blog'));
 const normalize=s=>s.replaceAll('https://couturebook.ru','').replace(/\s+/g,' ').replace(/&quot;|'/g,'"');
 assert.equal(normalize(preview('.blog-posts').prop('outerHTML')),normalize(source('.blog-posts').prop('outerHTML')));
 assert.equal(normalize(preview('.pagination-wrapper').prop('outerHTML')),normalize(source('.pagination-wrapper').prop('outerHTML')));
 assert.equal(preview('.blog-posts .widget-blog__news_item').length,9);
 assert.equal(preview('.cb-blog-subscribe button[disabled]').length,1);
 assert.equal(preview('link[data-cb-blog-styles]').attr('href'),'/cb-blog.css?v=1');
});

test('styled article exports authored area and preserves actual CMS product data',async()=>{
 const id='4-kanona-pozicionirovaniya-tisneniya-dlya-avtorskoy-fotoknigi';
 const source=load(await read('imports/blog/embossing-update/source.html'));
 const exported=load(await exportCode((await getResource('pages',id)).content.content),{},false);
 assert.equal(exported('.cb-blog-article__section').length,7);
 assert.equal(exported('.cb-blog-article__hero h1').length,1);
 assert.equal(exported('article.blog-post,.heading-line,.blog-post__dates').length,0);
 assert.equal(exported('.widget-container[data-hash="5ca50d2192c30ffc15e2335b8bf45649"]').length,1);
 assert.equal(exported('.category-block').length,0);
 const products=$=>$('.widget-products-473 .category-block').map((i,n)=>({url:new URL($(n).find('.category-title').attr('href'),'https://couturebook.ru').href,price:$(n).find('.price').text().trim()})).get();
 assert.equal(products(source).length,4);
 assert.deepEqual(products(load(await previewPage('pages',id))),products(source));
 assert.equal(exported('.cb-blog-article__cta a').attr('href'),'/individual-noe-ulishe');
});
