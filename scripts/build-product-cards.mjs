import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import {read, exportCode} from '../lib/project.mjs';

const dir = 'output/product-cards-install';
const widget = 'widgets/local-product-card-data/source.html';
const css = await read('public/css/cb-product-cards.css');
const version = createHash('sha256').update(css.replace(/\r\n/g,'\n')).digest('hex').slice(0,12);
const original = await read(widget);
const source = original.replace(/\/css\/cb-product-cards\.css\?v=[\w-]+/, '/css/cb-product-cards.css?v=' + version);
const loader = /\/\* shared-cards:start \*\/[\s\S]*?\/\* shared-cards:end \*\//g;
const snippet = source.match(loader);
if (snippet?.length !== 1 || !snippet[0].includes('?v=' + version)) throw Error('Invalid shared card loader');
const html = await exportCode(source);
const $ = load(html, {}, false);
const display = $('[data-cb-card-products-style],[data-cb-card-products-runtime]');
if (display.length !== 2 || !$('#cb-card-products').length) throw Error('Incomplete card dictionary');
if (original !== source) await fs.writeFile(widget, source);
await fs.mkdir(dir + '/css', {recursive:true});
await fs.writeFile(dir + '/css/cb-product-cards.css', css);
await fs.writeFile(dir + '/widget-append.html', '<script data-cb-product-cards-loader>\n' + snippet[0] + '\n</script>\n');
await fs.mkdir('output/categories/widgets',{recursive:true});
await fs.writeFile('output/categories/widgets/product-card-data.html', html);
// The standalone blog package has a separate snapshot of the CMS dictionary.
const blogPath = 'output/blog-install/widgets/product-card-data.html';
const blog = await read(blogPath);
const runtime = /<script data-cb-card-products-runtime(?:="")?>/;
if (!runtime.test(blog)) throw Error('Missing blog dictionary runtime');
await fs.writeFile(blogPath, blog.includes('/* shared-cards:start */')
  ? blog.replace(loader, () => snippet[0])
  : blog.replace(runtime, tag => tag + '\n' + snippet[0]));
await fs.writeFile('output/categories/widgets/product-card-display.html',
  display.toArray().map(el => $.html(el)).join('\n') + '\n');
console.log(dir,version);
