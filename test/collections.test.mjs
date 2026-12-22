import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {load} from 'cheerio';
import {read,previewPage,exportCode} from '../lib/project.mjs';

const categories = [
  ['status-collection',13], ['kollekciya-klassika',13], ['heritage-collection',5],
  ['kollekciya-light',13], ['kollekciya-minimalizm',9], ['premium-collection',7], ['photocards',12]
];
const runtime = (await read('public/cb-native-catalog.js')).trim().replaceAll('\r','');

test('collection and idea slots share one scoped UI stylesheet', async () => {
  const css = await read('public/css/cb-collections.css');
  assert.match(css, /:where\(\.cb-collection-page\) \.cb-ui-hero/);
  assert.match(css, /:where\(\.cb-collection-page\) \.cb-ui-seo\b/);
  assert.equal(css.match(/@keyframes cb-sheet-enter/g)?.length, 1);
  const ideas = JSON.parse(await read('data/pages.json')).filter(p => p.categoryGroup === 'ideas');
  for (const id of [...categories.map(([id]) => id), ...ideas.map(p => p.id)]) {
    const top = await read(`pages/${id}/top.html`);
    const preview = load(await previewPage('categories',id));
    for (const doc of [load(top),load(await exportCode(top)),load(await read('output/categories/'+id+'/top.html'))]) {
      assert.equal(doc('.widget-container[data-hash="b9b4131d0a790d55c6acc4c7cbb72fdb"]').length,1,id);
      assert.equal(doc('.widget-container[data-hash="305309b97aca9ff1f3e3441b5732e555"]').length,1,id);
      assert.equal(doc('link[data-cb-collection-css],script[data-cb-native-catalog-runtime]').length,0,id);
    }
    assert.equal(preview('link[data-cb-collection-css]').length,1,id);
    assert.equal(preview('script[data-cb-native-catalog-runtime][async]').length,1,id);
    for (const [name,selector,attr] of [['css','link[data-cb-collection-css]','href'],['js','script[data-cb-native-catalog-runtime]','src']]) {
      const widget = load(await read('output/categories/widgets/'+name+'-catalog-page-type.html'));
      assert.equal(preview(selector).attr(attr),widget(selector).attr(attr),id);
    }
    for (const slot of ['top','bottom']) {
      const path = `${id}/${slot}.html`;
      assert.doesNotMatch(await exportCode(await read('pages/'+path)), /data-cb-ui-export/, path);
      assert.doesNotMatch(await read('output/categories/'+path), /data-cb-ui-export/, path);
    }
  }
});

