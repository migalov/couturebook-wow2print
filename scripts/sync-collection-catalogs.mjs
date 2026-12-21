// Update the embedded adapter and its editor exports without rebuilding authored page content.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import postcss from 'postcss';
import {transform} from 'esbuild';
import {portableUiContent} from '../lib/ui-css.mjs';
import {read,saveResource,exportCode,writeCategoryExport,widgetInsertion} from '../lib/project.mjs';
import {catalogProductRank} from '../public/catalog-settings.js';
import {indentHtml} from '../public/html-indent.js';

const ids = ['status-collection','heritage-collection','premium-collection','kollekciya-klassika',
  'kollekciya-light','kollekciya-minimalizm','photocards'];
const [books, runtimeSource, catalogCss, collectionCss, productWidget] = await Promise.all([
  'pages/fotoknigi/top.html','public/cb-native-catalog.js',
  'public/cb-native-catalog.css','public/cb-status.css','widgets/local-product-card-data/source.html'
].map(file => read(file)));
// Older CMS dictionaries supply the JSON but lack the production date renderer.
const dateBlock = /\/\* production-dates:start \*\/[\s\S]*?\/\* production-dates:end \*\//;
const dates = productWidget.match(dateBlock)?.[0];
if (!dates) throw Error('Missing production date renderer');
function withDates(source) {
  return dateBlock.test(source) ? source.replace(dateBlock, () => dates) : dates+'\n'+source;
}
const rankStart = runtimeSource.indexOf('/* catalog-product-rank:start */');
const rankEnd = runtimeSource.indexOf('/* catalog-product-rank:end */');
if (rankStart < 0 || rankEnd < rankStart) throw Error('Missing portable catalog matcher markers');
const runtime = withDates(runtimeSource.slice(0,rankStart)+'/* catalog-product-rank:start */\n  '+catalogProductRank.toString()+'\n  '+runtimeSource.slice(rankEnd));
if (runtime !== runtimeSource) await fs.writeFile('public/cb-native-catalog.js',runtime);
const reference = load(books,{},false);
await fs.mkdir('output/categories/widgets',{recursive:true});
const productExport = await exportCode(productWidget);
await fs.writeFile('output/categories/widgets/product-card-data.html',productExport);
const display = load(productExport,{},false)('[data-cb-card-products-style],[data-cb-card-products-runtime]');
if (display.length !== 2) throw Error('Missing product card display assets');
await fs.writeFile('output/categories/widgets/product-card-display.html',display.toArray().map(el => load(el,{},false).html()).join('\n')+'\n');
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
    return !section || (section[1] !== 'cb-collection-certificate' && sectionClasses.has(section[1]));
  });
  // A CMS catalog can share the collection grid without using the collection hero.
  if (selectors.length) rule.selectors = selectors.map(selector => selector.replace(
    'body:has(.cb-collection-hero) .widget-products .widget-products__items',
    'body:has(.cb-collection-hero,[data-cb-collection-grid]) .widget-products .widget-products__items'
  ));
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
// The CMS expands the steps widget after the page CSS has been collected.
const stepsCss = (await read('ui-blocks/steps/styles.css')).trimEnd();
const photoCss = await read('public/cb-photocards.css');
const ideaCss = (await read('public/css/cb-ideas.css')).trimEnd();
for (const name of ['photobook-request', 'photocards-request']) {
  const source = await read(`widgets/local-${name}/source.html`);
  await fs.writeFile(`output/categories/widgets/${name}.html`, source);
}
const widgets = JSON.parse(await read('data/widgets.json'));
const commonFaq = widgets.find(w => w.hash === 'ab42557d46dc5ea8d3dac13b03263702');
await fs.copyFile('widgets/'+commonFaq.id+'/source.html','output/categories/widgets/common-faq.html');
const certificate = widgets.find(w => w.id === 'local-collection-certificate');
const certificateHtml = await read('widgets/'+certificate.id+'/source.html');
await fs.writeFile('output/categories/certificate.html',certificateHtml);
await fs.writeFile('output/categories/certificate-insertion.html',widgetInsertion(certificate)+'\n');
const ideas = JSON.parse(await read('data/pages.json')).filter(p => p.categoryGroup === 'ideas');
const cssWidget = widgets.find(w => w.hash === 'b9b4131d0a790d55c6acc4c7cbb72fdb');
const jsWidget = widgets.find(w => w.hash === '305309b97aca9ff1f3e3441b5732e555');
if (!cssWidget || !jsWidget) throw Error('Missing catalog asset widgets');
const widgetSelector = w => `.widget-container[data-hash="${w.hash}"],.widget-container[data-local-widget="${w.id}"]`;
const cssSelector = 'link[data-cb-collection-css],'+widgetSelector(cssWidget);
const jsSelector = 'script[data-cb-native-catalog-runtime],'+widgetSelector(jsWidget);
const sharedIdeas = [];
for (const {id} of ideas) {
  const top = await read('pages/'+id+'/top.html');
  if (load(top,{},false)(cssSelector).length) sharedIdeas.push(id);
}
const sharedIds = [...ids,...sharedIdeas];
async function writeAssetWidget(widget, name, source) {
  const path = 'widgets/'+widget.id+'/source.html';
  if (await read(path) !== source) await saveResource('widgets',widget.id,'source',source);
  await fs.copyFile(path,'output/categories/widgets/'+name+'.html');
}
function installAssets($) {
  $(cssSelector+','+jsSelector).remove();
  $.root().prepend(widgetInsertion(cssWidget));
  $.root().append(widgetInsertion(jsWidget));
}
// Select variants once across all pages, preserving the original top / page / bottom cascade.
async function collectionUi(slot) {
  const fragments = await Promise.all(sharedIds.map(id => read(`pages/${id}/${slot}.html`)));
  const source = load(fragments.join('\n'),{},false);
  source('[data-cb-ui-block="steps"]').removeAttr('data-cb-ui-block'); // already in stepsCss
  const ui = load(await portableUiContent(source.html()),{},false);
  const root = postcss.parse(ui('style[data-cb-ui-export]').text());
  root.walkAtRules('keyframes', at => {
    if (at.params === 'cb-sheet-enter' && controlsCss.includes('@keyframes cb-sheet-enter')) at.remove();
  });
  root.walkRules(rule => {
    if (rule.parent.name === 'keyframes') return;
    rule.selectors = rule.selectors.map(selector => {
      if (selector.startsWith('.cb-collection-page')) return selector;
      const outer = selector.match(/^(?:\.container)?\.content-html-source /)?.[0] || '';
      return outer + ':where(.cb-collection-page) ' + selector.slice(outer.length);
    });
  });
  return root.toString().trim();
}
const bundle = [
  await collectionUi('top'), legacyCss.toString(), '/* Collection page base */',
  critical, stepsCss, collectionCss.trimEnd(), catalogDesign, photoCss, ideaCss,
  await collectionUi('bottom'), ''
].join('\n');
const minified = await transform(bundle, {loader:'css', minify:true, charset:'utf8'});
await sharedAsset('css/cb-collections.css',bundle);
const sharedCss = await sharedAsset('css/cb-collections.min.css',minified.code);
const sharedJs = await sharedAsset('js/cb-native-catalog.js',runtime);
await writeAssetWidget(cssWidget,'css-catalog-page-type',`<link rel="stylesheet" data-cb-collection-css href="${sharedCss}">`);
await writeAssetWidget(jsWidget,'js-catalog-page-type',`<script async="" data-cb-native-catalog-runtime="" src="${sharedJs}"></script>`);
const bookStyleUrl = await sharedAsset('css/cb-photobooks-catalog.css',bookCss);
reference('style[data-catalog-styles]').first().before('<link rel="stylesheet" data-catalog-styles>');
reference('style[data-catalog-styles]').remove();
reference('link[data-catalog-styles]').attr('href',bookStyleUrl);
const bookSource = await read('public/cb-photobooks-catalog.js');
const bookRuntime = withDates(bookSource);
if (bookRuntime !== bookSource) await fs.writeFile('public/cb-photobooks-catalog.js',bookRuntime);
const bookJs = await sharedAsset('js/cb-photobooks-catalog.js',bookRuntime);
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
  $('[data-cb-catalog-design]').remove();
  {
    $('style[data-cb-status-styles],link[href="/css/collection.min.css"]').remove();
    $('style:not([data-cb-status-styles])').filter((_,n) => $(n).text().startsWith('.cb-status .cb-collection-hero-copy>p:last-child')).remove();
    $('.cb-status').attr('data-cb-collection-id',id);
    foot('.cb-status').attr('data-cb-collection-id',id);
    if ($('.cb-collection-hero').attr('style') === 'background:#ebebeb') $('.cb-collection-hero').removeAttr('style');
    const related = foot('.cb-status-related');
    // Keep imported product markup. Exclude instance scripts, global rules and colliding ids from the snapshot.
    related.find('script,style').remove();
    related.find('.category-block [id]').removeAttr('id');
  }
  installAssets($);
  const slots = {top:$.html(),bottom:foot.html()};
  for (const [slot,source] of Object.entries(slots)) {
    const old = slot === 'top' ? top : bottom;
    const saved = source === old ? old : await saveResource('categories',id,slot,source);
    await writeCategoryExport(id,slot,saved);
  }
  console.log(id,slots.top.length,slots.bottom.length);
}
// Ideas keep their authored controls and promotions.
for (const id of sharedIdeas) {
  const top = await read('pages/'+id+'/top.html');
  const $ = load(top,{},false);
  $('link[href^="/css/cb-ideas.css"]').remove();
  installAssets($);
  const updated = $.html();
  for (const slot of ['top','bottom']) {
    const content = slot === 'bottom' ? await read('pages/'+id+'/bottom.html')
      : updated === top ? top : await saveResource('categories',id,'top',updated);
    await writeCategoryExport(id,slot,content);
    await fs.mkdir('output/ideas/'+id,{recursive:true});
    await fs.copyFile('output/categories/'+id+'/'+slot+'.html','output/ideas/'+id+'/'+slot+'.html');
  }
}
await fs.cp('public/assets/collections','output/categories/assets/collections',{recursive:true});
import {syncCollections} from '../lib/collection-schema.mjs';
await syncCollections();
