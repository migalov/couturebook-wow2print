// Update the embedded adapter and its editor exports without rebuilding authored page content.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import postcss from 'postcss';
import {read,saveResource,exportCode,writeCategoryExport} from '../lib/project.mjs';
import {catalogProductRank} from '../public/catalog-settings.js';
import {indentHtml} from '../public/html-indent.js';

const ids = ['status-collection','heritage-collection','premium-collection','kollekciya-klassika',
  'kollekciya-light','kollekciya-minimalizm','photocards'];
const [books, runtimeSource, catalogCss, collectionCss, productWidget] = await Promise.all([
  'pages/fotoknigi/top.html','public/cb-native-catalog.js',
  'public/cb-native-catalog.css','public/cb-status.css','widgets/local-product-card-data/source.html'
].map(file => read(file)));
const rankStart = runtimeSource.indexOf('/* catalog-product-rank:start */');
const rankEnd = runtimeSource.indexOf('/* catalog-product-rank:end */');
if (rankStart < 0 || rankEnd < rankStart) throw Error('Missing portable catalog matcher markers');
const runtime = runtimeSource.slice(0,rankStart)+'/* catalog-product-rank:start */\n  '+catalogProductRank.toString()+'\n  '+runtimeSource.slice(rankEnd);
if (runtime !== runtimeSource) await fs.writeFile('public/cb-native-catalog.js',runtime);
const reference = load(books,{},false);
await fs.mkdir('output/categories/widgets',{recursive:true});
await fs.writeFile('output/categories/widgets/product-card-data.html',await exportCode(productWidget));
const communityOut = 'output/categories/widgets/community';
const community = load(await exportCode(await read(
  'widgets/local-ac6a0bbf-cbfa-403f-a9a6-6d74952b139f/source.html'
)),{},false);
await fs.mkdir(communityOut,{recursive:true});
for (const [extension, content] of [
  ['html', indentHtml(community('[data-cb-community]').toString())],
  ['css', community('style[data-cb-widget-css]').text()],
  ['js', community('script[data-cb-widget-js]').text()]
]) {
  await fs.writeFile(`${communityOut}/widget.${extension}`,content.trim()+'\n');
}

// Keep the controls in sync with /fotoknigi. Its intro, product grid and promotions are separate.
const bookStyleBoundary = '\n/* Catalog presentation */\n';
const bookInlineStyles = reference('style[data-catalog-styles]').map((_, element) => reference(element).text()).get();
const bookCss = bookInlineStyles.length
  ? bookInlineStyles.join(bookStyleBoundary)
  : await read('public/css/cb-photobooks-catalog.css');
const css = postcss.parse(bookCss.split(bookStyleBoundary)[0]);
css.walkComments(c => c.remove());
css.walkRules(rule => {
  if (rule.parent.name === 'keyframes') return;
  const selectors = rule.selectors.filter(s => /cb-(?:theme-|parameter-|filter-|sheet-|sort-|applied-|selected-|mobile-(?:sort|filter)-|catalog-(?:toolbar|controls|filter|parameters|selection|eyebrow|sort|count|error|mobile-actions|sheet))/.test(s));
  if (!selectors.length) rule.remove();
  else rule.selectors = selectors.map(s => s.replaceAll('.cb-fotoknigi','.cb-native-catalog__toolbar'));
});
css.walkAtRules(at => { if (!at.nodes?.length) at.remove(); });
const controlsCss = css.toString().trim();
const legacyUrl = 'https://couturebook.ru/css/collection.min.css';
const assets = JSON.parse(await read('data/assets.json')).assets;
const legacyCss = postcss.parse(await read('public'+assets[legacyUrl].local));
const collectionSlots = await Promise.all(ids.filter(id => id !== 'photocards')
  .flatMap(id => ['top','bottom'].map(slot => read(`pages/${id}/${slot}.html`))));
const sectionClasses = new Set(collectionSlots.flatMap(html => {
  const $ = load(html,{},false);
  return $('[class]').toArray().flatMap(element => $(element).attr('class').split(/\s+/));
}));
// Preserve CMS rules and dynamic states. Drop rules for authored sections absent from all collections.
legacyCss.walkRules(rule => {
  const selectors = rule.selectors.filter(selector => {
    const section = selector.match(/\.(ny-[\w-]+|cb-collection-service|cb-collection-certificate|cb-request)(?![\w-])/);
    return !section || sectionClasses.has(section[1]);
  });
  if (selectors.length) rule.selectors = selectors;
  else rule.remove();
});
const critical = (await read('public/cb-collection-base.css')).trimEnd();
const catalogDesign = controlsCss+'\n'+catalogCss;
async function sharedAsset(path, content) {
  const version = createHash('sha256').update(content).digest('hex').slice(0,12);
  for (const root of ['public','output/categories']) {
    await fs.mkdir(root+'/'+path.split('/')[0],{recursive:true});
    await fs.writeFile(root+'/'+path,content);
  }
  return '/'+path+'?v='+version;
}
const sharedCss = await sharedAsset('css/cb-collections.css',
  legacyCss.toString()+'\n/* Collection page base */\n'+critical+'\n'+collectionCss.trimEnd()+'\n'+catalogDesign);