for (const [id,count] of categories) {
  test(id + ' retains CMS products and exports a single portable catalog', async () => {
    const [top,bottom,preview] = await Promise.all([
      read(`pages/${id}/top.html`),read(`pages/${id}/bottom.html`),previewPage('categories',id)
    ]);
    const $ = load(preview);
    assert.equal($('.bg-content-site .category-block').length,count);
    assert.equal($('[data-cb-native-catalog]').attr('data-cb-category-id'),id);
    assert.equal($('.cb-collection-hero h1').length,1);
    const exp = await exportCode(top);
    const head = load(exp);
    assert.equal($('#cb-card-products').length,1);
    const productWidget = '.widget-container[data-hash="07df6e7af1f1f60ee5041f8ef141fc0f"]';
    assert.equal(head(productWidget).length,1);
    const settings=JSON.parse(load(top)('#cb-status-product-data,#cb-collection-catalog-settings').text());
    assert.equal(JSON.parse(head('#cb-status-product-data,#cb-collection-catalog-settings').text()).products,undefined);
    const portableTop = load(await read(`output/categories/${id}/top.html`));
    const images = doc => doc('img,source').toArray().map(node =>
      ['src','srcset','data-src','data-srcset'].map(attr => node.attribs[attr]));
    assert.deepEqual(images(portableTop), images(head));
    if (id !== 'photocards') {
      for (const page of [head, portableTop]) {
        assert.equal(page('[data-cb-promo-library] .widget-container[data-hash="8ccb059cea5c8cc05bfd995c35df6202"]').length,1);
        assert.equal(page('style[data-cb-ui-export]').length,0);
        assert.deepEqual(JSON.parse(page('#cb-status-product-data').text()).promoOrder,settings.promoOrder);
      }
      const library=$('[data-cb-promo-library]');
      const cards=load(library.find('template[data-cb-catalog-promotions]').html());
      const links=cards('.cb-catalog-promo > a.cb-ui-feature-grid__button[href]');
      const ids=links.map((_,a)=>cards(a).parent().attr('data-catalog-promo')).get();
      assert.deepEqual(ids,['new-year','gift','service','stamp','proof']);
      assert.match(library.find('style').text(),/\.cb-ui-feature-grid__button\[href\]:not\(\[data-cb-preview-node\]\)::before\{[^}]*position:absolute;inset:0/);
    }
    assert.equal(portableTop('#cb-card-products,[data-local-widget]').length,0);
    assert.equal(portableTop(productWidget).length,1);
    assert.doesNotMatch(exp,/\/api\/category-catalog|local-preview\.js/);
    assert.equal($('script[data-cb-native-catalog-runtime]').length,1);
    const script = $('script[data-cb-native-catalog-runtime]');
    const scriptPath = script.attr('src').split('?')[0];
    assert.match(script.attr('src'),/^\/js\/cb-native-catalog\.js\?v=[a-f0-9]{12}$/);
    assert.ok(script.is('[async]'));
    assert.equal((await read('public'+scriptPath)).trim().replaceAll('\r',''),runtime);
    assert.equal((await read('output/categories'+scriptPath)).trim().replaceAll('\r',''),runtime);
    const controls = load(head('template[data-controls]').html());
    assert.equal(controls('.cb-catalog-sort option').length,id === 'photocards' ? 5 : 7);
    const styleLink = $('link[data-cb-collection-css]').attr('href');
    const styles = await read('public/css/cb-collections.css');
    assert.match(styles,/\.cb-native-catalog__toolbar \.cb-sort-panel/);
    assert.doesNotMatch(exp,/\/css\/collection\.min\.css/);
    const cards = id === 'photocards';
    const hash = cards ? '0c059df5b83dd11fe83ea813b4a7cf77' : '7fb29bf24399db269ebd19c748182792';
    assert.equal(load(bottom)(`.widget-container[data-hash="${hash}"]`).length,1);
    const request = cards ? 'photocards-request' : 'photobook-request';
    const widget = load(await read(`output/categories/widgets/${request}.html`));
    assert.equal(widget(`script[data-b24-form^="inline/${cards ? 55 : 9}/"]`).length,1);
    assert.equal($(`.cb-${request} .request-bitrix .cb-local-form`).length,1);
    if (id === 'photocards') {
      for (const page of [head, portableTop]) {
        assert.equal(page('style').length,0);
        assert.equal(page('style[data-cb-ui-export]').length,0);
        assert.equal(page('.widget-container[data-hash="b9b4131d0a790d55c6acc4c7cbb72fdb"]').length,1);
      }
      assert.match(styleLink,/^\/css\/cb-collections\.min\.css\?v=[a-f0-9]{12}$/);
      const normalizeEol = css => css.replaceAll('\r\n', '\n');
      const bundle = normalizeEol(styles);
      assert.ok(bundle.includes(normalizeEol(await read('public/cb-photocards.css'))));
      assert.equal(normalizeEol(await read('output/categories/css/cb-collections.css')), bundle);
      assert.equal($('.cb-collection-inline-catalog .category-block').length,4);
      assert.equal($('script[data-cb-photocards-catalog]').length,1);
      assert.doesNotMatch($('script[data-cb-photocards-catalog]').text(), /category-title|price::after/);
      return;
    }
    assert.match(styleLink,/^\/css\/cb-collections\.min\.css\?v=[a-f0-9]{12}$/);
    assert.equal(head('.category-block').length,0);
    assert.equal($('.cb-collection-gallery img').length,4);
    for (const n of $('.cb-collection-gallery img,.cb-collection-hero img').toArray()) {
      const src = $(n).attr('src');
      if (src.startsWith('/assets/collections/')) await fs.access('public'+src);
    }
    assert.ok($('.cb-collection-service tbody tr').length >= 2);
    assert.equal($('.cb-status[data-cb-collection-id="'+id+'"]').length,2);
    const related = $('.cb-status-related');
    assert.equal(related.find('.category-block').length,4);
    assert.equal(related.find('script,style,.tags-block,.cb-catalog-controls,[data-cb-native-catalog]').length,0);
    const products = JSON.parse($('#cb-card-products').text());
    related.find('.category-title').each((_,a) => {
      const item = products[new URL($(a).attr('href'),'https://couturebook.ru').pathname];
      assert.ok(item?.collectionLabel && item.shortTitle && item.description);
    });
  });
}

test('photobooks preload and execute the same version after CMS products and promos', async () => {
  const page = load(await previewPage('categories','fotoknigi'));
  const src = page('link[data-cb-books-preload][as=script]').attr('href');
  assert.match(src, /^\/js\/cb-photobooks-catalog\.js\?v=[a-f0-9]{12}$/);
  const script = page('.cb-catalog-promotions').next('script[src]');
  assert.equal(script.attr('src'), src);
  assert.equal(script.is('[async],[defer]'), false);
  assert.ok(page('.bg-content-site .widget-products,script[src="'+src+'"]').last().is('script'));
  const path = src.split('?')[0];
  assert.equal(await read('output/categories'+path), await read('public/cb-photobooks-catalog.js'));
  const head = load(await read('output/categories/fotoknigi/top.html'));
  const foot = load(await read('output/categories/fotoknigi/bottom.html'));
  assert.equal(head('link[data-cb-books-preload]').attr('href'),src);
  assert.equal(foot('.cb-catalog-promotions').next('script').attr('src'),src);
});

test('Idea and collection exports leave certificate markup and styles to the CMS widget', async () => {
  const ref = (await read('output/categories/certificate-insertion.html')).trim();
  const hash = 'f1e2a4f83bb83d8567ad00bc2b7d6acc';
  assert.equal(load(ref)('.widget-container').attr('data-hash'), hash);
  const pages = JSON.parse(await read('data/pages.json'));
  for (const {id,categoryGroup} of pages) {
    if (!['ideas','collections'].includes(categoryGroup) && id !== 'photocards') continue;
    for (const slot of ['top','bottom']) {
      const file = id + '/' + slot + '.html';
      const paths = ['output/categories/' + file];
      if (categoryGroup === 'ideas') paths.push('output/ideas/' + file);
      else {
        paths.push('output/pages-ui/' + id + '-' + slot + '.html');
        if (id === 'status-collection') paths.push('output/' + file);
      }
      function check(html, label) {
        const expected = slot === 'bottom' ? 1 : 0;
        assert.equal(html.split(hash).length - 1, expected, label);
        assert.equal(html.split(ref).length - 1, expected, label);
        assert.doesNotMatch(html, /cb-collection-certificate|local-collection-certificate|2160261036b081a164f4a37/, label);
      }
      check(await exportCode(await read('pages/' + file)), file);
      for (const path of paths) check(await read(path), path);
    }
  }
  for (const path of ['public/ui-components.css','public/css/cb-collections.css',
    'output/categories/css/cb-collections.css','output/categories/css/cb-collection-status.css']) {
    assert.doesNotMatch(await read(path), /cb-collection-certificate/, path);
  }
});