const sharedJs = await sharedAsset('js/cb-native-catalog.js',runtime);
const bookStyleUrl = await sharedAsset('css/cb-photobooks-catalog.css',bookCss);
reference('style[data-catalog-styles]').first().before('<link rel="stylesheet" data-catalog-styles>');
reference('style[data-catalog-styles]').remove();
reference('link[data-catalog-styles]').attr('href',bookStyleUrl);
const bookJs = await sharedAsset('js/cb-photobooks-catalog.js',await read('public/cb-photobooks-catalog.js'));
reference('link[data-cb-books-preload]').remove();
reference('link[data-catalog-styles]').first().after(`<link rel="preload" as="script" data-cb-books-preload href="${bookJs}">`);
const bottomBooks = await read('pages/fotoknigi/bottom.html');
const bookFoot = load(bottomBooks,{},false);
const bookScript = bookFoot('.cb-catalog-promotions').next('script[src]');
if (bookScript.length !== 1) throw Error('Missing photobook catalog script');
bookScript.attr('src',bookJs);
const bookTop = reference.html();
const savedBookTop = bookTop === books ? books : await saveResource('categories','fotoknigi','top',bookTop);
await writeCategoryExport('fotoknigi','top',savedBookTop);
const savedBookBottom = bookFoot.html() === bottomBooks ? bottomBooks : await saveResource('categories','fotoknigi','bottom',bookFoot.html());
await writeCategoryExport('fotoknigi','bottom',savedBookBottom);
const photoCss = `/* Photocards has its own CMS card presentation in the bottom slot. */
.cb-collection-page[data-collection="photocards"] .cb-collection-hero.cb-ui-split--collection[data-cb-ui-variant] { background:var(--cb-collection-gold); color:#fff }
.cb-collection-page[data-collection="photocards"] .cb-collection-hero-copy > :is(p,ul,li),
.cb-collection-page[data-collection="photocards"] .cb-collection-manifesto .cb-collection-kicker { color:white }
.cb-collection-page[data-collection="photocards"] .cb-collection-hero-copy > h1 { color:#231f20 }
.cb-native-catalog__toolbar.cb-sort-only { margin-top:0; border-top:none }
.cb-native-catalog__toolbar.cb-sort-only .cb-catalog-count { margin:0 0 20px }
`;
function template(photo) {
  const $ = load(reference('.cb-catalog-controls,.cb-catalog-meta').toString(),{},false);
  $('.cb-catalog-controls,.cb-catalog-meta').removeAttr('hidden').removeClass('container');
  $('[class]').each((_, n) => $(n).attr('class', n.attribs.class.split(' ').filter(c => !c.startsWith('cb-ui-')).join(' ')));
  if (photo) {
    $('option[value=binding],option[value=collection]').remove();
    $('select').attr('aria-label','Сортировка товаров');
  }
  return '<template data-controls><div class="cb-native-catalog__toolbar cb-catalog-ready" data-products="'+(photo?'photocards':'books')+'">'+$.html()+'</div></template>';
}

for (const id of ids) {
  const photo = id === 'photocards';
  const base = 'pages/'+id+'/';
  const [top,bottom] = await Promise.all(['top','bottom'].map(slot => read(base+slot+'.html')));
  const $ = load(top,{},false), foot = load(bottom,{},false);
  if (photo && !$('[data-cb-native-catalog]').length) {
    $.root().append('<div data-cb-native-catalog></div>');
  }
  const install = $('[data-cb-native-catalog]');
  if (install.length !== 1) throw Error('Missing category marker for '+id);
  install.attr('data-cb-category-id',id);
  install.children('.cb-native-catalog__toolbar,template').remove();
  install.prepend(template(photo));
  $('[data-cb-native-catalog-runtime],[data-cb-catalog-design]').remove();
  if (!photo) {
    $('style[data-cb-status-styles],link[data-cb-collection-css],link[href="/css/collection.min.css"]').remove();
    $.root().prepend(`<link rel="stylesheet" data-cb-collection-css href="${sharedCss}">`);
    $('style:not([data-cb-status-styles])').filter((_,n) => $(n).text().startsWith('.cb-status .cb-collection-hero-copy>p:last-child')).remove();
    $('.cb-status').attr('data-cb-collection-id',id);
    foot('.cb-status').attr('data-cb-collection-id',id);
    if ($('.cb-collection-hero').attr('style') === 'background:#ebebeb') $('.cb-collection-hero').removeAttr('style');
    const related = foot('.cb-status-related');
    // Keep imported product markup. Exclude instance scripts, global rules and colliding ids from the snapshot.
    related.find('script,style').remove();
    related.find('.category-block [id]').removeAttr('id');
  }
  // Existing Photocards uses its own native price and heading styles.
  if (photo) $.root().append('<style data-cb-catalog-design>'+controlsCss+'\n'+catalogCss.split('/* Both grids')[0]+photoCss+'</style>');
  $.root().append(`<script ${photo ? "defer" : "async"} data-cb-native-catalog-runtime src="${sharedJs}"></script>`);
  const slots = {top:$.html(),bottom:foot.html()};
  for (const [slot,source] of Object.entries(slots)) {
    const old = slot === 'top' ? top : bottom;
    const saved = source === old ? old : await saveResource('categories',id,slot,source);
    await writeCategoryExport(id,slot,saved);
  }
  console.log(id,slots.top.length,slots.bottom.length);
}
await fs.cp('public/assets/collections','output/categories/assets/collections',{recursive:true});
